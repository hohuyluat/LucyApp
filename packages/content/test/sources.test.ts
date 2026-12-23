import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CachedFetcher, CsvDictionarySource, CsvSentenceSource, DictionaryApiSource, TatoebaFileSource, selectExamples, fetchAudio, imageFromHint, LocalMediaStore, type FetchLike } from "../src";

const mkFetch = (routes: Record<string, { status?: number; body?: string; type?: string; bytes?: number }>, log: string[] = []): FetchLike => async (url) => {
  log.push(url);
  const r = routes[url] ?? { status: 404, body: "" };
  return { status: r.status ?? 200, headers: { get: () => r.type ?? "application/json" }, text: async () => r.body ?? "", arrayBuffer: async () => new ArrayBuffer(r.bytes ?? 10) };
};
const noSleep = async () => {};

describe("CachedFetcher (US-2.3 #1)", () => {
  it("second call is served from disk cache; transient errors are not cached", async () => {
    const log: string[] = [];
    const f = new CachedFetcher(mkdtempSync(join(tmpdir(), "cf-")), mkFetch({ "http://a": { body: "A" }, "http://b": { status: 503, body: "x" } }, log), 0, noSleep);
    expect((await f.getText("http://a")).cached).toBe(false);
    expect((await f.getText("http://a")).cached).toBe(true);
    await f.getText("http://b"); await f.getText("http://b");
    expect(log).toEqual(["http://a", "http://b", "http://b"]);
    expect(f.calls).toBe(3);
  });
  it("rate limits between live calls", async () => {
    let slept = 0;
    const f = new CachedFetcher(mkdtempSync(join(tmpdir(), "cf-")), mkFetch({ "http://a": { body: "A" }, "http://c": { body: "C" } }), 10_000, async (ms) => { slept = ms; });
    await f.getText("http://a"); await f.getText("http://c");
    expect(slept).toBeGreaterThan(0);
  });
});

describe("DictionaryApiSource", () => {
  const body = JSON.stringify([{ phonetic: "/x/", phonetics: [{ text: "/ʃɪp/", audio: "https://a/ship.mp3", license: { name: "BY-SA 4.0", url: "u" }, sourceUrl: "https://s" }], meanings: [{ partOfSpeech: "verb", definitions: [{ definition: "to send" }] }], license: { name: "CC BY-SA 3.0", url: "https://l" }, sourceUrls: ["https://en.wiktionary.org/wiki/ship"] }]);
  it("parses phonetic, audio and licenses from the response", async () => {
    const f = new CachedFetcher(mkdtempSync(join(tmpdir(), "cf-")), mkFetch({ "https://dict/ship": { body }, "https://dict/none": { status: 404 }, "https://dict/bad": { body: "{" } }), 0, noSleep);
    const s = new DictionaryApiSource(f, "https://dict/");
    const e = (await s.lookup("ship"))!;
    expect(e).toMatchObject({ phonetic: "/ʃɪp/", audio_url: "https://a/ship.mp3", definition_en: "to send" });
    expect(e.source.license).toBe("CC BY-SA 3.0");
    expect(e.audio_source!.license).toBe("BY-SA 4.0");
    expect(await s.lookup("none")).toBeNull();
    expect(await s.lookup("bad")).toBeNull();
  });
  it("entry without license info yields empty license (validator will block)", async () => {
    const f = new CachedFetcher(mkdtempSync(join(tmpdir(), "cf-")), mkFetch({ "https://dict/x": { body: JSON.stringify([{ phonetics: [{ text: "/x/" }] }]) } }), 0, noSleep);
    expect((await new DictionaryApiSource(f, "https://dict/").lookup("x"))!.source.license).toBe("");
  });
});

describe("file/csv sources", () => {
  it("TatoebaFileSource links eng↔vie and selectExamples filters", () => {
    const sentences = ["1\teng\tPlease track the shipment using this code", "2\teng\tShipment", "3\teng\tThe shipments were damn late again today", "10\tvie\tVui lòng theo dõi lô hàng bằng mã này", "11\tvie\tx", "12\tvie\ty"].join("\n");
    const links = ["1\t10", "3\t11", "2\t12"].join("\n");
    const s = new TatoebaFileSource(sentences, links);
    const c = s.find("shipment");
    expect(c.map((x) => x.id).sort()).toEqual(["1", "2", "3"]);
    expect(c[0]!.source.license).toBe("CC BY 2.0 FR");
    const sel = selectExamples(c, "shipment", "noun", { blocklist: ["damn"] });
    expect(sel.map((x) => x.id)).toEqual(["1"]);
  });
  it("csv sources", async () => {
    const d = new CsvDictionarySource([{ word: "Ship", phonetic: "/x/", audio_url: "", license: "L", attribution: "A" }]);
    expect((await d.lookup("ship"))!.phonetic).toBe("/x/");
    expect(await d.lookup("none", "noun")).toBeNull();
    const s = new CsvSentenceSource([{ word: "ship", en: "We ship it", vi: "vi", license: "L", attribution: "A" }]);
    expect(s.find("SHIP")).toHaveLength(1);
  });
});

describe("media (US-2.4/2.5)", () => {
  it("stores audio under content hash; falls back to BROWSER for missing/oversized/bad type/error", async () => {
    const dir = mkdtempSync(join(tmpdir(), "m-"));
    const store = new LocalMediaStore(dir);
    const ok = await fetchAudio("http://a/x.mp3", store, mkFetch({ "http://a/x.mp3": { type: "audio/mpeg", bytes: 50 } }));
    expect(ok).toMatchObject({ tts: "FILE", bytes: 50 });
    expect((ok as { url: string }).url).toMatch(/^\/media\/[0-9a-f]{24}\.mp3$/);
    const again = await fetchAudio("http://a/x.mp3", store, mkFetch({ "http://a/x.mp3": { type: "audio/mpeg", bytes: 50 } }));
    expect((again as { url: string }).url).toBe((ok as { url: string }).url);
    expect((await fetchAudio(null, store, mkFetch({}))).tts).toBe("BROWSER");
    expect((await fetchAudio("http://a/big", store, mkFetch({ "http://a/big": { type: "audio/mpeg", bytes: 200_000 } }))).tts).toBe("BROWSER");
    expect((await fetchAudio("http://a/html", store, mkFetch({ "http://a/html": { type: "text/html" } }))).tts).toBe("BROWSER");
    expect((await fetchAudio("http://a/404", store, mkFetch({}))).tts).toBe("BROWSER");
    const boom: FetchLike = async () => { throw new Error("net"); };
    expect(await fetchAudio("http://a/x", store, boom)).toMatchObject({ tts: "BROWSER" });
  });
  it("imageFromHint: emoji or NONE (never invented)", () => {
    expect(imageFromHint("📦")).toEqual({ kind: "EMOJI", emoji: "📦" });
    expect(imageFromHint("")).toEqual({ kind: "NONE" });
    expect(imageFromHint("box")).toEqual({ kind: "NONE" });
  });
});

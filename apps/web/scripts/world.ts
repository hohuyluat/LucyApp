/**
 * Dựng src/content/world.json (từ vựng đồ vật/hành động + kịch bản nói chuyện) từ nguồn mở đã tải ở content/.cache/open.
 * Chạy: pnpm --filter web world:build        (tải nguồn trước bằng `content import-open --dry-run` nếu chưa có cache)
 */
import { execFileSync } from "node:child_process";
import { createReadStream, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";
import { buildWorld, parsePhrasebook, parseWiktLine, type SentenceCandidate, type WiktEntry, type WorldPlan } from "@lucy/content";
import topics from "../src/content/topics.json";

const HERE = import.meta.dirname, ROOT = join(HERE, "../../.."), OPEN = join(ROOT, "content/.cache/open");
async function main() {
  const plan = JSON.parse(readFileSync(join(ROOT, "content/world/plan.json"), "utf8")) as WorldPlan;
  const emoji = JSON.parse(readFileSync(join(ROOT, "content/world/emoji.json"), "utf8")) as Record<string, string>;
  const byZone = Object.fromEntries(Object.entries(topics as Record<string, { words: { word: string }[] }>).map(([z, t]) => [z, t.words.map((w) => w.word.toLowerCase())]));
  const want = new Set([...Object.values(plan.places).flat(), ...plan.actions, ...plan.foods, ...(plan.feelings ?? []), ...Object.values(byZone).flat()]);
  const entries = new Map<string, WiktEntry[]>();
  for await (const line of createInterface({ input: createReadStream(join(OPEN, "viwiktionary.jsonl.gz")).pipe(createGunzip()), crlfDelay: Infinity })) {
    const hit = parseWiktLine(line, want);
    if (hit) entries.set(hit.word, [...(entries.get(hit.word) ?? []), hit.entry]);
  }
  const bz = (n: string) => execFileSync("bzip2", ["-dc", join(OPEN, n)], { maxBuffer: 1024 ** 3 }).toString("utf8").split("\n");
  const links = bz("eng-vie_links.tsv.bz2").map((l) => l.trim().split("\t")).filter((l) => l.length >= 2), ids = new Set(links.flat());
  const text = (n: string) => new Map(bz(n).filter((l) => ids.has(l.slice(0, l.indexOf("\t")))).map((l) => { const [id, , t] = l.split("\t"); return [id!, t!]; }));
  const en = text("eng_sentences.tsv.bz2"), vi = text("vie_sentences.tsv.bz2");
  const source = { type: "TATOEBA", license: "CC BY 2.0 FR", attribution: "Tatoeba contributors (tatoeba.org)" };
  const sentences: SentenceCandidate[] = links.filter(([a, b]) => en.has(a!) && vi.has(b!)).map(([a, b]) => ({ id: a!, en: en.get(a!)!, vi: vi.get(b!)!, source: { ...source, id: a! } }));
  const wiki = JSON.parse(readFileSync(join(OPEN, "phrasebook.json"), "utf8")).query.pages[0].revisions[0].slots.main.content as string;
  const w = buildWorld({ plan, topics: byZone, entries, sentences, phrasebook: parsePhrasebook(wiki), emoji });
  for (const m of w.missing) console.warn(`⚠ ${m.what} — ${m.reason}`);
  writeFileSync(join(HERE, "../src/content/world.json"), JSON.stringify({ words: w.words, places: w.places, scenes: w.scenes }));
  if (process.argv.includes("--show")) for (const x of w.words) console.log(`${x.word}|${x.pos}|${x.meaning_vi}|${x.phonetic ?? "-"}|${x.examples[0]?.en ?? "-"}|${x.examples[0]?.vi ?? "-"}`);
  if (process.argv.includes("--show")) for (const s of w.scenes) console.log(s.id, s.turns.map((t) => `${t.who === "you" ? ">" : ""}${t.en}=${t.vi}`).join(" / "));
  console.log(`✓ ${w.words.length} từ, ${w.scenes.length}/${plan.scenes.length} cảnh; thiếu ${w.missing.length}`);
}
void main();

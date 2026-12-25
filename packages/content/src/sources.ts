import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { findTarget, tokenize } from "./inflect";
import type { DictEntry, DictionarySource, SentenceCandidate, SentenceSource, SourceMeta } from "./types";

export type FetchLike = (url: string, init?: { method?: string }) => Promise<{ status: number; headers: { get(n: string): string | null }; text(): Promise<string>; arrayBuffer(): Promise<ArrayBuffer> }>;

/**
 * Fetch có cache đĩa + giới hạn tốc độ (US-2.3 #1): chạy lại không gọi mạng; bị ngắt thì chạy lại sẽ tiếp tục từ chỗ đã cache.
 */
export class CachedFetcher {
  private last = 0;
  calls = 0;
  constructor(private cacheDir: string, private fetchImpl: FetchLike, private minIntervalMs = 300, private sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))) {
    mkdirSync(cacheDir, { recursive: true });
  }
  async getText(url: string): Promise<{ status: number; body: string; cached: boolean }> {
    const file = join(this.cacheDir, createHash("sha1").update(url).digest("hex") + ".json");
    if (existsSync(file)) return { ...(JSON.parse(readFileSync(file, "utf8")) as { status: number; body: string }), cached: true };
    const wait = this.last + this.minIntervalMs - Date.now();
    if (wait > 0) await this.sleep(wait);
    this.last = Date.now();
    this.calls++;
    const res = await this.fetchImpl(url);
    const body = await res.text();
    // chỉ cache kết quả xác định (200/404); lỗi tạm thời (429/5xx) để lần sau thử lại
    if (res.status === 200 || res.status === 404) writeFileSync(file, JSON.stringify({ status: res.status, body }));
    return { status: res.status, body, cached: false };
  }
}

interface DictApiEntry {
  phonetic?: string;
  phonetics?: { text?: string; audio?: string; license?: { name: string; url: string }; sourceUrl?: string }[];
  meanings?: { partOfSpeech: string; definitions: { definition: string }[] }[];
  license?: { name: string; url: string };
  sourceUrls?: string[];
}

/** Nguồn từ điển mở: dictionaryapi.dev (dữ liệu từ Wiktionary). Giấy phép lấy từ chính phản hồi API. */
export class DictionaryApiSource implements DictionarySource {
  name = "dictionaryapi.dev";
  constructor(private fetcher: CachedFetcher, private base = "https://api.dictionaryapi.dev/api/v2/entries/en/") {}
  async lookup(word: string): Promise<DictEntry | null> {
    const r = await this.fetcher.getText(this.base + encodeURIComponent(word.toLowerCase()));
    if (r.status !== 200) return null;
    let data: DictApiEntry[];
    try { data = JSON.parse(r.body) as DictApiEntry[]; } catch { return null; }
    const e = data[0];
    if (!e) return null;
    const lic = e.license ?? { name: "", url: "" };
    const attribution = e.sourceUrls?.[0] ?? lic.url;
    const text = e.phonetics?.find((p) => p.text)?.text ?? e.phonetic ?? null;
    const aud = e.phonetics?.find((p) => p.audio);
    const mk = (l: { name: string; url: string } | undefined, a: string | undefined): SourceMeta | null =>
      l?.name && a ? { type: "DICTIONARY", id: word, license: l.name, attribution: a } : null;
    return {
      phonetic: text,
      audio_url: aud?.audio || null,
      definition_en: e.meanings?.[0]?.definitions?.[0]?.definition ?? null,
      source: mk(lic, attribution) ?? { type: "DICTIONARY", id: word, license: "", attribution: "" },
      audio_source: aud?.audio ? mk(aud.license ?? lic, aud.sourceUrl ?? attribution) : null,
    };
  }
}

/** Nguồn từ điển từ file CSV cục bộ: word,phonetic,audio_url,license,attribution (cho nguồn tự biên soạn/đã tải về). */
export class CsvDictionarySource implements DictionarySource {
  name = "csv";
  private map = new Map<string, DictEntry>();
  constructor(rows: { word: string; phonetic: string; audio_url: string; license: string; attribution: string }[]) {
    for (const r of rows) {
      const source: SourceMeta = { type: "CSV", id: r.word, license: r.license, attribution: r.attribution };
      this.map.set(r.word.toLowerCase(), { phonetic: r.phonetic || null, audio_url: r.audio_url || null, definition_en: null, source, audio_source: r.audio_url ? source : null });
    }
  }
  async lookup(word: string, _pos?: string) { return this.map.get(word.toLowerCase()) ?? null; }
}

/**
 * Kho câu ví dụ Anh–Việt định dạng Tatoeba (file đã tải về, TSV: sentences `id\tlang\ttext`, links `id1\tid2`).
 * Giấy phép/ghi công do người gọi khai báo theo từng bản dump.
 */
export class TatoebaFileSource implements SentenceSource {
  name = "tatoeba-file";
  private byToken = new Map<string, string[]>();
  private en = new Map<string, string>();
  private vi = new Map<string, string>();
  private links = new Map<string, string[]>();
  constructor(sentencesTsv: string, linksTsv: string, private license = "CC BY 2.0 FR", private attribution = "Tatoeba contributors (tatoeba.org)") {
    for (const line of sentencesTsv.split(/\r?\n/)) {
      const [id, lang, text] = line.split("\t");
      if (!id || !text) continue;
      if (lang === "eng") {
        this.en.set(id, text);
        for (const t of new Set(tokenize(text).map((x) => x.text.toLowerCase()))) {
          const arr = this.byToken.get(t) ?? [];
          arr.push(id);
          this.byToken.set(t, arr);
        }
      } else if (lang === "vie") this.vi.set(id, text);
    }
    for (const line of linksTsv.split(/\r?\n/)) {
      const [a, b] = line.split("\t");
      if (!a || !b) continue;
      this.links.set(a, [...(this.links.get(a) ?? []), b]);
    }
  }
  find(word: string): SentenceCandidate[] {
    const head = word.toLowerCase().split(/\s+/)[0]!;
    const out: SentenceCandidate[] = [];
    // ứng viên: mọi câu có chữ đầu hoặc biến cách thường gặp (lọc kỹ ở selectExamples)
    const ids = new Set<string>();
    for (const [tok, list] of this.byToken) if (tok === head || (tok.startsWith(head.slice(0, Math.max(2, head.length - 2))) && tok.length <= head.length + 4)) for (const id of list) ids.add(id);
    for (const id of ids) {
      const vi = (this.links.get(id) ?? []).map((l) => this.vi.get(l)).find(Boolean);
      if (vi) out.push({ id, en: this.en.get(id)!, vi, source: { type: "TATOEBA", id, license: this.license, attribution: this.attribution } });
    }
    return out;
  }
}

/** Nguồn câu ví dụ từ CSV tự biên soạn: word,en,vi,license,attribution (ưu tiên hơn nguồn tự động nếu muốn). */
export class CsvSentenceSource implements SentenceSource {
  name = "csv-sentences";
  private rows: { word: string; en: string; vi: string; license: string; attribution: string }[];
  constructor(rows: { word: string; en: string; vi: string; license: string; attribution: string }[]) { this.rows = rows; }
  find(word: string): SentenceCandidate[] {
    return this.rows.filter((r) => r.word.toLowerCase() === word.toLowerCase()).map((r, i) => ({ id: `${word}#${i}`, en: r.en, vi: r.vi, source: { type: "CSV", id: `${word}#${i}`, license: r.license, attribution: r.attribution } }));
  }
}

export interface SelectOptions { blocklist?: readonly string[]; max?: number; /** ưu tiên câu có bản dịch dùng đúng nghĩa đang dạy */ meaning?: string }

/** US-2.3 #2: ≥ 2 câu 4–12 từ, chứa đúng từ mục tiêu hoặc biến cách, ưu tiên câu ngắn, loại từ cấm. */
export function selectExamples(cands: readonly SentenceCandidate[], word: string, pos: Parameters<typeof findTarget>[2], opt: SelectOptions = {}): SentenceCandidate[] {
  const block = new Set((opt.blocklist ?? []).map((b) => b.toLowerCase()));
  const m = opt.meaning?.normalize("NFC").toLowerCase(), uses = (c: SentenceCandidate) => !!m && c.vi.normalize("NFC").toLowerCase().includes(m);
  return cands
    .filter((c) => {
      const toks = tokenize(c.en).map((t) => t.text.toLowerCase());
      if (toks.length < 4 || toks.length > 12) return false;
      if (toks.some((t) => block.has(t))) return false;
      return findTarget(c.en, word, pos) !== null;
    })
    .sort((a, b) => Number(uses(b)) - Number(uses(a)) || a.en.length - b.en.length || a.id.localeCompare(b.id))
    .slice(0, opt.max ?? 3);
}

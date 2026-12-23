import { buildDevFixtureLessons } from "@lucy/schemas";
import { CsvSentenceSource, CsvDictionarySource, type WordRow } from "../src";

export const ZONES = ["OFFICE", "LOGISTICS", "AIRPORT"];
const fixtureLessons = buildDevFixtureLessons();

export const rows: WordRow[] = fixtureLessons.flatMap((l, li) =>
  l.words.map((w, i) => ({
    word: w.word, pos: w.pos, meaning_vi: w.meaning_vi, zone: l.zone, difficulty: l.difficulty,
    visual_hint: w.image.kind === "EMOJI" ? w.image.emoji : "",
    family: { noun: null, verb: null, adj: null, adv: null },
    reply_group: w.pos === "noun" ? (["object", "event", "person", "place"] as const)[(i + li) % 4]! : w.pos === "verb" ? "action" : w.pos === "adj" ? "quality" : null,
    line: i + 2,
  })),
);

export const sentenceSource = new CsvSentenceSource(
  fixtureLessons.flatMap((l) => l.words.flatMap((w) => w.examples.map((e) => ({ word: w.word, en: e.en, vi: e.vi, license: "CC BY 2.0 FR", attribution: "Tatoeba contributors" })))),
);
export const dictSource = new CsvDictionarySource(rows.map((r) => ({ word: r.word, phonetic: `/${r.word}/`, audio_url: "", license: "CC BY-SA 3.0", attribution: "Wiktionary contributors" })));
export const wordlistSource = { type: "WORDLIST", license: "own work", attribution: "Product owner" };

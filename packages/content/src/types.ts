import type { Word } from "@lucy/schemas";

export type SourceMeta = { type: string; id?: string | null; license: string; attribution: string };

/** Một dòng CSV từ gốc (US-2.2) */
export interface WordRow {
  word: string;
  pos: Word["pos"];
  meaning_vi: string;
  zone: string;
  difficulty: number;
  visual_hint: string;
  family: { noun: string | null; verb: string | null; adj: string | null; adv: string | null };
  /** nhóm ngữ nghĩa để chọn mẫu câu Reply (object/event/person/place/action/quality) — tùy chọn, do người biên soạn gán */
  reply_group: string | null;
  line: number;
}

export interface Issue {
  level: "ERROR" | "WARN";
  rule: string;
  message: string;
  lesson_id?: string;
  word_id?: string;
}

export interface DictEntry {
  phonetic: string | null;
  audio_url: string | null;
  definition_en: string | null;
  source: SourceMeta;
  audio_source: SourceMeta | null;
}

export interface SentenceCandidate {
  id: string;
  en: string;
  vi: string;
  source: SourceMeta;
}

export interface DictionarySource {
  name: string;
  lookup(word: string, pos: string): Promise<DictEntry | null>;
}
export interface SentenceSource {
  name: string;
  find(word: string, pos: string): Promise<SentenceCandidate[]> | SentenceCandidate[];
}

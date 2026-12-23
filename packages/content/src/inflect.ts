import type { Word } from "@lucy/schemas";

/** Bảng động từ bất quy tắc thường gặp: [quá khứ, phân từ II]. Luật xác định, không AI. */
const IRREGULAR: Record<string, [string, string]> = {
  be: ["was", "been"], begin: ["began", "begun"], bring: ["brought", "brought"], build: ["built", "built"], buy: ["bought", "bought"],
  choose: ["chose", "chosen"], come: ["came", "come"], cost: ["cost", "cost"], cut: ["cut", "cut"], do: ["did", "done"], draw: ["drew", "drawn"],
  drive: ["drove", "driven"], eat: ["ate", "eaten"], fall: ["fell", "fallen"], feel: ["felt", "felt"], find: ["found", "found"], get: ["got", "gotten"],
  give: ["gave", "given"], go: ["went", "gone"], grow: ["grew", "grown"], have: ["had", "had"], hear: ["heard", "heard"], hold: ["held", "held"],
  keep: ["kept", "kept"], know: ["knew", "known"], leave: ["left", "left"], lend: ["lent", "lent"], lose: ["lost", "lost"], make: ["made", "made"],
  meet: ["met", "met"], pay: ["paid", "paid"], put: ["put", "put"], read: ["read", "read"], run: ["ran", "run"], say: ["said", "said"], see: ["saw", "seen"],
  sell: ["sold", "sold"], send: ["sent", "sent"], set: ["set", "set"], show: ["showed", "shown"], sit: ["sat", "sat"], speak: ["spoke", "spoken"],
  spend: ["spent", "spent"], take: ["took", "taken"], teach: ["taught", "taught"], tell: ["told", "told"], think: ["thought", "thought"],
  understand: ["understood", "understood"], win: ["won", "won"], write: ["wrote", "written"],
};
const IRREGULAR_PLURAL: Record<string, string> = { man: "men", woman: "women", child: "children", person: "people", foot: "feet", tooth: "teeth", staff: "staff" };

const isVowel = (c: string | undefined) => !!c && "aeiou".includes(c);
const endsCVC = (w: string) => w.length >= 3 && !isVowel(w[w.length - 1]) && !"wxy".includes(w[w.length - 1]!) && isVowel(w[w.length - 2]) && !isVowel(w[w.length - 3]);
/** Gấp đôi phụ âm cuối cho từ một âm tiết kiểu CVC (ship→shipped); từ dài hơn không đoán. */
const FINAL_STRESS = new Set(["submit", "admit", "commit", "permit", "omit", "refer", "prefer", "transfer", "occur", "control", "forget", "regret", "equip", "upset", "begin", "confer", "defer"]);
const doubles = (w: string) => endsCVC(w) && (countSyllables(w) === 1 || FINAL_STRESS.has(w));
export function countSyllables(w: string): number {
  const m = w.toLowerCase().replace(/e$/, "").match(/[aeiouy]+/g);
  return Math.max(1, m?.length ?? 1);
}

export function thirdPerson(v: string): string {
  if (/(s|x|z|ch|sh|o)$/.test(v)) return v + "es";
  if (/[^aeiou]y$/.test(v)) return v.slice(0, -1) + "ies";
  return v + "s";
}
export function pastTense(v: string): string {
  if (IRREGULAR[v]) return IRREGULAR[v]![0];
  if (v.endsWith("e")) return v + "d";
  if (/[^aeiou]y$/.test(v)) return v.slice(0, -1) + "ied";
  return doubles(v) ? v + v[v.length - 1] + "ed" : v + "ed";
}
export function pastParticiple(v: string): string {
  return IRREGULAR[v] ? IRREGULAR[v]![1] : pastTense(v);
}
export function gerund(v: string): string {
  if (v.endsWith("ie")) return v.slice(0, -2) + "ying";
  if (v.endsWith("e") && !v.endsWith("ee")) return v.slice(0, -1) + "ing";
  return doubles(v) ? v + v[v.length - 1] + "ing" : v + "ing";
}
export function plural(n: string): string {
  if (IRREGULAR_PLURAL[n]) return IRREGULAR_PLURAL[n]!;
  if (/(s|x|z|ch|sh)$/.test(n)) return n + "es";
  if (/[^aeiou]y$/.test(n)) return n.slice(0, -1) + "ies";
  if (/[^aeiou]o$/.test(n) && ["potato", "tomato", "hero"].includes(n)) return n + "es";
  return n + "s";
}

export type FormKind = "base" | "s" | "ed" | "en" | "ing" | "other";

/** Mọi dạng chữ có thể xuất hiện của từ (không phân biệt hoa thường). */
export function forms(word: string, pos: Word["pos"]): Map<string, FormKind> {
  const w = word.toLowerCase();
  const out = new Map<string, FormKind>([[w, "base"]]);
  const add = (f: string, k: FormKind) => { if (!out.has(f)) out.set(f, k); };
  if (pos === "verb") {
    add(thirdPerson(w), "s"); add(pastTense(w), "ed"); add(pastParticiple(w), "en"); add(gerund(w), "ing");
  } else if (pos === "noun") {
    add(plural(w), "s");
  }
  return out;
}

export function tokenize(sentence: string): { text: string; start: number; end: number }[] {
  const out: { text: string; start: number; end: number }[] = [];
  const re = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sentence))) out.push({ text: m[0], start: m.index, end: m.index + m[0].length });
  return out;
}

export interface Match { start: number; end: number; surface: string; kind: FormKind }

/**
 * Tìm đúng MỘT lần xuất hiện của từ mục tiêu (hoặc biến cách) trong câu. Nhiều lần → null (đáp án không duy nhất).
 * Cụm từ (nhiều chữ): biến cách áp lên chữ đầu.
 */
export function findTarget(sentence: string, word: string, pos: Word["pos"]): Match | null {
  const parts = word.toLowerCase().split(/\s+/);
  const toks = tokenize(sentence);
  const head = parts[0]!;
  const f = forms(head, pos === "phrase" ? "verb" : pos);
  const found: Match[] = [];
  for (let i = 0; i < toks.length; i++) {
    const kind = f.get(toks[i]!.text.toLowerCase());
    if (!kind) continue;
    let ok = true;
    for (let j = 1; j < parts.length; j++) if (toks[i + j]?.text.toLowerCase() !== parts[j]) { ok = false; break; }
    if (!ok) continue;
    const last = toks[i + parts.length - 1]!;
    found.push({ start: toks[i]!.start, end: last.end, surface: sentence.slice(toks[i]!.start, last.end), kind });
  }
  return found.length === 1 ? found[0]! : null;
}

/** Áp dạng `kind` cho từ khác (để nhiễu cùng dạng với đáp án, không lộ đáp án qua hình thức). */
export function applyForm(word: string, pos: Word["pos"], kind: FormKind): string {
  const w = word.toLowerCase();
  if (pos === "phrase") {
    const [h, ...rest] = w.split(/\s+/);
    return [applyForm(h!, "verb", kind), ...rest].join(" ");
  }
  if (pos === "verb") return kind === "s" ? thirdPerson(w) : kind === "ed" ? pastTense(w) : kind === "en" ? pastParticiple(w) : kind === "ing" ? gerund(w) : w;
  if (pos === "noun") return kind === "s" ? plural(w) : w;
  return w;
}

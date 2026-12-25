import type { ExamItem } from "@lucy/schemas";
import { blanksOf, type Lexicon, type Verbs } from "./cloze";
import { tokenize } from "../inflect";
import { Corpus, DIVISIVE, HEAVY, placeOptions, sentencesOf, shuffleBy, words } from "./text";

/** Một trang hướng dẫn GOV.UK (nội dung HTML đơn giản). `group` = nhóm chủ đề lớn của trang. */
export interface GovPage { path: string; title: string; group: string; parts: { title: string; html: string }[] }
/** Một đoạn văn dùng cho Part 6. */
export interface Notice { key: string; group: string; title: string; text: string; vi?: string; source: ExamItem["source"] }

const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", pound: "£", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", hellip: "…" };
const plain = (h: string) => h.replace(/<[^>]+>/g, "").replace(/&(#?\w+);/g, (m, e: string) => ENTITY[e] ?? (/^#\d+$/.test(e) ? String.fromCodePoint(Number(e.slice(1))) : m)).replace(/\s+/g, " ").trim();
/** Câu dẫn sang trang khác, vô nghĩa khi tách khỏi website. */
const POINTER = /^(find out|read\b|check (the|if|how|what|your|with|which)|see\b|contact\b|use (the|our|this)|visit\b|get (help|advice|more)|there(’|')s (a |an |different|more|separate)|this (page|guide|information|service)|you can (also )?(read|find|download|check|use|contact|apply|order|sign|view)|apply\b|download\b|fill in|call\b|tell (hmrc|dvla)|for more)/i;
/** Từ viết tắt, tên cơ quan, vùng của Anh: người học không cần biết. */
const LOCAL = /\b(?!(?:UK|VAT|CV|ID|PIN|PDF)\b)[A-Z]{2,}\w*\b|\b(Welsh|Cymraeg|Northern Ireland|Scotland|Scottish|Wales|England|Great Britain|GOV\.UK|Revenue|Jobcentre|Acas|Citizens Advice|tribunal|click|link|website|below|above|listed|the following|following steps|Brexit|Crown|MOT|council)\b/;

const LEANS = /\b(these|those|this|the same|also|however|otherwise|instead|either|both|such)\b|^(it|they|he|she|if so|if not|but|and|or|so|then)\b/i;

/** Các đoạn <p> liền nhau, không bị danh sách, bảng hay khung lưu ý chen giữa: đọc liền mạch như một thông báo. 55–130 từ. */
export function noticesOf(page: GovPage): Notice[] {
  const out: Notice[] = [], BREAK = "\u0000";
  page.parts.forEach((part, pi) => {
    let h = part.html;
    for (let prev = ""; prev !== h;) { prev = h; h = h.replace(/<(div|ul|ol|table|address|details|dl|aside|figure|blockquote)\b[^>]*>(?:(?!<\1\b)[\s\S])*?<\/\1>/g, BREAK); }
    const sections = h.split(/<h[2-4]\b[^>]*>([\s\S]*?)<\/h[2-4]>/); // [mở đầu, tiêu đề 1, nội dung 1, …]
    for (let i = 0; i < sections.length; i += 2) for (const run of sections[i]!.split(BREAK)) {
      const kept: string[] = [];
      for (const [, p] of run.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)) {
        const t = plain(p!);
        if (!t.endsWith(":")) kept.push(...sentencesOf(t).filter((s) => !POINTER.test(s)));
      }
      // gom câu cho tới khi đủ dài
      let buf: string[] = [];
      const flush = () => {
        const text = buf.join(" "), n = words(text);
        if (buf.length >= 4 && n >= 55 && n <= 130 && buf.every((s) => /[.!?]$/.test(s)) && !LOCAL.test(text) && !HEAVY.test(text) && !DIVISIVE.test(text)) {
          const head = i ? plain(sections[i - 1]!) : part.title;
          out.push({ key: `${page.path.replace(/^\/|\/$/g, "").replace(/[^\w]+/g, "-")}-${pi + 1}-${out.length + 1}`, group: page.group, title: [page.title, head].filter((x, k, l) => x && l.indexOf(x) === k).join(": "), text, source: { type: "GOVUK", id: page.path, license: "OGL v3.0", attribution: `GOV.UK — Contains public sector information licensed under the Open Government Licence v3.0; bài gốc: https://www.gov.uk${page.path} (đã rút gọn)` } });
        }
        buf = [];
      };
      // câu mở đầu nhắc lại thứ đã bị cắt ("these", "the same"…) thì bỏ tới câu tự đứng được
      while (kept[0] && LEANS.test(kept[0])) kept.shift();
      for (const s of kept) { if (words([...buf, s].join(" ")) > 130) flush(); buf.push(s); if (words(buf.join(" ")) >= 95) flush(); }
      flush();
    }
  });
  return out;
}

const COMMON = new Set("have will must need them they your yours their theirs with from this that these those when what which where about after before until during while also only some more most than then into onto over under other others another every each many much make makes made take takes taken give gives given usually normally always never sometimes should would could might been being does done were there here such very even still just like want wants people person someone anyone time times year years month months week weeks days least long first last".split(" "));
/** Từ mang nội dung (đưa về gốc đơn giản): hai câu không chung từ nào thì khác chuyện. */
export const topicWords = (s: string) => new Set(tokenize(s).map((t) => t.text.toLowerCase()).filter((w) => w.length >= 4 && !COMMON.has(w)).map((w) => w.replace(/(ies|ing|ed|es|s)$/, "").slice(0, 7)));
const meets = (a: ReadonlySet<string>, b: ReadonlySet<string>) => { for (const x of a) if (b.has(x)) return true; return false; };
/** Từ nối câu này với phần còn lại của đoạn: chọn từ hiếm nhất vì nó nói đúng chủ đề nhất. */
const linkOf = (s: string, rest: string, c: Corpus) => { const r = topicWords(rest); return tokenize(s).map((t) => t.text).filter((t) => meets(topicWords(t), r)).sort((a, b) => c.n(a.toLowerCase()) - c.n(b.toLowerCase()))[0] ?? ""; };
/** Câu đứng một mình vẫn hiểu được, vừa tầm làm lựa chọn. */
const standsAlone = (s: string) => { const n = words(s); return n >= 7 && n <= 24 && /^[A-Z][^“”"()]*\.$/.test(s) && !/^(this|these|those|it|they|he|she|however|but|and|so|also|then|for example|in this case|otherwise|instead|if so|such|both|her|his|its|their)\b/i.test(s); };

/**
 * Part 6: đoạn văn có 4 chỗ trống = 3 chỗ điền từ (luật ngữ pháp ở cloze.ts) + 1 chỗ chọn cả câu.
 * Chỗ chọn câu: đáp án là câu có sẵn trong bài; ba câu kia lấy từ bài thuộc nhóm chủ đề khác và không chung từ nội dung nào với bài này.
 */
export function buildPart6(notices: readonly Notice[], lex: Lexicon, verbs: Verbs, corpus: Corpus, limit: number): ExamItem[] {
  const out: ExamItem[] = [], perPage = new Map<string, number>(), spare = notices.flatMap((n) => sentencesOf(n.text).filter(standsAlone).map((s) => ({ s, type: n.source.type, group: n.group, title: n.title, w: topicWords(s), mark: topicWords(n.title || sentencesOf(n.text).filter((x) => x !== s).join(" ")) })))
    // câu nhiễu phải mang từ khóa của bài nó, nếu không ("You will get a reply in 3 weeks") thì đặt vào đâu cũng hợp
    .filter((x) => x.w.size >= 3 && meets(x.w, x.mark));
  const usedSpare = new Set<string>(), asked = new Map<string, number>();
  for (const n of shuffleBy(notices, "p6", (x) => x.key)) {
    if (out.length >= limit) break;
    const S = sentencesOf(n.text), page = n.source.id ?? n.key;
    if ((perPage.get(page) ?? 0) >= 2) continue; // mỗi trang gốc tối đa hai đoạn
    const id = `P6-${n.key}`, all = topicWords(`${n.title} ${n.text}`);
    // câu bị rút: không phải câu đầu, đứng một mình được và có nhắc lại chuyện đang nói
    const pulled = shuffleBy(S.map((s, i) => ({ s, i })).slice(1).filter(({ s, i }) => standsAlone(s) && meets(topicWords(s), topicWords([n.title, ...S.filter((_, k) => k !== i)].join(" ")))), id, (x) => x.s)[0];
    const wrong: { t: string; why: string }[] = [], groups = new Set<string>();
    if (pulled) for (const x of shuffleBy(spare, id, (y) => y.s)) {
      if (wrong.length === 3) break;
      if (x.type !== n.source.type || x.group === n.group || groups.has(x.title || x.group) || usedSpare.has(x.s) || wrong.some((w) => w.t === x.s) || Math.abs(words(x.s) - words(pulled.s)) > 7 || meets(x.w, all)) continue;
      groups.add(x.title || x.group); wrong.push({ t: x.s, why: x.title ? `Câu này thuộc bài “${x.title}”, không dính tới đoạn đang đọc.` : "Câu này nói chuyện khác, không dính tới đoạn đang đọc." });
    }
    const whole = pulled && wrong.length === 3 ? pulled : null, rules = new Map<string, number>(), spots: { i: number; b: ReturnType<typeof blanksOf>[number] | null }[] = whole ? [{ i: whole.i, b: null }] : [];
    // mỗi câu một chỗ trống; ưu tiên luật chưa hỏi trong đoạn này, rồi tới luật ít gặp trong cả kho; không hỏi hai lần cùng một đáp án
    const can = S.flatMap((s, i) => (i === whole?.i || !/[.!?]["”)]?$/.test(s) ? [] : blanksOf(s, lex, verbs, corpus).map((b) => ({ i, b }))));
    while (spots.length < 4) {
      const next = shuffleBy(can.filter(({ i, b }) => (rules.get(b.rule) ?? 0) < 2 && !spots.some((x) => x.i === i || x.b?.answer.toLowerCase() === b.answer.toLowerCase())), n.key, (x) => `${x.i}${x.b.rule}${x.b.start}`)
        .sort((a, b) => (rules.get(a.b.rule) ?? 0) - (rules.get(b.b.rule) ?? 0) || (asked.get(a.b.rule) ?? 0) - (asked.get(b.b.rule) ?? 0))[0];
      if (!next) break;
      spots.push(next); rules.set(next.b.rule, (rules.get(next.b.rule) ?? 0) + 1);
    }
    if (spots.length < (whole ? 4 : 3)) continue;
    spots.sort((a, b) => a.i - b.i);
    const text = S.map((s, i) => { const k = spots.findIndex((x) => x.i === i), b = spots[k]?.b; return k < 0 ? s : b ? `${s.slice(0, b.start)}[${k + 1}]${s.slice(b.end)}` : `[${k + 1}]`; }).join(" ");
    for (const w of whole ? wrong : []) usedSpare.add(w.t);
    for (const [r, k] of rules) asked.set(r, (asked.get(r) ?? 0) + k);
    perPage.set(page, (perPage.get(page) ?? 0) + 1);
    out.push({
      id, part: 6, passage: n.title ? `${n.title}\n\n${text}` : text, ...(n.vi ? { vi: n.vi } : {}), source: n.source,
      questions: spots.map(({ b, i }, k) => {
        if (!b) return { q: `Which sentence best fits blank [${k + 1}]?`, q_vi: `Câu nào hợp nhất với chỗ trống [${k + 1}]?`, ...placeOptions(`${id}-${k}`, S[i]!, wrong), note: `Câu này nối với đoạn qua từ “${linkOf(S[i]!, [n.title, ...S.filter((_, x) => x !== i)].join(" "), corpus)}”; ba câu còn lại không có từ khóa nào chung với đoạn.`, evidence: S[i]! };
        const { why: _w, ...o } = placeOptions(`${id}-${k}`, b.answer, b.wrong.map((t) => ({ t })));
        return { q: null, ...o, note: b.note, evidence: S[i]! };
      }),
    });
  }
  return out;
}

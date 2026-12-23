import type { Word } from "@lucy/schemas";

/** Thư viện mẫu câu hỏi Part 2 viết tay (US-2.11 #3). `groups` = nhóm ngữ nghĩa của từ do biên soạn gán trong CSV. */
export type ReplyKind = "TIME" | "PLACE" | "PERSON" | "REASON" | "YESNO" | "STATUS" | "QUANTITY" | "OPINION" | "METHOD" | "CHOICE";
export interface ReplyTemplate { id: string; kind: ReplyKind; groups: string[]; question: string }

export const REPLY_TEMPLATES: ReplyTemplate[] = [
  // object (đồ vật/tài liệu)
  { id: "o1", kind: "TIME", groups: ["object"], question: "When will the {w} be ready?" },
  { id: "o2", kind: "PLACE", groups: ["object"], question: "Where did you put the {w}?" },
  { id: "o3", kind: "PERSON", groups: ["object"], question: "Who is in charge of the {w}?" },
  { id: "o4", kind: "STATUS", groups: ["object"], question: "Have you checked the {w} yet?" },
  { id: "o5", kind: "REASON", groups: ["object"], question: "Why was the {w} changed?" },
  { id: "o6", kind: "YESNO", groups: ["object"], question: "Is the {w} still available?" },
  { id: "o7", kind: "QUANTITY", groups: ["object"], question: "How many {w}s do we need?" },
  // event (sự kiện/quy trình)
  { id: "e1", kind: "TIME", groups: ["event"], question: "When is the {w} scheduled?" },
  { id: "e2", kind: "PLACE", groups: ["event"], question: "Where will the {w} take place?" },
  { id: "e3", kind: "PERSON", groups: ["event"], question: "Who is organizing the {w}?" },
  { id: "e4", kind: "REASON", groups: ["event"], question: "Why was the {w} postponed?" },
  { id: "e5", kind: "YESNO", groups: ["event"], question: "Did you hear about the {w}?" },
  { id: "e6", kind: "OPINION", groups: ["event"], question: "What do you think about the {w}?" },
  // person
  { id: "p1", kind: "TIME", groups: ["person"], question: "When is the {w} arriving?" },
  { id: "p2", kind: "PLACE", groups: ["person"], question: "Where is the {w} sitting?" },
  { id: "p3", kind: "PERSON", groups: ["person"], question: "Who introduced you to the {w}?" },
  { id: "p4", kind: "YESNO", groups: ["person"], question: "Have you met the new {w}?" },
  { id: "p5", kind: "OPINION", groups: ["person"], question: "How do you like working with the {w}?" },
  { id: "p6", kind: "REASON", groups: ["person"], question: "Why did the {w} leave early?" },
  // place
  { id: "l1", kind: "PLACE", groups: ["place"], question: "How do I get to the {w}?" },
  { id: "l2", kind: "TIME", groups: ["place"], question: "What time does the {w} open?" },
  { id: "l3", kind: "PERSON", groups: ["place"], question: "Who works at the {w}?" },
  { id: "l4", kind: "YESNO", groups: ["place"], question: "Is the {w} far from here?" },
  { id: "l5", kind: "REASON", groups: ["place"], question: "Why is the {w} closed today?" },
  // action (động từ nguyên mẫu)
  { id: "a1", kind: "YESNO", groups: ["action"], question: "Could you {w} it today?" },
  { id: "a2", kind: "TIME", groups: ["action"], question: "When should we {w} it?" },
  { id: "a3", kind: "PERSON", groups: ["action"], question: "Who will {w} the request?" },
  { id: "a4", kind: "METHOD", groups: ["action"], question: "How should I {w} it?" },
  { id: "a5", kind: "REASON", groups: ["action"], question: "Why do we need to {w} it?" },
  { id: "a6", kind: "YESNO", groups: ["action"], question: "Would you like me to {w} it for you?" },
  // quality (tính từ)
  { id: "q1", kind: "OPINION", groups: ["quality"], question: "Do you think the plan is {w}?" },
  { id: "q2", kind: "YESNO", groups: ["quality"], question: "Is the new schedule {w}?" },
  { id: "q3", kind: "REASON", groups: ["quality"], question: "Why is the situation so {w}?" },
  { id: "q4", kind: "STATUS", groups: ["quality"], question: "How {w} is the offer?" },
  // chung
  { id: "g1", kind: "CHOICE", groups: ["object", "event", "place"], question: "Would you prefer the {w} or the other one?" },
  { id: "g2", kind: "METHOD", groups: ["object", "event"], question: "How can I find out more about the {w}?" },
  { id: "g3", kind: "STATUS", groups: ["event", "person"], question: "What is the latest on the {w}?" },
  { id: "g4", kind: "QUANTITY", groups: ["event", "place"], question: "How long will the {w} take?" },
  { id: "g5", kind: "OPINION", groups: ["object", "place"], question: "Do you like the {w}?" },
  { id: "g6", kind: "CHOICE", groups: ["person", "action"], question: "Should we ask the manager or handle the {w} ourselves?" },
];

/** Kho câu đáp theo kiểu; nhiễu lấy từ kiểu KHÁC (nên không đáp được câu hỏi). */
export const REPLY_ANSWERS: Record<ReplyKind, string[]> = {
  TIME: ["By tomorrow afternoon.", "Sometime next week.", "At three o'clock sharp."],
  PLACE: ["On the second floor.", "In the storage room.", "Next to the main entrance."],
  PERSON: ["Our new manager.", "The sales team.", "Ms. Park from accounting."],
  REASON: ["Because the schedule changed.", "There was a mistake in the order.", "We ran out of time."],
  YESNO: ["Yes, it should be fine.", "No, not yet.", "I think so, but let me check."],
  STATUS: ["It is still in progress.", "I have already finished it.", "Not yet, I will do it soon."],
  QUANTITY: ["About twenty, I guess.", "Just two or three.", "Around two hours."],
  OPINION: ["I think it is quite good.", "It looks fine to me.", "I am not sure about it."],
  METHOD: ["Just send an e-mail to the office.", "You can use the online form.", "Ask the front desk."],
  CHOICE: ["The first one, please.", "I would rather take the second.", "Either one is fine."],
};

export interface ReplyDrill { question: string; correct: string; distractors: string[]; template_id: string }

/** Chọn mẫu xác định theo hash của từ; từ không có `reply_group` hợp lệ → không có reply (null). */
export function buildReply(word: string, pos: Word["pos"], group: string | null, hash: number): ReplyDrill | null {
  if (!group) return null;
  const templates = REPLY_TEMPLATES.filter((t) => t.groups.includes(group));
  if (templates.length === 0) return null;
  // nhóm 'action' cần động từ nguyên mẫu, 'quality' cần tính từ, còn lại danh từ/cụm
  if (group === "action" && pos !== "verb") return null;
  if (group === "quality" && pos !== "adj") return null;
  if (!["action", "quality"].includes(group) && pos !== "noun" && pos !== "phrase") return null;
  const t = templates[hash % templates.length]!;
  const answers = REPLY_ANSWERS[t.kind];
  const correct = answers[hash % answers.length]!;
  const others = (Object.keys(REPLY_ANSWERS) as ReplyKind[]).filter((k) => k !== t.kind);
  const distractors = [0, 1, 2].map((i) => {
    const k = others[(hash + i * 3) % others.length]!;
    return REPLY_ANSWERS[k][(hash + i) % REPLY_ANSWERS[k].length]!;
  });
  const uniq = [...new Set(distractors)].filter((d) => d !== correct);
  return { question: t.question.replace("{w}", word), correct, distractors: uniq, template_id: t.id };
}

export const hashString = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
};

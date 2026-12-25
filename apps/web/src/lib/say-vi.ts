import { COMMANDS, HOME_THINGS, keyOf, MADE, MEALS, nameOf, RAW, READY, timeWords, type Command } from "@lucy/game-engine";
import { t } from "@/i18n";

/** Nghĩa tiếng Việt của câu lệnh và của mọi câu Lucy đáp. Câu nào Lucy nói được cũng phải có nghĩa ở đây (test/say-vi.test.ts). */
const cap = (s: string) => s.charAt(0).toLocaleUpperCase("vi") + s.slice(1);
const OWN = new Set(["LOOK:window", "LOOK:mirror", "MAKE:cake", "MAKE:soup"]);
export const nounVi = (x: string): string => t(`life.noun.${x}`);
/** Viết như một việc: "mở tủ lạnh". */
export function commandVi(c: Pick<Command, "id" | "x">): string {
  const k = keyOf(c), id = OWN.has(k) ? k.replace(":", "_") : c.id;
  return t(`life.cmd.${id}`, c.x ? { x: nounVi(c.x) } : {});
}

const FIXED: Record<string, string> = {
  "Zzz…": "zzz", "I can't sleep.": "cant_sleep", "The TV is on.": "tv_on", "The radio is on.": "radio_on", "The TV is off.": "tv_off", "The radio is off.": "radio_off", "I'm awake.": "awake", "I'm standing up.": "standing", "The fridge is closed.": "fridge_closed", "The door is closed.": "door_closed",
  "My hands are full.": "hands_full", "I have nothing.": "nothing", "The table is full.": "table_full", "It's very quiet now.": "quiet", "It's very loud now.": "loud", "It's dark.": "dark", "I can't read.": "cant_read", "I can't see.": "cant_see",
  "Good morning!": "morning", "Good evening!": "evening", "Hello!": "hello", "Good night!": "night", "You're welcome!": "welcome", "Thank you!": "thank", "I'm so happy!": "so_happy", "I love you, too!": "love", "OK, I'll stop.": "stop", "My name is Lucy.": "name", "My name is Luca.": "name",
  "I'm happy!": "happy", "I'm fine.": "fine", "I'm hungry.": "hungry", "I'm thirsty.": "thirsty", "I'm sleepy.": "sleepy", "I'm tired.": "tired", "I'm dirty.": "dirty", "I'm sad.": "sad", "I'm bored.": "bored", "I'm full.": "full",
  "It's in my hand.": "in_hand", "It's on the table.": "it_table", "It's in the fridge.": "in_fridge", "It's here.": "here", "It's sunny.": "sunny", "It's a clear night.": "clear_night", "It's cloudy.": "cloudy", "It's raining.": "raining", "It's windy.": "windy", "I'm waiting for you.": "waiting", "I'm coming.": "coming",
  "Please speak English.": "english", "OK, I won't.": "wont", "I can't do that.": "cannot", "Sorry?": "sorry", "I don't understand.": "not_get",
};
/** Việc đang diễn ra nói khác lời bảo làm: bảo "đi ngủ", "ngồi lên ghế" nhưng Lucy đáp "đang ngủ", "đang ngồi trên ghế". */
const NOW = new Set(["SLEEP", "SIT", "LIE", "REST"]);
const doingVi = (c: Pick<Command, "id" | "x">) => (NOW.has(c.id) ? t(`life.now.${c.id}`, c.x ? { x: nounVi(c.x) } : {}) : commandVi(c));
const PATTERNS: [RegExp, string][] = [
  [/^The (.+) is already on\.$/, "already_on"], [/^The (.+) is already off\.$/, "already_off"], [/^The (.+) is already open\.$/, "already_open"], [/^The (.+) is already closed\.$/, "already_closed"],
  [/^There is no (.+) on the table\.$/, "no_meal"], [/^There is no (.+)\.$/, "none"], [/^I don't have (?:an? |any )?(.+)\.$/, "not_have"], [/^I have the (.+)\.$/, "have_it"], [/^I have (?:an? )?(.+)\.$/, "have"],
  [/^The (.+) is on the table\.$/, "on_table"], [/^The (.+) is raw\.$/, "raw"], [/^(?:The )?(.+) is ready\.$/, "ready"],
];
const thing = new Map([...HOME_THINGS, ...READY, ...RAW, ...MADE, ...Object.keys(MEALS)].map((x) => [nameOf(x).toLowerCase(), x]));
let made: Map<string, string> | null = null;
/** Câu "I'm opening the fridge." và câu báo giờ: dựng sẵn một lần. */
function ready(): Map<string, string> {
  if (made) return made;
  const m = new Map<string, string>();
  for (const c of COMMANDS) { const [one, more] = partsOf(c.ing); if (one && !more && !FIXED[one]) m.set(one, t("life.say.doing", { act: doingVi(c) })); }
  for (let i = 0; i < 144; i++) { const h = Math.floor(i / 6), min = (i % 6) * 10, k = min ? "time" : "oclock", en = timeWords(i / 6 + 0.01); if (!m.has(en)) m.set(en, t(`life.say.${k}`, { h: h % 12 || 12, m: min })); }
  return (made = m);
}
const partsOf = (line: string): string[] => (line.match(/[^.!?…]+[.!?…]+/g) ?? []).map((s) => s.trim());
function one(s: string): string {
  const k = FIXED[s];
  if (k) return t(`life.say.${k}`);
  const hit = ready().get(s);
  if (hit) return hit;
  for (const [re, key] of PATTERNS) { const x = thing.get(re.exec(s)?.[1]?.toLowerCase() ?? ""); if (x) return cap(t(`life.say.${key}`, { x: /^\{x\}/.test(t(`life.say.${key}`)) ? cap(nounVi(x)) : nounVi(x) })); }
  return "";
}
/** Nghĩa tiếng Việt của câu Lucy vừa nói; "" nếu có phần chưa có nghĩa. */
export function lineVi(line: string): string { const all = partsOf(line).map(one); return all.every(Boolean) ? all.join(" ") : ""; }
export const SAY_KEYS = [...new Set([...Object.values(FIXED), ...PATTERNS.map((p) => p[1]), "doing", "time", "oclock"])];

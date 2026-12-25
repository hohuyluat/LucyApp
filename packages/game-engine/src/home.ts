import type { Needs, Weather } from "./life";
import { mulberry32, shuffle } from "./prng";

/**
 * Ra lệnh cho Lucy bằng tiếng Anh, trong nhà.
 * Ngôn ngữ ra lệnh là một danh sách HỮU HẠN: mỗi việc có một câu chuẩn, vài cách nói khác và vài cách nói sai hay gặp.
 * Hiểu câu = tra bảng rồi so chỗ lệch (chính tả, từ nhỏ như on/off/to, mạo từ), không đoán: máy khách và server ra cùng kết quả.
 */

/* ---------- từ vựng của câu lệnh ---------- */

const list = (s: string) => s.split(" ");
/** Đồ đạc có chỗ đứng trong nhà. */
export const HOME_THINGS = list("bed sofa chair carpet table desk television radio lamp window refrigerator box door sink bath mirror clock picture guitar book broom cup plate plant pillow blanket kitchen");
/** Món có sẵn trong tủ lạnh, ăn uống được ngay. */
export const READY = list("apple banana orange tomato bread cake cheese milk juice water");
/** Món trong tủ lạnh còn sống, phải nấu. */
export const RAW = list("egg fish chicken meat");
/** Món nấu/pha từ đầu ở bếp. */
export const MADE = list("rice soup tea coffee");
export const DRINKS = list("milk juice water tea coffee");
const SOLID = [...READY, ...RAW, ...MADE].filter((x) => !DRINKS.includes(x)), FRIDGE = [...READY, ...RAW], FOODS = [...FRIDGE, ...MADE], TOOLS = list("book cup broom");
export const MEALS: Record<string, string[]> = { breakfast: ["bread", "egg", "milk"], lunch: ["rice", "fish", "water"], dinner: ["soup", "chicken", "juice"] };
/** Tên quen dùng trong câu, khi khác từ trong kho từ vựng. */
const SAID: Record<string, string> = { television: "TV", refrigerator: "fridge" };
export const nameOf = (x: string): string => SAID[x] ?? x;
const ALIAS: Record<string, string> = {
  tv: "television", telly: "television", fridge: "refrigerator", couch: "sofa", settee: "sofa", armchair: "chair", rug: "carpet", light: "lamp", lights: "lamp", bathtub: "bath", tub: "bath", painting: "picture", photo: "picture",
  mum: "mom", mommy: "mom", mother: "mom", mama: "mom", tomatoes: "tomato", hands: "hand", wings: "hand", wing: "hand", films: "film", movies: "movie", channels: "channel", okay: "ok", "it's": "it is", "what's": "what is", "where's": "where is", "how's": "how is", "i'm": "i am",
  ...Object.fromEntries(list("apple banana orange cake egg book cup plate window box plant flower pillow lamp chair song cartoon").map((w) => [w === "box" ? "boxes" : `${w}s`, w])),
};
const PLURAL = new Set(Object.keys(ALIAS).filter((k) => /s$/.test(k)));
const DET = new Set(list("the a an some any my your his her our their this that these those another more"));
/** Tính từ/trạng từ bỏ qua được: "eat the red apple" vẫn là ăn táo. */
const EXTRA = new Set(list("red green yellow white big small little nice fresh hot cold delicious new old favorite favourite one two three four five dining quickly slowly again together now please lucy luca dear"));
/** Từ nhỏ: hay thiếu hoặc nhầm, nên sửa được mà không đổi ý. */
const SMALL = new Set(list("on off up down in out at to of into with from for around back here over through near by inside onto"));
const UNCOUNT = new Set(list("bread cake cheese milk juice water fish chicken meat rice soup tea coffee"));
/** Động từ hay gặp mà Lucy chưa làm được: nhận ra để không sửa nhầm thành từ khác. */
const OTHER = new Set(list("fly lock kick drive buy sell swim throw catch bake fix break push pull call send build paint draw ride climb fight kill hide win lose pay wait stay leave tell ask think know like want need feel hold bring use try start finish begin cut mix pour smell touch count spell answer repeat fold iron hang feed wear dress shake turn give follow carry help work travel order bring lift kill burn"));

/* ---------- các việc ---------- */

type Forms = readonly (string | readonly [form: string, only: string])[];
interface Rule {
  id: string;
  /** câu chuẩn; {x} = đồ vật */
  say: string;
  /** Lucy đáp khi làm (thì hiện tại tiếp diễn) */
  ing: string;
  x?: readonly string[];
  by?: Record<string, { say: string; ing: string }>;
  /** cách nói khác cũng đúng (viết không mạo từ) */
  also?: Forms;
  /** cách nói sai hay gặp ở người Việt: vẫn hiểu, nhưng chỉ câu đúng */
  wrong?: Forms;
  /** từ học được trong câu (thêm vào x) */
  words: readonly string[];
  fx?: Partial<Needs>;
}
const RULES: readonly Rule[] = [
  { id: "SIT", say: "Sit on the {x}", ing: "I'm sitting on the {x}", x: list("sofa chair bed carpet"), also: ["sit down on {x}", ["sit in {x}", "chair"], ["sit down in {x}", "chair"], ["sit on floor", "carpet"]], words: ["sit down"], fx: { energy: 4 } },
  { id: "SITDOWN", say: "Sit down", ing: "I'm sitting down", also: ["sit", "have seat", "take seat"], words: ["sit down"], fx: { energy: 4 } },
  { id: "STAND", say: "Stand up", ing: "I'm standing up", also: ["stand"], words: ["stand"] },
  { id: "LIE", say: "Lie on the {x}", ing: "I'm lying on the {x}", x: list("bed sofa carpet"), also: ["lie down on {x}", ["lie on floor", "carpet"], ["lie down on floor", "carpet"]], wrong: ["lay on {x}", "lay down on {x}"], words: ["lie"], fx: { energy: 10 } },
  { id: "LIEDOWN", say: "Lie down", ing: "I'm lying down", also: ["lie"], wrong: ["lay down"], words: ["lie", "bed"], fx: { energy: 10 } },
  { id: "SLEEP", say: "Go to sleep", ing: "I'm sleeping", also: ["go to bed", "sleep", "sleep in bed", "sleep on bed", "take nap", "have nap", "fall asleep"], words: ["sleep", "bed"], fx: { energy: 70 } },
  { id: "WAKE", say: "Wake up", ing: "Good morning! I'm awake", also: ["get up", "get out of bed"], words: ["wake up"] },
  { id: "REST", say: "Take a rest", ing: "I'm resting", also: ["rest", "have rest", "relax", "take break", "have break", "rest on sofa"], words: ["rest"], fx: { energy: 20, fun: 5 } },
  { id: "GO", say: "Go to the {x}", ing: "I'm going to the {x}", x: HOME_THINGS, also: ["walk to {x}", "run to {x}", "move to {x}", "come to {x}", ["go into {x}", "kitchen"], ["go in {x}", "kitchen"]], words: ["go"] },
  { id: "COME", say: "Come here", ing: "I'm coming", also: ["come", "come to me", "come back", "come back here", "come over here"], words: ["come"] },
  { id: "WALK", say: "Walk around", ing: "I'm walking around", also: ["walk", "take walk", "go for walk", "walk around room", "walk around house"], words: ["walk"], fx: { fun: 6, energy: -2 } },
  { id: "RUN", say: "Run around", ing: "I'm running around", also: ["run", "run around room", "run around house", "go for run"], words: ["run"], fx: { fun: 10, energy: -6 } },
  { id: "JUMP", say: "Jump up and down", ing: "I'm jumping up and down", also: ["jump", "jump up"], words: ["jump"], fx: { fun: 10, energy: -5 } },
  { id: "DANCE", say: "Dance", ing: "I'm dancing", also: ["dance to music", "dance for me", "dance with me"], words: ["dance"], fx: { fun: 25, energy: -8 } },
  { id: "SING", say: "Sing a song", ing: "I'm singing a song", also: ["sing", "sing for me", "sing song for me"], words: ["sing"], fx: { fun: 20 } },
  { id: "LAUGH", say: "Laugh", ing: "I'm laughing", words: ["laugh"] },
  { id: "SMILE", say: "Smile", ing: "I'm smiling", also: ["smile for me", "be happy", "cheer up"], words: ["smile", "happy"] },
  { id: "CRY", say: "Cry", ing: "I'm crying", also: ["be sad"], words: ["cry", "sad"] },
  { id: "WAVE", say: "Wave your hand", ing: "I'm waving my hand", also: ["wave", "wave to me", "wave goodbye", "say goodbye", "say hello"], words: [] },
  { id: "HUG", say: "Hug Mom", ing: "I'm hugging Mom", also: ["give mom hug", "kiss mom"], words: ["hug"], fx: { fun: 15 } },
  { id: "TALK", say: "Talk to Mom", ing: "I'm talking to Mom", also: ["talk with mom", "speak to mom", "chat with mom", "speak with mom"], words: ["talk"] },
  { id: "LOOK", say: "Look at the {x}", ing: "I'm looking at the {x}", x: list("window mirror clock picture plant television"), by: { window: { say: "Look out of the window", ing: "I'm looking out of the window" }, mirror: { say: "Look in the mirror", ing: "I'm looking in the mirror" } }, also: ["look at {x}", ["look out {x}", "window"], ["look through {x}", "window"], ["look into {x}", "mirror"], ["look at yourself", "mirror"], ["look at yourself in {x}", "mirror"]], words: ["look"] },
  { id: "ON", say: "Turn on the {x}", ing: "I'm turning on the {x}", x: list("television radio lamp"), also: ["turn {x} on", "switch on {x}", "switch {x} on", "put on {x}", "put {x} on"], wrong: ["open {x}"], words: ["turn on"] },
  { id: "OFF", say: "Turn off the {x}", ing: "I'm turning off the {x}", x: list("television radio lamp"), also: ["turn {x} off", "switch off {x}", "switch {x} off"], wrong: ["close {x}", "shut {x}"], words: ["turn off"] },
  { id: "WATCH", say: "Watch TV", ing: "I'm watching TV", also: ["watch cartoon", "watch film", "watch movie", "watch television show", "watch show"], wrong: ["see television", "look television", "see film", "see cartoon"], words: ["watch", "television"], fx: { fun: 25 } },
  { id: "CHANNEL", say: "Change the channel", ing: "I'm changing the channel", also: ["change television channel", "switch channel", "next channel", "watch channel"], words: ["change"] },
  { id: "LOUDER", say: "Turn up the volume", ing: "I'm turning up the volume", also: ["turn volume up", "turn up television", "turn television up", "turn up radio", "turn radio up", "turn up sound"], words: [] },
  { id: "QUIETER", say: "Turn down the volume", ing: "I'm turning down the volume", also: ["turn volume down", "turn down television", "turn television down", "turn down radio", "turn radio down", "turn down sound"], words: [] },
  { id: "LISTEN", say: "Listen to the radio", ing: "I'm listening to the radio", also: ["listen to music", "listen to song"], wrong: ["hear radio", "hear music"], words: ["listen", "radio"], fx: { fun: 20 } },
  { id: "OPEN", say: "Open the {x}", ing: "I'm opening the {x}", x: list("refrigerator window door box"), wrong: ["turn on {x}"], words: ["open"] },
  { id: "CLOSE", say: "Close the {x}", ing: "I'm closing the {x}", x: list("refrigerator window door box"), also: ["shut {x}"], wrong: ["turn off {x}"], words: ["close"] },
  { id: "TAKE", say: "Take the {x}", ing: "I'm taking the {x}", x: [...FRIDGE, ...TOOLS], also: ["get {x}", "grab {x}", "pick up {x}", "pick {x} up", "take out {x}", "take {x} out", "take {x} out of refrigerator", "take {x} from refrigerator", "get {x} from refrigerator", "get {x} out of refrigerator", "take {x} from table"], words: ["take"] },
  { id: "PUT", say: "Put the {x} on the table", ing: "I'm putting the {x} on the table", x: FOODS, also: ["put {x} down", "put down {x}"], words: ["put", "table"] },
  { id: "KEEP", say: "Put the {x} in the fridge", ing: "I'm putting the {x} in the fridge", x: FRIDGE, also: ["put {x} back", "put {x} back in refrigerator", "put {x} into refrigerator"], words: ["put", "refrigerator"] },
  { id: "EAT", say: "Eat the {x}", ing: "I'm eating the {x}", x: SOLID, also: ["have {x}", "taste {x}", "eat {x} up"], wrong: [["drink {x}", "soup"]], words: ["eat"] },
  { id: "MEAL", say: "Eat {x}", ing: "I'm eating {x}", x: Object.keys(MEALS), also: ["have {x}"], words: ["eat"], fx: { food: 60, fun: 5 } },
  { id: "DRINK", say: "Drink the {x}", ing: "I'm drinking the {x}", x: DRINKS, also: ["have {x}"], wrong: ["eat {x}"], words: ["drink"] },
  { id: "COOK", say: "Cook the {x}", ing: "I'm cooking the {x}", x: [...RAW, "rice", "soup"], also: ["fry {x}", "boil {x}", "grill {x}"], words: ["cook", "pan"], fx: { energy: -3, fun: 4 } },
  { id: "MAKE", say: "Make some {x}", ing: "I'm making some {x}", x: list("tea coffee soup cake"), by: { cake: { say: "Make a cake", ing: "I'm making a cake" } }, also: ["make me {x}", ["bake {x}", "cake"]], wrong: [["cook {x}", "tea"], ["cook {x}", "coffee"], ["cook {x}", "cake"]], words: ["make"], fx: { fun: 4 } },
  { id: "PREPARE", say: "Make {x}", ing: "I'm making {x}", x: Object.keys(MEALS), also: ["cook {x}", "prepare {x}", "make me {x}"], words: ["make", "cook"], fx: { energy: -4, fun: 4 } },
  { id: "HANDS", say: "Wash your hands", ing: "I'm washing my hands", also: ["clean hand"], words: ["wash", "soap"], fx: { hygiene: 15 } },
  { id: "FACE", say: "Wash your face", ing: "I'm washing my face", also: ["clean face"], words: ["wash", "towel"], fx: { hygiene: 15 } },
  { id: "BRUSH", say: "Brush your teeth", ing: "I'm brushing my teeth", also: ["clean teeth"], wrong: ["wash teeth", "brush tooth", "wash tooth", "clean tooth"], words: ["brush", "toothbrush"], fx: { hygiene: 25 } },
  { id: "BATH", say: "Take a bath", ing: "I'm taking a bath", also: ["have bath", "take shower", "have shower", "wash yourself"], wrong: ["wash body"], words: ["bath", "wash"], fx: { hygiene: 70 } },
  { id: "WASH", say: "Wash the {x}", ing: "I'm washing the {x}", x: list("cup plate"), also: ["clean {x}", ["wash dishes", "plate"], ["do dishes", "plate"], ["wash up", "plate"]], words: ["wash", "sink"], fx: { hygiene: 8, energy: -2 } },
  { id: "CLEAN", say: "Clean the {x}", ing: "I'm cleaning the {x}", x: list("table window mirror kitchen"), also: ["wipe {x}", "clean up {x}", "wash {x}"], words: ["clean"], fx: { hygiene: 12, energy: -4 } },
  { id: "SWEEP", say: "Sweep the floor", ing: "I'm sweeping the floor", also: ["sweep", "sweep room", "sweep house", "clean floor", "clean room", "clean house", "clean up", "tidy up", "tidy up room", "tidy room"], words: ["sweep", "broom", "floor"], fx: { hygiene: 15, energy: -5 } },
  { id: "BED", say: "Make your bed", ing: "I'm making my bed", also: ["tidy bed", "tidy up bed"], words: ["make", "bed", "blanket"], fx: { hygiene: 8 } },
  { id: "WATER", say: "Water the plant", ing: "I'm watering the plant", also: ["water flower", "water tree"], words: ["water", "plant"], fx: { fun: 8 } },
  { id: "READ", say: "Read a book", ing: "I'm reading a book", also: ["read", "read something"], words: ["read", "book"], fx: { fun: 20 } },
  { id: "STUDY", say: "Study English", ing: "I'm studying English", also: ["study", "learn", "learn english", "do homework", "study at desk", "practice english"], words: ["study", "desk"], fx: { fun: 5, energy: -8 } },
  { id: "WRITE", say: "Write a letter", ing: "I'm writing a letter", also: ["write", "write something"], words: ["write"], fx: { fun: 5, energy: -3 } },
  { id: "PLAY", say: "Play the guitar", ing: "I'm playing the guitar", also: ["play music", "play song"], words: ["play", "guitar"], fx: { fun: 35, energy: -5 } },
  { id: "OUT", say: "Go outside", ing: "I'm going outside", also: ["go out", "leave house", "leave home", "go to town"], words: ["go", "door"] },
  { id: "STOP", say: "Stop", ing: "OK, I'll stop", also: ["stop it", "stop that"], words: [] },
  { id: "HELLO", say: "Hello", ing: "Hello", also: ["hi", "hey", "good morning", "good afternoon", "good evening"], words: [] },
  { id: "NIGHT", say: "Good night", ing: "Good night", words: [] },
  { id: "THANKS", say: "Thank you", ing: "You're welcome", also: ["thanks", "thank you so much", "thank you very much", "thanks lot"], words: [] },
  { id: "PRAISE", say: "Good job", ing: "Thank you! I'm so happy", also: ["well done", "very good", "good", "great", "excellent", "nice work", "good work"], words: ["happy"] },
  { id: "LOVE", say: "I love you", ing: "I love you, too", also: ["love you"], words: [] },
  { id: "HOW", say: "How are you", ing: "", also: ["how are you today", "how do you feel", "how do you feel today", "how are you feeling", "are you ok", "are you hungry", "are you tired", "are you happy", "are you sad", "are you sleepy", "what is wrong"], words: ["feel"] },
  { id: "DOING", say: "What are you doing", ing: "", words: [] },
  { id: "TIME", say: "What time is it", ing: "", also: ["what is time", "tell me time"], words: ["clock"] },
  { id: "WEATHER", say: "How is the weather", ing: "", also: ["what is weather like", "how is weather today", "is it raining", "is it sunny"], words: [] },
  { id: "WHERE", say: "Where is the {x}", ing: "", x: [...HOME_THINGS, ...FOODS], also: ["find {x}", "show me {x}"], words: [] },
  { id: "HAVE", say: "What do you have", ing: "", also: ["what are you holding", "what is in hand", "what do you have in hand"], words: [] },
  { id: "NAME", say: "What is your name", ing: "My name is Lucy", also: ["who are you"], words: [] },
];
const FOOD_FX: Record<string, Partial<Needs>> = {
  apple: { food: 12 }, banana: { food: 14 }, orange: { food: 12 }, tomato: { food: 8 }, bread: { food: 20 }, cake: { food: 22, fun: 12 }, cheese: { food: 12 }, egg: { food: 22 }, fish: { food: 35 }, chicken: { food: 40 }, meat: { food: 40 }, rice: { food: 30 }, soup: { food: 35 },
  milk: { food: 10, energy: 3 }, juice: { food: 8, fun: 3 }, water: { food: 3, energy: 4 }, tea: { food: 4, energy: 8 }, coffee: { food: 2, energy: 20 },
};
const QUESTIONS = new Set(list("HOW DOING TIME WEATHER WHERE HAVE NAME")), EXCLAIM = new Set(list("HELLO PRAISE STOP"));

export interface Command { id: string; x: string | null; /** câu chuẩn, có dấu câu */ say: string; /** câu Lucy đáp */ ing: string; /** từ học được */ words: string[]; effect: Partial<Needs> }
const RULE = new Map(RULES.map((r) => [r.id, r]));
const byKey = new Map<string, Command>();
export const keyOf = (c: { id: string; x: string | null }): string => (c.x ? `${c.id}:${c.x}` : c.id);
for (const r of RULES) for (const x of r.x ?? [null]) {
  const v = (x && r.by?.[x]) || r, put = (s: string) => (x ? s.replace("{x}", nameOf(x)) : s);
  byKey.set(keyOf({ id: r.id, x }), { id: r.id, x, say: put(v.say) + (QUESTIONS.has(r.id) ? "?" : EXCLAIM.has(r.id) ? "!" : "."), ing: v.ing && put(v.ing) + (["HELLO", "NIGHT", "LOVE", "PRAISE", "THANKS"].includes(r.id) ? "!" : "."), words: [...new Set([...r.words, ...(x ? [x] : [])])], effect: r.id === "EAT" || r.id === "DRINK" ? FOOD_FX[x!]! : r.fx ?? {} });
}
/** Mọi câu lệnh Lucy hiểu, theo thứ tự trong bảng. */
export const COMMANDS: readonly Command[] = [...byKey.values()];
export const commandOf = (id: string, x: string | null = null): Command | undefined => byKey.get(keyOf({ id, x }));
const must = (id: string, x: string | null = null): Command => byKey.get(keyOf({ id, x }))!;

/* ---------- hiểu câu ---------- */

export interface Fix { kind: "SPELL" | "SMALL" | "VERB" | "ARTICLE"; from?: string; to?: string }
export type Parsed =
  | { kind: "OK"; cmd: Command; /** chỗ phải sửa để thành câu chuẩn */ fix: Fix[] }
  | { kind: "EMPTY" | "NOT_ENGLISH" | "DONT"; near: string[] }
  /** từ lạ */
  | { kind: "UNKNOWN"; word: string; near: string[] }
  /** có động từ, thiếu đồ vật (“Eat” → ăn gì?) */
  | { kind: "NEED_OBJECT"; word: string; near: string[] }
  /** chỉ có đồ vật */
  | { kind: "NEED_VERB"; word: string; near: string[] }
  /** biết cả hai từ nhưng không làm vậy được (“Eat the sofa”), hoặc việc Lucy chưa biết làm */
  | { kind: "CANNOT"; word: string; x: string | null; near: string[] }
  | { kind: "UNSURE"; near: string[] };

const lower = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[’‘`´]/g, "'").replace(/[^a-z' ]+/g, " ").replace(/\s+/g, " ").trim();
const LEAD = /^(?:(?:can|could|would|will) you(?: please)?|i want you to|i would like you to|i'd like you to|let's|let us|you should|try to|it's time to|time to|(?:go|come) and) /;
/** Tách từ, đổi tên gọi khác về một từ, bỏ lời đệm và cụm "a cup of". */
function tokensOf(text: string): string[] {
  let s = lower(text).replace(/\b(?:please|lucy|luca)\b/g, " ").replace(/\s+/g, " ").trim();
  for (let was = ""; was !== s; ) { was = s; s = s.replace(LEAD, "").replace(/^(?:hey|hi|hello|ok|okay|so|well|now|then|just|and) (?=\S)/, "").replace(/ (?:for me please|right now|now|too|and)$/, ""); }
  s = s.replace(/\b(?:a|an|the|some|one|two|my|your) (?:piece|slice|cup|glass|bottle|bowl|carton|bit|lot)s? of /g, "some ").replace(/\b(?:piece|slice|cup|glass|bottle|bowl|carton)s? of /g, "some ");
  return s.split(" ").filter(Boolean).flatMap((w) => (ALIAS[w] ?? w).split(" "));
}
const core = (toks: readonly string[]) => toks.filter((w) => !DET.has(w) && !EXTRA.has(w));
interface Entry { toks: string[]; key: string; wrong: boolean }
const exact = new Map<string, Entry>(), entries: Entry[] = [];
for (const wrong of [false, true]) for (const r of RULES) for (const f of [...(wrong ? [] : [null]), ...((wrong ? r.wrong : r.also) ?? [])]) for (const x of r.x ?? [null]) {
  if (typeof f === "object" && f && f[1] !== x) continue;
  const key = keyOf({ id: r.id, x }), src = f === null ? must(r.id, x).say : typeof f === "string" ? f : f[0], toks = core(tokensOf(x ? src.replace("{x}", x) : src)), k = toks.join(" ");
  if (exact.has(k)) continue; // câu chuẩn và dòng đứng trước được ưu tiên
  const e = { toks, key, wrong }; exact.set(k, e); entries.push(e);
}
const VOCAB = new Set([...entries.flatMap((e) => e.toks), ...Object.keys(ALIAS), ...DET, ...EXTRA, ...SMALL, ...OTHER, "it", "and", "don't"]);
const NOUNS = new Set([...HOME_THINGS, ...FOODS, ...Object.keys(MEALS), "mom", "hand", "face", "teeth", "floor", "channel", "volume"]);
const VERBS = new Set([...entries.map((e) => e.toks[0]!), ...OTHER].filter((w) => !NOUNS.has(w) || w === "water"));

/** Chỉ sửa về từ có trong câu lệnh, không sửa về mạo từ hay số đếm. */
const TARGETS = [...new Set([...entries.flatMap((e) => e.toks), ...Object.keys(ALIAS)])].filter((w) => w.length >= 3 && !w.includes("'"));

/** Khoảng cách sửa chữ (có tính đảo hai chữ liền nhau), dừng sớm khi vượt `max`. */
export function editDistance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2: number[] = [], p1 = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(p1[j]! + 1, row[j - 1]! + 1, p1[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j]!, p2[j - 2]! + 1);
    }
    p2 = p1; p1 = row;
  }
  return p1[b.length]!;
}
/** Từ đúng gần nhất; mơ hồ (hai từ gần như nhau) thì thôi, không sửa bừa. Từ 3 chữ chỉ sửa khi đảo chữ ("sti" → "sit"). */
function spell(w: string): string | null {
  const max = w.length >= 7 ? 2 : 1;
  let best: string[] = [], d = max + 1;
  for (const v of TARGETS) {
    if (w.length < 4 && (v.length !== w.length || [...v].sort().join() !== [...w].sort().join())) continue;
    const k = editDistance(w, v, max);
    if (k < d) { d = k; best = [v]; } else if (k === d && k <= max) best.push(v);
  }
  return w.length >= 3 && d <= max && best.length === 1 ? best[0]! : null;
}
const says = (keys: Iterable<string>, n = 3) => [...new Set(keys)].slice(0, n).map((k) => byKey.get(k)!.say);
/** Câu chuẩn có mạo từ mà người nói bỏ quên, hoặc dùng nhầm a/an. */
function articleFix(raw: readonly string[], cmd: Command): Fix[] {
  const want = tokensOf(cmd.say);
  for (let i = 0; i < want.length - 1; i++) {
    const noun = want[i + 1]!;
    if (!DET.has(want[i]!) || UNCOUNT.has(noun)) continue;
    const at = raw.indexOf(noun);
    let j = at - 1;
    while (j >= 0 && EXTRA.has(raw[j]!)) j--;
    if (at >= 0 && (j < 0 || !DET.has(raw[j]!))) return [{ kind: "ARTICLE", to: want[i]! }];
  }
  return [];
}
/** "a apple" → "an apple". */
const badAn = (text: string): Fix[] => { const m = /\b(a|an) ([a-z]+)/.exec(lower(text)), vowel = !!m && /^[aeiou]/.test(m[2]!); return m && (m[1] === "an") !== vowel ? [{ kind: "ARTICLE", from: m[0], to: `${vowel ? "an" : "a"} ${m[2]}` }] : []; };

/** Hiểu MỘT câu lệnh. `it` = đồ vật vừa nhắc tới, để hiểu "eat it". */
export function parseCommand(text: string, it: string | null = null): Parsed {
  if (/[à-ỹăâđêôơư]/i.test(text.normalize("NFC"))) return { kind: "NOT_ENGLISH", near: [] };
  let s = lower(text).replace(/\b(?:please|lucy|luca)\b/g, " ").trim();
  if (!s) return { kind: "EMPTY", near: [] };
  if (/^(?:don't|dont|do not|never) /.test(s)) return { kind: "DONT", near: [] };
  if (/^stop(?: \w+ing)?(?: .*)?$/.test(s)) return { kind: "OK", cmd: must("STOP"), fix: [] };
  if (it) s = s.replace(/\bit\b(?! (?:raining|sunny|is))/g, (m, i: number) => (/\b(?:is|time) $/.test(s.slice(0, i)) ? m : `the ${it}`));
  const fix: Fix[] = [], raw = tokensOf(s);
  const known = raw.map((w) => { if (VOCAB.has(w)) return w; const v = spell(w); if (!v) return w; fix.push({ kind: "SPELL", from: w, to: v }); return v; }).flatMap((w) => (ALIAS[w] ?? w).split(" "));
  const toks = core(known), k = toks.join(" ");
  if (!toks.length) return { kind: "EMPTY", near: [] };
  const done = (e: Entry, small: boolean): Parsed => {
    const cmd = byKey.get(e.key)!, more: Fix[] = e.wrong ? [{ kind: "VERB" }] : small ? [{ kind: "SMALL" }] : [];
    // nhiều quá thì chỉ chỉ ra lỗi chính: sai động từ hoặc giới từ thì khỏi nhắc mạo từ
    const an = badAn(s), many = s.split(" ").some((w) => PLURAL.has(w)), art = more.length ? [] : an.length ? an : many ? [] : articleFix(known, cmd);
    return { kind: "OK", cmd, fix: [...fix, ...more, ...art] };
  };
  // "go to bed" là đi ngủ, "go to the bed" là đi tới chỗ cái giường
  if (k === "go to bed" && known.length > 3) return done({ toks, key: "GO:bed", wrong: false }, false);
  const hit = exact.get(k);
  if (hit) return done(hit, false);
  // chỉ lệch từ nhỏ (thiếu/nhầm on, to, at…): chọn câu ít lệch nhất, nếu chỉ có một ý
  const big = toks.filter((w) => !SMALL.has(w)), little = toks.filter((w) => SMALL.has(w)).join(" "), bones = big.join(" ");
  const near = entries.filter((e) => !e.wrong && e.toks.filter((w) => !SMALL.has(w)).join(" ") === bones).map((e) => ({ e, d: editDistance(little.replace(/ /g, ""), e.toks.filter((w) => SMALL.has(w)).join(""), 9) })).sort((a, b) => a.d - b.d);
  if (near.length && bones) {
    const keys = new Set(near.map((n) => n.e.key));
    if (keys.size === 1) return done(near[0]!.e, true);
    return { kind: "UNSURE", near: says(near.map((n) => n.e.key)) };
  }
  const strange = known.find((w) => !VOCAB.has(w)), verb = big.find((w) => VERBS.has(w)), noun = [...big].reverse().find((w) => NOUNS.has(w) && w !== verb);
  const withNoun = noun ? COMMANDS.filter((c) => (c.x === noun || (!c.x && core(tokensOf(c.say)).includes(noun))) && c.id !== "WHERE" && c.id !== "GO").map(keyOf) : [], withVerb = verb ? entries.filter((e) => !e.wrong && e.toks[0] === verb).map((e) => e.key) : [];
  const starts = entries.filter((e) => !e.wrong && e.toks.join(" ").startsWith(`${k} `)).map((e) => e.key);
  const cannot = (): Parsed => ({ kind: "CANNOT", word: verb!, x: noun ?? null, near: says([...withVerb.slice(0, 2), ...withNoun.slice(0, 2)], 4) });
  if (verb && !withVerb.length) return cannot();
  if (strange) return { kind: "UNKNOWN", word: strange, near: says([...withNoun, ...withVerb]) };
  if (starts.length) return { kind: "NEED_OBJECT", word: k, near: says(starts, 4) };
  if (verb && noun) return cannot();
  if (verb) return { kind: "NEED_OBJECT", word: verb, near: says(withVerb, 4) };
  if (noun) return { kind: "NEED_VERB", word: noun, near: says(withNoun, 4) };
  return { kind: "UNSURE", near: [] };
}

/** Hiểu cả câu ghép: "Open the fridge and take the milk." → hai lệnh. Tối đa `max` lệnh; dừng ở phần đầu tiên không hiểu. */
export function parseCommands(text: string, it: string | null = null, max = 3): Parsed[] {
  const whole = parseCommand(text, it);
  if (whole.kind === "OK" || whole.kind === "NOT_ENGLISH" || whole.kind === "DONT") return [whole];
  const parts = text.replace(/\b(go|come) and\b/gi, " ").split(/[.;!?,]+|\bthen\b|\band\b/i).map((p) => p.trim()).filter((p) => lower(p).replace(/\b(?:please|lucy|luca)\b/g, "").trim());
  if (parts.length < 2) return [whole];
  const out: Parsed[] = [];
  let last = it, prev: Command | null = null;
  for (const p of parts.slice(0, max)) {
    let r = parseCommand(p, last);
    // "turn on the TV and the lamp": phần sau mượn động từ của phần trước
    if (r.kind === "NEED_VERB" && prev?.x) { const same = commandOf(prev.id, r.word); if (same) r = { kind: "OK", cmd: same, fix: [] }; }
    out.push(r);
    if (r.kind !== "OK") break;
    prev = r.cmd; last = r.cmd.x ?? last;
  }
  return out;
}

const LINES = COMMANDS.map((c) => ({ c, words: c.say.replace(/[.?!]$/, "").split(" ") }));
interface TileLine<T> { c: T; words: readonly string[] }
export interface Typing<T> { base: string; words: string[]; done: T | null }
const follow = <T>(lines: readonly TileLine<T>[], prefix: readonly string[]): { words: string[]; done: T | null } => {
  const fit = lines.filter((l) => prefix.every((w, i) => l.words[i] === w));
  return { words: [...new Set(fit.map((l) => l.words[prefix.length]).filter((w): w is string => !!w))], done: fit.find((l) => l.words.length === prefix.length)?.c ?? null };
};
/** Ghép câu bằng thẻ: các từ có thể đứng tiếp sau `prefix`, và câu lệnh nếu `prefix` đã đủ câu. */
export const nextWords = (prefix: readonly string[]): { words: string[]; done: Command | null } => follow(LINES, prefix);

/** Gợi ý khi đang gõ: `base` = phần đã xong, `words` = từ có thể đứng tiếp (đang gõ dở thì là từ khớp phần đầu), `done` = đã đủ câu. */
export function typeAhead<T>(lines: readonly TileLine<T>[], text: string): Typing<T> {
  // dấu câu nằm giữa câu ("Look! She is…") có gõ hay không đều được
  const bare = (w: string) => w.replace(/[.?!,]+$/, "").toLowerCase(), toks = text.split(/\s+/).filter((w) => bare(w));
  // thẻ viết hoa đầu câu, người gõ thì có khi không
  const real = (upto: readonly string[]): string[] => upto.reduce<string[]>((out, w) => { const hit = follow(lines, out).words.find((x) => bare(x) === bare(w)); return [...out, hit ?? w]; }, []);
  const all = real(toks), full = follow(lines, all);
  if (!toks.length || /\s$/.test(text) || full.words.length || full.done) return { base: all.join(" "), ...full };
  const base = all.slice(0, -1), part = bare(toks[toks.length - 1]!);
  return { base: base.join(" "), words: follow(lines, base).words.filter((w) => w.toLowerCase().startsWith(part)), done: null };
}
export const typing = (text: string): Typing<Command> => typeAhead(LINES, text);
/** Lucy đáp khi chưa hiểu: cũng là câu tiếng Anh thật, để học cách hỏi lại. */
export const replyTo = (p: Exclude<Parsed, { kind: "OK" }>): string => ({ NOT_ENGLISH: "Please speak English.", DONT: "OK, I won't.", CANNOT: "I can't do that." } as Partial<Record<Parsed["kind"], string>>)[p.kind] ?? "Sorry? I don't understand.";

/* ---------- căn nhà và Lucy ---------- */

export interface Held { w: string; cooked: boolean }
export type Posture = "STAND" | "SIT" | "LIE";
/** Việc đang làm, để cảnh 3D diễn. */
export type Act =
  | "idle" | "go" | "around" | "run" | "sit" | "lie" | "sleep" | "jump" | "dance" | "sing" | "laugh" | "smile" | "cry" | "wave" | "hug" | "talk" | "look" | "press" | "watch" | "listen" | "open" | "take" | "put" | "eat" | "drink"
  | "cook" | "wash" | "bath" | "brush" | "clean" | "sweep" | "water" | "read" | "study" | "guitar" | "out" | "shake" | "nod" | "think";
export interface Home {
  posture: Posture;
  /** đang ở trên: sofa, chair (ghế bàn ăn), desk (ghế bàn học), bed, carpet, bath */
  seat: string | null;
  asleep: boolean;
  tv: boolean; channel: number; volume: number;
  radio: boolean; lamp: boolean; window: boolean; refrigerator: boolean; box: boolean; door: boolean;
  hand: Held | null;
  table: Held[];
  meal: string | null;
  /** vừa chạy nhảy xong thì khát nước */
  thirsty: boolean;
  /** câu trả lời cho "What are you doing?" */
  doing: string;
}
export const TV_CHANNELS = 3;
export const NEW_HOME: Home = { posture: "STAND", seat: null, asleep: false, tv: false, channel: 0, volume: 2, radio: false, lamp: false, window: false, refrigerator: false, box: false, door: false, hand: null, table: [], meal: null, thirsty: false, doing: "I'm waiting for you." };
export interface Env { needs: Needs; hour: number; weather: Weather }

/** "It's ten past seven." Giờ làm tròn 10 phút như đồng hồ của thị trấn. */
export function timeWords(hour: number): string {
  const NAMES = list("twelve one two three four five six seven eight nine ten eleven"), m = Math.floor((hour * 60) / 10) * 10, h = Math.floor(m / 60) % 12, min = m % 60, next = NAMES[(h + 1) % 12]!, now = NAMES[h]!;
  return `It's ${min === 0 ? `${now} o'clock` : min === 30 ? `half past ${now}` : min < 30 ? `${min === 10 ? "ten" : "twenty"} past ${now}` : `${min === 40 ? "twenty" : "ten"} to ${next}`}.`;
}
const isNight = (h: number) => h < 5 || h >= 20;
export const weatherWords = (w: Weather, hour = 12): string => (w === "SUNNY" && isNight(hour) ? "It's a clear night." : { SUNNY: "It's sunny.", CLOUDY: "It's cloudy.", RAINY: "It's raining.", WINDY: "It's windy." }[w]);

export type FeelingId = "HAPPY" | "OK" | "HUNGRY" | "THIRSTY" | "SLEEPY" | "TIRED" | "DIRTY" | "SAD" | "BORED";
export interface Feeling { id: FeelingId; say: string; /** tính từ học được */ word: string | null; /** việc giúp Lucy dễ chịu hơn */ goal: string | null }
const FEEL: Record<FeelingId, Omit<Feeling, "id">> = {
  HAPPY: { say: "I'm happy!", word: "happy", goal: null }, OK: { say: "I'm fine.", word: null, goal: null }, HUNGRY: { say: "I'm hungry.", word: "hungry", goal: "EAT:bread" }, THIRSTY: { say: "I'm thirsty.", word: "thirsty", goal: "DRINK:water" },
  SLEEPY: { say: "I'm sleepy.", word: "sleepy", goal: "SLEEP" }, TIRED: { say: "I'm tired.", word: "tired", goal: "REST" }, DIRTY: { say: "I'm dirty.", word: "dirty", goal: "BATH" }, SAD: { say: "I'm sad.", word: "sad", goal: "HUG" }, BORED: { say: "I'm bored.", word: "bored", goal: "WATCH" },
};
/** Lucy đang thấy thế nào: việc cần nhất nói trước, no đủ cả thì vui. */
export function feelingOf(n: Needs, h?: Pick<Home, "thirsty">): Feeling {
  const pick = (id: FeelingId): Feeling => ({ id, ...FEEL[id] }), low = (Object.keys(n) as (keyof Needs)[]).sort((a, b) => n[a] - n[b])[0]!, v = n[low];
  if (v < 30) return pick(({ energy: "SLEEPY", food: "HUNGRY", hygiene: "DIRTY", fun: "SAD" } as const)[low]);
  if (h?.thirsty) return pick("THIRSTY");
  if (v < 48) return pick(({ energy: "TIRED", food: "HUNGRY", hygiene: "DIRTY", fun: "BORED" } as const)[low]);
  return pick((n.energy + n.food + n.hygiene + n.fun) / 4 >= 65 ? "HAPPY" : "OK");
}

/** Làm xong một việc, Lucy nói mình thấy khác đi thế nào: ăn no thì "I'm full.", hết đói thì "I'm happy!". Không đổi gì thì thôi. */
export function afterWords(c: Command, was: FeelingId, n: Needs, h?: Pick<Home, "thirsty">): Pick<Feeling, "say" | "word"> | null {
  if ((c.id === "EAT" || c.id === "MEAL") && n.food >= 90) return { say: "I'm full.", word: "full" };
  const f = feelingOf(n, h);
  return f.id === was ? null : { say: f.say, word: f.word };
}

export interface Did {
  ok: boolean;
  home: Home;
  /** Lucy nói */
  line: string;
  /** chưa làm được: câu cần ra lệnh trước */
  need: string | null;
  act: Act;
  /** nơi phải tới: tên đồ vật, "here", "mom", "around", "out"; null = làm tại chỗ */
  go: string | null;
}
const some = (x: string) => (UNCOUNT.has(x) ? x : `${/^[aeiou]/.test(x) ? "an" : "a"} ${nameOf(x)}`);
const baseLine = (h: Home) => (h.asleep ? "Zzz…" : h.posture === "STAND" ? "I'm waiting for you." : h.seat === "bath" ? "I'm taking a bath." : `I'm ${h.posture === "SIT" ? "sitting" : "lying"} on the ${h.seat === "desk" ? "chair" : h.seat}.`);
/** Làm xong một việc ngắn thì trở về dáng đang ngồi/đứng. */
export const settle = (h: Home): Home => ({ ...h, doing: baseLine(h) });

/** Lucy làm theo lệnh. Việc cần chuẩn bị trước (tủ đang đóng, ti vi chưa bật…) thì trả về câu phải nói trước, không tự làm thay. */
export function doCommand(h: Home, c: Command, env: Env): Did {
  const x = c.x ?? "", food = h.hand && FOODS.includes(h.hand.w) ? h.hand : null, up: Partial<Home> = { posture: "STAND", seat: null, asleep: false };
  const no = (line: string, need: Command | null, act: Act = "shake"): Did => ({ ok: false, home: h, line, need: need?.say ?? null, act, go: null });
  const yes = (act: Act, go: string | null, set: Partial<Home> = {}, line = c.ing): Did => ({ ok: true, home: { ...h, ...set, doing: c.ing || h.doing }, line, need: null, act, go });
  const at = (act: Act, go: string, set: Partial<Home> = {}, line?: string) => yes(act, go, { ...up, ...set }, line);
  const on = (seat: string, posture: Posture = "SIT"): Partial<Home> => ({ posture, seat, asleep: false });
  const seated = h.posture !== "STAND" && h.seat !== "bath";
  /** Chưa có món này trong tay hay trên bàn: phải lấy ở đâu trước. */
  const missing = () => (MADE.includes(x) ? no(`There is no ${x}.`, must(x === "rice" || x === "soup" ? "COOK" : "MAKE", x)) : h.refrigerator ? no(`I don't have ${UNCOUNT.has(x) ? "any " : ""}${some(x)}.`, must("TAKE", x)) : no("The fridge is closed.", must("OPEN", "refrigerator")));
  const full = () => no(`My hands are full. I have ${some(food!.w)}.`, must("PUT", food!.w));
  const without = (w: string) => { const i = h.table.findIndex((t) => t.w === w), table = h.table.filter((_, k) => k !== i); return { table, meal: table.length ? h.meal : null }; };

  if (h.asleep && !["WAKE", "SLEEP"].includes(c.id)) return no("Zzz…", must("WAKE"), "sleep");
  switch (c.id) {
    case "SIT": return yes("sit", x, on(x));
    case "SITDOWN": return h.posture === "SIT" ? yes("sit", null) : yes("sit", "sofa", on("sofa"));
    case "STAND": return yes("idle", null, up);
    case "LIE": return yes("lie", x, on(x, "LIE"));
    case "LIEDOWN": { const s = h.seat && ["sofa", "bed", "carpet"].includes(h.seat) ? h.seat : "bed"; return yes("lie", s, on(s, "LIE")); }
    case "SLEEP":
      if (h.tv) return no("I can't sleep. The TV is on.", must("OFF", "television"));
      if (h.radio) return no("I can't sleep. The radio is on.", must("OFF", "radio"));
      return yes("sleep", "bed", { ...on("bed", "LIE"), asleep: true, hand: null });
    case "WAKE": return h.asleep ? yes("smile", null, on("bed")) : yes("idle", null, up, h.posture === "STAND" ? "I'm awake." : "I'm standing up.");
    case "REST": return seated ? yes("sit", null) : yes("sit", "sofa", on("sofa"));
    case "GO": return at("go", x);
    case "COME": return at("nod", "here");
    case "WALK": return at("around", "around");
    case "RUN": return at("run", "around", { thirsty: true });
    case "JUMP": return yes("jump", null, { ...up, thirsty: true });
    case "DANCE": return at("dance", "carpet", { thirsty: true });
    case "SING": return yes("sing", null);
    case "LAUGH": return yes("laugh", null);
    case "SMILE": return yes("smile", null);
    case "CRY": return yes("cry", null);
    case "WAVE": return yes("wave", null);
    case "HUG": return at("hug", "mom");
    case "TALK": return at("talk", "mom");
    case "LOOK": return at("look", x, {}, `${c.ing}${x === "clock" ? ` ${timeWords(env.hour)}` : x === "window" ? ` ${weatherWords(env.weather, env.hour)}` : x === "mirror" ? ` ${feelingOf(env.needs, h).say}` : ""}`);
    case "ON": case "OFF": {
      const want = c.id === "ON", k = x === "television" ? "tv" : (x as "radio" | "lamp");
      if (h[k] === want) return { ...no(`The ${nameOf(x)} is already ${want ? "on" : "off"}.`, null, "nod") };
      // ngồi trên ghế thì dùng điều khiển, không phải đứng dậy
      return k === "tv" && seated && h.seat !== "bed" ? yes("press", null, { tv: want }) : at("press", x, { [k]: want });
    }
    case "WATCH": return !h.tv ? no("The TV is off.", must("ON", "television")) : seated && h.seat === "sofa" ? yes("watch", null) : yes("watch", "sofa", on("sofa"));
    case "CHANNEL": return !h.tv ? no("The TV is off.", must("ON", "television")) : seated ? yes("press", null, { channel: (h.channel + 1) % TV_CHANNELS }) : at("press", "television", { channel: (h.channel + 1) % TV_CHANNELS });
    case "LOUDER": case "QUIETER": {
      const v = h.volume + (c.id === "LOUDER" ? 1 : -1);
      if (!h.tv && !h.radio) return no("The TV is off.", must("ON", "television"));
      if (v < 0 || v > 3) return no(v < 0 ? "It's very quiet now." : "It's very loud now.", null);
      return seated ? yes("press", null, { volume: v }) : at("press", h.tv ? "television" : "radio", { volume: v });
    }
    case "LISTEN": return !h.radio ? no("The radio is off.", must("ON", "radio")) : seated ? yes("listen", null) : at("listen", "radio");
    case "OPEN": case "CLOSE": {
      const want = c.id === "OPEN", k = x as "refrigerator" | "window" | "door" | "box";
      return h[k] === want ? no(`The ${nameOf(x)} is already ${want ? "open" : "closed"}.`, null, "nod") : at("open", x, { [k]: want });
    }
    case "TAKE": {
      if (h.hand?.w === x) return no(`I have the ${x}.`, food ? must(DRINKS.includes(x) ? "DRINK" : RAW.includes(x) && !food.cooked ? "COOK" : "EAT", x) : null, "nod");
      if (food) return full();
      if (TOOLS.includes(x)) return at("take", x === "book" ? "desk" : x === "cup" ? "sink" : x, { hand: { w: x, cooked: false } });
      const had = h.table.find((t) => t.w === x);
      if (had) return at("take", "table", { hand: had, ...without(x) });
      return h.refrigerator ? at("take", "refrigerator", { hand: { w: x, cooked: false } }) : no("The fridge is closed.", must("OPEN", "refrigerator"));
    }
    case "PUT": {
      if (h.hand?.w !== x) return h.table.some((t) => t.w === x) ? no(`The ${x} is on the table.`, null, "nod") : missing();
      // bàn đầy: ăn bớt một món đã chín; toàn đồ sống thì cất món đang cầm vào tủ
      if (h.table.length >= 4) { const t = [...h.table, h.hand].find((i) => i.cooked || !RAW.includes(i.w)); return no("The table is full.", t ? must(DRINKS.includes(t.w) ? "DRINK" : "EAT", t.w) : must("KEEP", x)); }
      return at("put", "table", { hand: null, table: [...h.table, h.hand] });
    }
    case "KEEP": return h.hand?.w !== x ? (h.refrigerator ? no(`I don't have ${UNCOUNT.has(x) ? "any " : ""}${some(x)}.`, must("TAKE", x)) : no("The fridge is closed.", must("OPEN", "refrigerator"))) : !h.refrigerator ? no("The fridge is closed.", must("OPEN", "refrigerator")) : at("put", "refrigerator", { hand: null });
    case "EAT": case "DRINK": {
      const own = h.hand?.w === x ? h.hand : null, it = own ?? h.table.find((t) => t.w === x);
      if (!it) return missing();
      if (RAW.includes(x) && !it.cooked) return no(`The ${x} is raw.`, must("COOK", x));
      const wet = c.id === "DRINK" ? { thirsty: false } : {}, act = c.id === "DRINK" ? "drink" : "eat";
      // cầm trên tay thì ăn tại chỗ; bày trên bàn thì ngồi vào bàn
      return own ? yes(act, null, { ...wet, hand: null, ...(h.seat === "bath" ? up : {}) }) : yes(act, "chair", { ...on("chair"), ...without(x), ...wet });
    }
    case "MEAL": return h.meal !== x ? no(`There is no ${x} on the table.`, must("PREPARE", x)) : yes("eat", "chair", { ...on("chair"), table: [], meal: null, thirsty: false });
    case "COOK": {
      if (food && food.w !== x) return full();
      if (MADE.includes(x)) return food ? no(`The ${x} is ready.`, must("EAT", x)) : at("cook", "kitchen", { hand: { w: x, cooked: true } });
      const own = food ?? h.table.find((t) => t.w === x);
      if (!own) return missing();
      if (own.cooked) return no(`The ${x} is ready.`, must("EAT", x));
      return at("cook", "kitchen", { hand: { w: x, cooked: true }, ...(food ? {} : without(x)) });
    }
    case "MAKE": return food ? (food.w === x ? no(`The ${x} is ready.`, must(DRINKS.includes(x) ? "DRINK" : "EAT", x)) : full()) : at("cook", "kitchen", { hand: { w: x, cooked: true } });
    case "PREPARE": return h.meal === x ? no(`${x[0]!.toUpperCase()}${x.slice(1)} is ready.`, must("MEAL", x)) : at("cook", "kitchen", { table: MEALS[x]!.map((w) => ({ w, cooked: true })), meal: x, hand: food });
    case "HANDS": case "WASH": return at("wash", "sink");
    case "FACE": return at("wash", "soap");
    case "BRUSH": return at("brush", "toothbrush");
    case "BATH": return yes("bath", "bath", { ...on("bath"), hand: null });
    case "CLEAN": return at("clean", x);
    case "SWEEP": return at("sweep", "broom", { hand: food });
    case "BED": return at("clean", "bed");
    case "WATER": return at("water", "plant");
    case "READ": return isNight(env.hour) && !h.lamp ? no("It's dark. I can't read.", must("ON", "lamp")) : seated ? yes("read", null, { hand: food }) : yes("read", "sofa", { ...on("sofa"), hand: food });
    case "STUDY": case "WRITE": return isNight(env.hour) && !h.lamp ? no("It's dark. I can't see.", must("ON", "lamp")) : yes("study", "desk", { ...on("desk"), hand: food });
    case "PLAY": return at("guitar", "guitar", { hand: food });
    case "OUT": return h.door ? at("out", "door") : no("The door is closed.", must("OPEN", "door"));
    case "STOP": return yes("nod", null);
    case "HELLO": return yes("wave", null, {}, env.hour < 12 && env.hour >= 5 ? "Good morning!" : env.hour >= 18 || env.hour < 5 ? "Good evening!" : "Hello!");
    case "NIGHT": return yes("wave", null);
    case "THANKS": return yes("nod", null);
    case "PRAISE": return yes("jump", null, seated ? up : {});
    case "LOVE": return yes("laugh", null);
    case "HOW": { const f = feelingOf(env.needs, h).id; return yes(f === "HAPPY" ? "smile" : f === "SAD" ? "cry" : "think", null, {}, feelingOf(env.needs, h).say); }
    case "DOING": return yes("nod", null, {}, h.doing);
    case "TIME": return yes("think", null, {}, timeWords(env.hour));
    case "WEATHER": return yes("think", null, {}, weatherWords(env.weather, env.hour));
    case "WHERE":
      if (h.hand?.w === x) return yes("nod", null, {}, "It's in my hand.");
      if (h.table.some((t) => t.w === x)) return at("look", "table", {}, "It's on the table.");
      if (MADE.includes(x)) return missing();
      return FRIDGE.includes(x) ? at("look", "refrigerator", {}, "It's in the fridge.") : at("look", x, {}, "It's here.");
    case "HAVE": return yes("nod", null, {}, h.hand ? `I have ${some(h.hand.w)}.` : "I have nothing.");
    default: return yes("wave", null); // NAME
  }
}
const bySay = new Map(COMMANDS.map((c) => [c.say, c]));
/** Việc làm được NGAY để tiến tới `goal`: lần theo các câu phải nói trước cho tới câu đầu tiên không vướng gì. */
export function nextStep(h: Home, goal: Command, env: Env): Command {
  let c = goal;
  for (let i = 0; i < 8; i++) { const d = doCommand(h, c, env), next = d.ok || !d.need ? undefined : bySay.get(d.need); if (!next) break; c = next; }
  return c;
}

const EVERYDAY = list("OPEN:window BRUSH PLAY WATER LOOK:mirror SWEEP TIME DANCE HUG READ HANDS SING SIT:sofa WEATHER STUDY LOOK:window PREPARE:breakfast MAKE:tea WASH:cup OPEN:box CLEAN:table LAUGH ON:radio JUMP WHERE:guitar BED LOOK:clock FACE LIE:carpet WALK");
/** Câu nên ra lệnh lúc này: việc Lucy đang cần, việc nối tiếp với đồ đang mở/cầm, rồi vài việc thường ngày (xoay vòng theo `turn`). */
export function suggest(h: Home, env: Env, n = 5, turn = 0): Command[] {
  const f = feelingOf(env.needs, h), out: Command[] = [], add = (...keys: string[]) => out.push(...keys.map((k) => byKey.get(k)!)), step = (key: string) => out.push(nextStep(h, byKey.get(key)!, env));
  if (h.asleep) return [must("WAKE")];
  if (h.hand && FOODS.includes(h.hand.w)) { step(`${DRINKS.includes(h.hand.w) ? "DRINK" : "EAT"}:${h.hand.w}`); step(`PUT:${h.hand.w}`); }
  if (f.goal) step(f.goal);
  if (h.meal) step(`MEAL:${h.meal}`);
  if (h.tv) add("WATCH", "CHANNEL");
  if (h.refrigerator) { if (!h.hand) add(`TAKE:${FRIDGE[turn % FRIDGE.length]!}`); add("CLOSE:refrigerator"); }
  if (h.radio) add("LISTEN");
  if (h.posture !== "STAND") add(...(h.tv ? [] : ["ON:television"]), "STAND");
  if (isNight(env.hour) && !h.lamp) add("ON:lamp");
  if (h.door) add("OUT");
  for (let i = 0; i < EVERYDAY.length; i++) step(EVERYDAY[(turn * 3 + i) % EVERYDAY.length]!);
  return [...new Set(out)].slice(0, n);
}

/* ---------- thử thách: nghe yêu cầu tiếng Việt, ra lệnh bằng tiếng Anh ---------- */

/** Việc nào cũng có nghĩa tiếng Việt rõ một ý; bỏ các câu trùng ý nhau. */
const ORDER_SKIP = new Set(["SITDOWN", "LIEDOWN", "WHERE", "GO", "STOP", "HELLO", "NAME", "HAVE", "LOVE", "PRAISE", "MAKE:soup"]);
const SAME: Record<string, string> = { "MAKE:soup": "COOK:soup" };
export function buildOrders(seed: number, n: number): Command[] {
  const rng = mulberry32(seed), ids = shuffle([...RULE.keys()].filter((id) => !ORDER_SKIP.has(id)), rng), out: Command[] = [], verbs = new Set<string>();
  // mỗi lượt không lặp động từ, để bốn năm câu chạm được bốn năm từ khác nhau
  for (const id of ids) {
    const all = COMMANDS.filter((c) => c.id === id && !ORDER_SKIP.has(keyOf(c))), c = all[Math.floor(rng() * all.length)]!, verb = c.say.split(" ").slice(0, id === "ON" || id === "OFF" ? 2 : 1).join(" ");
    if (out.length >= n || verbs.has(verb)) continue;
    verbs.add(verb); out.push(c);
  }
  return out;
}
/** Đúng khi ra đúng việc và không sai động từ/giới từ; lỗi gõ một chữ hay quên mạo từ thì nhắc chứ không trừ. */
export function gradeOrder(value: string, key: string): boolean {
  if (key === "STAND" && /\bget up\b/i.test(value)) return true; // "get up" vừa là thức dậy vừa là đứng dậy
  const p = parseCommand(value);
  if (p.kind !== "OK" || p.fix.some((f) => f.kind === "SMALL" || f.kind === "VERB")) return false;
  const k = keyOf(p.cmd);
  return (SAME[k] ?? k) === key;
}
/** Từ đại diện của câu lệnh, để đưa vào lịch ôn. */
export const orderWord = (c: Command): string | undefined => c.x ?? c.words[0];

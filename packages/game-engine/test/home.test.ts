import { describe, expect, it } from "vitest";
import {
  afterWords, buildOrders, COMMANDS, commandOf, doCommand, editDistance, feelingOf, FULL_NEEDS, gradeOrder, keyOf, MEALS, NEW_HOME, nextStep, nextWords, orderWord, parseCommand, parseCommands, replyTo, settle, suggest, timeWords, TV_CHANNELS, typing, weatherWords,
  type Env, type Home, type Needs,
} from "../src";

const env: Env = { needs: FULL_NEEDS, hour: 10, weather: "SUNNY" }, night: Env = { ...env, hour: 22 };
const say = (t: string, it: string | null = null) => { const p = parseCommand(t, it); return p.kind === "OK" ? keyOf(p.cmd) : p.kind; };
const fixes = (t: string) => { const p = parseCommand(t); return p.kind === "OK" ? p.fix.map((f) => f.kind) : [p.kind]; };
/** Ra lệnh lần lượt; dừng ngay nếu có câu không làm được. */
function play(lines: string[], h: Home = NEW_HOME, e: Env = env) {
  let last = null as ReturnType<typeof doCommand> | null;
  for (const l of lines) for (const p of parseCommands(l)) { if (p.kind !== "OK") throw new Error(`${l}: ${p.kind}`); last = doCommand(h, p.cmd, e); h = last.home; }
  return last!;
}

describe("hiểu câu lệnh tiếng Anh", () => {
  it("mọi câu chuẩn được hiểu đúng nguyên văn, không phải sửa gì", () => {
    for (const c of COMMANDS) { const p = parseCommand(c.say); expect(p.kind, c.say).toBe("OK"); if (p.kind === "OK") expect([keyOf(p.cmd), p.fix], c.say).toEqual([keyOf(c), []]); expect(c.say).toMatch(/^[A-Z].*[.!?]$/); }
    expect(new Set(COMMANDS.map((c) => c.say)).size).toBe(COMMANDS.length);
  });
  it("lời lịch sự, tên gọi khác, đảo từ, số nhiều đều hiểu", () => {
    const same: Record<string, string> = {
      "Please sit down, Lucy!": "SITDOWN", "Can you turn the TV on, please?": "ON:television", "switch off the lights": "OFF:lamp", "go and wash your hands": "HANDS", "Drink a glass of water": "DRINK:water", "take the red apple": "TAKE:apple", "Eat two apples": "EAT:apple",
      "sit on the couch": "SIT:sofa", "open the refrigerator": "OPEN:refrigerator", "What’s the time?": "TIME", "I want you to sing a song": "SING", "let's dance": "DANCE", "Hi Lucy, sit down": "SITDOWN", "hi": "HELLO", "stop dancing": "STOP", "have breakfast": "MEAL:breakfast", "take a shower": "BATH",
      "go to bed": "SLEEP", "go to the bed": "GO:bed", "make a cup of tea": "MAKE:tea", "do the dishes": "WASH:plate", "look at yourself": "LOOK:mirror", "is it raining": "WEATHER", "sit in the chair": "SIT:chair", "go to sleep right now": "SLEEP", "Go into the kitchen": "GO:kitchen",
    };
    for (const [t, k] of Object.entries(same)) { expect(say(t), t).toBe(k); expect(fixes(t), t).toEqual([]); }
  });
  it("sai chính tả, giới từ, động từ, mạo từ: vẫn hiểu nhưng chỉ ra chỗ sai", () => {
    const cases: [string, string, string][] = [
      ["opne the window", "OPEN:window", "SPELL"], ["open the windwo", "OPEN:window", "SPELL"], ["sti on the sofa", "SIT:sofa", "SPELL"], ["take the bananna", "TAKE:banana", "SPELL"],
      ["sit the sofa", "SIT:sofa", "SMALL"], ["sit in the sofa", "SIT:sofa", "SMALL"], ["listen radio", "LISTEN", "SMALL"], ["go kitchen", "GO:kitchen", "SMALL"], ["wake", "WAKE", "SMALL"], ["put the milk on the fridge", "KEEP:milk", "SMALL"], ["look window", "LOOK:window", "SMALL"],
      ["open the TV", "ON:television", "VERB"], ["close the light", "OFF:lamp", "VERB"], ["see TV", "WATCH", "VERB"], ["drink soup", "EAT:soup", "VERB"], ["wash your teeth", "BRUSH", "VERB"], ["lay on the bed", "LIE:bed", "VERB"],
      ["eat apple", "EAT:apple", "ARTICLE"], ["eat a apple", "EAT:apple", "ARTICLE"], ["sit on sofa", "SIT:sofa", "ARTICLE"], ["sweep floor", "SWEEP", "ARTICLE"],
    ];
    for (const [t, k, f] of cases) { expect(say(t), t).toBe(k); expect(fixes(t), t).toEqual([f]); }
    expect(fixes("drink water")).toEqual([]); // không đếm được thì không cần mạo từ
    const a = parseCommand("eat a apple"); expect(a.kind === "OK" && a.fix[0]).toMatchObject({ from: "a apple", to: "an apple" });
  });
  it("chưa đủ hoặc không hợp lý: nói rõ thiếu gì và gợi ý câu gần nhất", () => {
    const eat = parseCommand("eat"); expect(eat).toMatchObject({ kind: "NEED_OBJECT", word: "eat" }); expect(eat.kind !== "OK" && eat.near[0]).toBe("Eat the apple.");
    expect(parseCommand("turn on")).toMatchObject({ kind: "NEED_OBJECT", near: ["Turn on the TV.", "Turn on the radio.", "Turn on the lamp."] });
    expect(parseCommand("the sofa")).toMatchObject({ kind: "NEED_VERB", word: "sofa" });
    expect(parseCommand("eat the sofa")).toMatchObject({ kind: "CANNOT", word: "eat", x: "sofa" });
    expect(parseCommand("fly to the moon")).toMatchObject({ kind: "CANNOT", word: "fly" });
    expect(parseCommand("lock the door")).toMatchObject({ kind: "CANNOT", word: "lock", x: "door" });
    expect(parseCommand("sit on the xylophone")).toMatchObject({ kind: "UNKNOWN", word: "xylophone" });
    expect(parseCommand("look at Mom please")).toMatchObject({ kind: "CANNOT", word: "look", x: "mom" });
    const turn = parseCommand("turn the TV"); expect(turn.kind).toBe("UNSURE"); expect(turn.kind !== "OK" && turn.near).toContain("Turn off the TV.");
    expect(say("ngồi xuống")).toBe("NOT_ENGLISH"); expect(say("don't sit down")).toBe("DONT"); expect(say("  ")).toBe("EMPTY"); expect(say("please")).toBe("EMPTY"); expect(say("the")).toBe("EMPTY"); expect(say("on")).not.toBe("OK"); expect(say("are the")).not.toBe("OK");
    // hai từ gần như nhau thì không đoán bừa
    expect(parseCommand("bnake the bed").kind).not.toBe("OK");
  });
  it("câu ghép và đại từ it", () => {
    const keys = (t: string, it: string | null = null) => parseCommands(t, it).map((p) => (p.kind === "OK" ? keyOf(p.cmd) : p.kind));
    expect(keys("Open the fridge, take an apple and eat it.")).toEqual(["OPEN:refrigerator", "TAKE:apple", "EAT:apple"]);
    expect(keys("Turn on the TV and the lamp")).toEqual(["ON:television", "ON:lamp"]);
    expect(keys("turn it off", "radio")).toEqual(["OFF:radio"]);
    expect(keys("sit down then fly then dance")).toEqual(["SITDOWN", "CANNOT"]);
    expect(keys("Jump up and down")).toEqual(["JUMP"]);
    expect(keys("go and sit on the sofa and watch TV")).toEqual(["SIT:sofa", "WATCH"]);
    expect(keys("dance, sing, laugh, cry")).toHaveLength(3);
    expect(keys("eat the sofa")).toEqual(["CANNOT"]); expect(keys("What time is it?", "book")).toEqual(["TIME"]); expect(keys("stop it", "book")).toEqual(["STOP"]);
  });
  it("thẻ từ luôn dẫn tới một câu lệnh có thật", () => {
    const first = nextWords([]).words;
    expect(first).toContain("Turn"); expect(first).toContain("What");
    expect(nextWords(["Turn"]).words).toEqual(["on", "off", "up", "down"]);
    const walk = (p: string[]): number => { const n = nextWords(p); if (n.done) expect(parseCommand(p.join(" ")).kind).toBe("OK"); expect(n.words.length + (n.done ? 1 : 0)).toBeGreaterThan(0); return (n.done ? 1 : 0) + n.words.reduce((s, w) => s + walk([...p, w]), 0); };
    expect(walk([])).toBe(COMMANDS.length);
    expect(nextWords(["Fly"])).toEqual({ words: [], done: null });
  });
  it("gõ tới đâu gợi ý tới đó, không phân biệt hoa thường", () => {
    expect(typing("").words).toEqual(nextWords([]).words);
    expect(typing("op")).toEqual({ base: "", words: ["Open"], done: null });
    expect(typing("open the ")).toMatchObject({ base: "Open the", words: ["fridge", "window", "door", "box"] });
    expect(typing("open the fr")).toMatchObject({ base: "Open the", words: ["fridge"] });
    const full = typing("open the FRIDGE."); expect(full.base).toBe("Open the fridge"); expect(full.done && keyOf(full.done)).toBe("OPEN:refrigerator");
    expect(typing("blah blah")).toEqual({ base: "blah", words: [], done: null });
  });
  it("chưa hiểu thì hỏi lại bằng tiếng Anh", () => {
    const reply = (t: string) => { const p = parseCommand(t); return p.kind === "OK" ? "" : replyTo(p); };
    expect([reply("mở cửa"), reply("mở cửa đi"), reply("don't sit"), reply("eat the sofa"), reply("xylophone")]).toEqual(["Sorry? I don't understand.", "Please speak English.", "OK, I won't.", "I can't do that.", "Sorry? I don't understand."].map((x, i) => (i === 0 ? "Please speak English." : x)));
  });
  it("khoảng cách sửa chữ", () => { expect(editDistance("sofa", "sofa")).toBe(0); expect(editDistance("opne", "open")).toBe(1); expect(editDistance("cat", "category")).toBeGreaterThan(3); expect(editDistance("kitten", "sitting")).toBe(3); });
});

describe("Lucy làm theo lệnh", () => {
  it("việc nào cũng tới được bằng cách làm theo câu gợi ý, từ căn nhà mới và từ căn nhà bừa bộn", () => {
    const messy: Home = { ...NEW_HOME, tv: true, radio: true, refrigerator: true, window: true, door: true, box: true, posture: "SIT", seat: "sofa", hand: { w: "fish", cooked: false }, table: ["egg", "milk", "bread", "apple"].map((w) => ({ w, cooked: false })) };
    const asleep: Home = { ...NEW_HOME, posture: "LIE", seat: "bed", asleep: true };
    for (const start of [NEW_HOME, messy, asleep]) for (const e of [env, night]) for (const goal of COMMANDS) {
      let h = start, ok = false;
      for (let i = 0; i < 14 && !ok; i++) {
        const next = nextStep(h, goal, e), d = doCommand(h, next, e); expect(d.line, goal.say).not.toBe(""); h = d.home;
        ok = next === goal && (d.ok || d.need === null);
      }
      expect(ok, `${goal.say} (${start === NEW_HOME ? "nhà mới" : start === messy ? "nhà bừa" : "đang ngủ"}, ${e.hour}h)`).toBe(true);
    }
  });
  it("ăn thật: mở tủ, lấy, nấu, bày ra bàn, ngồi vào ăn", () => {
    expect(play(["Eat the fish"])).toMatchObject({ ok: false, need: "Open the fridge.", line: "The fridge is closed." });
    expect(play(["Open the fridge", "Eat the fish"])).toMatchObject({ ok: false, need: "Take the fish." });
    expect(play(["Open the fridge", "Take the fish", "Eat the fish"])).toMatchObject({ ok: false, line: "The fish is raw.", need: "Cook the fish." });
    const cooked = play(["Open the fridge", "Take the fish", "Cook the fish"]);
    expect(cooked).toMatchObject({ ok: true, act: "cook", home: { hand: { w: "fish", cooked: true } } });
    const eat = play(["Put the fish on the table", "Eat the fish"], cooked.home);
    expect(eat).toMatchObject({ ok: true, act: "eat", go: "chair", home: { table: [], hand: null, posture: "SIT", seat: "chair" } });
    expect(play(["Make breakfast"]).home.table.map((t) => t.w)).toEqual(MEALS.breakfast);
    expect(play(["Make breakfast", "Eat breakfast"])).toMatchObject({ act: "eat", home: { table: [], meal: null } });
    expect(play(["Make breakfast", "Eat the bread", "Drink the milk", "Eat the egg"]).home).toMatchObject({ table: [], meal: null });
    expect(play(["Eat dinner"])).toMatchObject({ need: "Make dinner." }); expect(play(["Drink the tea"])).toMatchObject({ need: "Make some tea." }); expect(play(["Eat the rice"])).toMatchObject({ need: "Cook the rice." });
  });
  it("tay đầy, bàn đầy, món đã có", () => {
    const h = play(["Open the fridge", "Take the apple"]).home;
    const raw = (w: string) => ({ w, cooked: false }), all: Home = { ...h, hand: raw("fish"), table: ["egg", "meat", "chicken", "milk"].map(raw) };
    expect(play(["Put the fish on the table"], all)).toMatchObject({ ok: false, line: "The table is full.", need: "Drink the milk." }); expect(play(["Put the fish on the table"], { ...all, table: ["egg", "meat", "chicken", "egg"].map(raw) }).need).toBe("Put the fish in the fridge.");
    expect(play(["Take the milk"], h)).toMatchObject({ ok: false, line: "My hands are full. I have an apple.", need: "Put the apple on the table." });
    expect(play(["Take the apple"], h)).toMatchObject({ line: "I have the apple.", need: "Eat the apple." });
    expect(play(["Make some tea"], h).ok).toBe(false); expect(play(["Cook the egg"], h).ok).toBe(false);
    expect(play(["What do you have?"], h).line).toBe("I have an apple."); expect(play(["What do you have?"]).line).toBe("I have nothing.");
    expect(play(["Where is the apple?"], h).line).toBe("It's in my hand.");
    const t = play(["Put the apple on the table"], h);
    expect(t.home.table).toEqual([{ w: "apple", cooked: false }]); expect(play(["Where is the apple?"], t.home).line).toBe("It's on the table."); expect(play(["Put the apple on the table"], t.home)).toMatchObject({ ok: false, line: "The apple is on the table." });
    expect(play(["Take the apple"], t.home).home).toMatchObject({ hand: { w: "apple" }, table: [] });
    expect(play(["Put the apple in the fridge"], h).home.hand).toBeNull(); expect(play(["Close the fridge", "Put the apple in the fridge"], h)).toMatchObject({ need: "Open the fridge." });
    expect(play(["Make some tea", "Make some tea"])).toMatchObject({ need: "Drink the tea." }); expect(play(["Cook the rice", "Cook the rice"])).toMatchObject({ need: "Eat the rice." }); expect(play(["Make lunch", "Make lunch"])).toMatchObject({ line: "Lunch is ready.", need: "Eat lunch." });
    const egg = play(["Take the egg", "Cook the egg"], { ...NEW_HOME, refrigerator: true }).home; expect(play(["Cook the egg"], egg)).toMatchObject({ line: "The egg is ready." });
    expect(play(["Take the book", "Take the cup"]).home.hand).toMatchObject({ w: "cup" }); expect(play(["Take the book", "Take the book"])).toMatchObject({ ok: false, need: null });
  });
  it("xem ti vi thật: bật, ngồi xuống xem, đổi kênh, vặn tiếng; đang ngồi thì dùng điều khiển", () => {
    expect(play(["Watch TV"])).toMatchObject({ ok: false, line: "The TV is off.", need: "Turn on the TV." });
    expect(play(["Turn on the TV", "Watch TV"])).toMatchObject({ act: "watch", go: "sofa", home: { posture: "SIT", seat: "sofa", tv: true } });
    const sofa = play(["Sit on the sofa", "Turn on the TV"]); expect(sofa).toMatchObject({ act: "press", go: null, home: { posture: "SIT", tv: true } });
    let h = sofa.home; for (let i = 1; i <= TV_CHANNELS; i++) { h = play(["Change the channel"], h).home; expect(h.channel).toBe(i % TV_CHANNELS); }
    expect(play(["Turn up the volume"], h).home.volume).toBe(3); expect(play(["Turn up the volume", "Turn up the volume"], h)).toMatchObject({ ok: false, line: "It's very loud now." });
    expect(play(["Turn down the volume", "Turn down the volume", "Turn down the volume"], h).line).toBe("It's very quiet now."); expect(play(["Turn up the volume"]).need).toBe("Turn on the TV."); expect(play(["Change the channel"]).need).toBe("Turn on the TV.");
    expect(play(["Turn on the TV", "Change the channel", "Turn up the volume"])).toMatchObject({ go: "television" }); expect(play(["Turn on the radio", "Turn down the volume"])).toMatchObject({ go: "radio" });
    expect(play(["Turn on the TV", "Turn on the TV"])).toMatchObject({ ok: false, line: "The TV is already on.", need: null }); expect(play(["Turn off the lamp"]).line).toBe("The lamp is already off."); expect(play(["Close the door"]).line).toBe("The door is already closed."); expect(play(["Open the box", "Open the box"]).line).toBe("The box is already open.");
    expect(play(["Turn on the radio", "Listen to the radio"])).toMatchObject({ act: "listen", go: "radio" }); expect(play(["Turn on the radio", "Sit down", "Listen to the radio"])).toMatchObject({ act: "listen", go: null }); expect(play(["Listen to the radio"]).need).toBe("Turn on the radio.");
  });
  it("làm xong thì nói mình thấy khác đi thế nào; đêm quang thì không nói trời nắng", () => {
    const eat = commandOf("EAT", "bread")!, full: Needs = { ...FULL_NEEDS, food: 95 };
    expect(afterWords(eat, "HUNGRY", full)).toEqual({ say: "I'm full.", word: "full" });
    expect(afterWords(eat, "HUNGRY", { energy: 80, food: 75, hygiene: 80, fun: 80 })).toEqual({ say: "I'm happy!", word: "happy" });
    expect(afterWords(commandOf("DANCE")!, "HAPPY", { energy: 80, food: 80, hygiene: 80, fun: 80 }, { thirsty: true })).toMatchObject({ word: "thirsty" });
    expect(afterWords(commandOf("SIT", "sofa")!, "HAPPY", { energy: 80, food: 80, hygiene: 80, fun: 80 })).toBeNull();
    expect(weatherWords("SUNNY", 23)).toBe("It's a clear night."); expect(weatherWords("SUNNY")).toBe("It's sunny."); expect(weatherWords("RAINY", 23)).toBe("It's raining.");
    expect(gradeOrder("Get up", "STAND")).toBe(true); expect(gradeOrder("Get up", "WAKE")).toBe(true); expect(gradeOrder("Sit down", "STAND")).toBe(false);
  });
  it("ngồi, nằm, ngủ, dậy", () => {
    expect(play(["Sit on the chair", "Sit down"]).home.seat).toBe("chair"); expect(play(["Lie on the sofa", "Lie down"]).home).toMatchObject({ posture: "LIE", seat: "sofa" }); expect(play(["Lie down"]).home.seat).toBe("bed");
    expect(play(["Turn on the TV", "Go to sleep"]).need).toBe("Turn off the TV."); expect(play(["Turn on the radio", "Go to sleep"]).need).toBe("Turn off the radio.");
    const z = play(["Go to sleep"]); expect(z.home).toMatchObject({ asleep: true, posture: "LIE", seat: "bed" });
    expect(doCommand(z.home, commandOf("DANCE")!, env)).toMatchObject({ ok: false, act: "sleep", need: "Wake up." }); expect(settle(z.home).doing).toBe("Zzz…");
    const up = play(["Wake up"], z.home); expect(up.home).toMatchObject({ asleep: false, posture: "SIT", seat: "bed" }); expect(play(["Wake up"], up.home).line).toBe("I'm standing up."); expect(play(["Wake up"]).line).toBe("I'm awake.");
    expect(play(["Take a rest"]).home.seat).toBe("sofa"); expect(play(["Sit on the bed", "Take a rest"]).go).toBeNull();
    expect(play(["Read a book"], NEW_HOME, night)).toMatchObject({ need: "Turn on the lamp." }); expect(play(["Study English"], NEW_HOME, night).need).toBe("Turn on the lamp."); expect(play(["Turn on the lamp", "Read a book"], NEW_HOME, night).ok).toBe(true);
    expect(play(["Take a bath"]).home).toMatchObject({ seat: "bath" }); expect(play(["Take a bath", "Turn on the lamp"]).home.posture).toBe("STAND");
    expect(settle(play(["Sit on the sofa", "Sing a song"]).home).doing).toBe("I'm sitting on the sofa."); expect(settle(play(["Study English"]).home).doing).toBe("I'm sitting on the chair."); expect(settle(play(["Lie on the carpet"]).home).doing).toBe("I'm lying on the carpet."); expect(settle(play(["Take a bath"]).home).doing).toBe("I'm taking a bath."); expect(settle(NEW_HOME).doing).toBe("I'm waiting for you.");
  });
  it("hỏi đáp dùng giờ, thời tiết và cảm giác thật", () => {
    expect(play(["What time is it?"], NEW_HOME, { ...env, hour: 7.2 }).line).toBe("It's ten past seven."); expect(play(["How is the weather?"], NEW_HOME, { ...env, weather: "RAINY" }).line).toBe("It's raining."); expect(play(["Dance", "What are you doing?"]).line).toBe("I'm dancing.");
    expect(play(["Look out of the window"]).line).toBe("I'm looking out of the window. It's sunny."); expect(play(["Look at the clock"]).line).toContain("It's ten o'clock."); expect(play(["Look in the mirror"]).line).toContain("I'm happy!");
    for (const [hour, hi] of [[8, "Good morning!"], [14, "Hello!"], [19, "Good evening!"], [2, "Good evening!"]] as const) expect(play(["Hello"], NEW_HOME, { ...env, hour }).line).toBe(hi);
    expect(play(["How are you?"], NEW_HOME, { ...env, needs: { ...FULL_NEEDS, fun: 10 } })).toMatchObject({ line: "I'm sad.", act: "cry" }); expect(play(["How are you?"], NEW_HOME, { ...env, needs: { ...FULL_NEEDS, food: 10 } })).toMatchObject({ line: "I'm hungry.", act: "think" }); expect(play(["How are you?"]).act).toBe("smile");
    expect(play(["Where is the guitar?"])).toMatchObject({ line: "It's here.", go: "guitar" }); expect(play(["Where is the milk?"]).line).toBe("It's in the fridge."); expect(play(["Where is the soup?"]).ok).toBe(false);
    expect(play(["Go outside"]).need).toBe("Open the door."); expect(play(["Open the door", "Go outside"])).toMatchObject({ ok: true, act: "out" }); expect(play(["Good job"]).act).toBe("jump"); expect(play(["Sit down", "Good job"]).home.posture).toBe("STAND");
  });
  it("giờ và thời tiết đọc thành câu", () => {
    expect([0, 12, 7, 7.5, 7.34, 7.7, 7.85, 23.9].map(timeWords)).toEqual(["It's twelve o'clock.", "It's twelve o'clock.", "It's seven o'clock.", "It's half past seven.", "It's twenty past seven.", "It's twenty to eight.", "It's ten to eight.", "It's ten to twelve."]);
    expect(weatherWords("WINDY")).toBe("It's windy."); expect(weatherWords("CLOUDY")).toBe("It's cloudy.");
  });
});

describe("cảm xúc và gợi ý", () => {
  const n = (o: Partial<Needs>): Needs => ({ energy: 80, food: 80, hygiene: 80, fun: 80, ...o });
  it("cảm giác theo nhu cầu thấp nhất; no đủ thì vui", () => {
    expect([n({}), n({ food: 20 }), n({ energy: 20 }), n({ hygiene: 20 }), n({ fun: 20 }), n({ fun: 40 }), n({ energy: 40 }), n({ food: 40 }), n({ hygiene: 40 }), { energy: 50, food: 50, hygiene: 60, fun: 60 }].map((x) => feelingOf(x).id)).toEqual(["HAPPY", "HUNGRY", "SLEEPY", "DIRTY", "SAD", "BORED", "TIRED", "HUNGRY", "DIRTY", "OK"]);
    expect(feelingOf(n({}), play(["Run around"]).home).id).toBe("THIRSTY"); expect(feelingOf(n({}), play(["Run around", "Open the fridge", "Take the water", "Drink the water"]).home).id).toBe("HAPPY");
  });
  it("gợi ý dẫn dần tới việc Lucy đang cần, không trùng, luôn làm được hoặc là bước kế tiếp", () => {
    const hungry: Env = { ...env, needs: n({ food: 10 }) }; let h = NEW_HOME; const said: string[] = [];
    for (let i = 0; i < 3; i++) { const c = suggest(h, hungry)[0]!; said.push(c.say); h = doCommand(h, c, hungry).home; }
    expect(said).toEqual(["Open the fridge.", "Take the bread.", "Eat the bread."]);
    for (const [k, start] of [NEW_HOME, h, { ...NEW_HOME, tv: true, seat: "sofa", posture: "SIT" as const }, { ...NEW_HOME, radio: true, door: true, refrigerator: true, meal: "lunch", table: [{ w: "rice", cooked: true }] }, { ...NEW_HOME, hand: { w: "milk", cooked: false } }].entries()) for (let turn = 0; turn < 12; turn++) {
      const list = suggest(start, turn % 2 ? night : env, 6, turn); expect(list, String(k)).toHaveLength(6); expect(new Set(list.map(keyOf)).size).toBe(6); for (const c of list) expect(doCommand(start, c, turn % 2 ? night : env).ok, c.say).toBe(true);
    }
    expect(suggest({ ...NEW_HOME, asleep: true }, env).map((c) => c.say)).toEqual(["Wake up."]);
  });
});

describe("thử thách ra lệnh", () => {
  it("mỗi lượt đủ câu, không trùng động từ; cùng seed ra cùng đề; câu chuẩn chấm đúng", () => {
    for (let s = 0; s < 200; s++) { const o = buildOrders(s, 5); expect(o).toHaveLength(5); expect(new Set(o.map((c) => c.say.split(" ").slice(0, 2).join(" "))).size).toBe(5); for (const c of o) { expect(gradeOrder(c.say, keyOf(c)), c.say).toBe(true); expect(orderWord(c)).toBe(c.x ?? c.words[0]); } }
    expect(buildOrders(7, 5)).toEqual(buildOrders(7, 5)); expect(buildOrders(7, 5)).not.toEqual(buildOrders(8, 5));
  });
  it("sai giới từ/động từ là sai; quên mạo từ hay gõ nhầm một chữ thì không trừ", () => {
    expect(gradeOrder("sit on sofa", "SIT:sofa")).toBe(true); expect(gradeOrder("sit on the sofe", "SIT:sofa")).toBe(true); expect(gradeOrder("sit in the sofa", "SIT:sofa")).toBe(false); expect(gradeOrder("open the TV", "ON:television")).toBe(false); expect(gradeOrder("dance", "SING")).toBe(false); expect(gradeOrder("", "SING")).toBe(false); expect(gradeOrder("make some soup", "COOK:soup")).toBe(true);
  });
});

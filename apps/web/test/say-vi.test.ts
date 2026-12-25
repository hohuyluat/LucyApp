import { describe, expect, it } from "vitest";
import { afterWords, buildOrders, COMMANDS, doCommand, feelingOf, gradeOrder, keyOf, NEW_HOME, parseCommand, replyTo, settle, WEATHERS, type Env, type Home, type Needs } from "@lucy/game-engine";
import { GROUPED } from "@/components/life/Command";
import { commandVi, lineVi, SAY_KEYS } from "@/lib/say-vi";
import { lookup } from "@/i18n";

const needs = (o: Partial<Needs> = {}): Needs => ({ energy: 80, food: 80, hygiene: 80, fun: 80, ...o });
const raw = (w: string) => ({ w, cooked: false }), done = (w: string) => ({ w, cooked: true });
/** Đủ kiểu tình huống trong nhà để gom mọi câu Lucy có thể nói. */
const HOMES: Home[] = [
  NEW_HOME, { ...NEW_HOME, refrigerator: true }, { ...NEW_HOME, refrigerator: true, hand: raw("fish") }, { ...NEW_HOME, hand: done("egg") }, { ...NEW_HOME, hand: raw("apple"), refrigerator: true }, { ...NEW_HOME, hand: done("tea") }, { ...NEW_HOME, hand: raw("book") },
  { ...NEW_HOME, tv: true, volume: 3 }, { ...NEW_HOME, tv: true, volume: 0 }, { ...NEW_HOME, radio: true }, { ...NEW_HOME, lamp: true, window: true, door: true, box: true },
  { ...NEW_HOME, table: ["egg", "milk", "bread", "apple"].map(raw), hand: raw("fish") }, { ...NEW_HOME, table: ["bread", "egg", "milk"].map(done), meal: "breakfast" }, { ...NEW_HOME, table: ["rice", "fish", "water"].map(done), meal: "lunch" }, { ...NEW_HOME, table: ["soup", "chicken", "juice"].map(done), meal: "dinner" },
  ...(["sofa", "chair", "desk", "bed", "carpet", "bath"] as const).map((seat) => ({ ...NEW_HOME, posture: "SIT" as const, seat })), ...(["sofa", "bed", "carpet"] as const).map((seat) => ({ ...NEW_HOME, posture: "LIE" as const, seat })), { ...NEW_HOME, posture: "LIE", seat: "bed", asleep: true },
];

describe("nghĩa tiếng Việt của câu lệnh và lời Lucy", () => {
  it("mọi câu lệnh có nghĩa riêng, và nằm đúng một nhóm trong danh sách", () => {
    for (const c of COMMANDS) { const v = commandVi(c); expect(v, c.say).not.toMatch(/life\.|[{}]/); expect(v.length).toBeGreaterThan(2); }
    const ids = [...new Set(COMMANDS.map((c) => c.id))];
    expect([...GROUPED].sort()).toEqual(ids.sort());
    for (const k of SAY_KEYS) expect(lookup(`life.say.${k}`), k).toBeTruthy();
  });
  it("mọi câu Lucy nói được đều dịch được", () => {
    const lines = new Set<string>(), miss: string[] = [];
    for (const h of HOMES) {
      lines.add(settle(h).doing);
      for (const hour of [0.2, 7.5, 12.7, 19, 22]) for (const weather of WEATHERS) for (const n of [needs(), needs({ energy: 10 }), needs({ food: 10 }), needs({ hygiene: 10 }), needs({ fun: 10 }), needs({ energy: 40 }), needs({ fun: 40 }), needs({ energy: 60, food: 60, hygiene: 60, fun: 60 })]) {
        const env: Env = { needs: n, hour, weather };
        lines.add(feelingOf(n, h).say); lines.add(feelingOf(n, { thirsty: true }).say);
        for (const c of COMMANDS) { const d = doCommand(h, c, env); lines.add(d.line); lines.add(d.home.doing); const a = afterWords(c, "OK", n, d.home); if (a) lines.add(a.say); }
      }
    }
    for (let i = 0; i < 144; i++) lines.add(doCommand(NEW_HOME, COMMANDS.find((c) => c.id === "TIME")!, { needs: needs(), hour: i / 6 + 0.01, weather: "SUNNY" }).line);
    for (const s of ["mở cửa", "eat", "eat the sofa", "don't sit", "xylophone", "the sofa"]) { const p = parseCommand(s); if (p.kind !== "OK") lines.add(replyTo(p)); }
    lines.add("Good evening! I'm hungry."); lines.add("I'm full."); lines.add("Thank you!");
    for (const l of lines) { const v = lineVi(l); if (!v || /life\.|[{}]/.test(v)) miss.push(l); }
    expect(miss).toEqual([]); expect(lines.size).toBeGreaterThan(200);
    expect([lineVi("I'm sleeping."), lineVi("I'm sitting on the sofa."), lineVi("I'm lying on the bed."), lineVi("I'm coming.")]).toEqual(["Mình đang ngủ.", "Mình đang ngồi trên ghế sofa.", "Mình đang nằm trên giường.", "Mình tới ngay đây."]);
    expect(lineVi("I'm looking at the clock. It's ten past seven.")).toBe("Mình đang nhìn đồng hồ. Bây giờ là 7 giờ 10."); expect(lineVi("The fridge is already open.")).toBe("Tủ lạnh đang mở sẵn rồi."); expect(lineVi("My hands are full. I have an apple.")).toBe("Tay mình đang bận rồi. Mình đang cầm quả táo."); expect(lineVi("Câu lạ.")).toBe("");
  });
  it("đề thử thách: nghĩa tiếng Việt chỉ ứng với một câu lệnh, và câu chuẩn luôn được chấm đúng", () => {
    const byVi = new Map<string, Set<string>>();
    for (const c of COMMANDS) { if (c.id === "MAKE" && c.x === "soup") continue; const v = commandVi(c); byVi.set(v, (byVi.get(v) ?? new Set()).add(keyOf(c))); }
    for (let seed = 1; seed < 1500; seed++) for (const c of buildOrders(seed, 5)) { expect([...byVi.get(commandVi(c))!], commandVi(c)).toEqual([keyOf(c)]); expect(gradeOrder(c.say, keyOf(c)), c.say).toBe(true); }
  });
});

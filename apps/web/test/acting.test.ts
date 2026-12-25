import { describe, expect, it } from "vitest";
import { COMMANDS, doCommand, NEW_HOME, type Act, type FeelingId } from "@lucy/game-engine";
import { AT_BEAK, BITE, blendRig, lasts, rest, rigAt, SIP, STAYS, touchAt, type ActId, type Moment, type Rig } from "@/components/three/acting";

const ACTS: ActId[] = ["idle", "go", "around", "run", "sit", "lie", "sleep", "jump", "dance", "sing", "laugh", "smile", "cry", "wave", "hug", "talk", "look", "press", "watch", "listen", "open", "take", "put", "eat", "drink", "cook", "wash", "bath", "brush", "clean", "sweep", "water", "read", "study", "guitar", "out", "shake", "nod", "think", "cheer", "fly", "mourn"];
const FEELS: FeelingId[] = ["HAPPY", "OK", "HUNGRY", "THIRSTY", "SLEEPY", "TIRED", "DIRTY", "SAD", "BORED"];
const at = (act: ActId, t: number, o: Partial<Moment> = {}): Rig => rigAt({ act, t, now: t + 10.5, feel: "OK", run: 0, stride: 0, air: false, talk: false, sit: false, lie: false, ...o });
const flat = (r: Rig) => Object.values(r).flat() as number[];
const far = (a: Rig, b: Rig) => Math.max(...flat(a).map((v, i) => Math.abs(v - flat(b)[i]!)));

describe("diễn xuất của Lucy", () => {
  it("mọi việc, mọi cảm giác, mọi lúc: dáng hợp lệ, cánh với tới được", () => {
    for (const act of ACTS) for (const feel of FEELS) for (let t = 0; t < 10; t += 0.23) {
      const r = at(act, t, { feel });
      for (const v of flat(r)) expect(Number.isFinite(v), `${act}/${feel}@${t}`).toBe(true);
      expect(r.lid, act).toBeGreaterThanOrEqual(0); expect(r.lid, act).toBeLessThanOrEqual(1.2); expect(r.mouth, act).toBeLessThanOrEqual(1.25);
      for (const p of [r.l, r.r]) expect(Math.hypot(p[0] - Math.sign(p[0]) * 0.5, p[1] - 0.95, p[2]), `${act}/${feel}@${t.toFixed(2)} ${p}`).toBeLessThan(1.25);
    }
  });
  it("tay không bị kéo dài quá tầm với, kể cả lúc đang cầm đồ", () => {
    for (const act of ACTS) for (const hold of [false, true]) for (const run of [0, 1]) for (let t = 0; t < 10; t += 0.31) { const r = at(act, t, { hold, run, stride: t * 9, feel: "HUNGRY" }); for (const [p, d] of [[r.l, -1], [r.r, 1]] as const) expect(Math.hypot(p[0] - d * 0.235, p[1] - 0.825, p[2]), `${act}@${t}`).toBeLessThan(0.6); }
  });
  it("đi bộ: tay đánh ngược chân cùng bên, thân không lắc ngang", () => {
    for (let s = 0; s < 6.3; s += 0.2) { const r = at("go", 1, { run: 0.72, stride: s }); expect(Math.abs(r.roll)).toBeLessThan(0.03); if (Math.sin(s) > 0.3) expect(r.r[2]).toBeGreaterThan(r.l[2]); if (Math.sin(s) < -0.3) expect(r.l[2]).toBeGreaterThan(r.r[2]); }
  });
  it("mỗi việc nhìn khác hẳn đứng yên", () => {
    for (const act of ACTS) { if (["idle", "go", "around", "run"].includes(act)) continue; let d = 0; for (let t = 0.2; t < 6; t += 0.2) d = Math.max(d, far(at(act, t), rest())); expect(d, act).toBeGreaterThan(0.25); }
    for (const feel of FEELS.filter((f) => f !== "OK")) { let d = 0; for (let t = 0; t < 9; t += 0.2) d = Math.max(d, far(at("idle", t, { feel }), at("idle", t))); expect(d, feel).toBeGreaterThan(0.1); }
  });
  it("vui thì cười, buồn thì chảy nước mắt, ngủ thì nhắm mắt, ăn thì đưa lên tận miệng", () => {
    expect(at("laugh", 1).squint).toBeGreaterThan(0.8); expect(at("cry", 1).tears).toBe(1); expect(at("sleep", 1).lid).toBe(1);
    expect(Math.max(...Array.from({ length: 40 }, (_, i) => at("idle", i * 0.2, { feel: "SAD" }).tears))).toBeGreaterThan(0.9);
    const bite = at("eat", AT_BEAK).hold; expect(Math.hypot(bite[0], bite[1] - 1.1, bite[2] - 0.46)).toBeLessThan(0.12);
    expect(at("drink", 1.2).tip).toBeLessThan(-0.8);
  });
  it("cầm đồ mà đứng yên thì cánh giữ món đồ trước bụng", () => { const r = at("idle", 1, { hold: true }); expect(Math.hypot(r.r[0] - r.hold[0], r.r[1] - r.hold[1], r.r[2] - r.hold[2])).toBeLessThan(0.2); });
  it("mọi việc trong nhà đều có thời lượng; đồ vật đổi trước khi diễn xong", () => {
    const acts = new Set<Act>(COMMANDS.map((c) => doCommand({ ...NEW_HOME, tv: true, radio: true, refrigerator: true, door: true }, c, { needs: { energy: 80, food: 80, hygiene: 80, fun: 80 }, hour: 12, weather: "SUNNY" }).act));
    for (const a of acts) { expect(lasts(a), a).toBeGreaterThan(0); expect(touchAt(a), a).toBeLessThan(lasts(a)); }
    for (const a of STAYS) expect(lasts(a)).toBeGreaterThan(0); expect(AT_BEAK).toBeLessThan(BITE); expect(SIP).toBeGreaterThan(1);
  });
  it("chuyển dáng đi từ dáng cũ tới dáng mới", () => { const a = at("sit", 1), b = at("wave", 1), m = blendRig(a, b, 0.5); expect(m.r[1]).toBeCloseTo((a.r[1] + b.r[1]) / 2, 5); expect(blendRig(a, b, 1)).toBe(b); });
});

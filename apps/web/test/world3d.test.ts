import { describe, expect, it } from "vitest";
import { blockColor } from "@/components/three/Blocks";
import { NPCS, npcSlot } from "@lucy/game-engine";
import { spawnBody, stepBody } from "@/components/three/Folk";
import { autoSpeed, BENCHES, dayLook, insideOf, strollAt, TOWN_AT, byUnlock, clampToPlaza, followCam, FOUNTAIN, placePlots, plots, relMove, walkBy, skyAt, stepToward, WALK_LIMIT, type Vec2 } from "@/components/three/layout";
import { PETS, WEAR } from "@/components/three/Owl";
import { TRY_ON } from "@/lib/wearables";
import { decideView } from "@/lib/view3d";

const len = (p: Vec2) => Math.hypot(p.x, p.z);

describe("chọn 2D/3D", () => {
  const base = { flag: true, reduced: false, webgl: true, pref: null } as const;
  it("mặc định là 3D; chọn đồ họa nhẹ thì 2D", () => {
    expect(decideView(base)).toEqual({ available: true, on: true });
    expect(decideView({ ...base, pref: "3d" }).on).toBe(true);
    expect(decideView({ ...base, pref: "2d" })).toEqual({ available: true, on: false });
  });
  it("tắt cờ, giảm chuyển động hoặc không có WebGL → luôn 2D dù đã chọn 3D", () => {
    for (const o of [{ flag: false }, { reduced: true }, { webgl: false }]) expect(decideView({ ...base, pref: "3d", ...o })).toEqual({ available: false, on: false });
  });
});

describe("bố cục thị trấn", () => {
  it("mọi số vùng 0–14: nhà không chồng nhau, cửa nằm trong vùng đi được, chừa trống phía camera", () => {
    for (let n = 0; n <= 14; n++) {
      const ps = plots(n);
      expect(ps).toHaveLength(n);
      ps.forEach((a, i) => {
        expect(len(a.door)).toBeLessThan(WALK_LIMIT);
        expect(a.z, `lô ${i}/${n}`).toBeLessThan(12);
        for (const b of ps.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(5);
      });
    }
  });
  it("xếp theo level mở khóa, giữ thứ tự gốc khi bằng nhau", () => {
    expect(byUnlock([{ id: "a", min_level: 3 }, { id: "b", min_level: 1 }, { id: "c", min_level: 1 }]).map((z) => z.id)).toEqual(["b", "c", "a"]);
  });
  it("từ mọi điểm đều tới được mọi cửa, không đi xuyên đài phun nước, không quá ~2,5 giây", () => {
    const starts: Vec2[] = [];
    for (let a = 0; a < 24; a++) for (const r of [FOUNTAIN, 6, WALK_LIMIT]) starts.push({ x: Math.sin((a * Math.PI) / 12) * r, z: Math.cos((a * Math.PI) / 12) * r });
    for (const s of starts) for (const { door } of plots(9)) {
      let p = s, t = 0;
      const v = autoSpeed(Math.hypot(door.x - s.x, door.z - s.z));
      while ((p.x !== door.x || p.z !== door.z) && t < 5) { p = stepToward(p, door, v / 60); t += 1 / 60; expect(len(p)).toBeGreaterThan(FOUNTAIN - 0.05); }
      expect(t).toBeLessThan(2.5);
    }
  });
  it("clampToPlaza đưa điểm ngoài/giữa đài phun nước về chỗ hợp lệ", () => {
    for (const p of [{ x: 0, z: 0 }, { x: 0.5, z: 0 }, { x: 50, z: -50 }]) { const r = len(clampToPlaza(p)); expect(r).toBeGreaterThan(FOUNTAIN - 1e-9); expect(r).toBeLessThan(WALK_LIMIT + 1e-9); }
    expect(clampToPlaza({ x: 5, z: 5 })).toEqual({ x: 5, z: 5 });
  });
});

describe("thế giới toàn màn hình", () => {
  it("cửa hàng/nhà Lucy/khu trò chơi không chồng lên nhà nào dù có bao nhiêu vùng", () => {
    const ps = placePlots();
    for (let n = 0; n <= 14; n++) for (const [i, a] of ps.entries()) for (const b of [...plots(n), ...ps.slice(i + 1)]) expect(Math.hypot(a.x - b.x, a.z - b.z), `${n} vùng`).toBeGreaterThan(6);
    for (const p of ps) expect(len(p.door)).toBeLessThan(WALK_LIMIT);
  });
  it("camera luôn ở sau lưng, không lùi vào giữa các tòa nhà, thiếu chỗ thì lên cao", () => {
    for (let a = 0; a < 12; a++) for (const r of [FOUNTAIN, 9, WALK_LIMIT]) for (let y = 0; y < 12; y++) {
      const p = { x: Math.sin(a * 0.5236) * r, z: Math.cos(a * 0.5236) * r }, yaw = y * 0.5236, c = followCam(p, yaw, 0.44, 12.5);
      expect(len(c)).toBeLessThan(18);
      expect((c.x - p.x) * Math.sin(yaw) + (c.z - p.z) * Math.cos(yaw)).toBeGreaterThan(0);
      expect(c.y).toBeGreaterThan(5);
    }
    expect(followCam({ x: 0, z: WALK_LIMIT }, 0, 0.44, 12.5).y).toBeGreaterThan(followCam({ x: 0, z: 0 }, 0, 0.44, 12.5).y);
  });
  it("giữ phím đi thẳng vào đài phun nước (cả chính giữa) thì vòng qua, không kẹt", () => {
    for (const x of [-1, -0.01, 0, 0.01, 1]) {
      let p = { x, z: 6 };
      for (let i = 0; i < 300; i++) { p = walkBy(p, { x: 0, z: -1 }, 7 / 60); expect(Math.hypot(p.x, p.z)).toBeGreaterThanOrEqual(3.19); }
      expect(p.z).toBeLessThan(-10);
    }
  });
  it("phím đi theo hướng camera", () => {
    expect(relMove(0, -1, 0)).toMatchObject({ z: -1 });
    const m = relMove(0, -1, Math.PI / 2); // camera ở phía đông nhìn sang tây → tiến là đi về tây
    expect(m.x).toBeCloseTo(-1); expect(m.z).toBeCloseTo(0);
  });
  it("mọi giờ đều có bầu trời; đêm chỉ từ 19h tới 5h", () => {
    for (let h = 0; h < 24; h++) expect(skyAt(h).night, `${h}h`).toBe(h >= 19 || h < 5);
  });
  it("danh sách món thử được khớp với hình 3D đã dựng", () => {
    expect([...TRY_ON].sort()).toEqual([...Object.keys(WEAR), ...Object.keys(PETS)].sort());
  });
  it("chữ trắng đọc rõ trên mọi màu khối đáp án (≥ 4,5:1)", () => {
    const lum = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
    const cls = (c: string) => ({ contains: (x: string) => x === c });
    for (const c of ["", "good", "bad", "alt", "sel"]) for (const k of ["0", "1", "2", "3", "panel"]) expect(1.05 / (lum(blockColor(k, cls(c))) + 0.05), `${k} ${c}`).toBeGreaterThanOrEqual(4.5);
  });
});

describe("thế giới sống", () => {
  const W = ["SUNNY", "CLOUDY", "RAINY", "WINDY"] as const, HEX = /^#[0-9a-f]{6}$/;
  it("bầu trời: mọi giờ, mọi thời tiết đều ra màu hợp lệ và chuyển mượt, kể cả lúc qua nửa đêm", () => {
    const num = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    for (const w of W) for (let h = 0; h < 24; h += 0.25) {
      const a = dayLook(h, w), b = dayLook(h + 0.25, w);
      for (const k of ["top", "mid", "low", "sun", "light", "ground", "key"] as const) expect(a[k], `${k} ${h}`).toMatch(HEX);
      num(a.top).forEach((v, i) => expect(Math.abs(v - num(b.top)[i]!), `${w} ${h}`).toBeLessThan(a.night === b.night ? 40 : 90));
      expect(a.power).toBeGreaterThan(0.6); expect(a.stars).toBeGreaterThanOrEqual(0); expect(a.sunAt[1]).toBeGreaterThan(0.1);
    }
    expect(dayLook(12, "SUNNY").night).toBe(false); expect(dayLook(23, "SUNNY").night).toBe(true); expect(dayLook(-1, "SUNNY")).toEqual(dayLook(23, "SUNNY"));
    expect(dayLook(23, "SUNNY").stars).toBeGreaterThan(dayLook(23, "RAINY").stars);
  });
  it("ghế và chỗ đứng cạnh vật nằm trong vùng đi được, ghế không đè lên lửa trại hay đài phun nước", () => {
    for (const p of [...BENCHES, ...Object.values(TOWN_AT)]) { expect(len(p)).toBeLessThan(WALK_LIMIT + 0.1); expect(len(p)).toBeGreaterThan(FOUNTAIN); }
    for (const b of BENCHES) expect(Math.hypot(b.x - 6.4, b.z + 6.6)).toBeGreaterThan(2.6);
    for (const n of NPCS) for (let k = 0; k < 200; k++) { const p = strollAt(n.id, k); expect(len(p)).toBeGreaterThan(FOUNTAIN + 1); expect(len(p)).toBeLessThan(WALK_LIMIT); }
  });
  it("cư dân theo đúng lịch: ra khỏi nhà, dạo phố, vào nhà; không đi xuyên đài phun nước, không nhảy cóc", () => {
    const zones = ["TOEIC", "OFFICE", "LOGISTICS", "AIRPORT", "HOTEL", "RESTAURANT", "SHOPPING", "HEALTH", "INTERVIEW", "@ARCADE", "@HOUSE", "@SHOP"], ps = plots(zones.length), plotOf = (p: string) => ps[zones.indexOf(p)] ?? null;
    for (const n of NPCS) {
      let now = 1_800_000_000_000; const b = spawnBody(n, now, plotOf), seen = new Set<string>();
      for (let i = 0; i < 24 * 60 * 10; i++) { // một ngày game, mỗi nhịp 0,1 giây
        const p = { x: b.x, z: b.z }, was = b.where; now += 100; stepBody(b, n, now, 0.1, plotOf); seen.add(b.where);
        if (was !== "in") expect(Math.hypot(b.x - p.x, b.z - p.z), `${n.id} ${b.where}`).toBeLessThan(0.5); // 0,26 mỗi nhịp, thêm chút khi vòng qua mép đài phun nước
        if (b.where === "out") expect(len(b)).toBeGreaterThan(FOUNTAIN - 0.05);
        // đã đủ thời gian đi bộ thì phải ở đúng chỗ theo lịch
        const s = npcSlot(n, now); if (now - s.since > 30_000) expect(b.where === "in" ? b.place : "PLAZA", `${n.id} ${now}`).toBe(plotOf(s.place) ? s.place : "PLAZA");
      }
      expect([...seen].sort(), n.id).toEqual(["enter", "exit", "in", "out"]);
    }
  });
  it("vừa mở trò chơi: ai đang ở trong nhà thì ở sẵn trong nhà", () => { const p = plots(3)[0]!; expect(len(insideOf(p))).toBeGreaterThan(len(p.door)); });
});

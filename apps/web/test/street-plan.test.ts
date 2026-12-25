import { describe, expect, it } from "vitest";
import { STREET } from "@lucy/game-engine";
import { FOUNTAIN, SOLIDS } from "@/components/three/layout";
import { CAST } from "@/components/three/people";
import { pick, STAGES } from "@/components/three/street-plan";

describe("cảnh 3D của tình huống ngoài phố", () => {
  it("tình huống nào cũng có cảnh, có người hoặc vật để nhìn", () => { expect(Object.keys(STAGES).sort()).toEqual(STREET.map((s) => s.id).sort()); for (const s of Object.values(STAGES)) for (const c of s.cast) expect(CAST[c.look], c.look).toBeTruthy(); });
  it("mọi chỗ đứng ở mọi bước đều thoáng: không trong đài phun nước, đèn, ghế; không ai đứng chồng lên người chơi", () => {
    for (const [id, s] of Object.entries(STAGES)) for (let at = 0; at <= 4; at++) {
      const me = pick(s.me, at), all = [me, ...s.cast.map((c) => pick(c.at, at))];
      for (const p of all) { expect(Math.hypot(p.x, p.z), id).toBeGreaterThan(FOUNTAIN); for (const r of SOLIDS) expect(Math.hypot(p.x - r.x, p.z - r.z), `${id}@${at}`).toBeGreaterThanOrEqual(r.r); }
      for (const p of all.slice(1)) expect(Math.hypot(p.x - me.x, p.z - me.z), `${id}@${at}`).toBeGreaterThan(0.6);
    }
  });
});

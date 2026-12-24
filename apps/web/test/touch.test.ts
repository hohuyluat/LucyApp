import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LIFE_ACTS } from "@lucy/game-engine";
import { WORLD } from "@/server/world";

const src = (f: string) => readFileSync(join(__dirname, "../src/components/three", f), "utf8");
const words = (s: string) => new Set([...s.matchAll(/\bw(?:=|\s=\s)"([a-z]+)"/g)].map((m) => m[1]!));
/** Không có hình để chạm (bầu trời, hàng xóm = cư dân đi lại): học bằng nút trong bảng Đời sống. */
const LIST_ONLY = ["sky", "neighbor"];

describe("chạm để học từ", () => {
  it("mọi đồ vật trong danh sách từ đều có vật 3D để chạm", () => {
    const room = words(src("RoomProps.tsx") + src("ZoneRoom.tsx")), town = words(src("Town.tsx") + src("Weather.tsx")), home = words(src("HouseRoom.tsx"));
    town.add("sun").add("moon"); // chọn theo giờ trong Weather.tsx
    for (const w of ["desk", "chair", "lamp", "cup", "plant", "clock", "box"]) home.add(w);
    for (const [place, list] of Object.entries(WORLD.places)) {
      if (place === "ACTIONS" || place === "FOODS") continue;
      const have = place === "TOWN" ? town : place === "HOME" ? new Set([...home, ...words(src("RoomProps.tsx"))]) : room;
      expect(list.filter((w) => !have.has(w) && !LIST_ONLY.includes(w)), place).toEqual([]);
    }
  });
  it("mọi việc Lucy làm đều có động từ và danh từ học được", () => { const all = new Set(WORLD.words.map((w) => w.word)); for (const a of LIFE_ACTS) expect(a.words.filter((w) => !all.has(w)), a.id).toEqual([]); });
});

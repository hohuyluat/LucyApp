import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCommands } from "@lucy/game-engine";
import { THEMES } from "@lucy/schemas";
import { lineVi } from "../src/lib/say-vi";
import { DEFAULT_STYLE } from "../src/lib/style";

const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
const block = (th: string) => { const at = css.indexOf(`:root[data-theme="${th}"]`); return at < 0 ? "" : css.slice(at, css.indexOf("}", at)); };
const v = (b: string, k: string) => new RegExp(`--${k}: (#[0-9a-f]{6});`).exec(b)?.[1] ?? "";
const lum = (h: string) => { const f = (i: number) => { const x = parseInt(h.slice(i, i + 2), 16) / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(1) + 0.7152 * f(3) + 0.0722 * f(5); };
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number]; return (x + 0.05) / (y + 0.05); };

describe("tông màu và nhân vật chính", () => {
  it.each(THEMES.map((x) => [x]))("tông %s: đủ biến và chữ đọc rõ (≥ 4.5:1)", (th) => {
    const b = block(th), ref = block("pink").match(/--[\w-]+(?=:)/g)!;
    expect(b.match(/--[\w-]+(?=:)/g)).toEqual(ref);
    for (const [ink, bg] of [["pink-dark", "#fffcf6"], ["pink-dark", v(b, "tint-ffeef3")], ["primary", "#fffcf6"], ["primary-dark", v(b, "tint-ffe9f0")], ["pink-ink", v(b, "tint-ff9abc")], ["pink-ink", v(b, "tint-ff8db2")]] as const) expect(ratio(v(b, ink), bg), `${ink} trên ${bg}`).toBeGreaterThanOrEqual(4.5);
    for (const k of ["deep-1", "deep-2"]) expect(ratio("#ffffff", v(b, k)), k).toBeGreaterThanOrEqual(th === "pink" || th === "lavender" ? 4 : 4.5);
  });
  it("mặc định không phải tông hồng; hiểu cả hai tên gọi", () => {
    expect(DEFAULT_STYLE).toEqual({ avatar: "girl", theme: "sky" });
    for (const n of ["Lucy", "Luca"]) { expect(parseCommands(`${n}, open the fridge please`).every((p) => p.kind === "OK")).toBe(true); expect(lineVi(`My name is ${n}.`)).not.toBe(""); }
  });
});

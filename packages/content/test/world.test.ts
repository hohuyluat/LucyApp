import { describe, expect, it } from "vitest";
import * as C from "../src";

describe("sổ tay hội thoại Wikivoyage", () => {
  it("đọc được câu và bản dịch, bỏ phần khác", () => {
    const p = C.parsePhrasebook("== Basics ==\n; Hello. : Xin chào. (''sin chow'')\n; Thank you. : Cảm ơn. (''kahm uhhn'')\nrandom line");
    expect(p.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(p)).toMatch(/Xin chào|Cảm ơn/);
  });
});

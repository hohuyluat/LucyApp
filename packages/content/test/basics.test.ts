import { describe, expect, it } from "vitest";
import { importWordlist, parseCsv, parseCsvObjects, toCsv } from "../src";
import { ZONES } from "./fixtures";

describe("csv", () => {
  it("quotes, commas, newlines, escaped quotes, CRLF, BOM", () => {
    const t = '﻿a,b,c\r\n1,"x, y","he said ""hi"""\r\n"line\nbreak",2,3\r\n\r\n';
    expect(parseCsv(t)).toEqual([["a", "b", "c"], ["1", "x, y", 'he said "hi"'], ["line\nbreak", "2", "3"]]);
  });
  it("roundtrip with toCsv", () => {
    const rows = [["a", "b,c", 'd"e'], ["1", null, 3]] as (string | number | null)[][];
    expect(parseCsv(toCsv(rows))).toEqual([["a", "b,c", 'd"e'], ["1", "", "3"]]);
  });
  it("objects", () => {
    expect(parseCsvObjects("x,y\n1,2\n").records[0]).toEqual({ line: 2, data: { x: "1", y: "2" } });
  });
});

describe("importWordlist (US-2.2)", () => {
  const head = "word,pos,meaning_vi,zone,difficulty,visual_hint,family_noun,family_verb,family_adj,family_adv,reply_group\n";
  it("imports valid rows, flags per-line errors and global duplicates", () => {
    const csv = head + [
      "Shipment,noun,lô hàng,LOGISTICS,2,📦,shipment,ship,,,object",
      "ship,verb,vận chuyển,LOGISTICS,2,,,,,,action",
      "shipment,noun,trùng,LOGISTICS,2,,,,,,",
      "foo,xyz,x,LOGISTICS,2,,,,,,",
      "bar,noun,,LOGISTICS,2,,,,,,",
      "baz,noun,x,MARS,2,,,,,,",
      "qux,noun,x,OFFICE,9,,,,,,",
    ].join("\n");
    const r = importWordlist(csv, ZONES, 45);
    expect(r.rows.map((x) => x.word)).toEqual(["shipment", "ship"]);
    expect(r.rows[0]!.family.verb).toBe("ship");
    expect(r.errors.map((e) => e.line)).toEqual([4, 5, 6, 7, 8]);
    expect(r.errors[0]!.message).toMatch(/trùng/);
    expect(r.perZone).toEqual({ LOGISTICS: 2 });
    expect(r.zoneWarnings.length).toBe(3);
  });
  it("missing required column → single error", () => {
    expect(importWordlist("word,pos\nx,noun", ZONES).errors[0]!.message).toMatch(/Thiếu cột/);
  });
});

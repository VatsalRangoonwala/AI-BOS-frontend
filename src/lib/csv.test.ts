import { describe, expect, it } from "vitest";

import {
  formatLocalDateISO,
  resolveDateBounds,
} from "@/components/analytics/analytics-range-provider";
import { buildCsvContent, escapeCsvCell } from "./csv";

describe("csv helpers", () => {
  it("escapes CSV delimiters and neutralizes formula injection prefixes", () => {
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe(`"'=SUM(A1:A2)"`);
    expect(escapeCsvCell("+cmd|' /C calc'!A0")).toBe(
      `"'+cmd|' /C calc'!A0"`
    );
    expect(escapeCsvCell("-100")).toBe(`"'-100"`);
    expect(escapeCsvCell("@HYPERLINK")).toBe(`"'@HYPERLINK"`);
    expect(escapeCsvCell('Acme "Retail", LLP')).toBe(`"Acme ""Retail"", LLP"`);
    expect(escapeCsvCell(null)).toBe("");
    expect(escapeCsvCell(4200)).toBe("4200");
  });

  it("builds CRLF CSV lines consistently", () => {
    const csv = buildCsvContent(
      ["Customer", "Balance"],
      [
        ["Priya Stores", 1250],
        ["=Evil", 0],
      ]
    );
    expect(csv).toBe(`Customer,Balance\r\nPriya Stores,1250\r\n"'=Evil",0`);
  });
});

describe("resolveDateBounds", () => {
  it("computes local calendar bounds for preset and custom analytics ranges", () => {
    const ref = new Date(2026, 10, 15, 14, 30, 0); // 15 Nov 2026 local
    expect(formatLocalDateISO(ref)).toBe("2026-11-15");

    expect(resolveDateBounds("today", "", "", ref)).toMatchObject({
      from: "2026-11-15",
      to: "2026-11-15",
    });
    expect(resolveDateBounds("last-7-days", "", "", ref)).toMatchObject({
      from: "2026-11-09",
      to: "2026-11-15",
    });
    expect(resolveDateBounds("this-month", "", "", ref)).toMatchObject({
      from: "2026-11-01",
      to: "2026-11-15",
    });
    expect(resolveDateBounds("this-year", "", "", ref)).toMatchObject({
      from: "2026-01-01",
      to: "2026-11-15",
    });
    expect(
      resolveDateBounds("custom", "2026-11-10", "2026-11-01", ref)
    ).toEqual({
      from: undefined,
      to: undefined,
      customRangeValid: false,
    });
    expect(
      resolveDateBounds("custom", "2026-11-01", "2026-11-10", ref)
    ).toEqual({
      from: "2026-11-01",
      to: "2026-11-10",
      customRangeValid: true,
    });
  });
});

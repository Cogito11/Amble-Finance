import { describe, expect, it } from "vitest";
import { addFrequency, generateBillOccurrences } from "../Amble/state/planning";
import { seededRandom } from "./helpers";

// The original, step-by-step walk from the first due date (without the old 500-step cap), as the reference.
function walk(bill, rangeStart, rangeEnd) {
  const out = [];
  const anchor = bill.anchorDay || Number(bill.dueDate.slice(8, 10));
  let cursor = bill.dueDate;
  for (let i = 0; i < 20000; i++) {
    if (bill.endDate && cursor > bill.endDate) break;
    if (cursor > rangeEnd) break;
    if (cursor >= rangeStart) out.push({ billId: bill.id, dateKey: cursor });
    if (!bill.recurring) break;
    cursor = addFrequency(cursor, bill.frequency, anchor);
  }
  return out;
}

const pad = (n) => String(n).padStart(2, "0");
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

describe("generateBillOccurrences skips ahead but gives the same dates as stepping from the start", () => {
  it("matches the step-by-step walk across frequencies, anchor days, end dates and ranges", () => {
    const rnd = seededRandom(42);
    const freqs = ["weekly", "biweekly", "monthly", "quarterly", "semiannually", "yearly"];
    for (let n = 0; n < 1500; n++) {
      const dueY = 2008 + Math.floor(rnd() * 16);
      const bill = {
        id: "b", recurring: rnd() < 0.9, frequency: freqs[Math.floor(rnd() * freqs.length)],
        dueDate: iso(dueY, 1 + Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 28)),
        endDate: rnd() < 0.3 ? iso(dueY + 1 + Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 12), 15) : null,
      };
      if (rnd() < 0.25) bill.dueDate = iso(dueY, [1, 3, 5, 7, 8, 10, 12][Math.floor(rnd() * 7)], 31); // end-of-month anchors
      if (rnd() < 0.15) bill.anchorDay = 31;
      const sy = 2005 + Math.floor(rnd() * 25);
      const rangeStart = iso(sy, 1 + Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 28));
      const rangeEnd = iso(sy + Math.floor(rnd() * 3), 1 + Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 28));
      if (rangeEnd < rangeStart) continue;
      expect(generateBillOccurrences(bill, rangeStart, rangeEnd)).toEqual(walk(bill, rangeStart, rangeEnd));
    }
  });

  it("no longer loses a weekly bill that started more than ~9.6 years ago", () => {
    const bill = { id: "old", recurring: true, frequency: "weekly", dueDate: "2014-01-06" };
    const found = generateBillOccurrences(bill, "2026-12-01", "2026-12-31");
    expect(found.map((o) => o.dateKey)).toEqual(["2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]);
  });
});

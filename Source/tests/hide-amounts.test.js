import { afterEach, describe, expect, it } from "vitest";
import { areAmountsHidden, fmt, fmtCompactMoney, fmtPlain, maskAmount, setActiveCurrency, setAmountsHidden } from "../Amble/utils/format";

afterEach(() => {
  setAmountsHidden(false);
  setActiveCurrency("USD");
});

describe("Hide amounts", () => {
  it("is off to begin with, so amounts show as normal", () => {
    expect(areAmountsHidden()).toBe(false);
    expect(fmt(29310)).toBe("$29,310.00");
    expect(fmtCompactMoney(1500)).toBe("$1.5k");
  });

  it("replaces the number with ###.## whatever its size, so the length gives nothing away", () => {
    setAmountsHidden(true);
    expect(areAmountsHidden()).toBe(true);
    for (const n of [0, 5, 29310, 1234567.89, 1e9]) expect(fmt(n)).toBe("$###.##");
  });

  it("keeps the minus sign and the currency symbol", () => {
    setAmountsHidden(true);
    expect(fmt(-250.5)).toBe("-$###.##");
    setActiveCurrency("EUR");
    expect(fmt(1200)).toBe("€###.##");
    setActiveCurrency("GBP");
    expect(fmt(-3)).toBe("-£###.##");
    setActiveCurrency("BRL");
    expect(fmt(12)).toBe("R$###.##");
  });

  it("uses ### for currencies that have no decimal places", () => {
    setAmountsHidden(true);
    setActiveCurrency("JPY");
    expect(fmt(1200)).toBe("¥###");
    setActiveCurrency("KRW");
    expect(fmt(-50000)).toBe("-₩###");
  });

  it("hides the short labels on chart axes too", () => {
    setAmountsHidden(true);
    expect(fmtCompactMoney(1500)).toBe("$###");
    expect(fmtCompactMoney(-2000)).toBe("-$###");
    expect(fmtCompactMoney(800)).toBe("$###");
  });

  it("leaves no digit anywhere in a hidden amount", () => {
    setAmountsHidden(true);
    for (const n of [0, 0.01, 9.99, 100, 12345.67, -0.5, 1e9]) expect(fmt(n)).not.toMatch(/\d/);
  });

  it("shows the real amounts again when turned off", () => {
    setAmountsHidden(true);
    setAmountsHidden(false);
    expect(fmt(29310)).toBe("$29,310.00");
  });

  it("only treats a real true as on, so a damaged setting can't hide things by accident", () => {
    for (const bad of ["true", 1, null, undefined, {}]) {
      setAmountsHidden(bad);
      expect(areAmountsHidden()).toBe(false);
    }
  });

  it("offers the unmasked amount for things that are never displayed, like search text", () => {
    setAmountsHidden(true);
    expect(fmtPlain(1200)).toBe("$1,200.00");
  });

  it("only replaces the number in an amount", () => {
    expect(maskAmount("$1,234.50")).toBe("$###.##");
    expect(maskAmount("-$0.05")).toBe("-$###.##");
    expect(maskAmount("¥1,200", false)).toBe("¥###");
  });
});

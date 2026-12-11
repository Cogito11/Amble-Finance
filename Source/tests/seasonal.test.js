import { describe, expect, it } from "vitest";
import {
  activeAccents, defaultDynamicPrefs, easterOf, lunarNewYearOf, normalizeDynamicPrefs, previewDateFromSearch,
  taxCountdown, taxDayOf, thanksgivingOf,
} from "../Amble/utils/seasonal";

const on = (y, m, d) => activeAccents(new Date(y, m - 1, d));
const ymd = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()];

describe("floating holidays", () => {
  it("finds Thanksgiving (4th Thursday of November)", () => {
    expect(ymd(thanksgivingOf(2026))).toEqual([2026, 11, 26]);
    expect(ymd(thanksgivingOf(2027))).toEqual([2027, 11, 25]);
    expect(ymd(thanksgivingOf(2028))).toEqual([2028, 11, 23]);
    expect(ymd(thanksgivingOf(2023))).toEqual([2023, 11, 23]); // November 1st was a Wednesday
  });

  it("finds Easter Sunday", () => {
    expect(ymd(easterOf(2025))).toEqual([2025, 4, 20]);
    expect(ymd(easterOf(2026))).toEqual([2026, 4, 5]);
    expect(ymd(easterOf(2027))).toEqual([2027, 3, 28]);
    expect(ymd(easterOf(2038))).toEqual([2038, 4, 25]); // the latest possible
  });

  it("looks up Lunar New Year, including years where Intl's Chinese calendar is a day out", () => {
    expect(ymd(lunarNewYearOf(2026))).toEqual([2026, 2, 17]);
    expect(ymd(lunarNewYearOf(2027))).toEqual([2027, 2, 6]);
    expect(ymd(lunarNewYearOf(2028))).toEqual([2028, 1, 26]);
  });
});

describe("holiday windows", () => {
  const live = (y, m, d) => on(y, m, d).events;

  it("shows nothing on an ordinary day", () => {
    const quiet = on(2027, 5, 10);
    expect(quiet).toEqual({ events: [], logo: null, corner: null, card: null, title: null, shelf: [] });
  });

  it("runs Christmas from Dec 1 through Dec 26, inclusive", () => {
    expect(live(2026, 11, 30)).toEqual([]);
    expect(live(2026, 12, 1)).toEqual(["christmas"]);
    expect(live(2026, 12, 26)).toEqual(["christmas"]);
    expect(live(2026, 12, 27)).toEqual([]);
  });

  it("grows the pile of presents through December", () => {
    expect(on(2026, 12, 1).shelf).toEqual([{ art: "presents", count: 1 }]);
    expect(on(2026, 12, 8).shelf[0].count).toBe(1);
    expect(on(2026, 12, 9).shelf[0].count).toBe(2);
    expect(on(2026, 12, 16).shelf[0].count).toBe(2);
    expect(on(2026, 12, 17).shelf[0].count).toBe(3);
    expect(on(2026, 12, 26).shelf[0].count).toBe(3);
  });

  it("gives Christmas the santa hat, snow and holly", () => {
    expect(on(2026, 12, 10)).toMatchObject({ logo: "santaHat", corner: "snow", card: "holly", title: null });
  });

  it("runs Thanksgiving for the 14 days ending on the day", () => {
    expect(live(2027, 11, 11)).toEqual([]);
    expect(live(2027, 11, 12)).toEqual(["thanksgiving"]);
    expect(live(2027, 11, 25)).toEqual(["thanksgiving"]);
    expect(live(2027, 11, 26)).toEqual([]);
    expect(on(2027, 11, 20)).toMatchObject({ logo: "pilgrimHat", card: "leaves", shelf: [{ art: "cornucopia" }] });
  });

  it("moves Thanksgiving with the calendar", () => {
    expect(live(2026, 11, 13)).toEqual(["thanksgiving"]);
    expect(live(2026, 11, 12)).toEqual([]);
  });

  it("runs Halloween Oct 17-31 with the web in two places and a bat by the title", () => {
    expect(live(2027, 10, 16)).toEqual([]);
    expect(on(2027, 10, 17)).toMatchObject({ logo: "bat", corner: "cobweb", card: "cobweb", title: "bat", shelf: [{ art: "pumpkin" }] });
    expect(live(2027, 10, 31)).toEqual(["halloween"]);
    expect(live(2027, 11, 1)).toEqual([]);
  });

  it("opens New Year on Dec 30 and shows the coming year, then keeps the same year until Jan 2", () => {
    expect(live(2026, 12, 29)).toEqual([]);
    expect(on(2026, 12, 30)).toMatchObject({ events: ["newYear"], logo: "partyHat", corner: "confetti", shelf: [{ art: "newYear", year: 2027 }] });
    expect(on(2026, 12, 31).shelf).toEqual([{ art: "newYear", year: 2027 }]);
    expect(on(2027, 1, 1).shelf).toEqual([{ art: "newYear", year: 2027 }]);
    expect(live(2027, 1, 2)).toEqual(["newYear"]);
    expect(live(2027, 1, 3)).toEqual([]);
  });

  it("runs Lunar New Year from 2 days before through 5 days after, without touching the logo", () => {
    expect(live(2027, 2, 3)).toEqual([]);
    expect(on(2027, 2, 4)).toMatchObject({ events: ["lunarNewYear"], logo: null, corner: "lanterns", shelf: [{ art: "envelopes" }] });
    expect(live(2027, 2, 6)).toEqual(["lunarNewYear"]); // the day itself; Valentine's Day opens the next day
    expect(live(2027, 2, 11)).toEqual(expect.arrayContaining(["lunarNewYear"]));
    expect(live(2027, 2, 12)).toEqual(["valentines"]);
  });

  it("runs Valentine's Day Feb 7-14", () => {
    expect(live(2027, 2, 6)).toEqual(["lunarNewYear"]); // too early for Valentine's Day
    expect(on(2027, 2, 14)).toMatchObject({ events: ["valentines"], logo: "heart", corner: "smallHearts", shelf: [{ art: "twoHearts" }] });
    expect(live(2027, 2, 15)).toEqual([]);
  });

  it("runs St. Patrick's Day Mar 10-17", () => {
    expect(live(2027, 3, 9)).toEqual([]);
    expect(on(2027, 3, 10)).toMatchObject({ logo: "leprechaunHat", shelf: [{ art: "potOfGold" }] });
    expect(live(2027, 3, 17)).toEqual(["stPatricks"]);
    expect(live(2027, 3, 18)).toEqual([]);
  });

  it("runs Easter for the 7 days ending on Easter Sunday", () => {
    expect(live(2027, 3, 20)).toEqual([]);
    expect(on(2027, 3, 21)).toMatchObject({ logo: "bunnyEars", shelf: [{ art: "eggs" }] });
    expect(live(2027, 3, 28)).toEqual(["easter"]);
    expect(live(2027, 3, 29)).toEqual([]);
  });

  it("runs the Fourth of July Jun 29-Jul 5 with the banner in the corner", () => {
    expect(live(2027, 6, 28)).toEqual([]);
    expect(on(2027, 6, 29)).toMatchObject({ logo: "firework", corner: "bunting", shelf: [{ art: "fireworks" }] });
    expect(live(2027, 7, 5)).toEqual(["fourthOfJuly"]);
    expect(live(2027, 7, 6)).toEqual([]);
  });

  it("marks the first week of autumn Sep 20-26", () => {
    expect(live(2027, 9, 19)).toEqual([]);
    expect(on(2027, 9, 22)).toMatchObject({ logo: "mapleLeaf", shelf: [{ art: "leaves" }] });
    expect(live(2027, 9, 27)).toEqual([]);
  });

  it("is not affected by the time of day", () => {
    expect(activeAccents(new Date(2026, 11, 26, 23, 59, 59)).events).toEqual(["christmas"]);
    expect(activeAccents(new Date(2026, 11, 1, 0, 0, 1)).events).toEqual(["christmas"]);
  });
});

describe("overlapping holidays", () => {
  // An early Easter overlaps St. Patrick's Day (Easter 2008 was Mar 23, so its week opened Mar 16).
  it("gives the logo to the holiday whose day is nearest", () => {
    const day = on(2008, 3, 16);
    expect(day.events).toEqual(["stPatricks", "easter"]); // nearest first
    expect(day.logo).toBe("leprechaunHat"); // 1 day from Mar 17 versus 7 days from Easter
  });

  it("keeps both on the shelf, nearest first, and caps it at two", () => {
    const day = on(2008, 3, 16);
    expect(day.shelf).toEqual([{ art: "potOfGold" }, { art: "eggs" }]);
  });

  it("shares Lunar New Year and Valentine's Day: the heart pin always wins the logo, the nearer holiday the corner", () => {
    // 2027: Lunar New Year is Feb 6 (shown Feb 4-11) and Valentine's Day shows Feb 7-14.
    const early = on(2027, 2, 8);
    expect(early.events).toEqual(["lunarNewYear", "valentines"]);
    expect(early.logo).toBe("heart"); // Lunar New Year has no logo piece
    expect(early.corner).toBe("lanterns"); // 2 days from Lunar New Year, 6 from Valentine's
    expect(early.shelf).toEqual([{ art: "envelopes" }, { art: "twoHearts" }]);
    const late = on(2027, 2, 11);
    expect(late.corner).toBe("smallHearts"); // now 5 days from Lunar New Year, 3 from Valentine's
    expect(late.shelf).toEqual([{ art: "twoHearts" }, { art: "envelopes" }]);
  });
});

describe("Tax Day", () => {
  it("is April 15 when that is a weekday", () => {
    expect(ymd(taxDayOf(2024))).toEqual([2024, 4, 15]);
    expect(ymd(taxDayOf(2026))).toEqual([2026, 4, 15]);
    expect(ymd(taxDayOf(2027))).toEqual([2027, 4, 15]);
  });

  it("moves past weekends and DC's Emancipation Day, like the real deadline", () => {
    expect(ymd(taxDayOf(2022))).toEqual([2022, 4, 18]); // Apr 15 was Emancipation Day observed
    expect(ymd(taxDayOf(2023))).toEqual([2023, 4, 18]); // Apr 15 Saturday, Apr 17 Emancipation Day observed
    expect(ymd(taxDayOf(2028))).toEqual([2028, 4, 18]);
  });

  it("shows nothing before March 15", () => {
    expect(taxCountdown(new Date(2027, 2, 14))).toBeNull();
    expect(taxCountdown(new Date(2027, 0, 20))).toBeNull();
  });

  it("starts counting on March 15", () => {
    expect(taxCountdown(new Date(2027, 2, 15))).toEqual({ daysLeft: 31, dueLabel: "Apr 15", badge: "31d", label: "Tax Day is Apr 15 · 31 days left" });
  });

  it("counts down and uses the singular on the last day", () => {
    expect(taxCountdown(new Date(2027, 2, 25)).label).toBe("Tax Day is Apr 15 · 21 days left");
    expect(taxCountdown(new Date(2027, 3, 14))).toMatchObject({ daysLeft: 1, badge: "1d", label: "Tax Day is Apr 15 · 1 day left" });
  });

  it("says so on the day and disappears the day after", () => {
    expect(taxCountdown(new Date(2027, 3, 15, 23, 30))).toMatchObject({ daysLeft: 0, badge: "Today", label: "Tax Day is today" });
    expect(taxCountdown(new Date(2027, 3, 16))).toBeNull();
  });

  it("counts to the moved date when the 15th is not the deadline", () => {
    expect(taxCountdown(new Date(2028, 3, 15)).label).toBe("Tax Day is Apr 18 · 3 days left");
    expect(taxCountdown(new Date(2028, 3, 18)).label).toBe("Tax Day is today");
    expect(taxCountdown(new Date(2028, 3, 19))).toBeNull();
  });
});

describe("preferences", () => {
  it("starts with everything on", () => {
    expect(defaultDynamicPrefs()).toEqual({ holidayAccents: true, taxCountdown: true });
  });

  it("keeps saved choices and fills in anything missing", () => {
    expect(normalizeDynamicPrefs({ holidayAccents: false })).toEqual({ holidayAccents: false, taxCountdown: true });
    expect(normalizeDynamicPrefs({ holidayAccents: true, taxCountdown: false })).toEqual({ holidayAccents: true, taxCountdown: false });
  });

  it("ignores damaged saves and unknown keys", () => {
    expect(normalizeDynamicPrefs(null)).toEqual(defaultDynamicPrefs());
    expect(normalizeDynamicPrefs("nope")).toEqual(defaultDynamicPrefs());
    expect(normalizeDynamicPrefs({ holidayAccents: "no", taxCountdown: 0, greeting: false })).toEqual(defaultDynamicPrefs());
  });
});

describe("preview date (development only)", () => {
  it("is read from the query string in development", () => {
    const date = previewDateFromSearch("?previewDate=2026-10-25", true);
    expect(ymd(date)).toEqual([2026, 10, 25]);
    expect(ymd(previewDateFromSearch("?x=1&previewDate=2027-02-06&y=2", true))).toEqual([2027, 2, 6]);
  });

  it("is ignored in a production build", () => {
    expect(previewDateFromSearch("?previewDate=2026-10-25", false)).toBeNull();
  });

  it("rejects impossible or malformed dates", () => {
    expect(previewDateFromSearch("?previewDate=2026-02-30", true)).toBeNull();
    expect(previewDateFromSearch("?previewDate=tomorrow", true)).toBeNull();
    expect(previewDateFromSearch("", true)).toBeNull();
    expect(previewDateFromSearch(undefined, true)).toBeNull();
  });
});

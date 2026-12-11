import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BillYearGrid } from "../Amble/components/views/BillYearGrid";
import { PlanView } from "../Amble/components/views/PlanView";
import { buildYearGrid, generateBillOccurrences, yearCellState } from "../Amble/state/planning";
import { seededRandom } from "./helpers";
import { todayStr } from "../Amble/utils/dates";

const TODAY = "2026-12-07";
let n = 0;
const bill = (over = {}) => ({
  id: `b${++n}`, name: "Bill", amount: 10, type: "expense", accountId: "a", categoryId: null, notes: "",
  dueDate: "2026-01-05", recurring: true, frequency: "monthly", endDate: null, completions: {}, ...over,
});
const rowOf = (grid, name) => grid.rows.find((r) => r.bill.name === name);
const filled = (row) => row.cells.map((c, i) => (c.length ? i : null)).filter((i) => i !== null);

describe("buildYearGrid", () => {
  it("a monthly bill has one occurrence in each of the 12 months, with a status for each", () => {
    const b = bill({ name: "Netflix", dueDate: "2026-01-10", completions: { "2026-01-10": true, "2026-02-10": "tx1", "2026-03-10": true } });
    const row = rowOf(buildYearGrid([b], 2026, TODAY), "Netflix");
    expect(row.cells.map((c) => c.length)).toEqual(Array(12).fill(1));
    expect(row.dueDay).toBe(10);
    expect(row.group).toBe("frequent");
    expect(row.cells[0][0].status).toBe("paid");
    expect(row.cells[1][0].status).toBe("paid"); // linked to a transaction counts too
    expect(row.cells[3][0].status).toBe("overdue"); // April: past, unpaid
    expect(row.cells[11][0].status).toBe("upcoming"); // Dec 10 is after "today"
    expect(row.done).toBe(3);
    expect(row.total).toBe(12);
  });

  it("a quarterly bill only fills its own months - the sheet's hand-drawn X's come from the frequency", () => {
    const row = rowOf(buildYearGrid([bill({ name: "HOA", frequency: "quarterly", dueDate: "2026-01-01" })], 2026, TODAY), "HOA");
    expect(filled(row)).toEqual([0, 3, 6, 9]);
    expect(row.group).toBe("periodic");
  });

  it("yearly, semi-annual and one-time bills go in the 'periodic' group", () => {
    const grid = buildYearGrid([
      bill({ name: "Y", frequency: "yearly", dueDate: "2026-02-01" }),
      bill({ name: "S", frequency: "semiannually", dueDate: "2026-04-01" }),
      bill({ name: "One", recurring: false, dueDate: "2026-06-15" }),
    ], 2026, TODAY);
    expect(grid.rows.map((r) => r.group)).toEqual(["periodic", "periodic", "periodic"]);
    expect(filled(rowOf(grid, "S"))).toEqual([3, 9]);
    expect(filled(rowOf(grid, "One"))).toEqual([5]);
  });

  it("a weekly bill has several occurrences per month, no due day, and sorts after the dated ones", () => {
    const grid = buildYearGrid([
      bill({ name: "Lawn", frequency: "weekly", dueDate: "2026-12-02" }),
      bill({ name: "Rent", dueDate: "2026-01-01" }),
    ], 2026, TODAY);
    const lawn = rowOf(grid, "Lawn");
    expect(lawn.dueDay).toBeNull();
    expect(lawn.cells[11].map((e) => e.dateKey)).toEqual(["2026-12-02", "2026-12-09", "2026-12-16", "2026-12-23", "2026-12-30"]);
    expect(grid.rows.map((r) => r.bill.name)).toEqual(["Rent", "Lawn"]);
  });

  it("months before a bill starts, and after it ends, are empty", () => {
    const grid = buildYearGrid([
      bill({ name: "Late", dueDate: "2026-09-15" }),
      bill({ name: "Ended", dueDate: "2025-06-04", endDate: "2026-10-31" }),
    ], 2026, TODAY);
    expect(filled(rowOf(grid, "Late"))).toEqual([8, 9, 10, 11]);
    expect(filled(rowOf(grid, "Ended"))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("a bill with nothing in the year has no row", () => {
    const grid = buildYearGrid([bill({ name: "Old", dueDate: "2019-03-01", endDate: "2020-03-01" }), bill({ name: "Future", dueDate: "2031-03-01" })], 2026, TODAY);
    expect(grid.rows).toEqual([]);
    expect(buildYearGrid([], 2026, TODAY).rows).toEqual([]);
    expect(buildYearGrid(undefined, 2026, TODAY).rows).toEqual([]);
  });

  it("the stored pieces of a bill whose terms changed part-way are ONE row, and each cell points at the right piece", () => {
    const before = bill({ id: "old", name: "Internet", amount: 50, seriesId: "s1", dueDate: "2026-01-12", endDate: "2026-08-11" });
    const after = bill({ id: "new", name: "Internet+", amount: 70, seriesId: "s1", dueDate: "2026-08-12" });
    const grid = buildYearGrid([before, after], 2026, TODAY);
    expect(grid.rows).toHaveLength(1);
    const row = grid.rows[0];
    expect(row.bill.id).toBe("new"); // the terms in effect latest in the year: name, amount
    expect(row.bill.amount).toBe(70);
    expect(row.cells.map((c) => c[0].bill.id)).toEqual(["old", "old", "old", "old", "old", "old", "old", "new", "new", "new", "new", "new"]);
  });

  it("orders rows by day of the month, then name", () => {
    const grid = buildYearGrid([bill({ name: "Zed", dueDate: "2026-01-03" }), bill({ name: "Amy", dueDate: "2026-01-20" }), bill({ name: "Bob", dueDate: "2026-01-03" })], 2026, TODAY);
    expect(grid.rows.map((r) => r.bill.name)).toEqual(["Bob", "Zed", "Amy"]);
  });

  it("focusDate is the latest occurrence up to today (or the first one if none has come yet)", () => {
    const grid = buildYearGrid([bill({ name: "A", dueDate: "2026-01-10" }), bill({ name: "B", dueDate: "2027-01-10" })], 2026, TODAY);
    expect(rowOf(grid, "A").focusDate).toBe("2026-12-10" > TODAY ? "2026-11-10" : "2026-12-10");
    expect(buildYearGrid([bill({ name: "C", dueDate: "2026-12-20", recurring: false })], 2026, TODAY).rows[0].focusDate).toBe("2026-12-20");
  });

  it("monthly totals count every occurrence and every done one", () => {
    const grid = buildYearGrid([
      bill({ name: "A", dueDate: "2026-11-01", completions: { "2026-11-01": true } }),
      bill({ name: "B", dueDate: "2026-11-02" }),
    ], 2026, TODAY);
    expect(grid.months[10]).toEqual({ done: 1, total: 2 });
    expect(grid.months[0]).toEqual({ done: 0, total: 0 });
  });

  it("agrees with generateBillOccurrences for random bills (the grid shows exactly what the calendar shows)", () => {
    const rnd = seededRandom(5);
    const freqs = ["weekly", "biweekly", "monthly", "quarterly", "semiannually", "yearly"];
    const pad = (x) => String(x).padStart(2, "0");
    for (let i = 0; i < 300; i++) {
      const b = bill({
        recurring: rnd() < 0.85, frequency: freqs[Math.floor(rnd() * 6)],
        dueDate: `${2022 + Math.floor(rnd() * 6)}-${pad(1 + Math.floor(rnd() * 12))}-${pad(1 + Math.floor(rnd() * 28))}`,
        endDate: rnd() < 0.3 ? `2026-${pad(1 + Math.floor(rnd() * 12))}-15` : null,
      });
      const direct = generateBillOccurrences(b, "2026-01-01", "2026-12-31").map((o) => o.dateKey);
      const grid = buildYearGrid([b], 2026, TODAY);
      const shown = grid.rows.flatMap((r) => r.cells.flat().map((e) => e.dateKey));
      expect(shown).toEqual(direct);
    }
  });

  it("survives damaged bills (no date, odd frequency, missing fields)", () => {
    const grid = buildYearGrid([{ id: "x" }, { id: "y", dueDate: "nonsense", recurring: true }, bill({ frequency: "fortnightly" }), { ...bill(), name: undefined, completions: undefined }], 2026, TODAY);
    expect(Array.isArray(grid.rows)).toBe(true);
  });
});

describe("yearCellState", () => {
  const e = (status) => ({ status });
  it("summarises a month's occurrences", () => {
    expect(yearCellState([])).toBe("none");
    expect(yearCellState([e("paid")])).toBe("paid");
    expect(yearCellState([e("upcoming")])).toBe("upcoming");
    expect(yearCellState([e("overdue")])).toBe("overdue");
    expect(yearCellState([e("paid"), e("paid")])).toBe("paid");
    expect(yearCellState([e("paid"), e("upcoming")])).toBe("partial");
    expect(yearCellState([e("paid"), e("overdue"), e("upcoming")])).toBe("overdue");
  });
});

/* ---------------------------------- the component ---------------------------------- */

const noop = () => {};
const textOf = (node) => (typeof node === "string" ? node : (node.children || []).map(textOf).join(""));

function installDom() {
  globalThis.window = globalThis;
  globalThis.innerWidth = 1200;
  globalThis.document = { addEventListener() {}, removeEventListener() {} };
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
}
beforeEach(installDom);
afterEach(() => { vi.restoreAllMocks(); });

function mountGrid(bills, props = {}) {
  const calls = { mark: [], unmark: [], edit: [], year: [], add: 0 };
  const el = (b, year = 2026) => (
    <BillYearGrid
      bills={b} year={year} today={TODAY}
      onYearChange={(y) => calls.year.push(y)} onMarkPaid={(...a) => calls.mark.push(a)} onUnmarkPaid={(...a) => calls.unmark.push(a)}
      onEditBill={(...a) => calls.edit.push(a)} onAddBill={() => { calls.add += 1; }} {...props}
    />
  );
  let r;
  act(() => { r = TestRenderer.create(el(bills)); });
  return { r, calls, rerender: (b, year) => act(() => r.update(el(b, year))) };
}
const cellButtons = (r) => r.root.findAll((x) => x.type === "button" && String(x.props.className || "").includes("bg-cell") && !String(x.props.className).includes("bg-popover"));
const cellFor = (r, label) => cellButtons(r).find((b) => String(b.props["aria-label"]).startsWith(label));

describe("<BillYearGrid/>", () => {
  const netflix = () => bill({ id: "nf", name: "Netflix", amount: 21.65, dueDate: "2026-01-10", completions: { "2026-01-10": true } });

  it("renders a row per bill with its due day, name, amount, and a cell per due month", () => {
    const { r } = mountGrid([netflix()]);
    const html = JSON.stringify(r.toJSON());
    expect(html).toContain("Netflix");
    expect(html).toContain("$21.65");
    expect(cellButtons(r)).toHaveLength(12);
    expect(r.root.findAll((x) => x.type === "th" && x.props.scope === "col").map(textOf)).toEqual(expect.arrayContaining(["Jan", "Dec"]));
  });

  it("clicking a not-done cell marks that occurrence done", () => {
    const { r, calls } = mountGrid([netflix()]);
    act(() => { cellFor(r, "Netflix, Dec 2026").props.onClick(); });
    expect(calls.mark).toEqual([["nf", "2026-12-10"]]);
    expect(calls.unmark).toEqual([]);
  });

  it("clicking a done cell undoes it", () => {
    const { r, calls } = mountGrid([netflix()]);
    act(() => { cellFor(r, "Netflix, Jan 2026").props.onClick(); });
    expect(calls.unmark).toEqual([["nf", "2026-01-10"]]);
    expect(calls.mark).toEqual([]);
  });

  it("an overdue cell says so and can still be checked off", () => {
    const { r, calls } = mountGrid([netflix()]);
    const cell = cellFor(r, "Netflix, Nov 2026");
    expect(cell.props["aria-label"]).toContain("overdue");
    act(() => { cell.props.onClick(); });
    expect(calls.mark).toEqual([["nf", "2026-11-10"]]);
  });

  it("months with nothing due have no button", () => {
    const { r } = mountGrid([bill({ id: "q", name: "HOA", frequency: "quarterly", dueDate: "2026-01-01" })]);
    expect(cellButtons(r)).toHaveLength(4);
  });

  it("checks the right stored piece of a bill whose terms changed part-way", () => {
    const { r, calls } = mountGrid([
      bill({ id: "old", name: "Net", seriesId: "s", dueDate: "2026-01-12", endDate: "2026-08-11" }),
      bill({ id: "new", name: "Net", seriesId: "s", dueDate: "2026-08-12" }),
    ]);
    act(() => { cellFor(r, "Net, Mar 2026").props.onClick(); });
    act(() => { cellFor(r, "Net, Oct 2026").props.onClick(); });
    expect(calls.mark).toEqual([["old", "2026-03-12"], ["new", "2026-10-12"]]);
  });

  it("a weekly bill's month opens a list; each date can be checked on its own; clicking the cell again closes it", () => {
    const lawn = bill({ id: "lw", name: "Lawn", frequency: "weekly", dueDate: "2026-12-02", completions: { "2026-12-02": true } });
    const { r, calls } = mountGrid([lawn]);
    const cell = cellFor(r, "Lawn, Dec 2026");
    expect(cell.props["aria-label"]).toContain("1 of 5");
    act(() => { cell.props.onClick({ currentTarget: { getBoundingClientRect: () => ({ bottom: 100, left: 400 }) } }); });
    const rows = r.root.findAll((x) => x.type === "button" && String(x.props.className || "").includes("bg-popover-row"));
    expect(rows.map((x) => textOf(x))).toEqual(["Dec 2, 2026", "Dec 9, 2026", "Dec 16, 2026", "Dec 23, 2026", "Dec 30, 2026"]);
    act(() => { rows[1].props.onClick(); }); // Dec 9: not done -> mark
    act(() => { rows[0].props.onClick(); }); // Dec 2: done -> undo
    expect(calls.mark).toEqual([["lw", "2026-12-09"]]);
    expect(calls.unmark).toEqual([["lw", "2026-12-02"]]);
    act(() => { cellFor(r, "Lawn, Dec 2026").props.onClick({ currentTarget: { getBoundingClientRect: () => ({ bottom: 100, left: 400 }) } }); });
    expect(r.root.findAll((x) => String(x.props.className || "").includes("bg-popover-row"))).toHaveLength(0);
  });

  it("the name button opens the bill for editing, on the most relevant date", () => {
    const { r, calls } = mountGrid([netflix()]);
    act(() => { r.root.findByProps({ className: "bg-name-btn" }).props.onClick(); });
    expect(calls.edit).toHaveLength(1);
    expect(calls.edit[0][0].id).toBe("nf");
    expect(calls.edit[0][1]).toBe("2026-11-10");
  });

  it("year arrows ask for the neighbouring year; 'This year' appears only on another year", () => {
    const { r, calls, rerender } = mountGrid([netflix()]);
    act(() => { r.root.findByProps({ "aria-label": "Previous year" }).props.onClick(); });
    act(() => { r.root.findByProps({ "aria-label": "Next year" }).props.onClick(); });
    expect(calls.year).toEqual([2025, 2027]);
    expect(JSON.stringify(r.toJSON())).not.toContain("This year");
    rerender([netflix()], 2025);
    expect(JSON.stringify(r.toJSON())).toContain("This year");
  });

  it("with no bills in the year it explains itself and offers to add one", () => {
    const { r, calls } = mountGrid([]);
    expect(textOf(r.toJSON())).toContain("No bills in 2026");
    act(() => { r.root.findAll((x) => x.type === "button" && textOf(x).includes("Add Bill"))[0].props.onClick(); });
    expect(calls.add).toBe(1);
  });

  it("income bills read as 'received' and are labelled", () => {
    const pay = bill({ id: "p", name: "Paycheck", type: "income", frequency: "biweekly", dueDate: "2026-12-04" });
    const { r } = mountGrid([pay]);
    expect(JSON.stringify(r.toJSON())).toContain("Income");
    expect(cellFor(r, "Paycheck, Dec 2026").props["aria-label"]).toContain("received");
  });
});

describe("bills saved without an amount", () => {
  it("show a dash in the Year view instead of $0.00, next to bills that do have one", () => {
    const { r } = mountGrid([bill({ name: "Water", amount: 0 }), bill({ name: "Rent", amount: 1200 })]);
    const amounts = r.root.findAll((x) => x.type === "td" && String(x.props.className || "").includes("bg-amt")).map(textOf);
    expect(amounts).toContain("-");
    expect(amounts.some((t) => t.includes("1,200"))).toBe(true);
    expect(amounts.some((t) => t.includes("0.00") && !t.includes("1,200"))).toBe(false);
  });

  it("show a dash in the Plan tab's bill list too, and the real amount once a transaction is linked", () => {
    const noop2 = () => {};
    const day = todayStr();
    const props = { goals: [], accounts: [{ id: "a", name: "Checking", type: "checking", startingBalance: 0 }], categories: [], transactions: [{ id: "t1", type: "expense", amount: 42.5, date: day, description: "Water", accountId: "a" }], balances: {}, activeBudgetId: null,
      onAddBill: noop2, onEditBill: noop2, onAddGoal: noop2, onEditGoal: noop2, onAddContribution: noop2, onMarkPaid: noop2, onUnmarkPaid: noop2, onAssignTransaction: noop2, onLinkTransaction: noop2 };
    const water = bill({ name: "Water", amount: 0, recurring: false, dueDate: day });
    let r;
    act(() => { r = TestRenderer.create(<PlanView {...props} bills={[water]} />); });
    const amountTexts = () => r.root.findAll((x) => x.type !== undefined && typeof x.type === "string" && String(x.props.className || "").split(" ").includes("amount")).map(textOf);
    expect(amountTexts().length).toBeGreaterThan(0);
    expect(amountTexts().every((t) => t === "-")).toBe(true);
    // paid: linked to a real transaction, so its amount is shown
    act(() => { r.update(<PlanView {...props} bills={[{ ...water, completions: { [day]: "t1" } }]} />); });
    expect(amountTexts().some((t) => t.includes("42.50"))).toBe(true);
  });
});

describe("<PlanView/> Calendar | Year toggle", () => {
  it("switches between the calendar and the year grid", () => {
    const noop2 = () => {};
    const props = { bills: [bill({ name: "Rent" })], goals: [], accounts: [{ id: "a", name: "Checking", type: "checking", startingBalance: 0 }], categories: [], transactions: [], balances: {}, activeBudgetId: null,
      onAddBill: noop2, onEditBill: noop2, onAddGoal: noop2, onEditGoal: noop2, onAddContribution: noop2, onMarkPaid: noop2, onUnmarkPaid: noop2, onAssignTransaction: noop2, onLinkTransaction: noop2 };
    let r;
    act(() => { r = TestRenderer.create(<PlanView {...props} />); });
    expect(r.root.findAllByType(BillYearGrid)).toHaveLength(0);
    expect(JSON.stringify(r.toJSON())).toContain("plan-cal-grid");
    act(() => { r.root.findAll((x) => x.type === "button" && textOf(x) === "Year")[0].props.onClick(); });
    expect(r.root.findAllByType(BillYearGrid)).toHaveLength(1);
    expect(JSON.stringify(r.toJSON())).not.toContain("plan-cal-grid");
    act(() => { r.root.findAll((x) => x.type === "button" && textOf(x) === "Calendar")[0].props.onClick(); });
    expect(r.root.findAllByType(BillYearGrid)).toHaveLength(0);
    expect(JSON.stringify(r.toJSON())).toContain("plan-cal-grid");
  });
});

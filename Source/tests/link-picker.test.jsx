import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TransactionLinkPanel } from "../Amble/components/common/TransactionLinkPanel";
import { rankLinkCandidates } from "../Amble/state/planning";

let n = 0;
const tx = (over = {}) => ({ id: `t${++n}`, type: "expense", amount: 10, date: "2026-10-10", accountId: "chk", description: "x", categoryId: null, ...over });
const bill = (over = {}) => ({ id: "bill", name: "Netflix", amount: 21.65, type: "expense", accountId: "chk", dueDate: "2026-10-10", recurring: true, frequency: "monthly", completions: {}, ...over });
const ids = (list) => list.map((x) => x.t.id);

describe("rankLinkCandidates", () => {
  it("the payment is found even when 20 closer transactions exist (the old picker stopped at the 6 nearest dates)", () => {
    const crowd = Array.from({ length: 20 }, (_, i) => tx({ id: `c${i}`, date: "2026-10-10", amount: 3 + i }));
    const payment = tx({ id: "payment", date: "2026-10-19", amount: 21.65, description: "NETFLIX.COM" });
    const { suggested } = rankLinkCandidates([...crowd, payment], [], bill(), "2026-10-10");
    expect(suggested[0].t.id).toBe("payment");
    expect(suggested[0].exact).toBe(true);
  });

  it("an exact amount far away does not beat a near transaction (only exact amounts within 45 days jump the queue)", () => {
    const near = tx({ id: "near", date: "2026-10-11", amount: 5 });
    const farExact = tx({ id: "farExact", date: "2026-02-01", amount: 21.65 });
    const closeExact = tx({ id: "closeExact", date: "2026-11-20", amount: 21.65 });
    expect(ids(rankLinkCandidates([farExact, near, closeExact], [], bill(), "2026-10-10").suggested)).toEqual(["closeExact", "near", "farExact"]);
  });

  it("transactions already linked to any bill occurrence are left out", () => {
    const used = tx({ id: "used" });
    const free = tx({ id: "free" });
    const other = bill({ id: "other", completions: { "2026-09-10": "used", "2026-08-10": true } });
    expect(ids(rankLinkCandidates([used, free], [other], bill(), "2026-10-10").all)).toEqual(["free"]);
  });

  it("an expense bill is offered expenses and transfers out of its account (a credit-card payment), not income", () => {
    const expense = tx({ id: "expense" });
    const transferOut = tx({ id: "transferOut", type: "transfer", accountId: "chk", toAccountId: "card" });
    const transferIn = tx({ id: "transferIn", type: "transfer", accountId: "card", toAccountId: "chk" });
    const income = tx({ id: "income", type: "income" });
    const { suggested, all } = rankLinkCandidates([expense, transferOut, transferIn, income], [], bill(), "2026-10-10");
    expect(ids(suggested).sort()).toEqual(["expense", "transferOut"]);
    expect(ids(all)).toHaveLength(4); // the rest are still findable in the full list
  });

  it("an income bill is offered income and transfers into its account", () => {
    const pay = bill({ type: "income", amount: 1000 });
    const income = tx({ id: "income", type: "income", amount: 1000 });
    const transferIn = tx({ id: "transferIn", type: "transfer", accountId: "sav", toAccountId: "chk" });
    const expense = tx({ id: "expense" });
    expect(ids(rankLinkCandidates([income, transferIn, expense], [], pay, "2026-10-10").suggested).sort()).toEqual(["income", "transferIn"]);
  });

  it("a payment recorded in a different account is not suggested but is in the full list", () => {
    const wrongAccount = tx({ id: "wrongAccount", accountId: "sav", amount: 21.65 });
    const { suggested, all } = rankLinkCandidates([wrongAccount], [], bill(), "2026-10-10");
    expect(suggested).toEqual([]);
    expect(ids(all)).toEqual(["wrongAccount"]);
  });

  it("copes with damaged transactions (no date, no amount) and empty input", () => {
    const broken = [tx({ id: "nodate", date: undefined }), tx({ id: "noamt", amount: undefined }), tx({ id: "ok" })];
    expect(rankLinkCandidates(broken, [], bill(), "2026-10-10").all).toHaveLength(3);
    expect(rankLinkCandidates(broken, [], bill(), "2026-10-10").all[0].t.id).not.toBe("nodate");
    expect(rankLinkCandidates(undefined, undefined, bill(), "2026-10-10")).toEqual({ suggested: [], all: [] });
  });
});

/* ---------------------------------- the panel ---------------------------------- */

const accounts = [{ id: "chk", name: "Checking" }, { id: "sav", name: "Savings" }, { id: "card", name: "Card" }];
const textOf = (node) => (typeof node === "string" ? node : (node.children || []).map(textOf).join(""));
const rows = (r) => r.root.findAll((x) => x.type === "button" && x.props.className === "link-row");
const buttonWith = (r, text) => r.root.findAll((x) => x.type === "button" && textOf(x).includes(text))[0];

beforeEach(() => {
  globalThis.document = { addEventListener() {}, removeEventListener() {} };
});

function mountPanel(transactions, over = {}) {
  const calls = { link: [], create: 0, close: 0 };
  let r;
  act(() => {
    r = TestRenderer.create(
      <TransactionLinkPanel bill={bill()} dateKey="2026-10-10" transactions={transactions} bills={[]} accounts={accounts}
        onLink={(id) => calls.link.push(id)} onCreate={() => { calls.create += 1; }} onClose={() => { calls.close += 1; }} {...over} />
    );
  });
  return { r, calls };
}

describe("<TransactionLinkPanel/>", () => {
  const many = () => Array.from({ length: 30 }, (_, i) => tx({ id: `m${i}`, date: `2026-10-${String(1 + (i % 28)).padStart(2, "0")}`, amount: 100 + i, description: `Shop ${i}` }));

  it("opens on at most 6 suggestions, best first, with a way to see everything", () => {
    const payment = tx({ id: "pay", date: "2026-10-25", amount: 21.65, description: "NETFLIX" });
    const { r } = mountPanel([...many(), payment]);
    expect(rows(r)).toHaveLength(6);
    expect(textOf(rows(r)[0])).toContain("NETFLIX");
    expect(textOf(rows(r)[0])).toContain("Same amount");
    expect(buttonWith(r, "Show all 31 transactions")).toBeTruthy();
  });

  it("choosing a suggestion links exactly that transaction", () => {
    const { r, calls } = mountPanel([tx({ id: "only", description: "Hello" })]);
    act(() => { rows(r)[0].props.onClick(); });
    expect(calls.link).toEqual(["only"]);
  });

  it("'Show all' lists more, offers a search that finds a transaction outside the suggestions, and can go back", () => {
    const hidden = tx({ id: "hidden", date: "2025-03-03", amount: 99.99, description: "Needle in a haystack" });
    const { r, calls } = mountPanel([...many(), hidden]);
    expect(rows(r).some((x) => textOf(x).includes("Needle"))).toBe(false);
    act(() => { buttonWith(r, "Show all").props.onClick(); });
    expect(rows(r).length).toBeGreaterThan(6);
    const search = r.root.findByProps({ "aria-label": "Search transactions" });
    act(() => { search.props.onChange({ target: { value: "needle" } }); });
    expect(rows(r)).toHaveLength(1);
    act(() => { rows(r)[0].props.onClick(); });
    expect(calls.link).toEqual(["hidden"]);
    act(() => { search.props.onChange({ target: { value: "99.99" } }); });
    expect(rows(r)).toHaveLength(1); // amounts are searchable too
    act(() => { search.props.onChange({ target: { value: "zzz-nothing" } }); });
    expect(rows(r)).toHaveLength(0);
    expect(textOf(r.toJSON())).toContain("No transactions match your search.");
  });

  it("loads a long list in as it is scrolled, 50 at a time, with no Show more button", () => {
    const lots = Array.from({ length: 120 }, (_, i) => tx({ id: `l${i}`, description: `Item ${i}` }));
    const { r } = mountPanel(lots);
    act(() => { buttonWith(r, "Show all").props.onClick(); });
    expect(rows(r)).toHaveLength(50);
    expect(buttonWith(r, "Show more")).toBeUndefined();
    const list = () => r.root.find((n) => n.type === "div" && String(n.props.className || "").includes("link-panel-list"));
    const scrollTo = (scrollTop) => act(() => { list().props.onScroll({ currentTarget: { scrollHeight: 2000, clientHeight: 280, scrollTop } }); });
    scrollTo(0); // nowhere near the end: nothing more is loaded
    expect(rows(r)).toHaveLength(50);
    scrollTo(1700); // within reach of the end of the loaded rows
    expect(rows(r)).toHaveLength(100);
    scrollTo(1700);
    expect(rows(r)).toHaveLength(120); // everything is in; there is no more to load
    scrollTo(1700);
    expect(rows(r)).toHaveLength(120);
    expect(buttonWith(r, "Show more")).toBeUndefined();
  });

  it("starts the next batch over when the search changes", () => {
    const lots = Array.from({ length: 120 }, (_, i) => tx({ id: `l${i}`, description: `Item ${i}` }));
    const { r } = mountPanel(lots);
    act(() => { buttonWith(r, "Show all").props.onClick(); });
    const list = () => r.root.find((n) => n.type === "div" && String(n.props.className || "").includes("link-panel-list"));
    act(() => { list().props.onScroll({ currentTarget: { scrollHeight: 2000, clientHeight: 280, scrollTop: 1700 } }); });
    expect(rows(r)).toHaveLength(100);
    const search = r.root.findByProps({ "aria-label": "Search transactions" });
    act(() => { search.props.onChange({ target: { value: "item" } }); });
    expect(rows(r)).toHaveLength(50);
  });

  it("with no suggestions it opens straight on the full list, and other accounts are labelled", () => {
    const { r } = mountPanel([tx({ id: "elsewhere", accountId: "sav", description: "Netflix", amount: 21.65 })]);
    expect(rows(r)).toHaveLength(1);
    expect(textOf(rows(r)[0])).toContain("Savings");
    expect(textOf(r.toJSON())).toContain("All transactions");
  });

  it("labels a transfer with where it came from and went to", () => {
    const { r } = mountPanel([tx({ id: "tr", type: "transfer", accountId: "chk", toAccountId: "card", description: "Card payment" })]);
    expect(textOf(rows(r)[0])).toContain("Transfer · Checking → Card");
  });

  it("explains an empty list, and 'Create a new transaction' still works", () => {
    const { r, calls } = mountPanel([]);
    expect(textOf(r.toJSON())).toContain("No unlinked transactions in Checking look like a match.");
    act(() => { buttonWith(r, "Create a new transaction").props.onClick(); });
    expect(calls.create).toBe(1);
  });

  it("the close button and Escape close it", () => {
    const listeners = {};
    globalThis.document = { addEventListener: (type, fn) => { listeners[type] = fn; }, removeEventListener() {} };
    const { r, calls } = mountPanel([tx()]);
    act(() => { r.root.findByProps({ "aria-label": "Close" }).props.onClick(); });
    const stop = vi.fn();
    act(() => { listeners.keydown({ key: "Escape", stopPropagation: stop }); });
    expect(calls.close).toBe(2);
    expect(stop).toHaveBeenCalled();
  });
});

import { PlanView } from "../Amble/components/views/PlanView";
import { todayStr } from "../Amble/utils/dates";

describe("the picker inside the Plan day summary", () => {
  it("opens from the day summary's 'Link transaction' button and is NOT nested inside the clickable bill row", () => {
    globalThis.window = globalThis;
    const noop = () => {};
    const linked = [];
    const due = bill({ id: "due-today", name: "Gym", dueDate: todayStr(), completions: {} });
    const props = {
      bills: [due], goals: [], accounts, categories: [], transactions: [tx({ id: "pay", date: todayStr(), amount: 21.65 })], balances: {}, activeBudgetId: null,
      onAddBill: noop, onEditBill: noop, onAddGoal: noop, onEditGoal: noop, onAddContribution: noop, onMarkPaid: noop, onUnmarkPaid: noop,
      onAssignTransaction: noop, onLinkTransaction: (...a) => linked.push(a),
    };
    let r;
    act(() => { r = TestRenderer.create(<PlanView {...props} />); });
    expect(r.root.findAllByType(TransactionLinkPanel)).toHaveLength(0);
    const openers = r.root.findAll((x) => x.type === "button" && String(x.props["aria-label"] || "").startsWith("Link a transaction to Gym") && String(x.props.className).includes("btn-ghost"));
    expect(openers).toHaveLength(1);
    act(() => { openers[0].props.onClick({ stopPropagation() {} }); });
    const panels = r.root.findAllByType(TransactionLinkPanel);
    expect(panels).toHaveLength(1);
    // no ancestor of the picker may be a role="button" element (nested interactive content breaks screen readers)
    for (let node = panels[0].parent; node; node = node.parent) expect(node.props && node.props.role).not.toBe("button");
    // and choosing a suggestion links it to this occurrence
    act(() => { r.root.findAll((x) => x.type === "button" && x.props.className === "link-row")[0].props.onClick(); });
    expect(linked).toEqual([["due-today", todayStr(), "pay"]]);
    expect(r.root.findAllByType(TransactionLinkPanel)).toHaveLength(0); // closes after linking
  });
});

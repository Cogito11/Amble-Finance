import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEY } from "../Amble/constants";
import { defaultState } from "../Amble/state/budgets";
import { TempAccountModal } from "../Amble/components/modals/TempAccountModal";
import { TempAccountsSection } from "../Amble/components/views/TempAccountsSection";
import { AccountsView } from "../Amble/components/views/AccountsView";
import { createFakeDisk, fakeStorage, legacyStorage } from "./helpers";

const noop = () => {};
const tmp = (over = {}) => ({ id: "t1", name: "Target card", type: "giftcard", who: "Target", amount: 32.5, originalAmount: 50, usage: [], dueDate: null, settled: false, order: 0, ...over });
const saveButtonDisabled = (html) => /<button[^>]*disabled=""[^>]*>Save<\/button>/.test(html);

describe("TempAccountModal", () => {
  const modal = (initial) => renderToStaticMarkup(<TempAccountModal initial={initial} onSave={noop} onClose={noop} onDelete={noop} onToggleSettled={noop} />);

  it("a blank form asks for a name and keeps Save disabled", () => {
    const html = modal({});
    expect(html).toContain("Add temporary account");
    expect(html).toContain("Enter a name.");
    expect(saveButtonDisabled(html)).toBe(true);
    expect(html).not.toContain("Delete"); // nothing to delete yet
    expect(html).not.toContain("Usage history"); // nothing to use yet
  });

  it("a complete record enables Save", () => {
    expect(saveButtonDisabled(modal({ name: "Card", amount: 10 }))).toBe(false);
  });

  it("editing shows the record, its usage history, the add row, Delete, and how to settle it", () => {
    const html = modal(tmp());
    expect(html).toContain("Edit temporary account");
    expect(html).toContain('value="Target card"');
    expect(html).toContain('value="32.5"');
    expect(html).toContain("Usage history");
    expect(html).toContain("No usage yet.");
    expect(html).toContain("Add Usage");
    expect(html).toContain("Mark as used up");
    expect(html).toContain("Delete");
    expect(html).not.toContain("Subtract");
  });

  it("the usage history sits above the add row, newest first", () => {
    const html = modal(tmp({ usage: [{ id: "u1", amount: 5, date: "2026-12-01" }, { id: "u2", amount: 12.25, date: "2026-12-10" }] }));
    expect(html.indexOf("Usage history")).toBeLessThan(html.indexOf("Add Usage"));
    expect(html.indexOf("12.25")).toBeLessThan(html.indexOf("5.00"));
    expect(html).not.toContain("No usage yet.");
  });

  it("the add row has an amount, a date that starts on today, and the button", () => {
    const html = modal(tmp());
    expect(html).toMatch(/aria-label="Add usage amount"/);
    expect(html).toMatch(/aria-label="Add usage date"[^>]*type="date"|type="date"[^>]*aria-label="Add usage date"/);
    expect(html).toContain(`value="${new Date().getFullYear()}-`);
  });

  it("each kind uses its own words", () => {
    expect(modal(tmp({ type: "owed" }))).toContain("Who owes you");
    expect(modal(tmp({ type: "owed" }))).toContain("Payments received");
    expect(modal(tmp({ type: "owe" }))).toContain("Payments made");
    expect(modal(tmp({ type: "owe" }))).toContain("Add Payment");
    expect(modal(tmp({ type: "owe" }))).toContain("Mark as paid off");
  });

  it("there is no Other kind", () => {
    const html = modal(tmp());
    expect(html).not.toContain("Other");
    expect(html).not.toContain("Money owed to me");
  });

  it("a settled record offers Reopen", () => {
    const html = modal(tmp({ settled: true }));
    expect(html).toContain("Settled item");
    expect(html).toContain("Reopen");
  });

  it("flags a bad amount in red", () => {
    const html = modal(tmp({ amount: "-3" }));
    expect(html).toContain("form-hint tone-rust");
    expect(saveButtonDisabled(html)).toBe(true);
  });
});

describe("TempAccountModal: adding and removing usage", () => {
  const open = (initial) => {
    const onSave = vi.fn();
    const r = TestRenderer.create(<TempAccountModal initial={initial} onSave={onSave} onClose={noop} onDelete={noop} onToggleSettled={noop} />);
    const numberInputs = () => r.root.findAll((n) => n.type === "input" && n.props.type === "number");
    const byLabel = (label) => r.root.findAll((n) => n.type === "input" && n.props["aria-label"] === label)[0];
    const button = (label) => r.root.findAll((n) => n.type === "button" && textOf(n).includes(label))[0];
    return {
      r, onSave, button,
      balance: () => numberInputs()[0].props.value,
      type: (label, value) => act(() => { byLabel(label).props.onChange({ target: { value } }); }),
      key: (label, key) => act(() => { byLabel(label).props.onKeyDown({ key, preventDefault() {} }); }),
      text: () => textOf(r.root),
    };
  };
  const textOf = (node) => (typeof node === "string" ? node : (node.children || []).map(textOf).join(""));

  it("adding usage takes it off the balance, logs it with its date, and Save keeps both", () => {
    const m = open(tmp());
    expect(m.button("Add Usage").props.disabled).toBe(true); // nothing typed yet
    m.type("Add usage amount", "12.25");
    m.type("Add usage date", "2026-12-10");
    expect(m.button("Add Usage").props.disabled).toBe(false);
    act(() => { m.button("Add Usage").props.onClick(); });
    expect(m.balance()).toBe("20.25");
    expect(m.text()).toContain("−$12.25");
    expect(m.text()).not.toContain("No usage yet.");
    expect(m.button("Add Usage").props.disabled).toBe(true); // the amount box was cleared
    act(() => { m.button("Save").props.onClick(); });
    const saved = m.onSave.mock.calls[0][0];
    expect(saved).toMatchObject({ amount: 20.25, originalAmount: 50 });
    expect(saved.usage).toEqual([expect.objectContaining({ amount: 12.25, date: "2026-12-10" })]);
  });

  it("Enter in the amount box adds it too", () => {
    const m = open(tmp());
    m.type("Add usage amount", "2");
    m.key("Add usage amount", "Enter");
    expect(m.balance()).toBe("30.5");
  });

  it("won't take more than what is left, and says why", () => {
    const m = open(tmp());
    m.type("Add usage amount", "32.51");
    expect(m.button("Add Usage").props.disabled).toBe(true);
    expect(m.text()).toContain("That's more than what's left.");
    m.type("Add usage amount", "32.50");
    expect(m.button("Add Usage").props.disabled).toBe(false);
    act(() => { m.button("Add Usage").props.onClick(); });
    expect(m.balance()).toBe("0");
    expect(m.text()).toContain("will be marked as settled when you save");
  });

  it("needs a date", () => {
    const m = open(tmp());
    m.type("Add usage amount", "5");
    m.type("Add usage date", "");
    expect(m.button("Add Usage").props.disabled).toBe(true);
    expect(m.text()).toContain("Choose a date.");
  });

  it("removing an entry puts its amount back", () => {
    const m = open(tmp({ amount: 20.25, usage: [{ id: "u1", amount: 12.25, date: "2026-12-10" }] }));
    expect(m.text()).toContain("−$12.25");
    act(() => { m.r.root.findAll((n) => n.type === "button" && /^Remove /.test(n.props["aria-label"] || ""))[0].props.onClick(); });
    expect(m.balance()).toBe("32.5");
    expect(m.text()).toContain("No usage yet.");
    act(() => { m.button("Save").props.onClick(); });
    expect(m.onSave.mock.calls[0][0]).toMatchObject({ amount: 32.5, usage: [] });
  });

  it("with no original amount set, the first usage fixes it at what the balance was", () => {
    const m = open(tmp({ originalAmount: undefined }));
    m.type("Add usage amount", "10");
    act(() => { m.button("Add Usage").props.onClick(); });
    act(() => { m.button("Save").props.onClick(); });
    expect(m.onSave.mock.calls[0][0]).toMatchObject({ amount: 22.5, originalAmount: 32.5 });
  });

  it("a payment on a debt is logged the same way", () => {
    const m = open(tmp({ type: "owed", amount: 100, originalAmount: 100 }));
    m.type("Add a payment amount", "40");
    act(() => { m.button("Add Payment").props.onClick(); });
    act(() => { m.button("Save").props.onClick(); });
    expect(m.onSave.mock.calls[0][0]).toMatchObject({ amount: 60, originalAmount: 100 });
  });
});

describe("TempAccountsSection", () => {
  const section = (tempAccounts) => renderToStaticMarkup(<TempAccountsSection tempAccounts={tempAccounts} onAdd={noop} onEdit={noop} onReorder={noop} />);

  it("says what it is, and that it stays out of net worth", () => {
    expect(section([])).toContain("don&#x27;t count toward your net worth");
  });

  it("with nothing in it, shows just the header and its Add button - no totals, no big add card, no hint", () => {
    const html = section([]);
    expect(html).toContain("Temporary accounts");
    expect(html).toContain("> Add</button>");
    expect(html).not.toContain("tmp-summary");
    expect(html).not.toContain("settled (");
    expect(html).not.toContain("acc-add");
    expect(html).not.toContain("Add a temporary account");
    expect(html).not.toContain("Try a gift card");
  });

  it("never draws the dashed add card, even with records", () => {
    expect(section([tmp()])).not.toContain("acc-add");
  });

  it("shows each record with its amount, who it is with, and progress", () => {
    const html = section([tmp()]);
    expect(html).toContain("Target card");
    expect(html).toContain("$32.50");
    expect(html).toContain("$32.50 of $50.00 left");
    expect(html).toContain("Gift card");
    expect(html).toContain('aria-valuenow="65"');
  });

  it("totals only the kinds that have something open, and leaves settled ones out", () => {
    const html = section([tmp(), tmp({ id: "x", type: "owed", who: "Sam", amount: 20, originalAmount: 20 }), tmp({ id: "y", type: "owe", amount: 999, settled: true })]);
    expect(html).toContain("Cards &amp; credits");
    expect(html).toContain("Owed to you");
    expect(html).not.toContain("You owe");
    expect(html).not.toContain("$999.00"); // settled and hidden
    expect(html).toContain("Show settled (1)");
  });

  it("labels who a debt is with", () => {
    const html = section([tmp({ type: "owed", who: "Sam" }), tmp({ id: "y", type: "owe", who: "Jordan" })]);
    expect(html).toContain("from Sam");
    expect(html).toContain("to Jordan");
  });
});

describe("AccountsView", () => {
  const view = (props) => renderToStaticMarkup(<AccountsView accounts={[]} balances={{}} onAdd={noop} onEdit={noop} onReorder={noop} onViewClosed={noop} onAddTemp={noop} onEditTemp={noop} onReorderTemp={noop} {...props} />);
  const checking = { id: "a", name: "Checking", type: "checking", startingBalance: 10, order: 0 };

  it("puts the temporary accounts below the real ones", () => {
    const html = view({ accounts: [checking], balances: { a: 10 }, tempAccounts: [tmp()] });
    expect(html.indexOf("Checking")).toBeGreaterThan(-1);
    expect(html.indexOf("Temporary accounts")).toBeGreaterThan(html.indexOf("Checking"));
  });

  it("still shows them before the first real account exists", () => {
    const html = view({ accounts: [], tempAccounts: [tmp()] });
    expect(html).toContain("No accounts yet");
    expect(html).toContain("Target card");
  });

  it("works when the list isn't passed at all", () => {
    expect(view({ accounts: [checking], balances: { a: 10 } })).toContain("Temporary accounts");
  });
});

/* ---------------------------------- the whole app ---------------------------------- */

let storage, App, TempAccountModalType, ConfirmDialog, AccountsViewType, MoreView;
let windowHandlers, legacy;

function installBrowser() {
  globalThis.window = globalThis;
  globalThis.localStorage = legacy;
  globalThis.window.storage = storage;
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  globalThis.location = { search: "", href: "http://localhost/", reload() {} };
  globalThis.addEventListener = (type, fn) => { (windowHandlers[type] = windowHandlers[type] || []).push(fn); };
  globalThis.removeEventListener = (type, fn) => { windowHandlers[type] = (windowHandlers[type] || []).filter((f) => f !== fn); };
  globalThis.document = { title: "", activeElement: null, addEventListener() {}, removeEventListener() {}, createElement: () => ({ click() {}, style: {} }), body: {}, documentElement: { style: {} } };
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
}

const textOf = (node) => (typeof node === "string" ? node : (node.children || []).map(textOf).join(""));
const settle = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 30)); }); };
const stored = () => JSON.parse(storage.data.get(STORAGE_KEY));

async function mount(state) {
  if (state) storage.data.set(STORAGE_KEY, JSON.stringify(state));
  let renderer;
  await act(async () => { renderer = TestRenderer.create(<App saveDelayMs={0} />); });
  await settle();
  const accounts = renderer.root.findAll((n) => n.type === "button" && /^Accounts\d?$/.test(textOf(n).trim()))[0];
  await act(async () => { accounts.props.onClick(); });
  await settle();
  return renderer;
}
const accountsView = (r) => r.root.findByType(AccountsViewType);
const modalOpen = (r) => r.root.findAllByType(TempAccountModalType).length > 0;

describe("temporary accounts inside <App/>", () => {
  beforeEach(async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    storage = fakeStorage({ disk: createFakeDisk() });
    windowHandlers = {};
    legacy = legacyStorage();
    ({ default: App } = await import("../Amble/App"));
    ({ TempAccountModal: TempAccountModalType } = await import("../Amble/components/modals/TempAccountModal"));
    ({ ConfirmDialog } = await import("../Amble/components/common/ConfirmDialog"));
    ({ AccountsView: AccountsViewType } = await import("../Amble/components/views/AccountsView"));
    ({ MoreView } = await import("../Amble/components/views/MoreView"));
    installBrowser();
  });
  afterEach(() => vi.restoreAllMocks());

  const seeded = (temps = []) => ({ ...defaultState(), accounts: [{ id: "a", name: "Checking", type: "checking", startingBalance: 100, order: 0 }], tempAccounts: temps });

  it("adds one: the Add button opens the form, Save puts it on top and saves it to disk", async () => {
    const r = await mount(seeded([tmp({ id: "old", order: 0 })]));
    expect(modalOpen(r)).toBe(false);
    await act(async () => { accountsView(r).props.onAddTemp(); });
    expect(modalOpen(r)).toBe(true);
    const modal = r.root.findByType(TempAccountModalType);
    expect(modal.props.initial).toEqual({});
    await act(async () => { modal.props.onSave({ id: "new1", name: "Dinner split", type: "owed", who: "Alex", amount: 18.5, originalAmount: 18.5, dueDate: null, settled: false, order: undefined }); });
    await settle();
    expect(modalOpen(r)).toBe(false); // closed itself
    const saved = stored().tempAccounts;
    expect(saved.map((t) => t.id)).toEqual(["old", "new1"]);
    expect(saved[1].order).toBeLessThan(saved[0].order); // new ones sort to the top
    expect(textOf(r.root)).toContain("Dinner split");
  });

  it("editing keeps the record's place and replaces it, not duplicates it", async () => {
    const r = await mount(seeded([tmp()]));
    await act(async () => { accountsView(r).props.onEditTemp(tmp()); });
    expect(r.root.findByType(TempAccountModalType).props.initial.id).toBe("t1");
    await act(async () => { r.root.findByType(TempAccountModalType).props.onSave(tmp({ amount: 20.25 })); });
    await settle();
    expect(stored().tempAccounts).toHaveLength(1);
    expect(stored().tempAccounts[0]).toMatchObject({ id: "t1", amount: 20.25, order: 0, settled: false });
  });

  it("spending a card down to $0 settles it; reopening it keeps it open", async () => {
    const r = await mount(seeded([tmp()]));
    await act(async () => { accountsView(r).props.onEditTemp(tmp()); });
    await act(async () => { r.root.findByType(TempAccountModalType).props.onSave(tmp({ amount: 0 })); });
    await settle();
    expect(stored().tempAccounts[0].settled).toBe(true);
    expect(textOf(r.root)).not.toContain("Target card"); // tucked away

    await act(async () => { accountsView(r).props.onEditTemp(stored().tempAccounts[0]); });
    await act(async () => { r.root.findByType(TempAccountModalType).props.onToggleSettled("t1"); });
    await settle();
    expect(stored().tempAccounts[0].settled).toBe(false);
    // saving the reopened $0 card again must not re-settle it
    await act(async () => { accountsView(r).props.onEditTemp(stored().tempAccounts[0]); });
    await act(async () => { r.root.findByType(TempAccountModalType).props.onSave({ ...stored().tempAccounts[0], notes: "still here" }); });
    await settle();
    expect(stored().tempAccounts[0].settled).toBe(false);
  });

  it("deleting asks first, and only confirming removes it", async () => {
    const r = await mount(seeded([tmp()]));
    await act(async () => { accountsView(r).props.onEditTemp(tmp()); });
    await act(async () => { r.root.findByType(TempAccountModalType).props.onDelete("t1"); });
    const dialog = r.root.findByType(ConfirmDialog).props;
    expect(dialog.title).toBe("Delete temporary account?");
    expect(dialog.message).toContain("Target card");
    expect(stored().tempAccounts).toHaveLength(1);
    await act(async () => { dialog.onConfirm(); });
    await settle();
    expect(stored().tempAccounts).toEqual([]);
    expect(modalOpen(r)).toBe(false);
  });

  it("dragging reorders them and the order is saved", async () => {
    const r = await mount(seeded([tmp({ id: "a1", name: "First", order: 0 }), tmp({ id: "b1", name: "Second", order: 1 }), tmp({ id: "c1", name: "Third", order: 2 })]));
    await act(async () => { accountsView(r).props.onReorderTemp("c1", "a1"); });
    await settle();
    const byOrder = [...stored().tempAccounts].sort((x, y) => x.order - y.order).map((t) => t.id);
    expect(byOrder).toEqual(["c1", "a1", "b1"]);
    await act(async () => { accountsView(r).props.onReorderTemp("c1", "missing"); }); // a stale drop does nothing
    await settle();
    expect([...stored().tempAccounts].sort((x, y) => x.order - y.order).map((t) => t.id)).toEqual(["c1", "a1", "b1"]);
  });

  it("never changes the real account or the net worth", async () => {
    const r = await mount(seeded([tmp({ amount: 900, originalAmount: 900 })]));
    expect(textOf(r.root)).toContain("$100.00"); // the checking account / net worth
    expect(textOf(r.root)).not.toContain("$1,000.00");
    expect(stored().accounts[0].startingBalance).toBe(100);
  });

  it("the backup dialogs now mention them", async () => {
    const r = await mount(seeded());
    const more = r.root.findAll((n) => n.type === "button" && /^More\d?$/.test(textOf(n).trim()))[0];
    await act(async () => { more.props.onClick(); });
    for (let i = 0; i < 100 && r.root.findAllByType(MoreView).length === 0; i++) await settle();
    const backup = JSON.stringify({ app: "amble-finance", version: 1, exportedAt: "x", data: seeded([tmp(), tmp({ id: "t2" })]) });
    await act(async () => { r.root.findByType(MoreView).props.onImportJSON({ name: "b.json", text: async () => backup }); });
    await settle();
    expect(r.root.findByType(ConfirmDialog).props.message).toContain("2 temporary accounts");
    expect(r.root.findByType(ConfirmDialog).props.message).toContain("goals, and temporary accounts");
  });

  it("Escape closes the form", async () => {
    const r = await mount(seeded());
    await act(async () => { accountsView(r).props.onAddTemp(); });
    expect(modalOpen(r)).toBe(true);
    const keydown = (windowHandlers.keydown || []).slice(-1)[0];
    await act(async () => { keydown({ key: "Escape", preventDefault() {} }); });
    expect(modalOpen(r)).toBe(false);
  });
});

import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEY } from "../Amble/constants";
import { defaultState } from "../Amble/state/budgets";
import { createFakeDisk, fakeStorage, legacyStorage } from "./helpers";

// Drives the real <App/> to prove the keyboard shortcuts act on the CURRENT data and dialogs. They used to be
// attached with an incomplete list of "re-attach when these change" values, so Ctrl+E could export a stale
// list and Escape could miss the Status settings dialog.

let storage, legacy, windowHandlers, downloads, blobs, disk, seeded;
let App, TransactionsView, TransactionModal, StatusView, StatusSettingsModal;

function installBrowser() {
  globalThis.window = globalThis;
  globalThis.localStorage = legacy;
  globalThis.window.storage = storage;
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  globalThis.location = { search: "", href: "http://localhost/", reload() {} };
  globalThis.addEventListener = (type, fn) => { (windowHandlers[type] = windowHandlers[type] || []).push(fn); };
  globalThis.removeEventListener = (type, fn) => { windowHandlers[type] = (windowHandlers[type] || []).filter((f) => f !== fn); };
  globalThis.document = {
    title: "", activeElement: null, visibilityState: "visible", addEventListener() {}, removeEventListener() {},
    createElement: () => ({ click() { downloads.push({ name: this.download, url: this.href }); }, style: {} }),
    body: {}, documentElement: { style: {} },
  };
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
}

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  disk = createFakeDisk();
  storage = fakeStorage({ disk });
  windowHandlers = {};
  downloads = [];
  blobs = [];
  // Record what each export contains at the moment the file is made (the link is revoked soon after).
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => { blobs.push(blob); return `blob:test-${blobs.length}`; });
  legacy = legacyStorage();
  ({ default: App } = await import("../Amble/App"));
  ({ TransactionsView } = await import("../Amble/components/views/TransactionsView"));
  ({ TransactionModal } = await import("../Amble/components/modals/TransactionModal"));
  ({ StatusView } = await import("../Amble/components/views/StatusView"));
  ({ StatusSettingsModal } = await import("../Amble/components/modals/StatusSettingsModal"));
  installBrowser();
  const s = defaultState();
  s.accounts = [{ id: "a", name: "Checking", type: "checking", startingBalance: 10, order: 0 }];
  s.transactions = [{ id: "t1", type: "expense", amount: 5, date: "2026-10-01", accountId: "a", description: "coffee" }];
  seeded = JSON.parse(JSON.stringify(s));
  storage.data.set(STORAGE_KEY, JSON.stringify(seeded));
});
afterEach(() => vi.restoreAllMocks());

const settle = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 30)); }); };
const textOf = (node) => (typeof node === "string" ? node : (node.children || []).map(textOf).join(""));
const key = async (k, mods = {}) => { await act(async () => { (windowHandlers.keydown || []).forEach((fn) => fn({ key: k, metaKey: false, ctrlKey: false, preventDefault() {}, ...mods })); }); };
async function mount() {
  let r;
  await act(async () => { r = TestRenderer.create(<App saveDelayMs={0} />); });
  await settle();
  return r;
}
async function goTo(r, label) {
  const buttons = r.root.findAll((n) => n.type === "button" && String(n.props.className || "").startsWith("nav-item"));
  const btn = buttons.find((b) => textOf(b.findAllByType("span")[0]) === label);
  if (!btn) throw new Error(`no sidebar tab "${label}"; found: ${buttons.map((b) => textOf(b.findAllByType("span")[0])).join(", ")}`);
  await act(async () => { btn.props.onClick(); });
  await settle();
}

describe("keyboard shortcuts read the latest data", () => {
  it("Ctrl+E exports a transaction's NEW amount after it was edited (the count didn't change)", async () => {
    const r = await mount();
    await goTo(r, "Transactions");
    const original = r.root.findByType(TransactionsView).props.transactions[0];
    await act(async () => { r.root.findByType(TransactionsView).props.onEdit(original); });
    await act(async () => { r.root.findByType(TransactionModal).props.onSave({ ...original, amount: 99 }); });
    await settle();
    await key("e", { ctrlKey: true });
    expect(downloads).toHaveLength(1);
    const csv = await blobs[0].text();
    expect(csv).toContain("99.00");
    expect(csv).not.toContain("5.00,");
  });

  it("Ctrl+E exports what another open window just changed (no dialog involved in between)", async () => {
    const r = await mount();
    const other = fakeStorage({ disk }); // a second Amble window saving an edit to the same file
    const edited = { ...seeded, transactions: seeded.transactions.map((t) => ({ ...t, amount: 77 })) };
    other._write(STORAGE_KEY, JSON.stringify(edited));
    await settle();
    await key("e", { ctrlKey: true });
    expect(downloads).toHaveLength(1);
    expect(await blobs[0].text()).toContain("77.00");
    r.unmount();
  });

  it("Escape closes the Status page's settings dialog", async () => {
    const r = await mount();
    await goTo(r, "Status");
    await act(async () => { r.root.findByType(StatusView).props.onCustomize(); });
    expect(r.root.findAllByType(StatusSettingsModal)).toHaveLength(1);
    await key("Escape");
    expect(r.root.findAllByType(StatusSettingsModal)).toHaveLength(0);
  });

  it("other shortcuts stay quiet while the Status settings dialog is open", async () => {
    const r = await mount();
    await goTo(r, "Status");
    await act(async () => { r.root.findByType(StatusView).props.onCustomize(); });
    await key("n", { ctrlKey: true }); // would open "New transaction" on top of the dialog
    expect(r.root.findAllByType(TransactionModal)).toHaveLength(0);
  });
});

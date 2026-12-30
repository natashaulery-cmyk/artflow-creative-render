import test from "node:test";
import assert from "node:assert/strict";
import { expenseBelongsToYear, expenseYearOptions, expenseTotal, monthlyExpenseGroups, monthWithinYear, defaultExpenseDate } from "../src/lib/expensePeriods.js";

test("expenses follow purchase dates rather than import dates", () => {
  const old = { date: "2026-12-31", created_date: "2027-01-02", amount: 20 };
  const current = { date: "2027-01-01", amount: "12.50" };
  assert.equal(expenseBelongsToYear(old, 2027), false);
  assert.equal(expenseBelongsToYear(old, 2026), true);
  assert.equal(expenseBelongsToYear(current, 2027), true);
  assert.equal(expenseBelongsToYear({ date: "2027-13-01" }, 2027), false);
  assert.equal(expenseBelongsToYear({ created_date: "2027-01-02" }, 2027), false);
});

test("all 12 months appear and totals use only expenses in the selected year", () => {
  const records = [
    { date: "2026-12-31", amount: 99 },
    { date: "2027-01-01", amount: "12.50" },
    { date: "2027-01-31T10:00:00Z", amount: 2.5 },
    { date: "2027-03-04", amount: 7 },
    { date: "2027-03-05", amount: "invalid amount" },
    { date: "2028-01-01", amount: 40 },
  ];
  const groups = monthlyExpenseGroups(records, 2027);
  assert.equal(groups.length, 12);
  assert.equal(groups[0].key, "2027-01");
  assert.equal(groups[0].total, 15);
  assert.equal(groups[1].total, 0);
  assert.equal(groups[2].total, 7);
  assert.equal(groups.at(-1).key, "2027-12");
  assert.equal(groups.reduce((sum, g) => sum + g.total, 0), 22);
  assert.equal(expenseTotal(groups.flatMap(g => g.items)), 22);
});

test("future and archive dashboards use a month inside the selected year", () => {
  const now = new Date(2026, 11, 29);
  assert.equal(monthWithinYear(2027, now), "2027-01");
  assert.equal(monthWithinYear(2025, now), "2025-12");
  assert.equal(monthWithinYear(2026, now), "2026-12");
  assert.equal(defaultExpenseDate(2027, "All", now), "");
  assert.equal(defaultExpenseDate(2026, "2026-11", now), "");
  assert.equal(defaultExpenseDate(2026, "2026-12", now), "2026-12-29");
});

test("expense archives include any older purchase years in the ledger", () => {
  assert.deepEqual(expenseYearOptions([{ date: "2025-08-01" }], 2027), [2027, 2026, 2025]);
});

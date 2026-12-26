import test from "node:test";
import assert from "node:assert/strict";
import { activeOrderYear, orderYearOptions, selectedOrderYear, orderBelongsToYear, defaultOrderDate, monthKeysForYear } from "../src/lib/orderYears.js";

test("2027 opens as the new year and 2026 remains selectable, with future rollover", () => {
  assert.equal(activeOrderYear(new Date(2026, 11, 26)), 2027);
  assert.deepEqual(orderYearOptions(2027), [2027, 2026]);
  assert.equal(selectedOrderYear("2026", 2027), 2026);
  assert.equal(selectedOrderYear(null, 2027), 2027);
  assert.equal(selectedOrderYear("invalid", 2027), 2027);
  assert.equal(activeOrderYear(new Date(2028, 0, 1)), 2028);
});

test("late imports stay in their sale year and no prior-year orders count in 2027", () => {
  const orders = [
    { sale_date: "2026-12-31", created_date: "2027-01-02" },
    { sale_date: "2027-01-01" },
    { sale_date: "2027-12-31T10:00:00Z" },
    { sale_date: null },
  ];
  assert.deepEqual(orders.filter((o) => orderBelongsToYear(o, 2026)), [orders[0]]);
  assert.deepEqual(orders.filter((o) => orderBelongsToYear(o, 2027)), orders.slice(1, 3));
  const months = monthKeysForYear(2027);
  assert.equal(months.length, 12);
  assert.equal(months[0], "2027-01");
  assert.equal(months.at(-1), "2027-12");
  assert.ok(months.every((m) => m.startsWith("2027-")));
});

test("manual additions in a different year require an explicit date", () => {
  assert.equal(defaultOrderDate(2027, new Date(2026, 11, 26)), "");
  assert.equal(defaultOrderDate(2026, new Date(2026, 11, 26)), "2026-12-26");
  assert.equal(defaultOrderDate(2027, new Date(2027, 0, 1)), "2027-01-01");
});

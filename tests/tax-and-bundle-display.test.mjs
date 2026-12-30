import test from "node:test";
import assert from "node:assert/strict";
import { calculateTaxOverview } from "../src/lib/taxOverview.js";
import { activeOrderYear } from "../src/lib/orderYears.js";
import { bundleDetails, displayProductName } from "../src/lib/platforms.js";

test("2027 and archived 2026 tax estimates do not mix sales or expenses", () => {
  const year = activeOrderYear(new Date(2026, 11, 29));
  const orders = [{ sale_date: "2026-12-31", estimated_profit: 100 }, { sale_date: "2027-01-01", estimated_profit: 80 }];
  const expenses = [{ date: "2026-12-30", amount: 20 }, { date: "2027-01-02", amount: 20, deductible_percent: 50 }];
  assert.equal(year, 2027);
  assert.deepEqual(calculateTaxOverview(orders, expenses, year, 30), { businessProfit: 80, deductions: 10, taxableProfit: 70, reserve: 21, afterReserve: 49 });
  assert.deepEqual(calculateTaxOverview(orders, expenses, 2026, 30), { businessProfit: 100, deductions: 20, taxableProfit: 80, reserve: 24, afterReserve: 56 });
});

test("bundle titles stay under their marketplace without duplicating financial transactions", () => {
  const depop = { platform: "Depop", product_name: "Bundle of 2 items", quantity: 2, sale_total: 15, data: { depop_bundle: true, bundle_item_titles: ["Moth Print", "Rose Print"] } };
  assert.equal(displayProductName(depop), "Depop order · 2 items");
  assert.deepEqual(bundleDetails(depop), { quantity: 2, titles: ["Moth Print", "Rose Print"], missing: 0 });
  assert.equal(depop.sale_total, 15);
  const vinted = { platform: "Vinted", product_name: "Bundle of 3 items", quantity: 3 };
  assert.equal(displayProductName(vinted), "Vinted order · 3 items");
  assert.deepEqual(bundleDetails(vinted), { quantity: 3, titles: [], missing: 3 });
  const poshmark = { platform: "Poshmark", product_name: "Cat print and 2 more items", quantity: 3 };
  assert.equal(displayProductName(poshmark), "Poshmark order · 3 items");
  assert.deepEqual(bundleDetails(poshmark), { quantity: 3, titles: ["Cat print"], missing: 2 });
  const ordinary = { platform: "eBay", product_name: "8x10 Moth Print", quantity: 2 };
  assert.equal(displayProductName(ordinary), ordinary.product_name);
  assert.equal(bundleDetails(ordinary), null);
});

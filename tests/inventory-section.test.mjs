import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("inventory is not a desktop or mobile tab, and old bookmarks redirect safely", () => {
  for (const file of ["src/components/Layout.jsx", "src/components/BottomNav.jsx", "src/components/ScrollToTop.jsx"]) {
    assert.doesNotMatch(source(file), /["']\/inventory["']/);
  }
  assert.match(source("src/App.jsx"), /path="\/inventory" element={<Navigate to="\/dashboard" replace \/>}/);
});

test("inventory panels and links are removed while the monthly expense ledger remains", () => {
  for (const file of ["src/pages/Dashboard.jsx", "src/pages/Expenses.jsx", "src/pages/AverageOrderCost.jsx", "src/pages/Reports.jsx", "src/pages/AboutArtFlow.jsx"]) {
    assert.doesNotMatch(source(file), /to=["']\/inventory["']|Inventory Preview|Frame Inventory on Hand/);
  }
  assert.match(source("src/pages/Expenses.jsx"), /monthlyExpenseGroups\(categorized, year\)/);
  assert.match(source("src/pages/Expenses.jsx"), /ExpenseReviewQueue/);
  assert.match(source("src/pages/Dashboard.jsx"), /useEntity\("InventoryCost"/);
  assert.match(source("src/pages/Reports.jsx"), /to="\/average-order-cost"/);
});

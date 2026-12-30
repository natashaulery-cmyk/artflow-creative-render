import { orderBelongsToYear } from "./orderYears.js";
import { expenseBelongsToYear } from "./expensePeriods.js";

// Annual estimate only; keep records in their original sale or purchase year.
export function calculateTaxOverview(orders, expenses, year, rate) {
  const businessProfit = orders.filter((o) => orderBelongsToYear(o, year))
    .reduce((s, o) => s + (o.estimated_profit || 0), 0);
  const deductions = expenses.filter((e) => expenseBelongsToYear(e, year))
    .reduce((s, e) => s + (e.deductible_amount ?? ((e.amount || 0) * ((e.deductible_percent ?? 100) / 100))), 0);
  const taxableProfit = businessProfit - deductions;
  const reserve = Math.max(0, taxableProfit) * (rate / 100);
  return { businessProfit, deductions, taxableProfit, reserve, afterReserve: taxableProfit - reserve };
}

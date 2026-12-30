import { localSaleDate, monthKeysForYear, orderYearOptions } from "./orderYears.js";

// Use the purchase date, not the date an email was imported or approved.
export function expenseMonth(expense) {
  const match = String(expense?.date || "").match(/^(\d{4}-(?:0[1-9]|1[0-2]))-\d{2}(?:$|T| )/);
  return match ? match[1] : "";
}

export function expenseBelongsToYear(expense, year) {
  return expenseMonth(expense).slice(0, 4) === String(year);
}

export function expenseYearOptions(records, activeYear) {
  // Do not hide older purchase records if a ledger predates the Orders archive.
  const years = new Set(orderYearOptions(activeYear));
  for (const expense of records) {
    const month = expenseMonth(expense);
    if (month) years.add(Number(month.slice(0, 4)));
  }
  return Array.from(years).sort((a, b) => b - a);
}

export function expenseTotal(records) {
  return records.reduce((sum, expense) => {
    const amount = Number(expense.amount);
    return sum + (Number.isFinite(amount) ? amount : 0);
  }, 0);
}

// Input is the approved ledger (or an approved category subset).
// Return all twelve months, including months without any recorded expenses.
export function monthlyExpenseGroups(records, year) {
  const months = new Map(monthKeysForYear(year).map(key => [key, []]));
  for (const expense of records) {
    months.get(expenseMonth(expense))?.push(expense);
  }
  return Array.from(months, ([key, items]) => ({
    key, items, total: expenseTotal(items),
  }));
}

export function monthWithinYear(year, now = new Date()) {
  if (year > now.getFullYear()) return `${year}-01`;
  if (year < now.getFullYear()) return `${year}-12`;
  return localSaleDate(now).slice(0, 7);
}

export function defaultExpenseDate(year, month = "All", now = new Date()) {
  const today = localSaleDate(now);
  return today.slice(0, 4) === String(year) &&
    (month === "All" || today.slice(0, 7) === month) ? today : "";
}

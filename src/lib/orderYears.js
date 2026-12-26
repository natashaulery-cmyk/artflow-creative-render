// Orders are grouped by sale date, never by the date they were imported.
export const FIRST_ORDER_YEAR = 2026;
export const ROLLOVER_YEAR = 2027;

export function activeOrderYear(now = new Date()) {
  return Math.max(ROLLOVER_YEAR, now.getFullYear());
}

export function orderYearOptions(activeYear) {
  return Array.from({ length: activeYear - FIRST_ORDER_YEAR + 1 }, (_, index) => activeYear - index);
}

export function selectedOrderYear(value, activeYear) {
  return orderYearOptions(activeYear).includes(Number(value)) ? Number(value) : activeYear;
}

export function orderBelongsToYear(order, year) {
  return typeof order?.sale_date === "string" && order.sale_date.slice(0, 4) === String(year);
}

export function localSaleDate(now = new Date()) {
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
}

export function defaultOrderDate(year, now = new Date()) {
  return year == null || Number(year) === now.getFullYear() ? localSaleDate(now) : "";
}

export function monthKeysForYear(year) {
  return Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, "0")}`);
}

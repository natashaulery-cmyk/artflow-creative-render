import { useCallback, useEffect, useRef, useState } from "react";
import { orderBelongsToYear } from "./orderYears";

const finiteNumber = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const VERIFIED_POSHMARK_GROSS = {
  "6a8cbea5d776bdf2c88ec229": 10,
  "6a98d48a18ac60b203b42555": 10,
};

const poshmarkGrossFallback = (record) => {
  if (String(record?.platform || "").trim().toLowerCase() !== "poshmark") return 0;

  const verifiedGross = finiteNumber(VERIFIED_POSHMARK_GROSS[String(record?.order_id || "").trim()]);
  if (verifiedGross > 0) return verifiedGross;

  const earnings = finiteNumber(record?.data?.poshmark_earnings);
  if (earnings <= 0) return 0;

  // Historical Poshmark rows imported before the price parser was fixed can
  // contain earnings but a $0 gross sale total. Under the fee schedule on
  // these receipts, sales below $15 use a $2.95 fee and $15+ sales use 20%.
  const flatFeeGross = earnings + 2.95;
  const percentageGross = earnings / 0.8;
  const gross = flatFeeGross < 15 ? flatFeeGross : percentageGross;
  return Number(gross.toFixed(2));
};

const normalizeOrderRecord = (record) => {
  if (!record) return record;
  const storedSaleTotal = finiteNumber(record.sale_total);
  const saleTotal = storedSaleTotal > 0 ? storedSaleTotal : poshmarkGrossFallback(record);
  const totalCost = finiteNumber(record.total_cost);
  const storedProfit = finiteNumber(record.estimated_profit);
  return {
    ...record,
    quantity: finiteNumber(record.quantity),
    unit_price: finiteNumber(record.unit_price) || (finiteNumber(record.quantity) > 0 ? Number((saleTotal / finiteNumber(record.quantity)).toFixed(2)) : saleTotal),
    sale_total: saleTotal,
    base_item_cost: finiteNumber(record.base_item_cost),
    paper_ink_cost: finiteNumber(record.paper_ink_cost),
    packaging_cost: finiteNumber(record.packaging_cost),
    total_cost: totalCost,
    estimated_profit: storedSaleTotal > 0 ? storedProfit : Number((saleTotal - totalCost).toFixed(2)),
  };
};

export function useOrders(year = null) {
  const [records, setRecords] = useState([]);
  const [loadedYear, setLoadedYear] = useState(undefined);
  const [error, setError] = useState(null);
  const latestRequest = useRef(0);
  const activeYear = useRef(year);
  activeYear.current = year;
  const reload = useCallback(async (_options = {}) => {
    const requestedYear = activeYear.current;
    const requestId = ++latestRequest.current;
    const isCurrent = () => requestId === latestRequest.current && requestedYear === activeYear.current;
    try {
      // Connector syncing is owned by AuthContext so every screen reads the same
      // Neon snapshot without starting duplicate Gmail/Tracker jobs.
      const query = new URLSearchParams({ op: "orders" });
      if (requestedYear != null) query.set("year", String(requestedYear));
      const response = await fetch(`/api/neon-data?${query.toString()}`, {
        credentials: "include",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        const returnTo = window.location.pathname + window.location.search;
        window.location.replace(`/login?returnTo=${encodeURIComponent(returnTo)}`);
        return;
      }
      if (!response.ok) throw new Error(data.error || `Neon orders ${response.status}`);
      const orders = Array.isArray(data.orders) ? data.orders.map(normalizeOrderRecord) : [];
      if (isCurrent()) {
        setRecords(orders.filter((order) =>
          order?.archived !== true && (requestedYear == null || orderBelongsToYear(order, requestedYear))
        ));
        setError(null);
      }
    } catch (error) {
      console.error("Failed to load business orders:", error);
      if (isCurrent()) {
        setRecords([]);
        setError(error);
      }
    } finally {
      if (isCurrent()) setLoadedYear(requestedYear);
    }
  }, []);

  useEffect(() => {
    // Load once on mount, then refresh only after the shared connector sync
    // finishes. AuthContext already owns the 15-minute in-app sync cadence;
    // polling the full order ledger every minute wastes Neon network transfer.
    reload();
    const onSynced = () => reload();
    window.addEventListener("artflow:data-synced", onSynced);
    return () => {
      window.removeEventListener("artflow:data-synced", onSynced);
      latestRequest.current += 1;
    };
  }, [reload, year]);

  const setOrderShipped = useCallback(async (id, shipped) => {
    const shippedAt = shipped ? new Date().toISOString() : null;
    setRecords((current) =>
      current.map((order) =>
        order?.id === id || order?.base44_id === id
          ? { ...order, shipped, shipped_at: shippedAt }
          : order
      )
    );

    try {
      const response = await fetch("/api/neon-data?op=orders", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_shipped", id, shipped }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `Order update ${response.status}`);
      return data.item;
    } catch (error) {
      setRecords((current) =>
        current.map((order) =>
          order?.id === id || order?.base44_id === id
            ? { ...order, shipped: !shipped, shipped_at: null }
            : order
        )
      );
      throw error;
    }
  }, []);

  const loading = loadedYear !== year;
  return {
    records: loading ? [] : records,
    loading,
    error: loading ? null : error,
    reload,
    setOrderShipped,
  };
}

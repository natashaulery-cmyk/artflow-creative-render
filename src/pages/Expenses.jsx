import React, { useState, useMemo, useEffect, useRef } from "react";
import { materializeRecurringExpenses } from "@/lib/recurringExpenses";
import { Plus, RefreshCw } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useEntity, isApprovedExpense } from "@/lib/useBusinessData";
import ExpenseReviewQueue from "@/components/ExpenseReviewQueue";
import { useOrders } from "@/lib/useOrders";
import { formatMoney, formatDate, monthLabel } from "@/lib/format";
import { activeOrderYear, monthKeysForYear } from "@/lib/orderYears";
import { expenseBelongsToYear, expenseTotal, monthlyExpenseGroups, defaultExpenseDate, expenseYearOptions } from "@/lib/expensePeriods";
import { EmptyRow } from "@/components/Cards";
import ExpenseForm from "@/components/ExpenseForm";
import ExportButton from "@/components/ExportButton";
import PullToRefresh from "@/components/PullToRefresh";
import PageHeader from "@/components/PageHeader";
import { useModalRoute } from "@/hooks/useModalRoute";
import { EXPENSE_CATEGORY_FILTERS } from "@/lib/expenseCategories";

export default function Expenses() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const activeYear = activeOrderYear();
  const params = new URLSearchParams(pathname === "/expenses" ? search : "");
  const { records, loading: expensesLoading, reload: reloadExpenses } = useEntity("Expense", "-date", 10000);
  const years = useMemo(() => expenseYearOptions(records, activeYear), [records, activeYear]);
  const requestedYear = Number(params.get("year"));
  const year = years.includes(requestedYear) ? requestedYear : activeYear;
  const months = monthKeysForYear(year);
  const month = months.includes(params.get("month")) ? params.get("month") : "All";
  const choosePeriod = (nextYear, nextMonth = "All") => {
    const next = new URLSearchParams();
    if (nextYear !== activeYear) next.set("year", String(nextYear));
    if (nextMonth !== "All") next.set("month", nextMonth);
    navigate(`/expenses${next.size ? `?${next}` : ""}`);
  };
  const { records: inventoryCosts } = useEntity("InventoryCost", "size");
  const { records: orders } = useOrders(year);
  const pending = useMemo(() => records.filter((e) => e?.status === "pending"), [records]);
  const approved = useMemo(() => records.filter((expense) => isApprovedExpense(expense) && expenseBelongsToYear(expense, year)), [records, year]);
  const refresh = async () => {
    await fetch("/api/gmail-expense-sync", {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ force: true }),
    }).catch(() => null);
    await fetch("/api/yahoo-mail", {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "sync_expenses" }),
    }).catch(() => null);
    await reloadExpenses({ fresh: true });
  };
  const [filter, setFilter] = useState("All");
  // The tab remains mounted during navigation; do not carry a category
  // selection into a different year or a new visit from the dashboard.
  useEffect(() => {
    if (pathname === "/expenses") setFilter("All");
  }, [pathname, year]);
  const { isOpen: formOpen, open: openForm, close: closeForm } = useModalRoute();
  const [editRecord, setEditRecord] = useState(null);
  const [importingEmail, setImportingEmail] = useState(false);
  const recurringChecked = useRef(false);
  const mailboxRefreshStarted = useRef(false);

  useEffect(() => {
    if (mailboxRefreshStarted.current) return;
    mailboxRefreshStarted.current = true;
    (async () => {
      await fetch("/api/gmail-expense-sync", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
      }).catch(() => null);
      await fetch("/api/yahoo-mail", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_expenses" }),
      }).catch(() => null);
      await reloadExpenses({ fresh: true });
    })();
  }, []);

  useEffect(() => {
    if (expensesLoading || recurringChecked.current) return;
    recurringChecked.current = true;
    (async () => {
      try {
        const created = await materializeRecurringExpenses(records);
        if (created > 0) {
          toast.success(
            `${created} recurring expense${created > 1 ? "s" : ""} added automatically`
          );
          await reloadExpenses({ fresh: true });
        }
      } catch {
        // Recurring generation is best-effort; existing expenses stay visible.
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records, expensesLoading]);

  const importForwardedExpenses = async () => {
    setImportingEmail(true);
    try {
      const gmailResponse = await fetch("/api/gmail-expense-sync", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force: true }),
      });
      const gmailData = await gmailResponse.json().catch(() => ({}));

      const yahooResponse = await fetch("/api/yahoo-mail", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_expenses" }),
      });
      const yahooData = await yahooResponse.json().catch(() => ({}));

      const gmailHardFailure = !gmailResponse.ok && gmailResponse.status !== 409;
      const yahooHardFailure = !yahooResponse.ok && ![400, 409].includes(yahooResponse.status);
      if (gmailHardFailure || yahooHardFailure) {
        throw new Error(
          gmailHardFailure
            ? (gmailData?.error || "Gmail expense sync failed")
            : (yahooData?.error || "Yahoo expense sync failed")
        );
      }

      await reloadExpenses({ fresh: true });

      const yahooChecked = Number(yahooData?.expenses?.checked || 0);
      const yahooImported = Number(yahooData?.expenses?.imported || 0);
      const yahooSkipped = Number(yahooData?.expenses?.skipped || 0);
      const yahooMessage = yahooResponse.ok
        ? `Yahoo checked ${yahooChecked} message${yahooChecked === 1 ? "" : "s"} · ${yahooImported} imported · ${yahooSkipped} skipped`
        : "";
      const gmailMessage = gmailResponse.ok
        ? gmailData?.message
        : (gmailData?.error || "Reconnect Gmail to resume expense syncing");
      const messages = [gmailMessage, yahooMessage].filter(Boolean);

      if (messages.length) {
        if (!gmailResponse.ok) toast.info(messages.join(" · "));
        else toast.success(messages.join(" · "));
      }
      else if (!gmailResponse.ok) toast.info(gmailData?.error || "Reconnect Gmail to resume expense syncing");
      else if (!yahooResponse.ok) toast.info(yahooData?.error || "Reconnect Yahoo to resume expense syncing");
      else toast.success("Expenses are up to date");
    } catch (e) {
      toast.error("Expense refresh failed", { description: e?.message });
    } finally {
      setImportingEmail(false);
    }
  };

  const frameItems = useMemo(
    () =>
      inventoryCosts
        .filter((i) => (i.category || "Frame") === "Frame")
        .map((i) => ({
          size: i.size,
          qty: i.quantity_on_hand || 0,
          unit: i.base_item_cost || 0,
          total: +(((i.base_item_cost || 0) * (i.quantity_on_hand || 0)).toFixed(2)),
        }))
        .filter((f) => f.qty > 0),
    [inventoryCosts]
  );

  const frameTotal = useMemo(
    () => frameItems.reduce((s, f) => s + f.total, 0),
    [frameItems]
  );

  const categorized = useMemo(() => {
    return approved.filter((e) => filter === "All" || e.category === filter);
  }, [approved, filter]);

  const monthly = useMemo(() => monthlyExpenseGroups(categorized, year), [categorized, year]);
  const grouped = monthly.filter((group) => month === "All" ? group.items.length > 0 : group.key === month).reverse();
  const visible = grouped.flatMap((group) => group.items);
  const totalAll = expenseTotal(visible);
  const visibleOrders = orders.filter((order) => month === "All" || String(order.sale_date || "").slice(0, 7) === month);
  const periodLabel = month === "All" ? String(year) : monthLabel(month);

  const openEdit = (rec) => {
    setEditRecord(rec);
    openForm();
  };

  return (
    <div className="space-y-5">
      <PullToRefresh onRefresh={refresh} />
      <PageHeader
        title="Expenses"
        subtitle={`Track business expenses · ${year}`}
        right={
          <div className="flex items-center gap-2">
            <ExportButton orders={visibleOrders} expenses={visible} />
            <button
              onClick={() => {
                setEditRecord(null);
                openForm();
              }}
              className="shrink-0 h-11 px-4 rounded-2xl bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] font-semibold flex items-center gap-2 active:scale-95 transition-transform"
            >
              <Plus className="w-5 h-5" strokeWidth={2.5} /> Add
            </button>
          </div>
        }
      />

      <section className="bg-card rounded-2xl p-4 border border-[hsl(var(--border))] space-y-3">
        <div>
          <p className="font-medium">Expense records</p>
          <p className="text-xs text-muted-foreground mt-1">Your saved business expenses are stored securely with Art Flow. Use Refresh to load the latest records.</p>
        </div>
        <button
          onClick={importForwardedExpenses}
          disabled={importingEmail}
          className="w-full h-11 rounded-2xl bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] flex items-center justify-center gap-2 text-sm font-semibold disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${importingEmail ? "animate-spin" : ""}`} />
          {importingEmail ? "Refreshing expenses…" : "Refresh Expenses"}
        </button>
      </section>

      {pending.length > 0 && <p className="text-xs text-muted-foreground">Unreviewed purchases from all years</p>}
      <ExpenseReviewQueue pending={pending} />

      <div className="flex flex-wrap gap-2" role="group" aria-label="Expense year">
        {years.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={year === option}
            onClick={() => { setFilter("All"); choosePeriod(option); }}
            className={`flex-1 min-w-[8rem] rounded-2xl px-4 py-3 text-sm font-semibold border border-[hsl(var(--border))] ${year === option
              ? "bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]"
              : "bg-card text-foreground"}`}
          >{option}{option === activeYear ? " Expenses" : " Archive"}</button>
        ))}
      </div>

      <div className="pastel-peach rounded-3xl p-5 border border-[hsl(var(--border))]">
        <p className="text-[11px] font-semibold text-foreground uppercase">
          {periodLabel} · {filter === "All" ? "Business Expenses" : filter}
        </p>
        <p className="font-heading text-3xl mt-1 text-foreground">{expensesLoading ? "—" : formatMoney(totalAll)}</p>
        <p className="text-xs text-muted-foreground mt-1">{expensesLoading ? "Loading expenses…" : `${visible.length} approved expense${visible.length === 1 ? "" : "s"}`}</p>
      </div>

      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1">
        {EXPENSE_CATEGORY_FILTERS.map((c) => (
          <button
            key={c}
            onClick={() => setFilter(c)}
            className={`px-3.5 h-9 rounded-full text-xs font-medium shrink-0 ${
              filter === c
                ? "bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]"
                : "bg-muted text-muted-foreground"
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-heading text-base">Monthly breakdown · {year}</h2>
          <button
            type="button"
            onClick={() => choosePeriod(year)}
            aria-pressed={month === "All"}
            className={`px-3 h-9 rounded-full text-xs font-semibold ${month === "All" ? "bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]" : "bg-muted text-foreground"}`}
          >All months</button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {monthly.map((group) => (
            <button
              type="button"
              key={group.key}
              aria-pressed={month === group.key}
              onClick={() => choosePeriod(year, group.key)}
              className={`text-left rounded-2xl border p-3 transition-colors ${month === group.key
                ? "border-[hsl(var(--primary))] bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]"
                : "bg-card border-[hsl(var(--border))] text-foreground hover:bg-muted/40"}`}
            >
              <p className="text-xs opacity-80">{monthLabel(group.key).split(" ")[0]}</p>
              <p className="font-heading text-base mt-1">{expensesLoading ? "—" : formatMoney(group.total)}</p>
              <p className="text-[11px] opacity-75 mt-1">{expensesLoading ? "Loading…" : `${group.items.length} expense${group.items.length === 1 ? "" : "s"}`}</p>
            </button>
          ))}
        </div>
      </section>

      {month === "All" && filter === "All" && frameItems.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-2 px-1">
            <div>
              <h2 className="font-heading text-base">Frame Inventory on Hand</h2>
              <p className="text-[11px] text-muted-foreground">Asset value — not added again to expenses</p>
            </div>
            <span className="text-sm text-foreground">
              {formatMoney(frameTotal)}
            </span>
          </div>
          <div className="space-y-2">
            {frameItems.map((f) => (
              <div
                key={f.size}
                className="bg-card rounded-2xl p-4 border border-[hsl(var(--border))] flex items-center justify-between"
              >
                <div className="min-w-0">
                  <p className="font-medium truncate">Frames — {f.size}</p>
                  <p className="text-xs text-muted-foreground">
                    <span className="text-foreground">{f.qty}</span> on hand × <span className="text-foreground">{formatMoney(f.unit)}</span>
                  </p>
                </div>
                <div className="text-right ml-3 shrink-0">
                  <p className="font-heading text-base">{formatMoney(f.total)}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {!expensesLoading && visible.length === 0 && <EmptyRow text={`No approved expenses for ${periodLabel}${filter === "All" ? "" : " in this category"}`} />}
      {expensesLoading && <EmptyRow text="Loading expenses…" />}

      {grouped.filter((group) => group.items.length > 0).map((group) => (
        <section key={group.key}>
          <div className="flex items-center justify-between mb-2 px-1">
            <h2 className="font-heading text-base">{monthLabel(group.key)}</h2>
            <span className="text-sm text-foreground">
              {formatMoney(group.total)}
            </span>
          </div>
          <div className="space-y-2">
            {group.items.map((e) => (
              <button
                key={e.id}
                onClick={() => openEdit(e)}
                className="w-full text-left bg-card rounded-2xl p-4 border border-[hsl(var(--border))] flex items-center justify-between active:scale-[0.99] transition-transform"
              >
                <div className="min-w-0">
                  <p className="font-medium truncate">{e.description}</p>
                  <p className="text-xs text-muted-foreground">
                    {e.category} · <span className="text-foreground">{formatDate(e.date)}</span>
                    {e.data?.recurring === "monthly" && (
                      <span className="ml-1 text-[hsl(var(--primary))] font-medium">↻ Monthly</span>
                    )}
                  </p>
                </div>
                <div className="text-right ml-3 shrink-0">
                  <p className="font-heading text-base">{formatMoney(e.amount)}</p>
                  <p className="text-[11px] text-muted-foreground">
                    <span className="text-foreground">{e.deductible_percent ?? 100}%</span> ded.
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      ))}

      <button
        onClick={() => {
          setEditRecord(null);
          openForm();
        }}
        className="fixed bottom-24 right-5 w-14 h-14 rounded-full bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] shadow-lg shadow-[hsl(var(--primary))]/40 flex items-center justify-center active:scale-95 transition-transform z-30"
        style={{ left: "50%", transform: "translateX(calc(50vw - 2.75rem - 1.25rem))" }}
        aria-label="Add expense"
      >
        <Plus className="w-6 h-6" strokeWidth={2.5} />
      </button>

      <ExpenseForm
        open={formOpen}
        onClose={closeForm}
        record={editRecord}
        defaultDate={defaultExpenseDate(year, month)}
      />
    </div>
  );
}


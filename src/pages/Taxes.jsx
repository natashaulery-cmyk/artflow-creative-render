import React, { useMemo } from "react";
import { useEntity, useTaxRate, isApprovedExpense } from "@/lib/useBusinessData";
import { useOrders } from "@/lib/useOrders";
import { formatMoney } from "@/lib/format";
import { StatCard } from "@/components/Cards";
import PageHeader from "@/components/PageHeader";
import { useLocation, useNavigate } from "react-router-dom";
import { activeOrderYear, orderYearOptions, selectedOrderYear } from "@/lib/orderYears";
import { calculateTaxOverview } from "@/lib/taxOverview";

export default function Taxes() {
  const navigate = useNavigate();
  const { search } = useLocation();
  const activeYear = activeOrderYear();
  const year = selectedOrderYear(new URLSearchParams(search).get("year"), activeYear);
  const { records: orders, loading: ordersLoading, error: ordersError } = useOrders(year);
  const { records: allExpenses, loading: expensesLoading } = useEntity("Expense", "-date", 10000);
  const [rate, setRate] = useTaxRate();

  const calc = useMemo(() => calculateTaxOverview(
    orders, allExpenses.filter(isApprovedExpense), year, rate
  ), [orders, allExpenses, year, rate]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Taxes"
        subtitle={<><span className="text-foreground">{year}</span> tax overview</>}
        onBack={() => navigate(-1)}
      />

      <div className="flex flex-wrap gap-2" role="group" aria-label="Tax year">
        {orderYearOptions(activeYear).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={year === option}
            onClick={() => navigate(option === activeYear ? "/taxes" : `/taxes?year=${option}`)}
            className={`flex-1 min-w-[8rem] rounded-2xl px-4 py-3 text-sm font-semibold border border-[hsl(var(--border))] ${year === option
              ? "bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]"
              : "bg-card text-foreground"}`}
          >
            {option}{option === activeYear ? " Taxes" : " Archive"}
          </button>
        ))}
      </div>
      {ordersLoading || expensesLoading ? (
        <p className="text-sm text-muted-foreground">Loading {year} tax overview…</p>
      ) : ordersError ? (
        <p role="alert" className="text-sm text-muted-foreground">Could not load {year} sales. Refresh the page to try again.</p>
      ) : (
      <>
      <div className="grid grid-cols-2 gap-3">
        <StatCard
          tone="mint"
          label="Business Profit"
          value={formatMoney(calc.businessProfit)}
        />
        <StatCard
          tone="peach"
          label="Additional Deductions"
          value={formatMoney(calc.deductions)}
        />
      </div>

      <div className="bg-card rounded-3xl p-5 border border-[hsl(var(--border))]">
        <div className="flex items-center justify-between mb-1">
          <span className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Taxable Business Profit
          </span>
        </div>
        <p className="font-heading text-3xl text-foreground">
          {formatMoney(calc.taxableProfit)}
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          Estimated profit minus business deductions
        </p>
      </div>

      <div className="bg-card rounded-3xl p-5 border border-[hsl(var(--border))]">
        <label className="text-sm font-semibold text-muted-foreground uppercase tracking-wide block mb-3">
          Tax Reserve Rate
        </label>
        <div className="flex items-center gap-4">
          <input
            type="range"
            min="0"
            max="50"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            className="flex-1 accent-[hsl(var(--primary))]"
          />
          <div className="flex items-center w-20 shrink-0">
            <input
              type="number"
              min="0"
              max="100"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              className="w-14 h-12 px-3 rounded-2xl bg-muted border border-input text-center text-lg font-heading focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <span className="text-lg ml-1">%</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3">
        <div className="pastel-yellow rounded-3xl p-5 border border-[hsl(var(--border))]">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase">
            Suggested Tax Reserve
          </p>
          <p className="font-heading text-3xl mt-1">{formatMoney(calc.reserve)}</p>
          <p className="text-xs text-muted-foreground mt-1">
            <span className="text-foreground">{rate}%</span> of taxable business profit
          </p>
        </div>
        <div className="pastel-blue rounded-3xl p-5 border border-[hsl(var(--border))]">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase">
            After Tax Reserve
          </p>
          <p className="font-heading text-3xl mt-1">{formatMoney(calc.afterReserve)}</p>
          <p className="text-xs text-muted-foreground mt-1">
            What remains after setting aside taxes
          </p>
        </div>
      </div>
      </>
      )}
    </div>
  );
}
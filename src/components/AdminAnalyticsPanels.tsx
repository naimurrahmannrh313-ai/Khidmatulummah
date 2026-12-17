import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Plus,
  Printer,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { BANGLADESH_DISTRICTS } from '../data/bangladeshLocations.ts';
import { auth } from '../lib/firebase.ts';
import {
  deleteDocAdmin,
  makeSafeId,
  saveExpenseAdmin,
  saveWarehouseAdmin,
  transferWarehouseStockAdmin,
} from '../lib/firestoreStore.ts';
import type {
  Category,
  CustomerProfile,
  ExpenseCategory,
  ExpenseRecord,
  Order,
  Product,
  ProductBatch,
  Warehouse,
} from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';

const INPUT_CLS =
  'rounded-lg border border-[#D8DBD3] bg-white px-3 py-2 text-xs text-[#181E19] placeholder:text-[#828B83] focus:outline-none focus:border-[var(--ku-primary)] focus:ring-2 focus:ring-[var(--ku-primary)]/10 transition-colors';

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Product Cost',
  'Delivery',
  'Packaging',
  'Salary',
  'Marketing',
  'Other',
];

function timestampToMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'string' || typeof ts === 'number') {
    return new Date(ts).getTime() || 0;
  }
  return 0;
}

export function estimateOrderCost(order: Order, productLookup: Map<string, Product>): number {
  return order.items.reduce((sum, item) => {
    const prod = productLookup.get(item.productId);
    const unitCost =
      prod?.wholesalePrice && prod.wholesalePrice > 0
        ? prod.wholesalePrice
        : Math.round(item.price * 0.65);
    return sum + unitCost * item.quantity;
  }, 0);
}

/* ============================================================================
 * 1. OVERVIEW ANALYTICS ENHANCEMENTS (Ecomora & Order Analysis pattern)
 * ========================================================================== */

interface AdminOverviewEnhancementsProps {
  orders: Order[];
  products: Product[];
  categories: Category[];
  expenses: ExpenseRecord[];
  onInspectOrder: (order: Order) => void;
  onInspectProduct: (product: Product) => void;
}

export const AdminOverviewEnhancements: React.FC<AdminOverviewEnhancementsProps> = ({
  orders,
  products,
  categories,
  expenses,
  onInspectProduct,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const productLookup = useMemo(() => {
    const map = new Map<string, Product>();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const dualSeries = useMemo(() => {
    const days: Array<{ label: string; fullDate: string; revenue: number; profit: number; fulfilled: number; cancelled: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' });
      const fullDate = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const dayOrders = orders.filter((o) => {
        const ms = timestampToMs(o.createdAt);
        if (!ms) return false;
        const od = new Date(ms);
        return (
          od.getDate() === d.getDate() &&
          od.getMonth() === d.getMonth() &&
          od.getFullYear() === d.getFullYear()
        );
      });
      const valid = dayOrders.filter((o) => !['Cancelled', 'Returned', 'Refunded'].includes(o.status));
      const rev = valid.reduce((s, o) => s + o.total, 0);
      const cogs = valid.reduce((s, o) => s + estimateOrderCost(o, productLookup), 0);
      const dayExp = expenses
        .filter((ex) => ex.date === d.toISOString().slice(0, 10))
        .reduce((s, ex) => s + ex.amount, 0);
      const fulfilled = dayOrders.filter((o) => o.status === 'Delivered').length;
      const cancelled = dayOrders.filter((o) => ['Cancelled', 'Returned', 'Refunded'].includes(o.status)).length;
      days.push({
        label,
        fullDate,
        revenue: rev,
        profit: Math.max(0, rev - cogs - dayExp),
        fulfilled,
        cancelled,
      });
    }
    return days;
  }, [orders, productLookup, expenses]);

  const maxDual = Math.max(1000, ...dualSeries.map((d) => d.revenue));

  const categoryBreakdown = useMemo(() => {
    const totals = new Map<string, { name: string; revenue: number; units: number }>();
    orders.forEach((o) => {
      if (['Cancelled', 'Returned', 'Refunded'].includes(o.status)) return;
      o.items.forEach((it) => {
        const prod = productLookup.get(it.productId);
        const catId = prod?.categoryId || 'other';
        const catName =
          categories.find((c) => c.id === catId)?.name || prod?.categoryName || 'Organic Foods';
        const prev = totals.get(catId) || { name: catName, revenue: 0, units: 0 };
        prev.revenue += it.price * it.quantity;
        prev.units += it.quantity;
        totals.set(catId, prev);
      });
    });
    const arr = Array.from(totals.values()).sort((a, b) => b.revenue - a.revenue);
    const totalRev = arr.reduce((s, x) => s + x.revenue, 0) || 1;
    return arr.slice(0, 5).map((item) => ({
      ...item,
      share: Math.round((item.revenue / totalRev) * 100),
    }));
  }, [orders, productLookup, categories]);

  const topProducts = useMemo(() => {
    const counts = new Map<string, { product: Product; units: number; revenue: number }>();
    orders.forEach((o) => {
      if (['Cancelled', 'Returned', 'Refunded'].includes(o.status)) return;
      o.items.forEach((it) => {
        const prod = productLookup.get(it.productId);
        if (!prod) return;
        const prev = counts.get(prod.id) || { product: prod, units: 0, revenue: 0 };
        prev.units += it.quantity;
        prev.revenue += it.price * it.quantity;
        counts.set(prod.id, prev);
      });
    });
    if (counts.size === 0) {
      return products
        .filter((p) => p.bestSeller || p.featured)
        .slice(0, 4)
        .map((product) => ({ product, units: 0, revenue: 0 }));
    }
    return Array.from(counts.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 4);
  }, [orders, productLookup, products]);

  const satisfactionStats = useMemo(() => {
    const delivered = orders.filter((o) => o.status === 'Delivered').length;
    const returns = orders.filter((o) => ['Returned', 'Refunded', 'Cancelled'].includes(o.status)).length;
    const total = Math.max(1, delivered + returns);
    return {
      delivered,
      returns,
      satisfiedPct: Math.round((delivered / total) * 100),
    };
  }, [orders]);

  const DONUT_COLORS = ['var(--ku-primary)', 'var(--ku-primary-400)', 'var(--ku-accent)', '#8BA88E', '#C5CEBF'];

  const donutSegments = useMemo(() => {
    const circumference = 2 * Math.PI * 44; // r=44 => ~276.46
    const total = categoryBreakdown.reduce((s, c) => s + c.revenue, 0);
    if (total <= 0) return [];
    let offset = 0;
    return categoryBreakdown.map((cat, idx) => {
      const pct = cat.revenue / total;
      const len = Math.max(6, pct * circumference);
      const seg = {
        ...cat,
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
        dashArray: `${len} ${circumference - len}`,
        dashOffset: -offset,
      };
      offset += len;
      return seg;
    });
  }, [categoryBreakdown]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Dual-Bar Revenue vs Net Profit Chart (Ecomora Pattern) */}
      <div className="lg:col-span-5 bg-white border border-[#E4E6DF] rounded-xl p-6 flex flex-col justify-between gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19]">
              Revenue vs Estimated Profit
            </h2>
            <p className="text-xs text-[#6B756D]">7-day margin comparison (BDT)</p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-medium text-[#5A655C]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[var(--ku-primary)]" />
              Revenue
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[var(--ku-accent)]" />
              Net Profit
            </span>
          </div>
        </div>

        <div className="relative h-48 pt-6 flex items-end gap-3">
          {dualSeries.map((d, idx) => {
            const revH = d.revenue > 0 ? Math.max(8, Math.round((d.revenue / maxDual) * 100)) : 4;
            const profH = d.profit > 0 ? Math.max(6, Math.round((d.profit / maxDual) * 100)) : 3;
            const isHovered = hoveredIdx === idx;
            return (
              <div
                key={d.fullDate}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 relative"
              >
                {isHovered && (
                  <div className="absolute -top-3 z-20 bg-[#081149] text-white px-2.5 py-1.5 rounded-lg text-[10px] whitespace-nowrap shadow-md pointer-events-none">
                    <p className="font-mono font-semibold">Rev: ৳{d.revenue.toLocaleString()}</p>
                    <p className="font-mono text-[var(--ku-accent)]">Est Profit: ৳{d.profit.toLocaleString()}</p>
                    <p className="text-slate-300">
                      {d.fullDate} · {d.fulfilled} delivered / {d.cancelled} returns
                    </p>
                  </div>
                )}
                <div className="w-full h-full flex items-end justify-center gap-1">
                  <div
                    className={`w-2.5 sm:w-3 rounded-t-sm transition-all ${
                      d.revenue > 0 ? 'bg-[var(--ku-primary)]' : 'bg-[#EAECE6]'
                    }`}
                    style={{ height: `${revH}%` }}
                  />
                  <div
                    className={`w-2.5 sm:w-3 rounded-t-sm transition-all ${
                      d.profit > 0 ? 'bg-[#D5A847]' : 'bg-[#F0EFE9]'
                    }`}
                    style={{
                      height: `${profH}%`,
                      backgroundImage:
                        d.profit > 0
                          ? 'repeating-linear-gradient(-45deg, rgba(255,255,255,0.22), rgba(255,255,255,0.22) 3px, transparent 3px, transparent 6px)'
                          : undefined,
                    }}
                  />
                </div>
                <span className="text-[11px] font-medium text-[#5A655C]">{d.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Total Sales Statistics Ring Donut + Fulfilled vs Returned Ratio (Ecomora Pattern) */}
      <div className="lg:col-span-4 bg-white border border-[#E4E6DF] rounded-xl p-6 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19]">
              Total Sales Statistics
            </h2>
            <p className="text-xs text-[#6B756D]">Category share by order revenue</p>
          </div>
          <span className="text-[11px] font-mono text-[#6B756D]">Live</span>
        </div>

        {categoryBreakdown.length === 0 ? (
          <p className="text-xs text-[#6B756D] py-8 text-center">
            Category donut statistics will appear once orders are recorded.
          </p>
        ) : (
          <div className="flex items-center gap-5">
            <div className="relative h-28 w-28 shrink-0">
              <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
                <circle cx="56" cy="56" r="44" fill="none" stroke="#ECEEE7" strokeWidth="14" />
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.name}
                    cx="56"
                    cy="56"
                    r="44"
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="14"
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="text-base font-mono tabular-nums font-bold text-[#181E19]">
                  {satisfactionStats.delivered}
                </span>
                <span className="text-[10px] text-[#6B756D]">Delivered</span>
              </div>
            </div>

            <div className="flex-1 min-w-0 space-y-2">
              {donutSegments.slice(0, 4).map((cat) => (
                <div key={cat.name} className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="font-medium text-[#181E19] truncate">{cat.name}</span>
                  </span>
                  <span className="font-mono tabular-nums text-[#5A655C] shrink-0">
                    {cat.share}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Order Analysis Fulfillment vs Returns Bar */}
        <div className="pt-4 border-t border-[#EBEDE7] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#39453B]">Fulfilled vs Cancelled/Returned</span>
            <span className="font-mono font-semibold text-[var(--ku-primary)]">{satisfactionStats.satisfiedPct}% Fulfilled</span>
          </div>
          <div className="h-2.5 rounded-full bg-[#F2CCCC] overflow-hidden flex">
            <div
              className="h-full bg-[var(--ku-primary)]"
              style={{ width: `${satisfactionStats.satisfiedPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-[#6B756D]">
            <span>{satisfactionStats.delivered} Delivered</span>
            <span>{satisfactionStats.returns} Cancelled / Returned</span>
          </div>
        </div>
      </div>

      {/* Top Selling Products */}
      <div className="lg:col-span-3 bg-white border border-[#E4E6DF] rounded-xl p-6 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19]">
            Top Selling Products
          </h2>
          <TrendingUp className="h-4 w-4 text-[var(--ku-primary)]" />
        </div>
        <div className="divide-y divide-[#EBEDE7] flex-1">
          {topProducts.map((entry) => (
            <button
              key={entry.product.id}
              type="button"
              onClick={() => onInspectProduct(entry.product)}
              className="w-full py-2.5 flex items-center gap-3 text-left hover:bg-[#FAFBF8] -mx-2 px-2 rounded-lg transition-colors"
            >
              <div className="h-10 w-10 rounded-lg border border-[#E4E6DF] bg-[#F7F8F5] overflow-hidden shrink-0">
                <ResilientImage
                  src={entry.product.images?.[0]}
                  alt={entry.product.name}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#181E19] truncate">{entry.product.name}</p>
                <p className="text-[11px] font-mono text-[#6B756D]">
                  {entry.units > 0
                    ? `${entry.units} sold · ৳${entry.revenue.toLocaleString()}`
                    : `Stock: ${entry.product.stock} · ৳${entry.product.salePrice}`}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. ACCOUNTING & P&L PANEL
 * ========================================================================== */

interface AdminAccountingPanelProps {
  orders: Order[];
  products: Product[];
  expenses: ExpenseRecord[];
}

export const AdminAccountingPanel: React.FC<AdminAccountingPanelProps> = ({
  orders,
  products,
  expenses,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Product Cost');
  const [amount, setAmount] = useState(1500);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [filterCat, setFilterCat] = useState<'all' | ExpenseCategory>('all');
  const [saving, setSaving] = useState(false);

  const productLookup = useMemo(() => {
    const map = new Map<string, Product>();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const accountingMetrics = useMemo(() => {
    const activeOrders = orders.filter((o) => !['Cancelled', 'Returned', 'Refunded'].includes(o.status));
    const grossSales = activeOrders.reduce((s, o) => s + o.total, 0);
    const collectedPaid = activeOrders
      .filter((o) => o.paymentStatus === 'paid')
      .reduce((s, o) => s + o.total, 0);
    const pendingCod = activeOrders
      .filter((o) => o.paymentStatus !== 'paid')
      .reduce((s, o) => s + o.total, 0);
    const cogsEstimate = activeOrders.reduce((s, o) => s + estimateOrderCost(o, productLookup), 0);
    const recordedExpenses = expenses.reduce((s, e) => s + e.amount, 0);
    const netProfit = grossSales - cogsEstimate - recordedExpenses;
    const marginPct = grossSales > 0 ? Math.round((netProfit / grossSales) * 100) : 0;

    return {
      grossSales,
      collectedPaid,
      pendingCod,
      cogsEstimate,
      recordedExpenses,
      netProfit,
      marginPct,
    };
  }, [orders, productLookup, expenses]);

  const filteredExpenses = useMemo(
    () =>
      expenses
        .filter((e) => (filterCat === 'all' ? true : e.category === filterCat))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [expenses, filterCat]
  );

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await saveExpenseAdmin(
        {
          id: makeSafeId('exp'),
          title: title.trim(),
          category,
          amount: Math.max(0, Number(amount)),
          date,
          notes: notes.trim(),
          recordedBy: auth.currentUser?.email || 'Admin',
        },
        true
      );
      setTitle('');
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  const handleExportLedgerCsv = () => {
    const header = 'id,date,title,category,amount,recordedBy,notes\n';
    const rows = filteredExpenses
      .map((ex) =>
        [
          ex.id,
          ex.date,
          `"${ex.title.replace(/"/g, '""')}"`,
          ex.category,
          ex.amount,
          ex.recordedBy || '',
          `"${(ex.notes || '').replace(/"/g, '""')}"`,
        ].join(',')
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `khidmatul-expenses-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19] tracking-tight">
            Accounting &amp; Profit / Loss
          </h1>
          <p className="text-xs text-[#6B756D] mt-0.5">
            Track daily revenue, product COGS, operating expenses, COD receivables, and net margin.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportLedgerCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D8DBD3] bg-white text-xs font-semibold text-[#39453B] hover:bg-[#F7F8F5] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export Ledger CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap transition"
            style={{ background: 'var(--ku-gradient-primary)' }}
          >
            <Printer className="h-3.5 w-3.5" />
            Print P&amp;L Statement
          </button>
        </div>
      </div>

      {/* 4 Financial KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6B756D]">Gross Order Revenue</span>
            <Wallet className="h-4 w-4 text-[var(--ku-primary)]" />
          </div>
          <p className="text-2xl font-mono tabular-nums font-bold text-[#181E19]">
            ৳{accountingMetrics.grossSales.toLocaleString()}
          </p>
          <p className="text-[11px] font-mono text-[#5A655C]">
            Paid: ৳{accountingMetrics.collectedPaid.toLocaleString()} · COD Due: ৳{accountingMetrics.pendingCod.toLocaleString()}
          </p>
        </div>

        <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6B756D]">Estimated Product COGS</span>
            <span className="text-[11px] font-mono text-[#7C867E]">Wholesale</span>
          </div>
          <p className="text-2xl font-mono tabular-nums font-bold text-[#181E19]">
            ৳{accountingMetrics.cogsEstimate.toLocaleString()}
          </p>
          <p className="text-[11px] text-[#6B756D]">Based on product wholesale cost</p>
        </div>

        <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6B756D]">Operating Expenses</span>
            <span className="text-[11px] font-mono text-[#8A5A10]">{expenses.length} entries</span>
          </div>
          <p className="text-2xl font-mono tabular-nums font-bold text-[#9E2A2B]">
            ৳{accountingMetrics.recordedExpenses.toLocaleString()}
          </p>
          <p className="text-[11px] text-[#6B756D]">Packaging, Courier, Marketing &amp; Ops</p>
        </div>

        <div className="bg-white border border-[var(--ku-primary-soft-border)] rounded-xl p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--ku-primary)]">Net Profit Estimate</span>
            <span className="text-[11px] font-mono font-semibold text-[var(--ku-primary)]">
              {accountingMetrics.marginPct}% Margin
            </span>
          </div>
          <p
            className={`text-2xl font-mono tabular-nums font-bold ${
              accountingMetrics.netProfit >= 0 ? 'text-[var(--ku-primary)]' : 'text-[#9E2A2B]'
            }`}
          >
            ৳{accountingMetrics.netProfit.toLocaleString()}
          </p>
          <p className="text-[11px] text-[#5A655C]">Revenue − (COGS + Operating Expenses)</p>
        </div>
      </div>

      {/* Expense Recording Form + Ledger Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleAddExpense}
          className="lg:col-span-4 bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-3 no-print"
        >
          <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19]">
            Record Operating Expense
          </h2>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Expense title (e.g. Glass jars & tamper seals)"
            className={`${INPUT_CLS} w-full`}
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className={INPUT_CLS}
            >
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <input
              type="number"
              required
              min={0}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              placeholder="Amount (BDT)"
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
          <input
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={`${INPUT_CLS} w-full font-mono`}
          />
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Voucher / receipt note (optional)"
            className={`${INPUT_CLS} w-full`}
          />
          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 transition"
            style={{ background: 'var(--ku-gradient-primary)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            {saving ? 'Recording...' : 'Save Expense Entry'}
          </button>
        </form>

        <div className="lg:col-span-8 bg-white border border-[#E4E6DF] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E4E6DF] flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19]">
              Expense Ledger ({filteredExpenses.length})
            </h2>
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value as 'all' | ExpenseCategory)}
              className="rounded-lg border border-[#D8DBD3] bg-white px-2.5 py-1 text-xs text-[#39453B]"
            >
              <option value="all">All Categories</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#F7F8F5] text-[#6B756D] text-left border-b border-[#E4E6DF]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 font-medium">Description</th>
                  <th className="px-4 py-2.5 font-medium">Category</th>
                  <th className="px-4 py-2.5 font-medium text-right">Amount</th>
                  <th className="px-4 py-2.5 font-medium text-right no-print">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBEDE7]">
                {filteredExpenses.map((ex) => (
                  <tr key={ex.id} className="hover:bg-[#FAFBF8]">
                    <td className="px-4 py-2.5 font-mono text-[#5A655C] whitespace-nowrap">{ex.date}</td>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-[#181E19]">{ex.title}</p>
                      {ex.notes && <p className="text-[11px] text-[#6B756D]">{ex.notes}</p>}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-md border border-[#E4E6DF] bg-[#F7F8F5] text-[11px] font-medium text-[#39453B]">
                        {ex.category}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-[#9E2A2B] whitespace-nowrap">
                      ৳{ex.amount.toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 text-right no-print">
                      <button
                        type="button"
                        onClick={() => void deleteDocAdmin('expenses', ex.id, ex.title)}
                        className="text-[#9E2A2B] hover:opacity-75"
                        title="Delete expense"
                      >
                        <Trash2 className="h-3.5 w-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredExpenses.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-[#6B756D]">
                      No expenses recorded yet. Add procurement, delivery, or packaging costs on the left.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. REPORTS & EXPORTS PANEL (CSV, Excel .xls, Print/PDF)
 * ========================================================================== */

interface AdminReportsPanelProps {
  orders: Order[];
  products: Product[];
  customers: CustomerProfile[];
  expenses: ExpenseRecord[];
}

type ReportTab = 'sales' | 'products' | 'pnl' | 'courier' | 'customers';

export const AdminReportsPanel: React.FC<AdminReportsPanelProps> = ({
  orders,
  products,
  customers,
  expenses,
}) => {
  const [reportTab, setReportTab] = useState<ReportTab>('sales');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const productLookup = useMemo(() => {
    const map = new Map<string, Product>();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const filteredOrders = useMemo(() => {
    const fromMs = fromDate ? new Date(fromDate).getTime() : 0;
    const toMs = toDate ? new Date(toDate).getTime() + 86399999 : Infinity;
    return orders.filter((o) => {
      const ms = timestampToMs(o.createdAt);
      if (!ms) return true;
      return ms >= fromMs && ms <= toMs;
    });
  }, [orders, fromDate, toDate]);

  const reportData = useMemo(() => {
    if (reportTab === 'sales') {
      const headers = ['Order Code', 'Customer', 'Phone', 'District', 'Status', 'Payment', 'Subtotal', 'Delivery', 'Discount', 'Total'];
      const rows = filteredOrders.map((o) => [
        o.orderCode,
        o.customerName,
        o.phone,
        o.district,
        o.status,
        `${o.paymentMethod.toUpperCase()} (${o.paymentStatus})`,
        o.subtotal,
        o.deliveryCharge,
        o.discount,
        o.total,
      ]);
      return { title: 'Sales Summary Report', headers, rows };
    }
    if (reportTab === 'products') {
      const stats = new Map<string, { sku: string; name: string; units: number; revenue: number; cost: number; stock: number }>();
      products.forEach((p) =>
        stats.set(p.id, { sku: p.sku, name: p.name, units: 0, revenue: 0, cost: 0, stock: p.stock })
      );
      filteredOrders.forEach((o) => {
        if (['Cancelled', 'Returned', 'Refunded'].includes(o.status)) return;
        o.items.forEach((it) => {
          const prod = productLookup.get(it.productId);
          const row = stats.get(it.productId) || {
            sku: it.sku,
            name: it.productName,
            units: 0,
            revenue: 0,
            cost: 0,
            stock: prod?.stock || 0,
          };
          const unitCost = prod?.wholesalePrice && prod.wholesalePrice > 0 ? prod.wholesalePrice : Math.round(it.price * 0.65);
          row.units += it.quantity;
          row.revenue += it.price * it.quantity;
          row.cost += unitCost * it.quantity;
          stats.set(it.productId, row);
        });
      });
      const headers = ['SKU', 'Product', 'Units Sold', 'Revenue (BDT)', 'Est COGS (BDT)', 'Est Profit (BDT)', 'Current Stock'];
      const rows = Array.from(stats.values())
        .sort((a, b) => b.revenue - a.revenue)
        .map((r) => [r.sku, r.name, r.units, r.revenue, r.cost, r.revenue - r.cost, r.stock]);
      return { title: 'Product Performance Report', headers, rows };
    }
    if (reportTab === 'pnl') {
      const valid = filteredOrders.filter((o) => !['Cancelled', 'Returned', 'Refunded'].includes(o.status));
      const revenue = valid.reduce((s, o) => s + o.total, 0);
      const cogs = valid.reduce((s, o) => s + estimateOrderCost(o, productLookup), 0);
      const opex = expenses.reduce((s, e) => s + e.amount, 0);
      const headers = ['Line Item', 'Details', 'Amount (BDT)'];
      const rows = [
        ['Gross Sales Revenue', `${valid.length} active/delivered orders`, revenue],
        ['Estimated Product Cost (COGS)', 'Wholesale unit cost calculation', -cogs],
        ['Gross Profit', 'Revenue minus COGS', revenue - cogs],
        ['Operating Expenses', `${expenses.length} recorded expense entries`, -opex],
        ['Estimated Net Profit', 'Bottom-line surplus', revenue - cogs - opex],
      ];
      return { title: 'Profit & Loss Statement', headers, rows };
    }
    if (reportTab === 'courier') {
      const byCourier = new Map<string, { count: number; codTotal: number; paidTotal: number; delivered: number }>();
      filteredOrders.forEach((o) => {
        const key = o.courierName || 'Unassigned / Store Pickup';
        const entry = byCourier.get(key) || { count: 0, codTotal: 0, paidTotal: 0, delivered: 0 };
        entry.count += 1;
        if (o.paymentStatus === 'paid') entry.paidTotal += o.total;
        else entry.codTotal += o.total;
        if (o.status === 'Delivered') entry.delivered += 1;
        byCourier.set(key, entry);
      });
      const headers = ['Courier Partner', 'Parcels', 'Delivered', 'Prepaid Amount (BDT)', 'COD Collection Due (BDT)'];
      const rows = Array.from(byCourier.entries()).map(([k, v]) => [
        k,
        v.count,
        v.delivered,
        v.paidTotal,
        v.codTotal,
      ]);
      return { title: 'Courier & COD Collection Report', headers, rows };
    }
    const headers = ['Customer', 'Email', 'Phone', 'Group', 'Loyalty Points', 'Wallet (BDT)', 'Status'];
    const rows = customers.map((c) => [
      c.name,
      c.email,
      c.phone || '—',
      c.group,
      c.loyaltyPoints,
      c.walletBalance || 0,
      c.blocked ? 'Blocked' : 'Active',
    ]);
    return { title: 'Customer CRM Analytics Report', headers, rows };
  }, [reportTab, filteredOrders, products, productLookup, expenses, customers]);

  const exportCsv = () => {
    const escapeCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv =
      [reportData.headers.map(escapeCell).join(','), ...reportData.rows.map((r) => r.map(escapeCell).join(','))].join(
        '\n'
      );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `khidmatul-${reportTab}-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportExcelHtml = () => {
    const ths = reportData.headers.map((h) => `<th>${h}</th>`).join('');
    const trs = reportData.rows
      .map((r) => `<tr>${r.map((cell) => `<td>${String(cell ?? '')}</td>`).join('')}</tr>`)
      .join('');
    const html = `<html><head><meta charset="utf-8" /></head><body><h2>${reportData.title}</h2><table border="1"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></body></html>`;
    const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `khidmatul-${reportTab}-report-${new Date().toISOString().slice(0, 10)}.xls`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19] tracking-tight">
            Business Reports &amp; Exports
          </h1>
          <p className="text-xs text-[#6B756D] mt-0.5">
            Generate filtered financial, inventory, courier COD, and CRM exports in CSV, Excel, or PDF.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D8DBD3] bg-white text-xs font-semibold text-[#39453B] hover:bg-[#F7F8F5]"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={exportExcelHtml}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D8DBD3] bg-white text-xs font-semibold text-[var(--ku-primary)] hover:bg-[#F7F8F5]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export Excel (.xls)
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-white text-xs font-semibold hover:opacity-95 transition"
            style={{ background: 'var(--ku-gradient-primary)' }}
          >
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
        </div>
      </div>

      {/* Report Selector & Date Range */}
      <div className="bg-white border border-[#E4E6DF] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-1 p-1 bg-[#F4F5F1] rounded-lg overflow-x-auto">
          {(
            [
              ['sales', 'Sales Summary'],
              ['products', 'Product Performance'],
              ['pnl', 'Profit & Loss'],
              ['courier', 'Courier & COD'],
              ['customers', 'Customer CRM'],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setReportTab(id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                reportTab === id ? 'bg-white text-[#181E19] shadow-xs' : 'text-[#5A655C] hover:text-[#181E19]'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className={`${INPUT_CLS} font-mono`}
            aria-label="From date"
          />
          <span className="text-[#6B756D]">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className={`${INPUT_CLS} font-mono`}
            aria-label="To date"
          />
        </div>
      </div>

      {/* Report Table Preview */}
      <div className="bg-white border border-[#E4E6DF] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E4E6DF] flex items-center justify-between">
          <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19]">
            {reportData.title}
          </h2>
          <span className="text-xs font-mono text-[#6B756D]">{reportData.rows.length} rows</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F7F8F5] text-[#6B756D] text-left border-b border-[#E4E6DF]">
              <tr>
                {reportData.headers.map((h) => (
                  <th key={h} className="px-4 py-3 font-medium whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBEDE7]">
              {reportData.rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-[#FAFBF8]">
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`px-4 py-2.5 whitespace-nowrap ${
                        typeof cell === 'number' ? 'font-mono tabular-nums font-semibold text-[#181E19]' : 'text-[#39453B]'
                      }`}
                    >
                      {typeof cell === 'number' ? cell.toLocaleString() : String(cell)}
                    </td>
                  ))}
                </tr>
              ))}
              {reportData.rows.length === 0 && (
                <tr>
                  <td colSpan={reportData.headers.length} className="px-4 py-10 text-center text-[#6B756D]">
                    No records match the selected date range.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. WAREHOUSE & EXPIRY ALERTS PANEL (Embedded in Inventory & Suppliers)
 * ========================================================================== */

interface AdminWarehousesPanelProps {
  warehouses: Warehouse[];
  products: Product[];
  batches: ProductBatch[];
}

export const AdminWarehousesPanel: React.FC<AdminWarehousesPanelProps> = ({
  warehouses,
  products,
  batches,
}) => {
  const [whName, setWhName] = useState('');
  const [whDistrict, setWhDistrict] = useState('Dhaka');
  const [whAddress, setWhAddress] = useState('');
  const [whManager, setWhManager] = useState('');
  const [whCapacity, setWhCapacity] = useState(5000);

  const [trProdId, setTrProdId] = useState(products[0]?.id || '');
  const [trFrom, setTrFrom] = useState('');
  const [trTo, setTrTo] = useState('');
  const [trQty, setTrQty] = useState(20);
  const [trNote, setTrNote] = useState('');

  const expiringBatches = useMemo(() => {
    const now = Date.now();
    return batches
      .map((b) => {
        const expMs = b.expiryDate ? new Date(b.expiryDate).getTime() : 0;
        const daysLeft = expMs ? Math.ceil((expMs - now) / 86400000) : 999;
        return { ...b, daysLeft };
      })
      .filter((b) => b.daysLeft <= 90)
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [batches]);

  const handleSaveWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!whName.trim() || !whAddress.trim()) return;
    await saveWarehouseAdmin(
      {
        id: makeSafeId('wh'),
        name: whName.trim(),
        district: whDistrict,
        address: whAddress.trim(),
        managerName: whManager.trim(),
        capacityUnits: Number(whCapacity) || 0,
        active: true,
      },
      true
    );
    setWhName('');
    setWhAddress('');
    setWhManager('');
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === trProdId);
    if (!prod || !trFrom || !trTo || trFrom === trTo) return;
    await transferWarehouseStockAdmin({
      product: prod,
      fromWarehouse: trFrom,
      toWarehouse: trTo,
      quantity: Math.max(1, Number(trQty)),
      note: trNote.trim(),
    });
    setTrNote('');
  };

  return (
    <div className="space-y-6 pt-2">
      {/* Batch Expiry Alerts */}
      <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-[#8A5A10]" />
            <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19]">
              Harvest Batch Expiry Watch (≤ 90 Days)
            </h2>
          </div>
          <span className="text-xs font-mono text-[#6B756D]">{expiringBatches.length} flagged</span>
        </div>
        {expiringBatches.length === 0 ? (
          <p className="text-xs text-[var(--ku-primary)] flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" />
            All active harvest batches have more than 90 days of shelf life remaining.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {expiringBatches.map((b) => (
              <div
                key={b.id}
                className={`p-3 rounded-lg border text-xs flex items-start justify-between gap-2 ${
                  b.daysLeft <= 0
                    ? 'bg-[#FDF0F0] border-[#F2CCCC] text-[#9E2A2B]'
                    : 'bg-[#FBF5E6] border-[#ECDCB4] text-[#704608]'
                }`}
              >
                <div>
                  <p className="font-semibold">{b.productName}</p>
                  <p className="font-mono text-[11px]">Batch: {b.batchNumber}</p>
                  <p className="text-[11px] opacity-85">Exp: {b.expiryDate}</p>
                </div>
                <span className="font-mono font-bold whitespace-nowrap">
                  {b.daysLeft <= 0 ? 'Expired' : `${b.daysLeft}d left`}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Warehouses & Stock Transfer */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[var(--ku-primary)]" />
            <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19]">
              Warehouses &amp; Cold Stores ({warehouses.length})
            </h2>
          </div>
          <form onSubmit={handleSaveWarehouse} className="grid grid-cols-2 gap-2">
            <input
              required
              value={whName}
              onChange={(e) => setWhName(e.target.value)}
              placeholder="Warehouse Name (e.g. Dhaka Central)"
              className={INPUT_CLS}
            />
            <select value={whDistrict} onChange={(e) => setWhDistrict(e.target.value)} className={INPUT_CLS}>
              {BANGLADESH_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <input
              required
              value={whAddress}
              onChange={(e) => setWhAddress(e.target.value)}
              placeholder="Warehouse Street Address"
              className={`${INPUT_CLS} col-span-2`}
            />
            <input
              value={whManager}
              onChange={(e) => setWhManager(e.target.value)}
              placeholder="Manager Name"
              className={INPUT_CLS}
            />
            <input
              type="number"
              value={whCapacity}
              onChange={(e) => setWhCapacity(Number(e.target.value))}
              placeholder="Capacity (units)"
              className={`${INPUT_CLS} font-mono`}
            />
            <button
              type="submit"
              className="col-span-2 px-4 py-2 rounded-lg text-white text-xs font-semibold hover:opacity-95 transition"
              style={{ background: 'var(--ku-gradient-primary)' }}
            >
              Add Warehouse Hub
            </button>
          </form>

          <div className="divide-y divide-[#EBEDE7] text-xs">
            {warehouses.map((w) => (
              <div key={w.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#181E19]">
                    {w.name} <span className="text-[#6B756D] font-normal">· {w.district}</span>
                  </p>
                  <p className="text-[11px] text-[#6B756D]">
                    {w.address} {w.managerName ? `· Mgr: ${w.managerName}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteDocAdmin('warehouses', w.id, w.name)}
                  className="text-[#9E2A2B] hover:opacity-75"
                  title="Delete warehouse"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {warehouses.length === 0 && (
              <p className="text-xs text-[#6B756D] py-2">
                No warehouses configured yet. Add regional hubs (e.g. Chuadanga Sourcing Hub &amp; Dhaka Fulfillment).
              </p>
            )}
          </div>
        </div>

        {/* Inter-Warehouse Stock Transfer */}
        <form
          onSubmit={handleTransfer}
          className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-3"
        >
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="h-4 w-4 text-[var(--ku-primary)]" />
            <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19]">
              Record Warehouse Stock Transfer
            </h2>
          </div>
          <select value={trProdId} onChange={(e) => setTrProdId(e.target.value)} className={`${INPUT_CLS} w-full`}>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (Stock: {p.stock})
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              value={trFrom}
              onChange={(e) => setTrFrom(e.target.value)}
              list="warehouse-names-list"
              placeholder="Source Warehouse"
              className={INPUT_CLS}
            />
            <input
              required
              value={trTo}
              onChange={(e) => setTrTo(e.target.value)}
              list="warehouse-names-list"
              placeholder="Destination Warehouse"
              className={INPUT_CLS}
            />
          </div>
          <datalist id="warehouse-names-list">
            <option value="Chuadanga Cold Store" />
            <option value="Dhaka Central Hub" />
            {warehouses.map((w) => (
              <option key={w.id} value={w.name} />
            ))}
          </datalist>
          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              min={1}
              value={trQty}
              onChange={(e) => setTrQty(Number(e.target.value))}
              placeholder="Qty"
              className={`${INPUT_CLS} font-mono`}
            />
            <input
              value={trNote}
              onChange={(e) => setTrNote(e.target.value)}
              placeholder="Transfer seal / vehicle note"
              className={`${INPUT_CLS} col-span-2`}
            />
          </div>
          {trFrom && trTo && trFrom === trTo && (
            <p className="text-[11px] text-[#8A5A10] flex items-center gap-1">
              <AlertTriangle className="h-3.5 w-3.5" />
              Source and destination warehouses should be different.
            </p>
          )}
          <button
            type="submit"
            disabled={!trFrom || !trTo || trFrom === trTo}
            className="px-4 py-2 rounded-lg text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 transition"
            style={{ background: 'var(--ku-gradient-primary)' }}
          >
            Log Stock Transfer
          </button>
        </form>
      </div>
    </div>
  );
};

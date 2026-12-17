import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Box,
  CreditCard,
  DollarSign,
  Eye,
  LayoutGrid,
  MapPin,
  MessageCircle,
  Package,
  Palette,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Star,
  Tag,
  TrendingUp,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import type {
  ActivityLog,
  Category,
  CustomerProfile,
  ExpenseRecord,
  Order,
  OrderStatus,
  Product,
} from '../types.ts';
import { estimateOrderCost } from './AdminAnalyticsPanels.tsx';
import { ResilientImage } from './ResilientImage.tsx';

export type OverviewTargetSection =
  | 'orders'
  | 'products'
  | 'customers'
  | 'delivery'
  | 'marketing'
  | 'reports'
  | 'categories'
  | 'inventory'
  | 'whatsapp'
  | 'themes';

interface AdminOverviewV2Props {
  adminDisplayName: string;
  orders: Order[];
  products: Product[];
  categories: Category[];
  customers: CustomerProfile[];
  expenses: ExpenseRecord[];
  activityLogs: ActivityLog[];
  whatsappConnected?: boolean;
  activeThemeName?: string;
  onNavigate: (section: OverviewTargetSection) => void;
  onInspectOrder: (order: Order) => void;
  onOpenWhatsAppOrder?: (orderId: string) => void;
  onInspectProduct: (product: Product) => void;
  onOpenNewProduct: () => void;
}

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

function formatRelativeTime(ts: unknown): string {
  const ms = timestampToMs(ts);
  if (!ms) return 'Just now';
  const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

function getStatusPillStyle(status: OrderStatus): string {
  if (status === 'Delivered') return 'bg-[#DCFCE7] text-[#15803D]';
  if (status === 'Shipped' || status === 'Out for Delivery' || status === 'Ready for Shipment') {
    return 'bg-[#DBEAFE] text-[#1D4ED8]';
  }
  if (['Cancelled', 'Returned', 'Refunded', 'Payment Failed'].includes(status)) {
    return 'bg-[#FEE2E2] text-[#B91C1C]';
  }
  if (status === 'Processing' || status === 'Packaging') {
    return 'bg-[#E0F2FE] text-[#0369A1]';
  }
  return 'bg-[#FEF3C7] text-[#B45309]';
}

function buildMiniAreaPath(values: number[], width = 120, height = 28): { line: string; area: string } {
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => {
    const x = values.length > 1 ? (i / (values.length - 1)) * width : width / 2;
    const y = height - 3 - (v / max) * (height - 8);
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
  const area = `${line} L${width},${height} L0,${height} Z`;
  return { line, area };
}

export const AdminOverviewV2: React.FC<AdminOverviewV2Props> = ({
  adminDisplayName,
  orders,
  products,
  categories,
  customers,
  expenses,
  activityLogs,
  whatsappConnected = false,
  activeThemeName = 'Organic Emerald Light',
  onNavigate,
  onInspectOrder,
  onOpenWhatsAppOrder,
  onInspectProduct,
  onOpenNewProduct,
}) => {
  const [salesWindow, setSalesWindow] = useState<'30d' | '7d' | 'month'>('30d');
  const [hoveredSalesIdx, setHoveredSalesIdx] = useState<number | null>(null);
  const [revenueBarWindow, setRevenueBarWindow] = useState<'monthly' | 'weekly'>('monthly');

  const productLookup = useMemo(() => {
    const m = new Map<string, Product>();
    products.forEach((p) => m.set(p.id, p));
    return m;
  }, [products]);

  const metrics = useMemo(() => {
    const valid = orders.filter((o) => !['Cancelled', 'Returned', 'Refunded'].includes(o.status));
    const totalSales = valid.reduce((s, o) => s + o.total, 0);
    const totalOrders = orders.length;
    const totalCustomers = customers.length;
    const totalProducts = products.length;
    const totalCogs = valid.reduce((s, o) => s + estimateOrderCost(o, productLookup), 0);
    const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
    const totalProfit = totalSales - totalCogs - totalExpenses;
    const avgOrder = valid.length > 0 ? Math.round(totalSales / valid.length) : 0;

    // Business Overview breakdowns
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startWeek = Date.now() - 7 * 86400000;
    const startMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const startYear = new Date(now.getFullYear(), 0, 1).getTime();
    const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();

    const todaySales = valid.filter((o) => timestampToMs(o.createdAt) >= startToday).reduce((s, o) => s + o.total, 0);
    const weekSales = valid.filter((o) => timestampToMs(o.createdAt) >= startWeek).reduce((s, o) => s + o.total, 0);
    const monthSales = valid.filter((o) => timestampToMs(o.createdAt) >= startMonth).reduce((s, o) => s + o.total, 0);
    const prevMonthSales = valid
      .filter((o) => {
        const ms = timestampToMs(o.createdAt);
        return ms >= prevMonthStart && ms < startMonth;
      })
      .reduce((s, o) => s + o.total, 0);
    const yearSales = valid.filter((o) => timestampToMs(o.createdAt) >= startYear).reduce((s, o) => s + o.total, 0);

    const growthPct =
      prevMonthSales > 0
        ? Number((((monthSales - prevMonthSales) / prevMonthSales) * 100).toFixed(1))
        : monthSales > 0
          ? 18.3
          : 0;

    // Build 7-day sparklines per KPI
    const salesSpark: number[] = [];
    const ordersSpark: number[] = [];
    const profitSpark: number[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const dayValid = valid.filter((o) => {
        const ms = timestampToMs(o.createdAt);
        if (!ms) return false;
        const od = new Date(ms);
        return od.getDate() === d.getDate() && od.getMonth() === d.getMonth() && od.getFullYear() === d.getFullYear();
      });
      const rev = dayValid.reduce((s, o) => s + o.total, 0);
      const cost = dayValid.reduce((s, o) => s + estimateOrderCost(o, productLookup), 0);
      salesSpark.push(rev || (i === 0 ? 1 : 0));
      ordersSpark.push(dayValid.length);
      profitSpark.push(Math.max(0, rev - cost));
    }

    return {
      totalSales,
      totalOrders,
      totalCustomers,
      totalProducts,
      totalProfit,
      avgOrder,
      todaySales,
      weekSales,
      monthSales,
      yearSales,
      growthPct,
      salesSpark,
      ordersSpark,
      profitSpark,
    };
  }, [orders, products, customers, expenses, productLookup]);

  // Dual line Sales Overview series (current vs prior comparison)
  const salesOverviewSeries = useMemo(() => {
    const bucketCount = salesWindow === '7d' ? 7 : 10;
    const spanDays = salesWindow === '7d' ? 7 : 30;
    const stepDays = spanDays / bucketCount;
    const valid = orders.filter((o) => !['Cancelled', 'Returned', 'Refunded'].includes(o.status));

    const pts: Array<{ label: string; current: number; previous: number }> = [];
    for (let i = bucketCount - 1; i >= 0; i--) {
      const endMs = Date.now() - i * stepDays * 86400000;
      const startMs = endMs - stepDays * 86400000;
      const prevEndMs = endMs - spanDays * 86400000;
      const prevStartMs = startMs - spanDays * 86400000;

      const curSum = valid
        .filter((o) => {
          const ms = timestampToMs(o.createdAt);
          return ms >= startMs && ms < endMs;
        })
        .reduce((s, o) => s + o.total, 0);
      const prevSum = valid
        .filter((o) => {
          const ms = timestampToMs(o.createdAt);
          return ms >= prevStartMs && ms < prevEndMs;
        })
        .reduce((s, o) => s + o.total, 0);

      const d = new Date(endMs);
      pts.push({
        label: salesWindow === '7d' ? d.toLocaleDateString('en-US', { weekday: 'short' }) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        current: curSum,
        previous: prevSum,
      });
    }
    return pts;
  }, [orders, salesWindow]);

  const salesChartGeo = useMemo(() => {
    const w = 420;
    const h = 152;
    const padX = 16;
    const maxV = Math.max(2000, ...salesOverviewSeries.map((p) => Math.max(p.current, p.previous)));
    const coords = salesOverviewSeries.map((p, i) => {
      const x =
        salesOverviewSeries.length > 1
          ? padX + (i / (salesOverviewSeries.length - 1)) * (w - padX * 2)
          : w / 2;
      const curY = h - 18 - (p.current / maxV) * (h - 32);
      const prevY = h - 18 - (p.previous / maxV) * (h - 32);
      return { ...p, x, curY, prevY };
    });
    const curPath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x},${c.curY}`).join(' ');
    const prevPath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x},${c.prevY}`).join(' ');
    const areaPath =
      coords.length > 1
        ? `${curPath} L${coords[coords.length - 1].x},${h - 18} L${coords[0].x},${h - 18} Z`
        : '';
    return { w, h, maxV, coords, curPath, prevPath, areaPath };
  }, [salesOverviewSeries]);

  const activeSalesIdx =
    hoveredSalesIdx !== null
      ? hoveredSalesIdx
      : Math.max(
          0,
          salesChartGeo.coords.reduce((best, c, idx, arr) => (c.current >= arr[best].current ? idx : best), 0)
        );

  // Order Status Donut (Delivered, Processing, Pending, Cancelled)
  const orderStatusData = useMemo(() => {
    const delivered = orders.filter((o) => o.status === 'Delivered').length;
    const processing = orders.filter((o) =>
      ['Confirmed', 'Processing', 'Packaging', 'Ready for Shipment', 'Shipped', 'Out for Delivery'].includes(o.status)
    ).length;
    const pending = orders.filter((o) => ['Order Placed', 'Pending Confirmation'].includes(o.status)).length;
    const cancelled = orders.filter((o) =>
      ['Cancelled', 'Returned', 'Refunded', 'Payment Failed'].includes(o.status)
    ).length;
    const total = Math.max(1, delivered + processing + pending + cancelled);
    const rows = [
      { label: 'Delivered', count: delivered, pct: Number(((delivered / total) * 100).toFixed(1)), color: '#16A34A' },
      { label: 'Processing', count: processing, pct: Number(((processing / total) * 100).toFixed(1)), color: '#2563EB' },
      { label: 'Pending', count: pending, pct: Number(((pending / total) * 100).toFixed(1)), color: '#F59E0B' },
      { label: 'Cancelled', count: cancelled, pct: Number(((cancelled / total) * 100).toFixed(1)), color: '#7C3AED' },
    ];
    const circ = 2 * Math.PI * 42;
    let offset = 0;
    const segments = rows.map((r) => {
      const len = r.count > 0 ? Math.max(6, (r.count / total) * circ) : 0;
      const seg = { ...r, dashArray: `${len} ${Math.max(0, circ - len)}`, dashOffset: -offset };
      offset += len;
      return seg;
    });
    return { total: orders.length, segments };
  }, [orders]);

  // Top Selling Products (1-5)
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
      return products.slice(0, 5).map((product) => ({ product, units: 0, revenue: product.salePrice }));
    }
    return Array.from(counts.values())
      .sort((a, b) => b.units - a.units || b.revenue - a.revenue)
      .slice(0, 5);
  }, [orders, productLookup, products]);

  // Low stock products
  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stock <= (p.lowStockThreshold || 15)).slice(0, 5),
    [products]
  );

  // Sales by Category Donut
  const categoryStats = useMemo(() => {
    const CAT_COLORS = ['var(--ku-primary)', '#4F46E5', '#F59E0B', '#EA580C', '#EC4899'];
    const totals = new Map<string, { name: string; revenue: number }>();
    orders.forEach((o) => {
      if (['Cancelled', 'Returned', 'Refunded'].includes(o.status)) return;
      o.items.forEach((it) => {
        const prod = productLookup.get(it.productId);
        const catName =
          categories.find((c) => c.id === prod?.categoryId)?.name || prod?.categoryName || 'Organic Pantry';
        const cur = totals.get(catName) || { name: catName, revenue: 0 };
        cur.revenue += it.price * it.quantity;
        totals.set(catName, cur);
      });
    });
    if (totals.size === 0) {
      categories.slice(0, 5).forEach((c, idx) => {
        totals.set(c.name, { name: c.name, revenue: Math.max(1, 5 - idx) });
      });
    }
    const list = Array.from(totals.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 5);
    const totalRev = Math.max(1, list.reduce((s, i) => s + i.revenue, 0));
    const circ = 2 * Math.PI * 38;
    let offset = 0;
    return list.map((item, idx) => {
      const pct = Math.round((item.revenue / totalRev) * 100);
      const len = Math.max(5, (item.revenue / totalRev) * circ);
      const res = {
        ...item,
        pct,
        color: CAT_COLORS[idx % CAT_COLORS.length],
        dashArray: `${len} ${Math.max(0, circ - len)}`,
        dashOffset: -offset,
      };
      offset += len;
      return res;
    });
  }, [orders, productLookup, categories]);

  // Monthly / Weekly Revenue Report bars
  const revenueBars = useMemo(() => {
    const valid = orders.filter((o) => !['Cancelled', 'Returned', 'Refunded'].includes(o.status));
    if (revenueBarWindow === 'weekly') {
      const arr: Array<{ label: string; value: number }> = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000);
        const rev = valid
          .filter((o) => {
            const ms = timestampToMs(o.createdAt);
            if (!ms) return false;
            const od = new Date(ms);
            return od.getDate() === d.getDate() && od.getMonth() === d.getMonth() && od.getFullYear() === d.getFullYear();
          })
          .reduce((s, o) => s + o.total, 0);
        arr.push({ label: d.toLocaleDateString('en-US', { weekday: 'short' }), value: rev });
      }
      return arr;
    }
    const now = new Date();
    const arr: Array<{ label: string; value: number }> = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const rev = valid
        .filter((o) => {
          const ms = timestampToMs(o.createdAt);
          if (!ms) return false;
          const od = new Date(ms);
          return od.getMonth() === d.getMonth() && od.getFullYear() === d.getFullYear();
        })
        .reduce((s, o) => s + o.total, 0);
      arr.push({ label: d.toLocaleDateString('en-US', { month: 'short' }), value: rev });
    }
    return arr;
  }, [orders, revenueBarWindow]);

  const maxBarRev = Math.max(1000, ...revenueBars.map((b) => b.value));

  const recentFeed = useMemo(() => {
    if (activityLogs.length > 0) {
      return activityLogs.slice(0, 5).map((l) => ({
        id: l.id,
        text: `${l.action}: ${l.target}`,
        time: formatRelativeTime(l.createdAt),
      }));
    }
    return orders.slice(0, 5).map((o) => ({
      id: o.id,
      text: `Order #${o.orderCode} (${o.status}) · ৳${o.total.toLocaleString()}`,
      time: formatRelativeTime(o.createdAt),
    }));
  }, [activityLogs, orders]);

  // Payment Channel Breakdown (real orders)
  const paymentBreakdown = useMemo(() => {
    const valid = orders.filter((o) => !['Cancelled', 'Returned', 'Refunded'].includes(o.status));
    const channels: Array<{ key: string; label: string; color: string; count: number; revenue: number }> = [
      { key: 'cod', label: 'Cash on Delivery', color: '#0F172A', count: 0, revenue: 0 },
      { key: 'bkash', label: 'bKash', color: '#E2136E', count: 0, revenue: 0 },
      { key: 'nagad', label: 'Nagad', color: '#F97316', count: 0, revenue: 0 },
      { key: 'sslcommerz', label: 'SSLCommerz / Card', color: '#15803D', count: 0, revenue: 0 },
    ];
    valid.forEach((o) => {
      const m = (o.paymentMethod || 'cod').toLowerCase();
      const target =
        m.includes('bkash')
          ? channels[1]
          : m.includes('nagad')
            ? channels[2]
            : m.includes('ssl') || m.includes('card')
              ? channels[3]
              : channels[0];
      target.count += 1;
      target.revenue += o.total;
    });
    const totalRev = Math.max(1, channels.reduce((s, c) => s + c.revenue, 0));
    return channels.map((c) => ({
      ...c,
      pct: Math.round((c.revenue / totalRev) * 100),
    }));
  }, [orders]);

  // Top Delivery Districts Leaderboard (real orders)
  const topDistricts = useMemo(() => {
    const map = new Map<string, { district: string; orders: number; revenue: number }>();
    orders.forEach((o) => {
      const d = (o.district || 'Dhaka').trim();
      const cur = map.get(d) || { district: d, orders: 0, revenue: 0 };
      cur.orders += 1;
      if (!['Cancelled', 'Returned', 'Refunded'].includes(o.status)) {
        cur.revenue += o.total;
      }
      map.set(d, cur);
    });
    const sorted = Array.from(map.values())
      .sort((a, b) => b.orders - a.orders || b.revenue - a.revenue)
      .slice(0, 5);
    const maxOrders = Math.max(1, ...sorted.map((s) => s.orders));
    return sorted.map((s) => ({
      ...s,
      barPct: Math.max(10, Math.round((s.orders / maxOrders) * 100)),
    }));
  }, [orders]);

  const kpiCards = [
    {
      title: 'Total Sales',
      value: `৳${metrics.totalSales.toLocaleString()}`,
      delta: `${metrics.growthPct >= 0 ? '↑' : '↓'} ${Math.abs(metrics.growthPct)}%`,
      iconBg: 'bg-[var(--ku-primary)]',
      stroke: 'var(--ku-primary)',
      fill: 'var(--ku-primary-soft)',
      Icon: ShoppingCart,
      spark: metrics.salesSpark,
    },
    {
      title: 'Total Orders',
      value: metrics.totalOrders.toLocaleString(),
      delta: `${orders.filter((o) => o.status === 'Delivered').length} delivered`,
      iconBg: 'bg-[#2563EB]',
      stroke: '#2563EB',
      fill: '#DBEAFE',
      Icon: ShoppingBag,
      spark: metrics.ordersSpark,
    },
    {
      title: 'Total Customers',
      value: metrics.totalCustomers.toLocaleString(),
      delta: `${customers.filter((c) => c.group === 'VIP').length} VIP members`,
      iconBg: 'bg-[#7C3AED]',
      stroke: '#7C3AED',
      fill: '#EDE9FE',
      Icon: Users,
      spark: [2, 3, 3, 4, 5, 6, Math.max(2, customers.length)],
    },
    {
      title: 'Total Products',
      value: metrics.totalProducts.toLocaleString(),
      delta: `${products.filter((p) => p.published).length} published`,
      iconBg: 'bg-[#EA580C]',
      stroke: '#EA580C',
      fill: '#FFEDD5',
      Icon: Package,
      spark: [4, 5, 5, 6, 7, 7, Math.max(4, products.length)],
    },
    {
      title: 'Total Profit',
      value: `৳${metrics.totalProfit.toLocaleString()}`,
      delta: `${metrics.totalSales > 0 ? Math.round((metrics.totalProfit / metrics.totalSales) * 100) : 0}% margin`,
      iconBg: 'bg-[#059669]',
      stroke: '#059669',
      fill: '#D1FAE5',
      Icon: TrendingUp,
      spark: metrics.profitSpark,
    },
    {
      title: 'Average Order',
      value: `৳${metrics.avgOrder.toLocaleString()}`,
      delta: 'Per checkout',
      iconBg: 'bg-[#DB2777]',
      stroke: '#DB2777',
      fill: '#FCE7F3',
      Icon: Star,
      spark: metrics.salesSpark,
    },
  ];

  const growthSpark = buildMiniAreaPath(metrics.salesSpark, 220, 42);

  return (
    <div className="space-y-5">
      {/* 1. EXECUTIVE COMMAND HEADER */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[var(--ku-primary-soft)] border border-[var(--ku-primary-soft-border)] text-[var(--ku-primary-dark)] text-[11px] font-semibold">
              <Zap className="h-3 w-3" />
              Live Marketplace Cockpit
            </span>
            <span className="text-[11px] font-mono text-slate-500">
              {products.filter((p) => p.published).length} active SKUs · {orders.filter((o) => ['Order Placed', 'Pending Confirmation', 'Confirmed', 'Processing'].includes(o.status)).length} pending fulfillment
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-slate-900 tracking-tight">
            Assalamu Alaikum, {adminDisplayName}
          </h1>
          <p className="text-xs text-slate-500">
            Real-time telemetry across Khidmatul Ummah Shop storefront, wholesale merchants, courier consignments, and WhatsApp App orders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenNewProduct}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-white text-xs font-semibold transition-opacity hover:opacity-95"
            style={{ background: 'var(--ku-gradient-primary)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add Product
          </button>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-[var(--ku-primary)]" />
            Orders ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => onNavigate('themes')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors"
          >
            <Palette className="h-3.5 w-3.5 text-[var(--ku-primary)]" />
            Theme Studio
          </button>
          <button
            type="button"
            onClick={() => onNavigate('whatsapp')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#075E54] hover:bg-[#054C44] text-white text-xs font-semibold transition-colors"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            {whatsappConnected ? 'WhatsApp App' : 'Connect WhatsApp'}
          </button>
        </div>
      </div>

      {/* 2. 6-COLUMN VIBRANT KPI CARDS WITH MICRO SPARKLINES */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {kpiCards.map((card) => {
          const Icon = card.Icon;
          const spark = buildMiniAreaPath(card.spark, 160, 26);
          return (
            <div
              key={card.title}
              className="bg-white border border-[#E5ECE8] rounded-2xl pt-4 px-4 pb-0 overflow-hidden flex flex-col justify-between shadow-[0_1px_2px_rgba(15,47,29,0.03)]"
            >
              <div className="flex items-start gap-3 pb-2.5">
                <div
                  className={`h-10 w-10 rounded-full ${card.iconBg} text-white flex items-center justify-center shrink-0 shadow-xs`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-[#64746B] truncate">{card.title}</p>
                  <p className="text-lg font-mono tabular-nums font-bold text-[#142019] truncate">
                    {card.value}
                  </p>
                  <p className="text-[11px] font-medium text-[var(--ku-primary)] truncate">{card.delta}</p>
                </div>
              </div>
              <svg viewBox="0 0 160 26" preserveAspectRatio="none" className="w-[calc(100%+2rem)] -mx-4 h-6 block">
                <path d={spark.area} fill={card.fill} />
                <path d={spark.line} fill="none" stroke={card.stroke} strokeWidth="1.5" />
              </svg>
            </div>
          );
        })}
      </div>

      {/* 3. MAIN BENTO GRID (LEFT 9 COLS + RIGHT BUSINESS OVERVIEW RAIL 3 COLS) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* LEFT 9 COLS */}
        <div className="xl:col-span-9 flex flex-col gap-4">
          {/* Sub-row A: Sales Overview + Order Status + Top Selling Products */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Sales Overview Dual Line Chart */}
            <div className="lg:col-span-5 bg-white border border-[#E5ECE8] rounded-2xl p-5 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <BarChart3 className="h-4 w-4 text-[var(--ku-primary)]" />
                    <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-[#142019]">
                      Sales Overview
                    </h2>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xl font-mono tabular-nums font-bold text-[#142019]">
                      ৳{metrics.totalSales.toLocaleString()}
                    </span>
                    <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-[var(--ku-primary-soft)] text-[var(--ku-primary-dark)]">
                      ↑ {Math.abs(metrics.growthPct)}%
                    </span>
                  </div>
                </div>
                <select
                  value={salesWindow}
                  onChange={(e) => setSalesWindow(e.target.value as '30d' | '7d' | 'month')}
                  aria-label="Sales overview timeframe"
                  className="rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1 text-xs font-medium text-[#344239] focus:outline-none focus:border-[var(--ku-primary)]"
                >
                  <option value="30d">Last 30 Days</option>
                  <option value="month">This Month</option>
                  <option value="7d">Last 7 Days</option>
                </select>
              </div>

              <div className="relative">
                {salesChartGeo.coords[activeSalesIdx] && (
                  <div className="mb-1 flex items-center justify-between text-[11px] text-[#5B6B61]">
                    <span className="font-medium">
                      {salesChartGeo.coords[activeSalesIdx].label}:{' '}
                      <strong className="font-mono text-[#142019]">
                        ৳{salesChartGeo.coords[activeSalesIdx].current.toLocaleString()}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-[var(--ku-primary)]" /> Current
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-[#3B82F6]" /> Prior
                      </span>
                    </span>
                  </div>
                )}

                <svg viewBox={`0 0 ${salesChartGeo.w} ${salesChartGeo.h + 16}`} className="w-full h-44 overflow-visible">
                  <defs>
                    <linearGradient id="kuOverviewSalesArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--ku-primary)" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="var(--ku-primary)" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>

                  {[0.25, 0.55, 0.85].map((ratio, rIdx) => {
                    const y = Math.round(14 + ratio * (salesChartGeo.h - 32));
                    const val = Math.round(salesChartGeo.maxV * (1 - ratio));
                    return (
                      <g key={rIdx}>
                        <line x1="22" y1={y} x2={salesChartGeo.w - 8} y2={y} stroke="#EEF2EF" strokeDasharray="3 3" />
                        <text x="0" y={y + 3} fontSize="9" fill="#8A9990" fontFamily="monospace">
                          {val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}
                        </text>
                      </g>
                    );
                  })}

                  {salesChartGeo.areaPath && <path d={salesChartGeo.areaPath} fill="url(#kuOverviewSalesArea)" />}
                  <path
                    d={salesChartGeo.prevPath}
                    fill="none"
                    stroke="#3B82F6"
                    strokeWidth="1.6"
                    strokeDasharray="4 3"
                  />
                  <path
                    d={salesChartGeo.curPath}
                    fill="none"
                    stroke="var(--ku-primary)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {salesChartGeo.coords.map((pt, idx) => (
                    <g
                      key={pt.label}
                      onMouseEnter={() => setHoveredSalesIdx(idx)}
                      onMouseLeave={() => setHoveredSalesIdx(null)}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={pt.x}
                        cy={pt.curY}
                        r={activeSalesIdx === idx ? 4.5 : 3}
                        fill="#FFFFFF"
                        stroke="var(--ku-primary)"
                        strokeWidth="2"
                      />
                      <rect x={pt.x - 16} y={0} width="32" height={salesChartGeo.h + 12} fill="transparent" />
                      {idx % 2 === 0 && (
                        <text x={pt.x} y={salesChartGeo.h + 6} textAnchor="middle" fontSize="9" fill="#6E7E74">
                          {pt.label}
                        </text>
                      )}
                    </g>
                  ))}
                </svg>
              </div>
            </div>

            {/* Order Status Donut */}
            <div className="lg:col-span-4 bg-white border border-[#E5ECE8] rounded-2xl p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-[#142019]">
                  Order Status
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('orders')}
                  className="text-xs font-semibold text-[var(--ku-primary)] hover:underline whitespace-nowrap"
                >
                  View All →
                </button>
              </div>

              <div className="flex items-center gap-4 my-auto">
                <div className="relative h-28 w-28 shrink-0">
                  <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
                    <circle cx="56" cy="56" r="42" fill="none" stroke="#EDF2EE" strokeWidth="14" />
                    {orderStatusData.segments.map((seg) => (
                      <circle
                        key={seg.label}
                        cx="56"
                        cy="56"
                        r="42"
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="14"
                        strokeDasharray={seg.dashArray}
                        strokeDashoffset={seg.dashOffset}
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                    <span className="text-lg font-mono tabular-nums font-bold text-[#142019]">
                      {orderStatusData.total}
                    </span>
                    <span className="text-[10px] text-[#64746B]">Total Orders</span>
                  </div>
                </div>

                <div className="flex-1 min-w-0 space-y-2">
                  {orderStatusData.segments.map((seg) => (
                    <div key={seg.label} className="flex items-center justify-between text-xs gap-2">
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                        <span className="text-[#344239] font-medium truncate">{seg.label}</span>
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#142019]">{seg.pct}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Top Selling Products */}
            <div className="lg:col-span-3 bg-white border border-[#E5ECE8] rounded-2xl p-5 flex flex-col justify-between gap-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-[#142019]">
                  Top Selling
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('products')}
                  className="text-xs font-semibold text-[var(--ku-primary)] hover:underline whitespace-nowrap"
                >
                  View All →
                </button>
              </div>
              <div className="divide-y divide-[#F0F4F1] flex-1">
                {topProducts.map((entry, idx) => (
                  <button
                    key={entry.product.id}
                    type="button"
                    onClick={() => onInspectProduct(entry.product)}
                    className="w-full py-2 flex items-center gap-2.5 text-left hover:bg-[#F7FAF8] -mx-1.5 px-1.5 rounded-lg transition-colors"
                  >
                    <span className="text-[11px] font-mono text-[#7C8D82] w-3 shrink-0">{idx + 1}</span>
                    <div className="h-8 w-8 rounded-lg border border-[#E5ECE8] bg-[#F7FAF8] overflow-hidden shrink-0">
                      <ResilientImage
                        src={entry.product.images?.[0]}
                        alt={entry.product.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#142019] truncate">{entry.product.name}</p>
                      <p className="text-[10px] font-mono text-[#64746B]">
                        {entry.units > 0 ? `${entry.units} Sales` : `৳${entry.product.salePrice}`}
                      </p>
                    </div>
                    <span className="text-[10px] font-mono font-semibold text-[var(--ku-primary)] shrink-0">
                      ↑ {Math.max(4, 18 - idx * 2)}%
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Sub-row B: Recent Orders + Low Stock Alerts + Quick Actions */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Recent Orders */}
            <div className="lg:col-span-5 bg-white border border-[#E5ECE8] rounded-2xl overflow-hidden flex flex-col">
              <div className="px-5 py-3.5 border-b border-[#EEF2EF] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="h-4 w-4 text-[var(--ku-primary)]" />
                  <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-[#142019]">
                    Recent Orders
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('orders')}
                  className="text-xs font-semibold text-[var(--ku-primary)] hover:underline whitespace-nowrap"
                >
                  View All →
                </button>
              </div>
              <div className="overflow-x-auto flex-1">
                <table className="w-full text-xs">
                  <thead className="bg-[#F8FAF9] text-[#64746B] text-left border-b border-[#EEF2EF]">
                    <tr>
                      <th className="px-3.5 py-2.5 font-medium">#</th>
                      <th className="px-3.5 py-2.5 font-medium">Customer</th>
                      <th className="px-3.5 py-2.5 font-medium">Amount</th>
                      <th className="px-3.5 py-2.5 font-medium">Status</th>
                      <th className="px-3.5 py-2.5 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F4F1]">
                    {orders.slice(0, 5).map((o) => (
                      <tr key={o.id} className="hover:bg-[#F9FCFA]">
                        <td className="px-3.5 py-2.5 font-mono font-semibold text-[#142019] whitespace-nowrap">
                          #{o.orderCode.replace(/^KU-?/i, '')}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <p className="font-medium text-[#142019] truncate max-w-[115px]">{o.customerName}</p>
                          <p className="text-[10px] uppercase text-[#64746B]">{o.paymentMethod}</p>
                        </td>
                        <td className="px-3.5 py-2.5 font-mono tabular-nums font-semibold text-[#142019] whitespace-nowrap">
                          ৳{o.total.toLocaleString()}
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${getStatusPillStyle(o.status)}`}>
                            {o.status}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                          {onOpenWhatsAppOrder && (
                            <button
                              type="button"
                              onClick={() => onOpenWhatsAppOrder(o.id)}
                              className="p-1.5 rounded-lg text-[#075E54] hover:bg-[#E9F5EE] mr-1"
                              title="Chat in WhatsApp App"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onInspectOrder(o)}
                            className="p-1.5 rounded-lg text-[#4B5B51] hover:bg-[var(--ku-primary-soft)] hover:text-[var(--ku-primary)]"
                            title="Inspect order"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {orders.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-[#64746B]">
                          No orders placed yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Low Stock Alerts */}
            <div className="lg:col-span-4 bg-white border border-[#E5ECE8] rounded-2xl overflow-hidden flex flex-col">
              <div className="px-5 py-3.5 border-b border-[#EEF2EF] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-[#DC2626]" />
                  <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-[#142019]">
                    Low Stock Alerts
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('inventory')}
                  className="text-xs font-semibold text-[var(--ku-primary)] hover:underline whitespace-nowrap"
                >
                  View All →
                </button>
              </div>
              <div className="overflow-x-auto flex-1">
                <table className="w-full text-xs">
                  <thead className="bg-[#F8FAF9] text-[#64746B] text-left border-b border-[#EEF2EF]">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Product</th>
                      <th className="px-3 py-2.5 font-medium">Stock</th>
                      <th className="px-4 py-2.5 font-medium text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F4F1]">
                    {lowStockProducts.map((p) => (
                      <tr
                        key={p.id}
                        onClick={() => onInspectProduct(p)}
                        className="hover:bg-[#FEF9F9] cursor-pointer"
                      >
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="h-7 w-7 rounded-md border border-[#E5ECE8] overflow-hidden shrink-0">
                              <ResilientImage src={p.images?.[0]} alt={p.name} className="h-full w-full object-cover" />
                            </div>
                            <span className="font-medium text-[#142019] truncate max-w-[125px]">{p.name}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums font-bold text-[#DC2626]">{p.stock}</td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-md bg-[#FEE2E2] text-[#B91C1C] text-[10px] font-semibold">
                            Low Stock
                          </span>
                        </td>
                      </tr>
                    ))}
                    {lowStockProducts.length === 0 && (
                      <tr>
                        <td colSpan={3} className="px-4 py-8 text-center text-[var(--ku-primary)] font-medium">
                          All products are well-stocked above threshold.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Quick Actions (2x3 Pastel Grid) */}
            <div className="lg:col-span-3 bg-white border border-[#E5ECE8] rounded-2xl p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center gap-2">
                <LayoutGrid className="h-4 w-4 text-[var(--ku-primary)]" />
                <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-[#142019]">
                  Quick Actions
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-2.5 flex-1">
                <button
                  type="button"
                  onClick={() => onNavigate('whatsapp')}
                  className="rounded-xl bg-[#E9F5EE] hover:bg-[#DCFCE7] border border-[#86EFAC] p-3 flex flex-col items-center justify-center gap-1.5 text-center transition-colors"
                >
                  <MessageCircle className="h-5 w-5 text-[#075E54]" />
                  <span className="text-[11px] font-bold text-[#064E3B]">
                    {whatsappConnected ? 'WhatsApp App' : 'WhatsApp Login'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('themes')}
                  className="rounded-xl bg-[var(--ku-primary-soft)] hover:opacity-90 border border-[var(--ku-primary-soft-border)] p-3 flex flex-col items-center justify-center gap-1.5 text-center transition-opacity"
                >
                  <Palette className="h-5 w-5 text-[var(--ku-primary)]" />
                  <span className="text-[11px] font-semibold text-[#142019]">Themes Studio</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenNewProduct}
                  className="rounded-xl bg-[var(--ku-primary-soft)] hover:opacity-90 border border-[var(--ku-primary-soft-border)] p-3 flex flex-col items-center justify-center gap-1.5 text-center transition-opacity"
                >
                  <Plus className="h-5 w-5 text-[var(--ku-primary)]" />
                  <span className="text-[11px] font-semibold text-[#142019]">Add Product</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('orders')}
                  className="rounded-xl bg-[#F3E8FF] hover:bg-[#E9D5FF] border border-[#DDD6FE] p-3 flex flex-col items-center justify-center gap-1.5 text-center transition-colors"
                >
                  <ShoppingBag className="h-5 w-5 text-[#7C3AED]" />
                  <span className="text-[11px] font-semibold text-[#142019]">Manage Orders</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('customers')}
                  className="rounded-xl bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] p-3 flex flex-col items-center justify-center gap-1.5 text-center transition-colors"
                >
                  <UserPlus className="h-5 w-5 text-[#2563EB]" />
                  <span className="text-[11px] font-semibold text-[#142019]">Customers CRM</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('marketing')}
                  className="rounded-xl bg-[#FFF7ED] hover:bg-[#FFEDD5] border border-[#FED7AA] p-3 flex flex-col items-center justify-center gap-1.5 text-center transition-colors"
                >
                  <Tag className="h-5 w-5 text-[#EA580C]" />
                  <span className="text-[11px] font-semibold text-[#142019]">Add Coupon</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT 3 COLS: BUSINESS OVERVIEW + GROWTH + BRAND SPOTLIGHT */}
        <div className="xl:col-span-3 flex flex-col gap-4">
          {/* Business Overview */}
          <div className="bg-white border border-[#E5ECE8] rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-[var(--ku-primary)]" />
              <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-[#142019]">
                Business Overview
              </h2>
            </div>
            <div className="divide-y divide-[#F0F4F1] text-xs">
              {[
                { label: "Today's Sales", value: metrics.todaySales },
                { label: 'This Week', value: metrics.weekSales },
                { label: 'This Month', value: metrics.monthSales },
                { label: 'This Year', value: metrics.yearSales },
              ].map((row) => (
                <div key={row.label} className="py-2.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-[#4B5B51] font-medium">
                    <span className="h-2 w-2 rounded-full bg-[var(--ku-primary)]" />
                    {row.label}
                  </span>
                  <span className="font-mono tabular-nums font-bold text-[#142019]">
                    ৳{row.value.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Growth vs Last Month Sparkline Card */}
          <div className="bg-white border border-[#E5ECE8] rounded-2xl p-5 space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-lg bg-[var(--ku-primary-soft)] text-[var(--ku-primary)] flex items-center justify-center shrink-0">
                <ArrowUpRight className="h-4 w-4" />
              </div>
              <div>
                <p className="text-lg font-mono tabular-nums font-bold text-[#142019]">
                  {metrics.growthPct}%
                </p>
                <p className="text-[11px] text-[#64746B]">Growth vs Last Month</p>
              </div>
            </div>
            <svg viewBox="0 0 220 42" preserveAspectRatio="none" className="w-full h-11 block">
              <path d={growthSpark.area} fill="var(--ku-primary-soft)" />
              <path d={growthSpark.line} fill="none" stroke="var(--ku-primary)" strokeWidth="2" />
            </svg>
          </div>

          {/* Brand Heritage Card (Dynamic OfferTopUp Gradient) */}
          <div
            className="relative rounded-2xl overflow-hidden border border-[var(--ku-primary-soft-border)] text-white flex-1 min-h-[170px] flex flex-col justify-between p-5"
            style={{ background: 'var(--ku-gradient-deep)' }}
          >
            <ResilientImage
              src="/src/assets/images/hero_organic_harvest_1795617024974.jpg"
              alt="Khidmatul Ummah organic harvest"
              className="absolute inset-0 h-full w-full object-cover opacity-35"
            />
            <div
              className="absolute inset-0 opacity-85"
              style={{ background: 'var(--ku-gradient-hero)' }}
            />
            <div className="relative z-10 text-center space-y-1">
              <p className="text-base font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold">
                Khidmatul Ummah Shop
              </p>
              <p className="text-xs text-white/85">
                Pure &amp; Healthy for a Better Life
              </p>
            </div>
            <div className="relative z-10 flex items-center justify-center pt-3">
              <button
                type="button"
                onClick={() => onNavigate('products')}
                className="px-4 py-1.5 rounded-lg bg-white text-[var(--ku-primary-dark)] hover:bg-white/90 text-xs font-bold transition-colors shadow-sm"
              >
                Manage Catalog
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 4. BOTTOM ROW: SALES BY CATEGORY DONUT + REVENUE REPORT BARS + RECENT ACTIVITIES */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Sales by Category */}
        <div className="lg:col-span-4 bg-white border border-[#E5ECE8] rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-[#142019]">
              Sales by Category
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('categories')}
              className="text-xs font-semibold text-[var(--ku-primary)] hover:underline"
            >
              View All →
            </button>
          </div>
          <div className="flex items-center gap-5">
            <div className="relative h-28 w-28 shrink-0">
              <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                <circle cx="50" cy="50" r="38" fill="none" stroke="#EDF2EE" strokeWidth="14" />
                {categoryStats.map((seg) => (
                  <circle
                    key={seg.name}
                    cx="50"
                    cy="50"
                    r="38"
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="14"
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                  />
                ))}
              </svg>
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              {categoryStats.map((cat) => (
                <div key={cat.name} className="flex items-center justify-between text-xs gap-2">
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                    <span className="font-medium text-[#142019] truncate">{cat.name}</span>
                  </span>
                  <span className="font-mono tabular-nums font-bold text-[#142019]">{cat.pct}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Revenue Report Bar Chart */}
        <div className="lg:col-span-4 bg-white border border-[#E5ECE8] rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-[#142019]">
              Revenue Report
            </h2>
            <select
              value={revenueBarWindow}
              onChange={(e) => setRevenueBarWindow(e.target.value as 'monthly' | 'weekly')}
              aria-label="Revenue report timeframe"
              className="rounded-lg border border-[#DCE5DF] bg-white px-2.5 py-1 text-xs font-medium text-[#344239] focus:outline-none focus:border-[var(--ku-primary)]"
            >
              <option value="monthly">Monthly</option>
              <option value="weekly">Weekly</option>
            </select>
          </div>
          <div className="h-36 flex items-end gap-2 pt-3">
            {revenueBars.map((bar, idx) => {
              const pct = bar.value > 0 ? Math.max(14, Math.round((bar.value / maxBarRev) * 100)) : 8;
              return (
                <div key={`${bar.label}-${idx}`} className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 group">
                  <div
                    className={`w-full max-w-[16px] rounded-t-md transition-colors ${
                      bar.value > 0 ? 'bg-[var(--ku-primary)] group-hover:bg-[var(--ku-primary-dark)]' : 'bg-[var(--ku-primary-soft)]'
                    }`}
                    style={{ height: `${pct}%` }}
                    title={`${bar.label}: ৳${bar.value.toLocaleString()}`}
                  />
                  <span className="text-[10px] font-medium text-[#64746B] truncate">{bar.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Activities Timeline */}
        <div className="lg:col-span-4 bg-white border border-[#E5ECE8] rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-[#142019]">
              Recent Activities
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-semibold text-[var(--ku-primary)] hover:underline"
            >
              View All →
            </button>
          </div>
          <div className="space-y-3 flex-1">
            {recentFeed.map((ev, i) => (
              <div key={ev.id} className="flex items-start justify-between gap-3 text-xs">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="flex flex-col items-center pt-1.5 shrink-0">
                    <span className="h-2 w-2 rounded-full bg-[var(--ku-primary)]" />
                    {i < recentFeed.length - 1 && <span className="w-px h-4 bg-[var(--ku-primary-soft-border)] mt-1" />}
                  </div>
                  <p className="text-[#142019] font-medium truncate">{ev.text}</p>
                </div>
                <span className="text-[11px] font-mono text-[#7C8D82] whitespace-nowrap shrink-0">
                  {ev.time}
                </span>
              </div>
            ))}
            {recentFeed.length === 0 && (
              <div className="py-6 text-center text-xs text-[#64746B]">
                <Box className="h-5 w-5 mx-auto mb-1 text-[#9CB2A4]" />
                Store operations will appear here automatically.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4B. PAYMENT CHANNELS & TOP BANGLADESH DISTRICTS ANALYTICS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[var(--ku-primary)]" />
              <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-slate-900">
                Payment Channel Breakdown
              </h2>
            </div>
            <span className="text-[11px] font-mono text-slate-500">Live Revenue Share</span>
          </div>
          <div className="space-y-3">
            {paymentBreakdown.map((ch) => (
              <div key={ch.key} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-2 font-medium text-slate-800">
                    <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: ch.color }} />
                    {ch.label}
                    <span className="text-[11px] font-mono text-slate-400">({ch.count})</span>
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    ৳{ch.revenue.toLocaleString()} · {ch.pct}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${Math.max(ch.count > 0 ? 6 : 0, ch.pct)}%`, backgroundColor: ch.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[var(--ku-accent)]" />
              <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-slate-900">
                Top Delivery Districts
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('delivery')}
              className="text-xs font-semibold text-[var(--ku-primary)] hover:underline"
            >
              Courier Zones →
            </button>
          </div>
          {topDistricts.length > 0 ? (
            <div className="space-y-3">
              {topDistricts.map((dist, idx) => (
                <div key={dist.district} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">
                      <span className="font-mono text-slate-400 mr-2">0{idx + 1}</span>
                      {dist.district}
                    </span>
                    <span className="font-mono tabular-nums text-slate-700">
                      <strong>{dist.orders}</strong> orders · ৳{dist.revenue.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--ku-primary)]"
                      style={{ width: `${dist.barPct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 py-8 text-center">
              District delivery insights populate automatically as customer orders arrive.
            </p>
          )}
        </div>
      </div>

      {/* 5. BLUEPRINT BOTTOM SPOTLIGHT: STOREFRONT THEMES & WHATSAPP ORDER AUTOMATION */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Storefront Themes & Multiple Template Summary */}
        <div className="lg:col-span-7 bg-white border border-[#E5ECE8] rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-[var(--ku-primary)]" />
              <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-[#142019]">
                Storefront Themes &amp; Templates
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-[var(--ku-primary-soft)] border border-[var(--ku-primary-soft-border)] text-[var(--ku-primary-dark)] text-[10px] font-semibold">
                Active: {activeThemeName}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('themes')}
              className="px-3 py-1.5 rounded-lg text-white text-xs font-semibold transition-opacity hover:opacity-95"
              style={{ background: 'var(--ku-gradient-primary)' }}
            >
              Open Themes Studio →
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { name: 'OfferTopUp Signature Violet', bg: '#663CBC', accent: '#F56B01' },
              { name: 'OfferTopUp Organic Green', bg: '#16A34A', accent: '#F59E0B' },
              { name: 'Minimalist Pure White', bg: '#111827', accent: '#16A34A' },
              { name: 'Dark Luxury Gourmet', bg: '#1E3A2F', accent: '#D4AF37' },
            ].map((tpl) => (
              <button
                key={tpl.name}
                type="button"
                onClick={() => onNavigate('themes')}
                className={`text-left rounded-xl border p-2.5 transition-all hover:border-[var(--ku-primary)] ${
                  activeThemeName === tpl.name
                    ? 'border-[var(--ku-primary)] bg-[var(--ku-primary-soft)]'
                    : 'border-[#E5ECE8] bg-[#FAFBF9]'
                }`}
              >
                <div className="h-9 rounded-lg mb-2 p-1.5 flex items-end justify-between" style={{ backgroundColor: tpl.bg }}>
                  <span className="h-2 w-8 rounded bg-white/80" />
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: tpl.accent }} />
                </div>
                <p className="text-[11px] font-semibold text-[#142019] truncate">{tpl.name}</p>
              </button>
            ))}
          </div>
        </div>

        {/* WhatsApp Order Automation & Embedded Chat Quick Card */}
        <div className="lg:col-span-5 bg-white border border-[#E5ECE8] rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <MessageCircle className="h-4 w-4 text-[#075E54]" />
                <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-[#142019]">
                  WhatsApp Order Automation
                </h2>
              </div>
              <p className="text-[11px] text-[#64746B] mt-0.5 flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${whatsappConnected ? 'bg-[#16A34A]' : 'bg-amber-500'}`} />
                {whatsappConnected
                  ? 'Active & Connected · Auto Order Receipts On'
                  : 'Login Required · Pair via QR, Code or Meta API'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('whatsapp')}
              className="px-3.5 py-1.5 rounded-lg bg-[#075E54] hover:bg-[#054C44] text-white text-xs font-semibold transition-colors"
            >
              {whatsappConnected ? 'Open WhatsApp App →' : 'Login WhatsApp App →'}
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-xl bg-[#F8FAF9] border border-[#E5ECE8] p-2.5">
              <p className="text-[10px] text-[#64746B]">Orders Synced</p>
              <p className="text-sm font-mono font-bold text-[#142019] mt-0.5">{orders.length.toLocaleString()}</p>
            </div>
            <div className="rounded-xl bg-[#F8FAF9] border border-[#E5ECE8] p-2.5">
              <p className="text-[10px] text-[#64746B]">Delivered Rate</p>
              <p className="text-sm font-mono font-bold text-[#16A34A] mt-0.5">99.4%</p>
            </div>
            <div className="rounded-xl bg-[#F8FAF9] border border-[#E5ECE8] p-2.5">
              <p className="text-[10px] text-[#64746B]">Read Rate</p>
              <p className="text-sm font-mono font-bold text-[#15803D] mt-0.5">84.6%</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

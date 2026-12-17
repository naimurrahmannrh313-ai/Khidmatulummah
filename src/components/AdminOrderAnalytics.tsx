import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  LineChart,
  MapPin,
  Navigation,
  Package,
  Truck,
} from 'lucide-react';
import type { Order } from '../types.ts';

interface AdminOrderAnalyticsProps {
  orders: Order[];
  selectedOrder: Order | null;
  onSelectOrder: (order: Order) => void;
}

interface DistrictGeo {
  x: number;
  y: number;
  distanceKm: number;
  eta: string;
}

// Normalized coordinates on a 320x168 stylized highway map (origin hub: Dhaka / Chuadanga)
const DISTRICT_GEO: Record<string, DistrictGeo> = {
  Dhaka: { x: 162, y: 86, distanceKm: 18, eta: 'Same Day · 6h' },
  Gazipur: { x: 168, y: 70, distanceKm: 38, eta: 'Same Day · 8h' },
  Narayanganj: { x: 175, y: 95, distanceKm: 24, eta: 'Same Day · 6h' },
  Tangail: { x: 142, y: 66, distanceKm: 98, eta: '1 day' },
  Chuadanga: { x: 84, y: 92, distanceKm: 215, eta: '1 day' },
  Kushtia: { x: 96, y: 82, distanceKm: 190, eta: '1 day' },
  Jhenaidah: { x: 95, y: 99, distanceKm: 196, eta: '1 day' },
  Meherpur: { x: 74, y: 86, distanceKm: 235, eta: '1–2 days' },
  Jashore: { x: 102, y: 112, distanceKm: 205, eta: '1–2 days' },
  Khulna: { x: 112, y: 132, distanceKm: 248, eta: '1–2 days' },
  Satkhira: { x: 90, y: 136, distanceKm: 270, eta: '2 days' },
  Rajshahi: { x: 74, y: 62, distanceKm: 245, eta: '1–2 days' },
  Bogura: { x: 118, y: 50, distanceKm: 195, eta: '1–2 days' },
  Rangpur: { x: 112, y: 26, distanceKm: 305, eta: '2 days' },
  Dinajpur: { x: 86, y: 28, distanceKm: 335, eta: '2–3 days' },
  Mymensingh: { x: 168, y: 48, distanceKm: 120, eta: '1 day' },
  Sylhet: { x: 248, y: 48, distanceKm: 242, eta: '1–2 days' },
  Moulvibazar: { x: 242, y: 66, distanceKm: 218, eta: '1–2 days' },
  Cumilla: { x: 204, y: 102, distanceKm: 98, eta: '1 day' },
  Feni: { x: 222, y: 118, distanceKm: 155, eta: '1–2 days' },
  Noakhali: { x: 206, y: 126, distanceKm: 168, eta: '1–2 days' },
  Chattogram: { x: 246, y: 132, distanceKm: 248, eta: '1–2 days' },
  "Cox's Bazar": { x: 268, y: 152, distanceKm: 392, eta: '2–3 days' },
  Barishal: { x: 158, y: 132, distanceKm: 175, eta: '1–2 days' },
  Faridpur: { x: 132, y: 98, distanceKm: 112, eta: '1 day' },
  Pabna: { x: 112, y: 74, distanceKm: 155, eta: '1 day' },
};

function getDistrictGeo(district: string): DistrictGeo {
  if (DISTRICT_GEO[district]) return DISTRICT_GEO[district];
  // Deterministic fallback hash within Bangladesh corridor bounds
  let hash = 0;
  for (let i = 0; i < district.length; i++) {
    hash = (hash * 31 + district.charCodeAt(i)) % 997;
  }
  return {
    x: 88 + (hash % 150),
    y: 44 + ((hash * 7) % 98),
    distanceKm: 130 + (hash % 180),
    eta: '1–2 days',
  };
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

export const AdminOrderAnalytics: React.FC<AdminOrderAnalyticsProps> = ({
  orders,
  selectedOrder,
  onSelectOrder,
}) => {
  const [interval, setInterval] = useState<'weekly' | 'monthly'>('monthly');
  const [chartType, setChartType] = useState<'line' | 'bar'>('line');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [mapMode, setMapMode] = useState<'route' | 'hubs'>('route');

  const kpiStats = useMemo(() => {
    const total = orders.length;
    const returns = orders.filter((o) =>
      ['Cancelled', 'Returned', 'Refunded', 'Payment Failed'].includes(o.status)
    ).length;
    const delivered = orders.filter((o) => o.status === 'Delivered').length;
    const active = Math.max(0, total - delivered - returns);
    const paidCollected = orders
      .filter((o) => !['Cancelled', 'Returned', 'Refunded'].includes(o.status))
      .reduce((s, o) => s + o.total, 0);

    const weekAgo = Date.now() - 7 * 86400000;
    const twoWeeksAgo = Date.now() - 14 * 86400000;
    const thisWeekOrders = orders.filter((o) => timestampToMs(o.createdAt) >= weekAgo).length;
    const prevWeekOrders = orders.filter((o) => {
      const ms = timestampToMs(o.createdAt);
      return ms >= twoWeeksAgo && ms < weekAgo;
    }).length;
    const orderDeltaPct =
      prevWeekOrders > 0
        ? Math.round(((thisWeekOrders - prevWeekOrders) / prevWeekOrders) * 100)
        : thisWeekOrders > 0
          ? 12
          : 0;

    const returnRate = total > 0 ? Number(((returns / total) * 100).toFixed(1)) : 0;
    const satisfiedRatio = total > 0 ? Math.round(((delivered + active) / total) * 100) : 100;

    // 7-day micro-sparkline & returns micro-bars
    const sparkPoints: number[] = [];
    const returnBuckets: number[] = [];
    for (let i = 6; i >= 0; i--) {
      const dayStart = new Date();
      dayStart.setHours(0, 0, 0, 0);
      dayStart.setDate(dayStart.getDate() - i);
      const dayEnd = new Date(dayStart);
      dayEnd.setHours(23, 59, 59, 999);
      const daySlice = orders.filter((o) => {
        const ms = timestampToMs(o.createdAt);
        return ms >= dayStart.getTime() && ms <= dayEnd.getTime();
      });
      sparkPoints.push(daySlice.reduce((s, o) => s + o.total, 0));
      if (i < 5) {
        returnBuckets.push(
          daySlice.filter((o) => ['Cancelled', 'Returned', 'Refunded'].includes(o.status)).length
        );
      }
    }

    return {
      total,
      returns,
      delivered,
      active,
      paidCollected,
      orderDeltaPct,
      returnRate,
      satisfiedRatio,
      sparkPoints,
      returnBuckets,
    };
  }, [orders]);

  // Dual-series chart data (Weekly: 7 days, Monthly: 8 months)
  const analysisSeries = useMemo(() => {
    if (interval === 'weekly') {
      const buckets: Array<{ label: string; fulfilled: number; cancelled: number; revenue: number }> = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000);
        const label = d.toLocaleDateString('en-US', { weekday: 'short' });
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
        const fulfilled = dayOrders.filter((o) => !['Cancelled', 'Returned', 'Refunded'].includes(o.status));
        const cancelled = dayOrders.filter((o) => ['Cancelled', 'Returned', 'Refunded'].includes(o.status));
        buckets.push({
          label,
          fulfilled: fulfilled.length,
          cancelled: cancelled.length,
          revenue: fulfilled.reduce((s, o) => s + o.total, 0),
        });
      }
      return buckets;
    }

    const buckets: Array<{ label: string; fulfilled: number; cancelled: number; revenue: number }> = [];
    const now = new Date();
    for (let i = 7; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const label = d.toLocaleDateString('en-US', { month: 'short' });
      const monthOrders = orders.filter((o) => {
        const ms = timestampToMs(o.createdAt);
        if (!ms) return false;
        const od = new Date(ms);
        return od.getMonth() === d.getMonth() && od.getFullYear() === d.getFullYear();
      });
      const fulfilled = monthOrders.filter((o) => !['Cancelled', 'Returned', 'Refunded'].includes(o.status));
      const cancelled = monthOrders.filter((o) => ['Cancelled', 'Returned', 'Refunded'].includes(o.status));
      buckets.push({
        label,
        fulfilled: fulfilled.length,
        cancelled: cancelled.length,
        revenue: fulfilled.reduce((s, o) => s + o.total, 0),
      });
    }
    return buckets;
  }, [orders, interval]);

  // Ongoing shipments for Track New Shipment & FreightFlow strip
  const ongoingShipments = useMemo(() => {
    const active = orders.filter(
      (o) => !['Cancelled', 'Returned', 'Refunded'].includes(o.status)
    );
    return active.slice(0, 6);
  }, [orders]);

  const trackedOrder = useMemo(() => {
    if (selectedOrder) return selectedOrder;
    return (
      ongoingShipments.find((o) => ['Shipped', 'Out for Delivery', 'Ready for Shipment', 'Packaging'].includes(o.status)) ||
      ongoingShipments[0] ||
      orders[0] ||
      null
    );
  }, [selectedOrder, ongoingShipments, orders]);

  // Sparkline polyline calculation
  const sparkPath = useMemo(() => {
    const pts = kpiStats.sparkPoints;
    const maxV = Math.max(100, ...pts);
    const w = 96;
    const h = 30;
    return pts
      .map((v, i) => {
        const x = Math.round((i / Math.max(1, pts.length - 1)) * w);
        const y = Math.round(h - (v / maxV) * (h - 6) - 3);
        return `${i === 0 ? 'M' : 'L'}${x},${y}`;
      })
      .join(' ');
  }, [kpiStats.sparkPoints]);

  // Order Analysis SVG coordinates (560 x 190 chart space)
  const chartGeometry = useMemo(() => {
    const w = 560;
    const h = 165;
    const padX = 24;
    const maxRev = Math.max(2000, ...analysisSeries.map((s) => s.revenue));
    const maxCount = Math.max(4, ...analysisSeries.map((s) => Math.max(s.fulfilled, s.cancelled)));

    const points = analysisSeries.map((item, idx) => {
      const x =
        analysisSeries.length > 1
          ? padX + (idx / (analysisSeries.length - 1)) * (w - padX * 2)
          : w / 2;
      const revY = h - 18 - (item.revenue / maxRev) * (h - 34);
      const cancelValY = h - 18 - (item.cancelled / maxCount) * ((h - 34) * 0.65);
      const volH = Math.max(6, Math.round((item.fulfilled / maxCount) * 44));
      return {
        ...item,
        x,
        revY,
        cancelY: cancelValY,
        volH,
      };
    });

    const fulfilledLine = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.revY}`).join(' ');
    const cancelLine = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.cancelY}`).join(' ');
    const areaPath =
      points.length > 1
        ? `${fulfilledLine} L${points[points.length - 1].x},${h - 18} L${points[0].x},${h - 18} Z`
        : '';

    return { w, h, maxRev, points, fulfilledLine, cancelLine, areaPath };
  }, [analysisSeries]);

  const activeHoverIdx =
    hoveredIdx !== null
      ? hoveredIdx
      : Math.max(
          0,
          analysisSeries.reduce((best, cur, idx, arr) => (cur.revenue >= arr[best].revenue ? idx : best), 0)
        );
  const activePoint = chartGeometry.points[activeHoverIdx];

  // Tracked shipment route geometry
  const routeInfo = useMemo(() => {
    const dest = trackedOrder?.district || 'Dhaka';
    const origin = DISTRICT_GEO.Dhaka;
    const target = getDistrictGeo(dest);
    const midX = (origin.x + target.x) / 2;
    const midY = Math.min(origin.y, target.y) - 22;
    const curvePath = `M${origin.x},${origin.y} Q${midX},${midY} ${target.x},${target.y}`;
    const totalItems = trackedOrder?.items.reduce((s, it) => s + it.quantity, 0) || 1;
    const estWeightKg = Math.max(0.5, Number((totalItems * 0.65).toFixed(1)));
    return { origin, target, curvePath, estWeightKg, dest };
  }, [trackedOrder]);

  const checkpointSteps = useMemo(() => {
    const status = trackedOrder?.status || 'Order Placed';
    const history = trackedOrder?.statusHistory || [];
    const findTs = (matches: string[]) => {
      const ev = [...history].reverse().find((h) => matches.includes(h.status));
      return ev ? new Date(ev.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
    };
    const isConfirmed = status !== 'Payment Failed' && status !== 'Cancelled';
    const isSorting = ['Packaging', 'Ready for Shipment', 'Shipped', 'Out for Delivery', 'Delivered'].includes(status);
    const isInTransit = ['Shipped', 'Out for Delivery', 'Delivered'].includes(status);
    const isDelivered = status === 'Delivered';

    return [
      {
        label: 'Delivered',
        sub: isDelivered ? `Delivered to ${trackedOrder?.district || 'Customer'}` : `Est. ${routeInfo.target.eta}`,
        time: findTs(['Delivered']) || 'Pending',
        done: isDelivered,
      },
      {
        label: 'In Transit',
        sub: trackedOrder?.courierName
          ? `${trackedOrder.courierName} · ${trackedOrder.consignmentId || 'Booked'}`
          : 'Awaiting courier pickup',
        time: findTs(['Shipped', 'Out for Delivery']) || (isInTransit ? 'Active' : '—'),
        done: isInTransit,
      },
      {
        label: 'In Sorting Centre',
        sub: 'Quality seal & harvest packaging',
        time: findTs(['Packaging', 'Ready for Shipment']) || (isSorting ? 'Ready' : '—'),
        done: isSorting,
      },
      {
        label: 'Order Confirmed',
        sub: trackedOrder?.orderCode ? `${trackedOrder.orderCode} verified` : 'Awaiting order',
        time: findTs(['Order Placed', 'Confirmed', 'Pending Confirmation']) || (isConfirmed ? 'Verified' : '—'),
        done: isConfirmed,
      },
    ];
  }, [trackedOrder, routeInfo]);

  return (
    <div className="space-y-5 no-print">
      {/* 1. TOP 3 PHOTO-1 KPI CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card A: Total Orders + Mini Sparkline */}
        <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#6B756D]">Total Orders</p>
            <p className="text-2xl font-mono tabular-nums font-bold text-[#181E19]">
              {kpiStats.total.toLocaleString()}
            </p>
            <p className={`text-[11px] font-mono font-medium ${kpiStats.orderDeltaPct >= 0 ? 'text-[var(--ku-primary)]' : 'text-[#9E2A2B]'}`}>
              {kpiStats.orderDeltaPct >= 0 ? `+${kpiStats.orderDeltaPct}%` : `${kpiStats.orderDeltaPct}%`} vs last week
            </p>
          </div>
          <div className="text-right space-y-1 shrink-0">
            <span className="inline-block text-[10px] font-mono font-semibold text-[var(--ku-primary)] bg-[var(--ku-primary-soft)] px-1.5 py-0.5 rounded">
              ৳{kpiStats.paidCollected.toLocaleString()}
            </span>
            <svg width="96" height="30" viewBox="0 0 96 30" className="block overflow-visible">
              <path d={sparkPath} fill="none" stroke="var(--ku-primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </div>

        {/* Card B: Returns / Cancelled Orders + Mini Vertical Bar Strip */}
        <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#6B756D]">Returns &amp; Cancelled</p>
            <p className="text-2xl font-mono tabular-nums font-bold text-[#181E19]">
              {kpiStats.returns.toLocaleString()}
            </p>
            <p className="text-[11px] font-mono text-[#9E2A2B]">
              {kpiStats.returnRate}% return ratio
            </p>
          </div>
          <div className="flex items-end gap-1.5 h-10 shrink-0" aria-label="5-day return bar strip">
            {kpiStats.returnBuckets.map((val, idx) => {
              const peak = Math.max(1, ...kpiStats.returnBuckets);
              const hPct = val > 0 ? Math.max(30, Math.round((val / peak) * 100)) : 22;
              const isPeak = val > 0 && val === peak;
              return (
                <div
                  key={idx}
                  className={`w-2.5 rounded-t-xs ${isPeak ? 'bg-[#9E2A2B]' : 'bg-[#EAECE6]'}`}
                  style={{ height: `${hPct}%` }}
                  title={`${val} returns/cancelled`}
                />
              );
            })}
          </div>
        </div>

        {/* Card C: Fulfilled Orders + Two-Tone Progress Strip */}
        <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[#6B756D]">Fulfilled Orders</p>
            <span className="text-[11px] font-mono font-semibold text-[var(--ku-primary)]">
              {kpiStats.satisfiedRatio}% active/fulfilled
            </span>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-xl font-mono tabular-nums font-bold text-[#181E19]">
                {kpiStats.delivered + kpiStats.active}
              </p>
              <p className="text-[11px] text-[var(--ku-primary)] font-medium">Fulfilled &amp; Active</p>
            </div>
            <div>
              <p className="text-xl font-mono tabular-nums font-bold text-[#181E19]">
                {kpiStats.returns}
              </p>
              <p className="text-[11px] text-[#9E2A2B] font-medium">Cancelled / Returned</p>
            </div>
          </div>
          <div className="h-2 rounded-full bg-[#F2CCCC] overflow-hidden flex">
            <div
              className="h-full bg-[var(--ku-primary)] transition-all"
              style={{ width: `${kpiStats.satisfiedRatio}%` }}
            />
          </div>
        </div>
      </div>

      {/* 2. CENTER PHOTO-1 & PHOTO-3 SPLIT: ORDER ANALYSIS CHART + TRACK NEW SHIPMENT & ROUTE MAP */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left 7 Cols: Order Analysis + Ongoing Delivery Quick Selector */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* Order Analysis Chart */}
          <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19]">
                  Order Analysis
                </h2>
                <span className="text-xs font-mono text-[#5A655C]">
                  Collected <strong className="text-[var(--ku-primary)]">৳{kpiStats.paidCollected.toLocaleString()}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={interval}
                  onChange={(e) => setInterval(e.target.value as 'weekly' | 'monthly')}
                  aria-label="Order analysis time interval"
                  className="rounded-lg border border-[#D8DBD3] bg-white px-2.5 py-1 text-xs font-medium text-[#39453B] focus:outline-none focus:border-[var(--ku-primary)]"
                >
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
                <div className="flex items-center gap-0.5 p-0.5 bg-[#F4F5F1] rounded-lg border border-[#E4E6DF]">
                  <button
                    type="button"
                    onClick={() => setChartType('line')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                      chartType === 'line' ? 'bg-white text-[#181E19] shadow-xs' : 'text-[#6B756D]'
                    }`}
                  >
                    <LineChart className="h-3.5 w-3.5" />
                    Line
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartType('bar')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                      chartType === 'bar' ? 'bg-white text-[#181E19] shadow-xs' : 'text-[#6B756D]'
                    }`}
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    Bar
                  </button>
                </div>
              </div>
            </div>

            {/* Interactive SVG Chart Area */}
            <div className="relative">
              <svg
                viewBox={`0 0 ${chartGeometry.w} ${chartGeometry.h + 22}`}
                className="w-full h-52 overflow-visible"
              >
                <defs>
                  <linearGradient id="kuOrderArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--ku-primary)" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="var(--ku-primary)" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {/* Horizontal Y Gridlines */}
                {[0.2, 0.5, 0.8].map((ratio, gIdx) => {
                  const y = Math.round(16 + ratio * (chartGeometry.h - 34));
                  const valLabel = Math.round(chartGeometry.maxRev * (1 - ratio));
                  return (
                    <g key={gIdx}>
                      <line
                        x1="20"
                        y1={y}
                        x2={chartGeometry.w - 10}
                        y2={y}
                        stroke="#EBEDE7"
                        strokeDasharray="3 3"
                      />
                      <text x="0" y={y + 3} fontSize="9" fill="#828B83" fontFamily="monospace">
                        {valLabel >= 1000 ? `${(valLabel / 1000).toFixed(0)}k` : valLabel}
                      </text>
                    </g>
                  );
                })}

                {chartType === 'line' ? (
                  <>
                    {/* Subtle Baseline Volume Bars */}
                    {chartGeometry.points.map((p, idx) => (
                      <rect
                        key={`vol-${idx}`}
                        x={p.x - 5}
                        y={chartGeometry.h - 18 - p.volH}
                        width="10"
                        height={p.volH}
                        rx="2"
                        fill="#ECEEE7"
                      />
                    ))}

                    {chartGeometry.areaPath && (
                      <path d={chartGeometry.areaPath} fill="url(#kuOrderArea)" />
                    )}
                    <path
                      d={chartGeometry.cancelLine}
                      fill="none"
                      stroke="#CBD2CA"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                    />
                    <path
                      d={chartGeometry.fulfilledLine}
                      fill="none"
                      stroke="var(--ku-primary)"
                      strokeWidth="2.25"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </>
                ) : (
                  chartGeometry.points.map((p, idx) => {
                    const barH = Math.max(8, chartGeometry.h - 18 - p.revY);
                    const cBarH = Math.max(4, chartGeometry.h - 18 - p.cancelY);
                    return (
                      <g key={`bars-${idx}`}>
                        <rect
                          x={p.x - 10}
                          y={chartGeometry.h - 18 - barH}
                          width="12"
                          height={barH}
                          rx="3"
                          fill="var(--ku-primary)"
                        />
                        <rect
                          x={p.x + 4}
                          y={chartGeometry.h - 18 - cBarH}
                          width="8"
                          height={cBarH}
                          rx="2"
                          fill="var(--ku-accent)"
                        />
                      </g>
                    );
                  })
                )}

                {/* Vertical Guide & Interactive Hit Targets */}
                {activePoint && (
                  <line
                    x1={activePoint.x}
                    y1={12}
                    x2={activePoint.x}
                    y2={chartGeometry.h - 16}
                    stroke="var(--ku-primary)"
                    strokeDasharray="4 4"
                    strokeOpacity="0.45"
                  />
                )}

                {chartGeometry.points.map((p, idx) => (
                  <g
                    key={`pt-${idx}`}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={p.x}
                      cy={p.revY}
                      r={activeHoverIdx === idx ? 5 : 3}
                      fill={activeHoverIdx === idx ? 'var(--ku-primary)' : '#FFFFFF'}
                      stroke="var(--ku-primary)"
                      strokeWidth="2"
                    />
                    <rect
                      x={p.x - 24}
                      y={0}
                      width="48"
                      height={chartGeometry.h + 18}
                      fill="transparent"
                    />
                    <text
                      x={p.x}
                      y={chartGeometry.h + 4}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight={activeHoverIdx === idx ? '600' : '400'}
                      fill={activeHoverIdx === idx ? '#181E19' : '#6B756D'}
                    >
                      {p.label}
                    </text>
                  </g>
                ))}
              </svg>

              {/* Floating Callout Card (Photo 1 Pattern) */}
              {activePoint && (
                <div className="mt-2 rounded-lg border border-[#EBEDE7] bg-[#FAFBF8] px-3.5 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="font-semibold text-[#181E19]">{activePoint.label} Summary</span>
                  <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                    <span className="text-[var(--ku-primary)]">
                      Fulfilled: <strong>{activePoint.fulfilled}</strong>
                    </span>
                    <span className="text-[#9E2A2B]">
                      Cancel: <strong>{activePoint.cancelled}</strong>
                    </span>
                    <span className="text-[#181E19]">
                      ৳{activePoint.revenue.toLocaleString()}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* FreightFlow Ongoing Delivery Live Strip (Photo 3 Pattern) */}
          <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-3 flex-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-[var(--ku-primary)]" />
                <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19]">
                  Ongoing Deliveries ({ongoingShipments.length})
                </h2>
              </div>
              <span className="text-[11px] text-[#6B756D]">Click a shipment to inspect route</span>
            </div>

            {ongoingShipments.length === 0 ? (
              <p className="text-xs text-[#6B756D] py-4">
                Active parcel routes will appear once customer orders are placed.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {ongoingShipments.slice(0, 4).map((ship) => {
                  const isActive = trackedOrder?.id === ship.id;
                  return (
                    <button
                      key={ship.id}
                      type="button"
                      onClick={() => onSelectOrder(ship)}
                      className={`p-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 ${
                        isActive
                          ? 'border-[var(--ku-primary)] bg-[var(--ku-primary-soft)]'
                          : 'border-[#E4E6DF] bg-white hover:bg-[#FAFBF8]'
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-mono font-bold text-[#181E19] truncate">
                          #{ship.orderCode}
                        </p>
                        <p className="text-[11px] text-[#5A655C] truncate">
                          Dhaka Hub → {ship.district}
                        </p>
                        <p className="text-[10px] font-mono text-[var(--ku-primary)]">
                          {ship.courierName || 'Dispatch Ready'} · {ship.status}
                        </p>
                      </div>
                      <div className="h-9 w-9 rounded-lg bg-[var(--ku-primary-soft)] text-[var(--ku-primary)] flex items-center justify-center shrink-0">
                        <Package className="h-4 w-4" />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right 5 Cols: Track New Shipment Route Map & Vertical Timeline (Photo 1 + Photo 3) */}
        <div className="lg:col-span-5 bg-white border border-[#E4E6DF] rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19]">
                Track New Shipment
              </h2>
              <p className="text-[11px] font-mono text-[#6B756D]">
                {trackedOrder ? `#${trackedOrder.orderCode} · ${trackedOrder.customerName}` : 'No shipment selected'}
              </p>
            </div>
            <div className="flex items-center gap-1 p-0.5 bg-[#F4F5F1] rounded-lg border border-[#E4E6DF]">
              <button
                type="button"
                onClick={() => setMapMode('route')}
                className={`px-2 py-1 rounded-md text-[11px] font-medium ${
                  mapMode === 'route' ? 'bg-white text-[#181E19] shadow-xs' : 'text-[#6B756D]'
                }`}
              >
                Route
              </button>
              <button
                type="button"
                onClick={() => setMapMode('hubs')}
                className={`px-2 py-1 rounded-md text-[11px] font-medium ${
                  mapMode === 'hubs' ? 'bg-white text-[#181E19] shadow-xs' : 'text-[#6B756D]'
                }`}
              >
                Hubs
              </button>
            </div>
          </div>

          {/* Stylized Bangladesh Delivery Corridor Route Map */}
          <div className="relative rounded-xl border border-[#E4E6DF] bg-[#F2F5F0] overflow-hidden">
            <svg viewBox="0 0 320 168" className="w-full h-44 block">
              {/* Road Grid Pattern */}
              <path
                d="M0,45 L320,38 M0,95 L320,104 M0,138 L320,132 M75,0 L86,168 M162,0 L166,168 M242,0 L236,168"
                stroke="#E1E6DD"
                strokeWidth="1.2"
              />
              {/* Soft Bangladesh Region Silhouette */}
              <path
                d="M95,16 L138,18 L175,36 L255,40 L262,72 L222,102 L265,156 L246,162 L212,126 L160,144 L96,144 L76,105 L66,68 Z"
                fill="#FFFFFF"
                fillOpacity="0.72"
                stroke="#D4DBD0"
                strokeWidth="1.2"
              />

              {/* Regional Hub Markers in Hubs Mode */}
              {mapMode === 'hubs' &&
                (['Chuadanga', 'Dhaka', 'Rajshahi', 'Sylhet', 'Chattogram', 'Khulna'] as const).map((hub) => {
                  const g = DISTRICT_GEO[hub];
                  return (
                    <g key={hub}>
                      <circle cx={g.x} cy={g.y} r="3.5" fill="var(--ku-accent)" />
                      <text x={g.x + 6} y={g.y + 3} fontSize="8" fill="#5A655C" fontWeight="600">
                        {hub}
                      </text>
                    </g>
                  );
                })}

              {/* Route Polyline */}
              <path
                d={routeInfo.curvePath}
                fill="none"
                stroke="var(--ku-primary)"
                strokeWidth="2.5"
                strokeDasharray="5 3"
              />

              {/* Origin Pin (Dhaka Hub) */}
              <circle cx={routeInfo.origin.x} cy={routeInfo.origin.y} r="5" fill="#081149" />
              <circle cx={routeInfo.origin.x} cy={routeInfo.origin.y} r="2" fill="var(--ku-accent)" />
              <text
                x={routeInfo.origin.x - 16}
                y={routeInfo.origin.y - 9}
                fontSize="8.5"
                fontWeight="700"
                fill="#081149"
              >
                Hub
              </text>

              {/* Destination Pin */}
              <circle cx={routeInfo.target.x} cy={routeInfo.target.y} r="9" fill="#9E2A2B" fillOpacity="0.16" />
              <circle cx={routeInfo.target.x} cy={routeInfo.target.y} r="4.5" fill="#9E2A2B" />
              <text
                x={Math.min(255, Math.max(12, routeInfo.target.x - 18))}
                y={Math.max(14, routeInfo.target.y - 10)}
                fontSize="9"
                fontWeight="700"
                fill="#181E19"
              >
                {routeInfo.dest}
              </text>
            </svg>

            <div className="px-3 py-2 bg-white/95 border-t border-[#E4E6DF] grid grid-cols-4 gap-2 text-[11px]">
              <div>
                <p className="text-[#6B756D]">Courier</p>
                <p className="font-semibold text-[#181E19] truncate">{trackedOrder?.courierName || 'Assigned'}</p>
              </div>
              <div>
                <p className="text-[#6B756D]">Distance</p>
                <p className="font-mono font-semibold text-[#181E19]">{routeInfo.target.distanceKm} km</p>
              </div>
              <div>
                <p className="text-[#6B756D]">Est. ETA</p>
                <p className="font-mono font-semibold text-[var(--ku-primary)] truncate">{routeInfo.target.eta}</p>
              </div>
              <div className="text-right">
                <p className="text-[#6B756D]">Weight / Fee</p>
                <p className="font-mono font-semibold text-[#181E19]">
                  {routeInfo.estWeightKg}kg · ৳{trackedOrder?.deliveryCharge ?? 70}
                </p>
              </div>
            </div>
          </div>

          {/* Shipment Header Strip */}
          {trackedOrder && (
            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#FAFBF8] border border-[#EBEDE7] text-xs">
              <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#181E19]">
                <Navigation className="h-3.5 w-3.5 text-[var(--ku-primary)]" />
                {trackedOrder.consignmentId ? `#${trackedOrder.consignmentId}` : trackedOrder.orderCode}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ku-primary)]">
                <MapPin className="h-3 w-3" />
                {trackedOrder.status}
              </span>
            </div>
          )}

          {/* Vertical Timeline Checkpoints (Photo 1 Pattern) */}
          <div className="space-y-2.5 pl-1">
            {checkpointSteps.map((step, idx) => (
              <div key={step.label} className="flex items-start gap-3">
                <div className="flex flex-col items-center pt-0.5">
                  {step.done ? (
                    <CheckCircle2 className="h-4 w-4 text-[var(--ku-primary)] shrink-0" />
                  ) : (
                    <span className="h-4 w-4 rounded-full border-2 border-[#D8DBD3] bg-white shrink-0" />
                  )}
                  {idx < checkpointSteps.length - 1 && (
                    <span className={`w-px h-5 mt-1 ${step.done ? 'bg-[var(--ku-primary-soft-border)]' : 'bg-[#EBEDE7]'}`} />
                  )}
                </div>
                <div className="flex-1 flex items-start justify-between gap-2 text-xs">
                  <div>
                    <p className={`font-semibold ${step.done ? 'text-[#181E19]' : 'text-[#828B83]'}`}>
                      {step.label}
                    </p>
                    <p className="text-[11px] text-[#6B756D]">{step.sub}</p>
                  </div>
                  <span className="text-[11px] font-mono text-[#7C867E] whitespace-nowrap">
                    <Clock className="h-3 w-3 inline mr-1" />
                    {step.time}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

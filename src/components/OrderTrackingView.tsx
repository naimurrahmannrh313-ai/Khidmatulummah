import React, { useEffect, useState } from 'react';
import { Check, Package, Search, Truck } from 'lucide-react';
import { lookupOrderTracking } from '../lib/firestoreStore.ts';
import {
  getOrderStatusLabelBn,
  getStatusPillClasses,
  resolveOrderStatusTone,
} from '../lib/statusTokens.ts';
import type { OrderStatus, OrderTracking } from '../types.ts';
import { OrderLiveRouteMapSvg } from './OrganicAnalyticsWidgets.tsx';

interface OrderTrackingViewProps {
  initialOrderCode?: string;
}

const PIPELINE_STEPS: OrderStatus[] = [
  'Order Placed',
  'Pending Confirmation',
  'Confirmed',
  'Processing',
  'Packaging',
  'Ready for Shipment',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

export const OrderTrackingView: React.FC<OrderTrackingViewProps> = ({
  initialOrderCode = '',
}) => {
  const [code, setCode] = useState(initialOrderCode);
  const [tracking, setTracking] = useState<OrderTracking | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const performLookup = async (targetCode: string) => {
    const clean = targetCode.trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setErrorMsg('');
    setTracking(null);
    try {
      const result = await lookupOrderTracking(clean);
      if (!result) {
        setErrorMsg(`No order found with tracking code "${clean}". Please check your confirmation receipt.`);
      } else {
        setTracking(result);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to fetch order tracking.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialOrderCode) {
      setCode(initialOrderCode);
      void performLookup(initialOrderCode);
    }
  }, [initialOrderCode]);

  const activeIdx = tracking ? PIPELINE_STEPS.indexOf(tracking.status) : -1;
  const isTerminalException =
    tracking && ['Cancelled', 'Returned', 'Refunded', 'Payment Failed'].includes(tracking.status);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--ku-secondary)]">
          Live Harvest Fulfillment Status
        </p>
        <h1 className="text-3xl font-display font-semibold text-[var(--ku-text)]">Track Your Order</h1>
        <p className="text-sm text-[var(--ku-muted)]">
          Enter your Order ID (e.g., <span className="font-mono">KU-123456</span>) to view real-time preparation, courier trajectory, and hub progress.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void performLookup(code);
        }}
        className="flex flex-col sm:flex-row gap-3"
      >
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-[var(--ku-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Enter Order ID (e.g. KU-984312)"
            className="w-full pl-10 pr-4 py-3 rounded-lg border border-[var(--ku-border)] bg-[var(--ku-card)] text-[var(--ku-text)] text-sm font-mono uppercase focus:outline-none focus:border-[var(--ku-primary)]"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-3 ku-btn-radius bg-[var(--ku-primary)] text-white text-sm font-semibold hover:opacity-95 disabled:opacity-50"
        >
          {loading ? 'Checking...' : 'Track Order'}
        </button>
      </form>

      {errorMsg && (
        <div className="p-4 rounded-xl ku-status-progress !rounded-xl !whitespace-normal !justify-start !px-4 !py-3.5 text-sm font-medium">
          {errorMsg}
        </div>
      )}

      {tracking && (
        <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-6 sm:p-8 space-y-8 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--ku-border)] pb-5">
            <div className="space-y-1.5">
              <p className="text-xs font-mono text-[var(--ku-muted)]">Order Code: {tracking.orderCode}</p>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-2xl font-display font-black text-[var(--ku-text)]">
                  {tracking.status}
                </h2>
                <span className={getStatusPillClasses(resolveOrderStatusTone(tracking.status))}>
                  {getOrderStatusLabelBn(tracking.status)}
                </span>
              </div>
            </div>
            <div className="text-right text-xs space-y-1">
              <p className="text-[var(--ku-muted)]">
                Destination: <strong className="text-[var(--ku-text)]">{tracking.district}</strong>
              </p>
              <p className="text-[var(--ku-muted)]">
                Items: <strong className="font-mono tabular-nums text-[var(--ku-text)]">{tracking.itemCount}</strong> · Total:{' '}
                <strong className="font-mono tabular-nums text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                  ৳{tracking.total.toLocaleString()}
                </strong>
              </p>
            </div>
          </div>

          {(tracking.courierName || tracking.consignmentId) && (
            <div className="p-4 rounded-xl ku-surface-alt border border-[var(--ku-border)] flex flex-wrap items-center justify-between gap-4 text-sm">
              <div className="flex items-center gap-3">
                <span className="ku-status-pill ku-status-progress">
                  <Truck className="h-3 w-3" />
                  {tracking.courierName || 'Courier Assigned'}
                </span>
                <div>
                  <span className="text-xs text-[var(--ku-muted)] block">Courier Partner</span>
                  <strong className="text-sm text-[var(--ku-text)]">{tracking.courierName || 'Assigned'}</strong>
                </div>
              </div>
              {tracking.consignmentId && (
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-[var(--ku-muted)]">
                    Tracking No: <strong className="text-[var(--ku-text)]">{tracking.consignmentId}</strong>
                  </span>
                  <span className="ku-status-pill ku-status-complete">
                    Live Dispatch
                  </span>
                </div>
              )}
            </div>
          )}

          {!isTerminalException ? (
            <>
              {/* Blueprint Panel 8: 4-Milestone Horizontal Progress Bar */}
              {(() => {
                const milestoneIdx =
                  tracking.status === 'Delivered'
                    ? 3
                    : ['Shipped', 'Out for Delivery'].includes(tracking.status)
                    ? 2
                    : ['Confirmed', 'Processing', 'Packaging', 'Ready for Shipment'].includes(tracking.status)
                    ? 1
                    : 0;
                const milestones = ['Order Placed', 'Processing', 'Shipped', 'Delivered'];
                return (
                  <div className="py-2">
                    <div className="grid grid-cols-4 gap-2 relative">
                      <div className="absolute top-3.5 left-[12.5%] right-[12.5%] h-1 bg-[var(--ku-border)] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[var(--ku-primary)] transition-all duration-500"
                          style={{ width: `${(milestoneIdx / 3) * 100}%` }}
                        />
                      </div>
                      {milestones.map((m, idx) => {
                        const done = idx <= milestoneIdx;
                        return (
                          <div key={m} className="relative z-10 flex flex-col items-center text-center gap-1.5">
                            <span
                              className={`h-7 w-7 rounded-full flex items-center justify-center border-2 transition-colors ${
                                done
                                  ? 'bg-[var(--ku-primary)] border-[var(--ku-primary)] text-white shadow-xs'
                                  : 'bg-[var(--ku-card)] border-[var(--ku-border)] text-[var(--ku-muted)]'
                              }`}
                            >
                              {done ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : <span className="text-[11px] font-mono">{idx + 1}</span>}
                            </span>
                            <span className={`text-[11px] font-semibold ${done ? 'text-[var(--ku-text)]' : 'text-[var(--ku-muted)]'}`}>
                              {m}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              <OrderLiveRouteMapSvg tracking={tracking} />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {PIPELINE_STEPS.map((stepName, index) => {
                  const completed = activeIdx >= index;
                  const current = activeIdx === index;
                  return (
                    <div
                      key={stepName}
                      className={`p-3 rounded-xl border text-xs flex items-center gap-2.5 ${
                        current
                          ? 'border-[var(--ku-primary)] bg-[var(--ku-primary-soft)] dark:bg-white/10 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] font-semibold'
                          : completed
                          ? 'border-[var(--ku-border)] ku-surface-alt text-[var(--ku-text)]'
                          : 'border-[var(--ku-border)]/60 bg-[var(--ku-card)] text-[var(--ku-muted)] opacity-60'
                      }`}
                    >
                      <span
                        className={`h-5 w-5 rounded-full flex items-center justify-center shrink-0 ${
                          completed ? 'bg-[var(--ku-primary)] text-white' : 'ku-surface-alt text-[var(--ku-muted)]'
                        }`}
                      >
                        {completed ? <Check className="h-3 w-3" /> : <span className="font-mono">{index + 1}</span>}
                      </span>
                      <span className="truncate">{stepName}</span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-sm text-rose-800 dark:text-rose-200">
              This order is currently marked as <strong>{tracking.status}</strong>. Contact support for assistance.
            </div>
          )}

          <div className="space-y-3 border-t border-[var(--ku-border)] pt-5">
            <h3 className="text-sm font-semibold text-[var(--ku-text)] flex items-center gap-2">
              <Package className="h-4 w-4 text-[var(--ku-primary)]" />
              Order Activity Timeline
            </h3>
            <div className="space-y-3">
              {[...tracking.statusHistory].reverse().map((ev, i) => (
                <div key={i} className="flex items-start justify-between gap-4 text-xs border-b border-[var(--ku-border)] pb-2.5 last:border-0">
                  <div>
                    <p className="font-semibold text-[var(--ku-text)]">{ev.status}</p>
                    <p className="text-[var(--ku-muted)] mt-0.5">{ev.note}</p>
                  </div>
                  <span className="font-mono tabular-nums text-[var(--ku-muted)] whitespace-nowrap">
                    {new Date(ev.timestamp).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};


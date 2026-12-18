import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Film,
  MessageSquare,
  Palette,
  Pencil,
  RefreshCw,
  Server,
  Shield,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  DEFAULT_THEME_SETTINGS,
  IMG_BANNER_PANTRY,
  IMG_BANNER_STUDIO,
  IMG_CHUADANGA_CRAFT,
  IMG_HERO_MARKET,
  IMG_HUNTER_GUR,
  IMG_HUNTER_HONEY,
  IMG_HUNTER_PANTRY,
} from '../data/seedCatalog.ts';
import { auth } from '../lib/firebase.ts';
import {
  deleteDocAdmin,
  deleteReviewAndMediaAdmin,
  exportDatabaseBackupJson,
  makeSafeId,
  markAbandonedCartRecoveredAdmin,
  moderateReviewAndMediaAdmin,
  saveAdminRoleUser,
  saveBannerAdmin,
  saveBatchAdmin,
  saveBlogAdmin,
  saveCouponAdmin,
  saveSettingsAdmin,
  seedStorefrontData,
  updateCustomerAdmin,
  updateRefundStatusAdmin,
  updateSubscriptionStatus,
} from '../lib/firestoreStore.ts';
import {
  ALL_RANK_NAMES,
  computeCustomerRank,
  getVoucherAudienceSummary,
} from '../lib/userRanks.ts';
import type {
  AbandonedCart,
  ActivityLog,
  AdminUser,
  Banner,
  BlogPost,
  Coupon,
  CustomerProfile,
  CustomerReviewMedia,
  Order,
  PaymentMethod,
  Product,
  ProductBatch,
  ProductReview,
  RankName,
  RefundRequest,
  StoreSettings,
  Subscription,
  VoucherAudienceType,
} from '../types.ts';
import type { AdminSection } from './AdminDashboard.tsx';
import { VoucherTicketCard } from './VoucherStrip.tsx';

interface AdminOperationsPanelsProps {
  section: AdminSection;
  products: Product[];
  batches: ProductBatch[];
  banners: Banner[];
  coupons: Coupon[];
  blogs: BlogPost[];
  reviews: ProductReview[];
  reviewMedia?: CustomerReviewMedia[];
  settings: StoreSettings;
  customers: CustomerProfile[];
  orders?: Order[];
  subscriptions: Subscription[];
  refunds: RefundRequest[];
  admins: AdminUser[];
  activityLogs: ActivityLog[];
  abandonedCarts?: AbandonedCart[];
}

const ROLE_DEFINITIONS: Array<{ role: AdminUser['role']; permissions: string[] }> = [
  { role: 'Super Admin', permissions: ['View', 'Create', 'Edit', 'Delete', 'Approve', 'Export'] },
  { role: 'Administrator', permissions: ['View', 'Create', 'Edit', 'Delete', 'Approve', 'Export'] },
  { role: 'Store Manager', permissions: ['View', 'Create', 'Edit', 'Approve', 'Export'] },
  { role: 'Order Manager', permissions: ['View', 'Create', 'Edit', 'Approve'] },
  { role: 'Customer Support', permissions: ['View', 'Edit', 'Approve'] },
  { role: 'Inventory Manager', permissions: ['View', 'Create', 'Edit', 'Export'] },
  { role: 'Accountant', permissions: ['View', 'Export'] },
  { role: 'Content Manager', permissions: ['View', 'Create', 'Edit', 'Delete'] },
  { role: 'Marketing Manager', permissions: ['View', 'Create', 'Edit', 'Delete'] },
  { role: 'Delivery Manager', permissions: ['View', 'Edit'] },
];

export const AdminOperationsPanels: React.FC<AdminOperationsPanelsProps> = ({
  section,
  products,
  batches,
  banners,
  coupons,
  blogs,
  reviews,
  reviewMedia = [],
  settings,
  customers,
  orders = [],
  subscriptions,
  refunds,
  admins,
  activityLogs,
  abandonedCarts = [],
}) => {
  // Customer CRM filter
  const [customerSegmentFilter, setCustomerSegmentFilter] = useState<'all' | 'new_users' | RankName>('all');

  // Batch state
  const [batchCode, setBatchCode] = useState(`BATCH-KU-${Date.now().toString().slice(-4)}`);
  const [batchProdId, setBatchProdId] = useState(products[0]?.id || '');
  const [batchOrigin, setBatchOrigin] = useState('Chuadanga, Bangladesh');
  const [batchSupplier, setBatchSupplier] = useState('Regional Farmers Collective');
  const [batchProdDate, setBatchProdDate] = useState('2026-11-15');
  const [batchPackDate, setBatchPackDate] = useState('2026-11-18');
  const [batchExpDate, setBatchExpDate] = useState('2027-11-18');
  const [batchNotes, setBatchNotes] = useState('');

  // Coupon, Collectible Voucher & AI Marketing state
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null);
  const [cCode, setCCode] = useState('');
  const [cTitle, setCTitle] = useState('');
  const [cCampaignType, setCCampaignType] = useState<NonNullable<Coupon['campaignType']>>('coupon');
  const [cType, setCType] = useState<'percentage' | 'fixed'>('percentage');
  const [cValue, setCValue] = useState(20);
  const [cMin, setCMin] = useState(500);
  const [cMaxDiscount, setCMaxDiscount] = useState(140);
  const [cStartsAt, setCStartsAt] = useState('2026-12-18');
  const [cExpiresAt, setCExpiresAt] = useState('2026-12-31');
  const [cCollectible, setCCollectible] = useState(true);
  const [cAudienceType, setCAudienceType] = useState<VoucherAudienceType>('hidden');
  const [cTargetRanks, setCTargetRanks] = useState<RankName[]>([]);
  const [cDesc, setCDesc] = useState('');
  const [cTerms, setCTerms] = useState('');
  const [couponSaving, setCouponSaving] = useState(false);
  const [mktTopic, setMktTopic] = useState('Winter Khajur Gur & Sundarbans Honey Harvest Offer');
  const [mktChannel, setMktChannel] = useState<'WhatsApp' | 'SMS' | 'Email'>('WhatsApp');
  const [mktResult, setMktResult] = useState<{ subject?: string; smsCopy?: string; whatsappCopy?: string; emailBody?: string } | null>(null);
  const [mktLoading, setMktLoading] = useState(false);

  // Banner state
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bTitle, setBTitle] = useState('');
  const [bSub, setBSub] = useState('');
  const [bImg, setBImg] = useState(IMG_BANNER_PANTRY);
  const [bPos, setBPos] = useState<'hero' | 'promo' | 'category'>('hero');
  const [bBtn, setBBtn] = useState('Shop Now');
  const [bLink, setBLink] = useState('shop');

  // Blog state
  const [blTitle, setBlTitle] = useState('');
  const [blCat, setBlCat] = useState('Origin Stories');
  const [blContent, setBlContent] = useState('');

  // Settings local draft & live backend integration readiness
  const [draftSettings, setDraftSettings] = useState<StoreSettings>(settings);
  const [statusNotice, setStatusNotice] = useState('');
  const [integrationStatus, setIntegrationStatus] = useState<Record<string, boolean> | null>(null);

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (section !== 'settings' && section !== 'delivery') return;
    fetch('/api/integrations/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data === 'object') setIntegrationStatus(data as Record<string, boolean>);
      })
      .catch(() => {});
  }, [section]);

  // Admin staff form
  const [admUid, setAdmUid] = useState('');
  const [admEmail, setAdmEmail] = useState('');
  const [admName, setAdmName] = useState('');
  const [admRole, setAdmRole] = useState<AdminUser['role']>('Store Manager');

  // Review Media Preview Modal
  const [previewReviewAttachment, setPreviewReviewAttachment] = useState<{
    media_type: 'image' | 'video';
    file_url: string;
    thumbnail_url?: string;
  } | null>(null);

  if (section === 'batches') {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19] tracking-tight">
          Food Traceability & Batch QR System
        </h1>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const prod = products.find((p) => p.id === batchProdId);
            const cleanId = batchCode.trim().replace(/[^a-zA-Z0-9_\-]/g, '');
            await saveBatchAdmin(
              {
                id: cleanId,
                batchNumber: cleanId,
                productId: batchProdId,
                productName: prod?.name || 'Organic Harvest',
                origin: batchOrigin,
                supplierName: batchSupplier,
                productionDate: batchProdDate,
                packagingDate: batchPackDate,
                expiryDate: batchExpDate,
                notes: batchNotes,
                verified: true,
              },
              true
            );
            setBatchCode(`BATCH-KU-${Date.now().toString().slice(-4)}`);
            setBatchNotes('');
          }}
          className="bg-white border border-[#E4E6DF] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-3"
        >
          <input required value={batchCode} onChange={(e) => setBatchCode(e.target.value)} placeholder="Batch Number" className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs font-mono" />
          <select value={batchProdId} onChange={(e) => setBatchProdId(e.target.value)} className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs bg-white">
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <input required value={batchOrigin} onChange={(e) => setBatchOrigin(e.target.value)} placeholder="Origin" className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs" />
          <input required value={batchSupplier} onChange={(e) => setBatchSupplier(e.target.value)} placeholder="Supplier / Cooperative" className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs" />
          <input type="date" value={batchProdDate} onChange={(e) => setBatchProdDate(e.target.value)} className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs font-mono" />
          <input type="date" value={batchExpDate} onChange={(e) => setBatchExpDate(e.target.value)} className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs font-mono" />
          <input value={batchNotes} onChange={(e) => setBatchNotes(e.target.value)} placeholder="Harvest & packaging notes..." className="sm:col-span-2 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs" />
          <button type="submit" className="rounded-lg text-white text-xs font-semibold px-4 py-2 hover:opacity-95" style={{ background: 'var(--ku-gradient-primary)' }}>
            Register Batch & QR
          </button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {batches.map((b) => (
            <div key={b.id} className="bg-white border border-[#E4E6DF] rounded-xl p-4 flex items-center gap-4">
              <div className="p-2 bg-[#F7F8F5] border border-[#E4E6DF] rounded-lg shrink-0">
                <QRCodeSVG value={`${window.location.origin}/?trace=${b.batchNumber}`} size={72} fgColor="#081149" />
              </div>
              <div className="flex-1 min-w-0 text-xs space-y-1">
                <p className="font-mono font-bold text-[var(--ku-primary)]">{b.batchNumber}</p>
                <p className="font-semibold text-stone-900 truncate">{b.productName}</p>
                <p className="text-stone-600 truncate">{b.origin} · {b.supplierName}</p>
                <p className="font-mono text-stone-400">Pack: {b.packagingDate} · Exp: {b.expiryDate}</p>
              </div>
              <button
                type="button"
                onClick={() => void deleteDocAdmin('batches', b.id, b.batchNumber)}
                className="text-rose-600 p-1"
                aria-label="Delete batch"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'customers') {
    const orderStatsByUid = new Map<string, { orderCount: number; totalSpend: number }>();
    orders.forEach((o) => {
      if (!o.userId || o.userId === 'guest') return;
      if (o.status === 'Cancelled' || o.status === 'Refunded') return;
      const prev = orderStatsByUid.get(o.userId) || { orderCount: 0, totalSpend: 0 };
      orderStatsByUid.set(o.userId, {
        orderCount: prev.orderCount + 1,
        totalSpend: prev.totalSpend + (Number(o.total) || 0),
      });
    });

    const enrichedCustomers = customers.map((c) => {
      const stats = orderStatsByUid.get(c.uid) || { orderCount: 0, totalSpend: 0 };
      const effectiveRank = computeCustomerRank(stats.totalSpend, c.rank);
      return { customer: c, ...stats, effectiveRank };
    });

    const filteredCustomers = enrichedCustomers.filter(({ orderCount, effectiveRank }) => {
      if (customerSegmentFilter === 'all') return true;
      if (customerSegmentFilter === 'new_users') return orderCount === 0;
      return effectiveRank.name === customerSegmentFilter;
    });

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19] tracking-tight">
            Customers CRM, User Ranks, Wallets &amp; Refunds
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setCustomerSegmentFilter('all')}
              className={`px-3 py-1.5 rounded-lg border font-semibold transition ${
                customerSegmentFilter === 'all'
                  ? 'bg-[var(--ku-primary)] text-white border-[var(--ku-primary)]'
                  : 'bg-white border-[#D8DBD3] text-stone-700 hover:bg-stone-50'
              }`}
            >
              All ({enrichedCustomers.length})
            </button>
            <button
              type="button"
              onClick={() => setCustomerSegmentFilter('new_users')}
              className={`px-3 py-1.5 rounded-lg border font-semibold transition ${
                customerSegmentFilter === 'new_users'
                  ? 'bg-[var(--ku-primary)] text-white border-[var(--ku-primary)]'
                  : 'bg-white border-[#D8DBD3] text-stone-700 hover:bg-stone-50'
              }`}
            >
              New Users · 0 Orders ({enrichedCustomers.filter((x) => x.orderCount === 0).length})
            </button>
            <select
              value={ALL_RANK_NAMES.includes(customerSegmentFilter as RankName) ? customerSegmentFilter : ''}
              onChange={(e) =>
                setCustomerSegmentFilter((e.target.value as RankName) || 'all')
              }
              className="rounded-lg border border-[#D8DBD3] bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 focus:outline-none focus:border-[var(--ku-primary)]"
              aria-label="Filter by customer rank"
            >
              <option value="">Filter by Rank...</option>
              {ALL_RANK_NAMES.map((r) => (
                <option key={r} value={r}>
                  {r} ({enrichedCustomers.filter((x) => x.effectiveRank.name === r).length})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="bg-white border border-[#E4E6DF] rounded-xl overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F7F8F5] text-[#6B756D] text-left border-b border-[#E4E6DF]">
              <tr>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Phone &amp; Orders</th>
                <th className="px-4 py-3 font-medium">Group</th>
                <th className="px-4 py-3 font-medium">Loyalty Rank</th>
                <th className="px-4 py-3 font-medium">Wallet &amp; Loyalty</th>
                <th className="px-4 py-3 font-medium">Access</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBEDE7]">
              {filteredCustomers.map(({ customer: c, orderCount, totalSpend, effectiveRank }) => (
                <tr key={c.uid}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-stone-900">{c.name}</p>
                    <p className="text-stone-500">{c.email}</p>
                  </td>
                  <td className="px-4 py-3 font-mono">
                    <p>{c.phone || '—'}</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      {orderCount === 0 ? (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700">
                          New User (0 Orders)
                        </span>
                      ) : (
                        <span className="text-[10px] text-stone-600">
                          {orderCount} orders · ৳{totalSpend.toLocaleString()}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={c.group}
                      onChange={(e) =>
                        void updateCustomerAdmin(c.uid, { group: e.target.value as CustomerProfile['group'] })
                      }
                      className="rounded border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-2 py-1 text-xs bg-white"
                    >
                      <option value="Regular">Regular</option>
                      <option value="VIP">VIP</option>
                      <option value="Wholesale">Wholesale</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={effectiveRank.name}
                      onChange={(e) =>
                        void updateCustomerAdmin(c.uid, { rank: e.target.value as RankName })
                      }
                      className={`rounded border px-2 py-1 text-xs font-bold focus:outline-none focus:border-[var(--ku-primary)] ${effectiveRank.badgeBg}`}
                      aria-label={`Rank for ${c.name}`}
                    >
                      {ALL_RANK_NAMES.map((rankName) => (
                        <option key={rankName} value={rankName} className="bg-white text-stone-900">
                          {rankName}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 font-mono">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[var(--ku-primary)]">৳{(c.walletBalance || 0).toLocaleString()}</span>
                      <button
                        type="button"
                        onClick={() =>
                          void updateCustomerAdmin(c.uid, { walletBalance: (c.walletBalance || 0) + 100 })
                        }
                        className="px-1.5 py-0.5 rounded border border-[var(--ku-primary-soft-border)] bg-[var(--ku-primary-soft)] text-[var(--ku-primary)] text-[10px] font-semibold"
                        title="Credit ৳100 to customer wallet"
                      >
                        +৳100
                      </button>
                    </div>
                    <p className="text-[11px] text-stone-500">{c.loyaltyPoints} pts</p>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => void updateCustomerAdmin(c.uid, { blocked: !c.blocked })}
                      className={`font-semibold ${c.blocked ? 'text-rose-700' : 'text-[var(--ku-primary)]'}`}
                    >
                      {c.blocked ? 'Blocked (Unblock)' : 'Active (Block)'}
                    </button>
                  </td>
                </tr>
              ))}
              {filteredCustomers.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-stone-500">
                    No customer accounts match the selected filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Abandoned Carts Recovery */}
        <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-stone-900">
              Abandoned Cart Recovery ({abandonedCarts.filter((a) => !a.recovered).length} pending)
            </h2>
            <span className="text-[11px] text-stone-500">Follow up via WhatsApp or mark recovered</span>
          </div>
          {abandonedCarts.length === 0 ? (
            <p className="text-xs text-stone-500">No abandoned checkout drafts logged yet.</p>
          ) : (
            <div className="divide-y divide-[#EBEDE7] text-xs">
              {abandonedCarts.slice(0, 12).map((cart) => (
                <div key={cart.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-stone-900">
                      {cart.customerName || 'Guest Shopper'} · <span className="font-mono">{cart.phone || 'No phone'}</span>
                    </p>
                    <p className="text-stone-500">
                      {cart.items.map((i) => `${i.productName} ×${i.quantity}`).join(', ')} · {cart.district || 'BD'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold text-[#181E19]">৳{cart.total.toLocaleString()}</span>
                    {cart.phone && (
                      <a
                        href={`https://wa.me/${cart.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Assalamu Alaikum! Your Khidmatul Ummah organic cart (৳${cart.total}) is reserved. Reply to complete your delivery.`)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1 rounded border border-[#BFE0CD] bg-[#E9F5EE] text-[#075E54] font-semibold"
                      >
                        WhatsApp
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => void markAbandonedCartRecoveredAdmin(cart.id, !cart.recovered)}
                      className={`font-semibold ${cart.recovered ? 'text-stone-400' : 'text-[var(--ku-primary)]'}`}
                    >
                      {cart.recovered ? 'Recovered' : 'Mark Recovered'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteDocAdmin('abandoned_carts', cart.id, cart.id)}
                      className="text-rose-600"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-stone-900">Recurring Subscriptions ({subscriptions.length})</h2>
            {subscriptions.map((s) => (
              <div key={s.id} className="flex items-center justify-between text-xs border-t border-[#EBEDE7] pt-2">
                <div>
                  <p className="font-semibold text-stone-900">{s.productName} ({s.variantLabel})</p>
                  <p className="text-stone-500 capitalize">{s.customerName} · {s.frequency} · {s.status}</p>
                </div>
                <select
                  value={s.status}
                  onChange={(e) => void updateSubscriptionStatus(s.id, e.target.value as Subscription['status'])}
                  className="rounded border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-2 py-1 text-xs bg-white"
                >
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            ))}
          </div>

          <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-stone-900">Refund Requests ({refunds.length})</h2>
            {refunds.map((r) => (
              <div key={r.id} className="flex items-center justify-between text-xs border-t border-[#EBEDE7] pt-2">
                <div>
                  <p className="font-mono font-semibold text-stone-900">{r.orderCode} — ৳{r.amount}</p>
                  <p className="text-stone-600">{r.reason}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void updateRefundStatusAdmin(r, 'approved', 'Approved by Admin')}
                    className="text-emerald-700 font-semibold"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => void updateRefundStatusAdmin(r, 'rejected', 'Rejected by Admin')}
                    className="text-rose-700 font-semibold"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'marketing') {
    const handleGenerateCampaignCopy = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!mktTopic.trim()) return;
      setMktLoading(true);
      try {
        const token = await auth.currentUser?.getIdToken();
        const resp = await fetch('/api/ai/marketing-copy', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ campaignTopic: mktTopic.trim(), channel: mktChannel }),
        });
        const data = await resp.json();
        if (resp.ok) setMktResult(data);
      } catch {
        // ignore
      } finally {
        setMktLoading(false);
      }
    };

    const hsBase = {
      showHero: true,
      showCategories: true,
      showBestSellers: true,
      showPromoBanner: true,
      showFeatured: true,
      showCombos: true,
      showHoneyCollection: true,
      showJaggeryCollection: true,
      showDatesAndGhee: true,
      showWhyChooseUs: true,
      showTraceability: true,
      showReviews: true,
      showBlog: true,
      showNewsletter: true,
      ...(draftSettings.homepageSections || {}),
    };
    const flashActive = hsBase.showFlashSale ?? true;
    const flashTitle = hsBase.flashSaleTitle || 'Flash Deals';
    const flashSubtitle =
      hsBase.flashSaleSubtitle ||
      'Daily organic harvest drops at verified farm-gate prices';

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-slate-900 tracking-tight">
              Coupons, Flash Sales &amp; Marketing Campaigns
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Control Daraz-style Flash Deals countdown, collectable store vouchers, and WhatsApp broadcast campaigns.
            </p>
          </div>
        </div>

        {/* Flash Sale Campaign Controller */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center">
                <Zap className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Live Flash Deals Controller</h2>
                <p className="text-[11px] text-slate-500">Syncs directly to storefront Daraz-style Flash Deals bar</p>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={flashActive}
                onChange={(e) =>
                  setDraftSettings({
                    ...draftSettings,
                    homepageSections: {
                      ...hsBase,
                      showFlashSale: e.target.checked,
                    },
                  })
                }
              />
              {flashActive ? 'Flash Sale Live on Storefront' : 'Flash Sale Hidden'}
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              value={flashTitle}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  homepageSections: {
                    ...hsBase,
                    flashSaleTitle: e.target.value,
                  },
                })
              }
              placeholder="Flash Sale Headline (e.g. Flash Deals)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:border-[var(--ku-primary)]"
            />
            <input
              value={flashSubtitle}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  homepageSections: {
                    ...hsBase,
                    flashSaleSubtitle: e.target.value,
                  },
                })
              }
              placeholder="Flash Sale Subtitle"
              className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:border-[var(--ku-primary)]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {[
                { t: 'Winter Harvest Flash Deals', s: 'Fresh Chuadanga Khajur Gur & Sundarban Honey drops' },
                { t: 'Weekend Organic Mega Sale', s: 'Up to 25% off verified Sunnah pantry essentials' },
                { t: 'Wholesale Stock Clearance', s: 'Factory-direct bulk cartons with free Dhaka delivery' },
              ].map((preset) => (
                <button
                  key={preset.t}
                  type="button"
                  onClick={() =>
                    setDraftSettings({
                      ...draftSettings,
                      homepageSections: {
                        ...hsBase,
                        showFlashSale: true,
                        flashSaleTitle: preset.t,
                        flashSaleSubtitle: preset.s,
                      },
                    })
                  }
                  className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium"
                >
                  {preset.t}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={async () => {
                await saveSettingsAdmin(draftSettings);
                setStatusNotice('Flash Sale campaign settings published to live storefront.');
              }}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
            >
              Publish Flash Settings
            </button>
          </div>
          {statusNotice && <p className="text-xs text-[var(--ku-primary)] font-medium">{statusNotice}</p>}
        </div>
        {/* Collectible Vouchers & Coupons Builder with Live Ticket Preview */}
        <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {editingCouponId ? `Edit Store Voucher (${cCode})` : 'Create Collectible Store Voucher / Delivery Discount'}
              </h2>
              <p className="text-[11px] text-slate-500">
                Configure Percentage Discounts, Delivery Fee Discounts, Min Spend, Max Discount, Dates &amp; T&amp;C.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {[
                {
                  label: '20% Surprise Voucher',
                  code: 'SURPRISE20',
                  title: 'December Surprise Voucher 20% off',
                  campaignType: 'coupon' as const,
                  type: 'percentage' as const,
                  value: 20,
                  minOrder: 500,
                  maxDiscount: 140,
                  startsAt: '2026-12-18',
                  expiresAt: '2026-12-31',
                  desc: '20% off on orders above ৳500 (Max discount ৳140)',
                  terms: 'Valid on all organic harvest products with a minimum basket of ৳500. Max discount ৳140.',
                },
                {
                  label: '৳50 Delivery Discount',
                  code: 'SHIP50',
                  title: 'December Shipping Deal',
                  campaignType: 'free_delivery' as const,
                  type: 'fixed' as const,
                  value: 50,
                  minOrder: 499,
                  maxDiscount: 50,
                  startsAt: '2026-12-04',
                  expiresAt: '2026-12-31',
                  desc: '৳50 off delivery fee on orders ৳499+',
                  terms: 'Applies up to ৳50 off delivery across 64 districts when basket subtotal is ৳499+.',
                },
                {
                  label: '৳110 Fast Shipping',
                  code: 'FASTSHIP110',
                  title: 'Fast Buy 3 Shipping Voucher',
                  campaignType: 'free_delivery' as const,
                  type: 'fixed' as const,
                  value: 110,
                  minOrder: 0,
                  maxDiscount: 110,
                  startsAt: '2026-12-01',
                  expiresAt: '2026-12-31',
                  desc: '৳110 off shipping with Min. Spend ৳0',
                  terms: 'Instant ৳110 delivery discount voucher with Min. Spend ৳0.',
                },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setEditingCouponId(null);
                    setCCode(preset.code);
                    setCTitle(preset.title);
                    setCCampaignType(preset.campaignType);
                    setCType(preset.type);
                    setCValue(preset.value);
                    setCMin(preset.minOrder);
                    setCMaxDiscount(preset.maxDiscount);
                    setCStartsAt(preset.startsAt);
                    setCExpiresAt(preset.expiresAt);
                    setCCollectible(true);
                    setCDesc(preset.desc);
                    setCTerms(preset.terms);
                  }}
                  className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!cCode.trim()) return;
                if (cAudienceType === 'ranks' && cTargetRanks.length === 0) {
                  setStatusNotice('অনুগ্রহ করে কমপক্ষে ১টি User Rank সিলেক্ট করুন অথবা Visibility পরিবর্তন করুন।');
                  return;
                }
                setCouponSaving(true);
                try {
                  const id = editingCouponId || makeSafeId('coup');
                  const existing = editingCouponId
                    ? coupons.find((x) => x.id === editingCouponId)
                    : undefined;
                  await saveCouponAdmin(
                    {
                      id,
                      code: cCode.trim().toUpperCase(),
                      title: cTitle.trim() || cDesc.trim() || cCode.trim().toUpperCase(),
                      campaignType: cCampaignType,
                      type: cType,
                      value: Math.max(0, Number(cValue) || 0),
                      minOrder: Math.max(0, Number(cMin) || 0),
                      maxDiscount: cMaxDiscount > 0 ? Number(cMaxDiscount) : undefined,
                      usageLimit: existing?.usageLimit || 1000,
                      usedCount: existing?.usedCount || 0,
                      startsAt: cStartsAt || undefined,
                      expiresAt: cExpiresAt || undefined,
                      active: existing ? existing.active : true,
                      collectible: cCollectible,
                      audienceType: cAudienceType,
                      targetRanks: cAudienceType === 'ranks' ? cTargetRanks : undefined,
                      description: cDesc.trim() || cTitle.trim(),
                      terms: cTerms.trim() || undefined,
                    },
                    !editingCouponId
                  );
                  setStatusNotice(
                    `${editingCouponId ? 'Updated' : 'Saved'} voucher "${cCode.trim().toUpperCase()}" (${getVoucherAudienceSummary({ audienceType: cAudienceType, targetRanks: cTargetRanks })}).`
                  );
                  setEditingCouponId(null);
                  setCCode('');
                  setCTitle('');
                  setCDesc('');
                  setCTerms('');
                  setCAudienceType('hidden');
                  setCTargetRanks([]);
                } finally {
                  setCouponSaving(false);
                }
              }}
              className="xl:col-span-8 grid grid-cols-1 sm:grid-cols-6 gap-3"
            >
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Voucher Code *</label>
                <input
                  required
                  value={cCode}
                  onChange={(e) => setCCode(e.target.value)}
                  placeholder="SURPRISE20"
                  className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs font-mono uppercase"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Display Title *</label>
                <input
                  required
                  value={cTitle}
                  onChange={(e) => setCTitle(e.target.value)}
                  placeholder="December Surprise Voucher 20% off"
                  className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Voucher Category</label>
                <select
                  value={cCampaignType}
                  onChange={(e) => setCCampaignType(e.target.value as NonNullable<Coupon['campaignType']>)}
                  className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs bg-white"
                >
                  <option value="coupon">Order Voucher (Bag Icon)</option>
                  <option value="free_delivery">Delivery Discount (Truck Icon)</option>
                  <option value="flash_sale">Flash Sale</option>
                  <option value="bogo">Buy 1 Get 1</option>
                  <option value="bundle">Bundle Offer</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Discount Type</label>
                <select
                  value={cType}
                  onChange={(e) => setCType(e.target.value as 'percentage' | 'fixed')}
                  className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs bg-white"
                >
                  <option value="percentage">Percentage (% off)</option>
                  <option value="fixed">Fixed (৳ off)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Discount Value</label>
                <input
                  type="number"
                  min={0}
                  value={cValue}
                  onChange={(e) => setCValue(Number(e.target.value))}
                  placeholder="20"
                  className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Min. Spend (৳)</label>
                <input
                  type="number"
                  min={0}
                  value={cMin}
                  onChange={(e) => setCMin(Number(e.target.value))}
                  placeholder="500"
                  className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Max. Discount (৳)</label>
                <input
                  type="number"
                  min={0}
                  value={cMaxDiscount}
                  onChange={(e) => setCMaxDiscount(Number(e.target.value))}
                  placeholder="140 (0 = no cap)"
                  className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Start Date</label>
                <input
                  type="date"
                  value={cStartsAt}
                  onChange={(e) => setCStartsAt(e.target.value)}
                  className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-2.5 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">End Date</label>
                <input
                  type="date"
                  value={cExpiresAt}
                  onChange={(e) => setCExpiresAt(e.target.value)}
                  className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-2.5 py-2 text-xs font-mono"
                />
              </div>

              <input
                value={cDesc}
                onChange={(e) => setCDesc(e.target.value)}
                placeholder="Short campaign summary..."
                className="sm:col-span-6 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                value={cTerms}
                onChange={(e) => setCTerms(e.target.value)}
                placeholder="T&C modal details (shown when customer clicks T&C)..."
                className="sm:col-span-6 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs"
              />

              <div className="sm:col-span-6 rounded-xl border border-[#D8DBD3] bg-[#F7F8F5] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      Storefront Visibility &amp; User Rank Targeting (কাদের দেখাবে)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      ডিফল্টভাবে ভাউচার হাইড থাকবে — শুধু সিলেক্ট করা ইউজার রাঙ্ক বা নতুন ইউজারদের সামনে শো করবে।
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-700">
                    {getVoucherAudienceSummary({ audienceType: cAudienceType, targetRanks: cTargetRanks })}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  {[
                    { id: 'hidden' as const, label: 'Hidden (হাইড - সবার আড়ালে)' },
                    { id: 'new_users' as const, label: 'New Users (নতুন ইউজার · ০ অর্ডার)' },
                    { id: 'ranks' as const, label: 'Selected Ranks (নির্দিষ্ট রাঙ্ক)' },
                    { id: 'all' as const, label: 'All Shoppers (সব ইউজার)' },
                  ].map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setCAudienceType(mode.id)}
                      className={`px-2.5 py-2 rounded-lg border text-left font-semibold transition ${
                        cAudienceType === mode.id
                          ? 'bg-[var(--ku-primary)] text-white border-[var(--ku-primary)]'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>

                {cAudienceType === 'ranks' && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-700">
                        Select Loyalty Ranks ({cTargetRanks.length} selected):
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setCTargetRanks([...ALL_RANK_NAMES])}
                          className="text-[var(--ku-primary)] font-semibold hover:underline"
                        >
                          Select All
                        </button>
                        <button
                          type="button"
                          onClick={() => setCTargetRanks([])}
                          className="text-slate-500 hover:underline"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {ALL_RANK_NAMES.map((rankName) => {
                        const checked = cTargetRanks.includes(rankName);
                        return (
                          <button
                            key={rankName}
                            type="button"
                            onClick={() =>
                              setCTargetRanks((prev) =>
                                prev.includes(rankName)
                                  ? prev.filter((r) => r !== rankName)
                                  : [...prev, rankName]
                              )
                            }
                            className={`px-2.5 py-1 rounded-md border text-[11px] font-bold transition ${
                              checked
                                ? 'bg-[var(--ku-primary)] text-white border-[var(--ku-primary)]'
                                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {checked ? '✓ ' : ''}
                            {rankName}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="sm:col-span-6 flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cCollectible}
                    onChange={(e) => setCCollectible(e.target.checked)}
                  />
                  Show as Collectible Ticket Card (when eligible user views storefront)
                </label>

                <div className="flex items-center gap-2">
                  {editingCouponId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCouponId(null);
                        setCCode('');
                        setCTitle('');
                        setCDesc('');
                        setCTerms('');
                        setCAudienceType('hidden');
                        setCTargetRanks([]);
                      }}
                      className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
                    >
                      Cancel Edit
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={couponSaving}
                    className="rounded-lg text-white text-xs font-semibold px-4 py-2 hover:opacity-95 disabled:opacity-50"
                    style={{ background: 'var(--ku-gradient-primary)' }}
                  >
                    {couponSaving
                      ? 'Saving...'
                      : editingCouponId
                        ? 'Save Voucher Changes'
                        : 'Create Voucher'}
                  </button>
                </div>
              </div>
            </form>

            {/* Live Ticket Card Preview */}
            <div className="xl:col-span-4 flex flex-col items-start gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Live Storefront Ticket Preview
              </span>
              <VoucherTicketCard
                coupon={{
                  id: 'preview',
                  code: cCode.trim().toUpperCase() || 'SURPRISE20',
                  title: cTitle.trim() || 'December Surprise Voucher 20% off',
                  campaignType: cCampaignType,
                  type: cType,
                  value: Math.max(0, Number(cValue) || 0),
                  minOrder: Math.max(0, Number(cMin) || 0),
                  maxDiscount: cMaxDiscount > 0 ? Number(cMaxDiscount) : undefined,
                  startsAt: cStartsAt || undefined,
                  expiresAt: cExpiresAt || undefined,
                  active: true,
                  collectible: cCollectible,
                  audienceType: cAudienceType,
                  targetRanks: cAudienceType === 'ranks' ? cTargetRanks : undefined,
                  description: cDesc,
                  terms: cTerms,
                }}
                collected={false}
                notchBgClass="bg-slate-50"
                compact
                onCollect={() => undefined}
                onShowTerms={() => undefined}
              />
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#E4E6DF] rounded-xl divide-y divide-[#EBEDE7]">
          {coupons.map((c) => {
            const audienceMode = c.audienceType || 'hidden';
            return (
              <div key={c.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-stone-900">{c.code}</span>
                    <span className="px-2 py-0.5 rounded bg-[var(--ku-primary-soft)] border border-[var(--ku-primary-soft-border)] text-[10px] font-semibold uppercase text-[var(--ku-primary)]">
                      {c.campaignType === 'free_delivery'
                        ? 'Delivery Discount'
                        : (c.campaignType || 'coupon').replace('_', ' ')}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-bold ${
                        audienceMode === 'hidden'
                          ? 'bg-slate-100 border-slate-300 text-slate-600'
                          : audienceMode === 'new_users'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : audienceMode === 'ranks'
                              ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                              : 'bg-amber-50 border-amber-200 text-amber-800'
                      }`}
                    >
                      {getVoucherAudienceSummary(c)}
                    </span>
                    <span className="font-semibold text-slate-800">{c.title || c.description}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-mono">
                    {c.type === 'percentage' ? `${c.value}% off` : `৳${c.value} off`} · Min ৳{c.minOrder}
                    {c.maxDiscount ? ` · Max ৳${c.maxDiscount}` : ''}
                    {c.startsAt || c.expiresAt ? ` · ${c.startsAt || '...'} → ${c.expiresAt || '...'}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCouponId(c.id);
                      setCCode(c.code);
                      setCTitle(c.title || c.description || '');
                      setCCampaignType(c.campaignType || 'coupon');
                      setCType(c.type);
                      setCValue(c.value);
                      setCMin(c.minOrder);
                      setCMaxDiscount(c.maxDiscount || 0);
                      setCStartsAt(c.startsAt || '');
                      setCExpiresAt(c.expiresAt || '');
                      setCCollectible(c.collectible !== false);
                      setCAudienceType(c.audienceType || 'hidden');
                      setCTargetRanks(
                        (c.targetRanks || []).filter((r): r is RankName =>
                          ALL_RANK_NAMES.includes(r as RankName)
                        )
                      );
                      setCDesc(c.description || '');
                      setCTerms(c.terms || '');
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:underline"
                  >
                    <Pencil className="h-3 w-3" /> Edit
                  </button>
                  {audienceMode !== 'hidden' && (
                    <button
                      type="button"
                      onClick={() =>
                        void saveCouponAdmin({ ...c, audienceType: 'hidden' }, false)
                      }
                      className="font-semibold text-slate-600 hover:underline"
                    >
                      Hide Now
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      void saveCouponAdmin({ ...c, collectible: c.collectible === false }, false)
                    }
                    className="font-semibold text-slate-600 hover:underline"
                  >
                    {c.collectible !== false ? 'Ticket On' : 'Ticket Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void saveCouponAdmin({ ...c, active: !c.active }, false)}
                    className="font-semibold text-[var(--ku-primary)]"
                  >
                    {c.active ? 'Active' : 'Disabled'}
                  </button>
                  <button type="button" onClick={() => void deleteDocAdmin('coupons', c.id, c.code)} className="text-rose-600">
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* AI SMS, WhatsApp & Email Campaign Generator */}
        <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-[var(--ku-primary)]" />
            <h2 className="text-sm font-semibold text-stone-900">
              SMS, WhatsApp &amp; Email Campaign Copy Generator
            </h2>
          </div>
          <form onSubmit={handleGenerateCampaignCopy} className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            <input
              required
              value={mktTopic}
              onChange={(e) => setMktTopic(e.target.value)}
              placeholder="Campaign offer or seasonal harvest topic..."
              className="sm:col-span-3 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs"
            />
            <select
              value={mktChannel}
              onChange={(e) => setMktChannel(e.target.value as 'WhatsApp' | 'SMS' | 'Email')}
              className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs bg-white"
            >
              <option value="WhatsApp">WhatsApp</option>
              <option value="SMS">SMS</option>
              <option value="Email">Email</option>
            </select>
            <button
              type="submit"
              disabled={mktLoading}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg text-white text-xs font-semibold px-4 py-2 disabled:opacity-50 hover:opacity-95"
              style={{ background: 'var(--ku-gradient-primary)' }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {mktLoading ? 'Generating...' : 'Generate Copy'}
            </button>
          </form>
          {mktResult && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-1">
              <div className="p-3 rounded-lg bg-[#FAFBF8] border border-[#EBEDE7] space-y-1.5">
                <div className="flex items-center justify-between font-semibold text-[#181E19]">
                  <span>SMS Copy</span>
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard.writeText(mktResult.smsCopy || '')}
                    className="text-[var(--ku-primary)] inline-flex items-center gap-1"
                  >
                    <Copy className="h-3 w-3" /> Copy
                  </button>
                </div>
                <p className="text-stone-600">{mktResult.smsCopy}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#FAFBF8] border border-[#EBEDE7] space-y-1.5">
                <div className="flex items-center justify-between font-semibold text-[#181E19]">
                  <span>WhatsApp Message</span>
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard.writeText(mktResult.whatsappCopy || '')}
                    className="text-[var(--ku-primary)] inline-flex items-center gap-1"
                  >
                    <Copy className="h-3 w-3" /> Copy
                  </button>
                </div>
                <p className="text-stone-600 whitespace-pre-line">{mktResult.whatsappCopy}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#FAFBF8] border border-[#EBEDE7] space-y-1.5">
                <div className="flex items-center justify-between font-semibold text-[#181E19]">
                  <span>Email: {mktResult.subject}</span>
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard.writeText(`${mktResult.subject}\n\n${mktResult.emailBody}`)}
                    className="text-[var(--ku-primary)] inline-flex items-center gap-1"
                  >
                    <Copy className="h-3 w-3" /> Copy
                  </button>
                </div>
                <p className="text-stone-600">{mktResult.emailBody}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (section === 'banners') {
    const hs = {
      showHero: true,
      showCategories: true,
      showFlashSale: true,
      showVouchers: true,
      showSuppliers: true,
      showBestSellers: true,
      showPromoBanner: true,
      showFeatured: true,
      showCombos: true,
      showHoneyCollection: true,
      showJaggeryCollection: true,
      showDatesAndGhee: true,
      showWhyChooseUs: true,
      showTraceability: true,
      showReviews: true,
      showBlog: true,
      showNewsletter: true,
      ...(draftSettings.homepageSections || {}),
    };

    const bannerPresets = [
      { label: 'Obsidian Honey Studio', url: IMG_HUNTER_HONEY },
      { label: 'Basalt Gur Studio', url: IMG_HUNTER_GUR },
      { label: 'Sunnah Pantry Studio', url: IMG_HUNTER_PANTRY },
      { label: 'Organic Market Hero', url: IMG_HERO_MARKET },
      { label: 'Dark Pantry Studio', url: IMG_BANNER_PANTRY },
      { label: 'Chuadanga Gur Craft', url: IMG_CHUADANGA_CRAFT },
      { label: 'Clean Studio White', url: IMG_BANNER_STUDIO },
    ];

    const toggleKeys = (Object.keys(hs) as Array<keyof typeof hs>).filter((k) =>
      k.startsWith('show')
    );

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-slate-900 tracking-tight">
            Website Builder · Hero Slider &amp; Storefront Sections
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Customize the HunterGadgets-style widescreen hero banner slides, announcement bar, and active Daraz/Alibaba storefront modules.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Homepage Section Controls</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3 text-xs">
            {toggleKeys.map((key) => (
              <label key={key} className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(hs[key])}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      homepageSections: { ...hs, [key]: e.target.checked },
                    })
                  }
                />
                <span className="capitalize">{String(key).replace(/^show/, '').replace(/([A-Z])/g, ' $1').trim()}</span>
              </label>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <input
              value={draftSettings.announcementText || ''}
              onChange={(e) => setDraftSettings({ ...draftSettings, announcementText: e.target.value })}
              placeholder="Announcement bar text"
              className="sm:col-span-2 rounded-lg border border-slate-300 focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs"
            />
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={Boolean(draftSettings.announcementEnabled)}
                onChange={(e) => setDraftSettings({ ...draftSettings, announcementEnabled: e.target.checked })}
              />
              Show Announcement Bar
            </label>
          </div>
          <button
            type="button"
            onClick={async () => {
              await saveSettingsAdmin(draftSettings);
              setStatusNotice('Homepage layout settings saved.');
            }}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
          >
            Save Homepage Controls
          </button>
          {statusNotice && <p className="text-xs text-[var(--ku-primary)] font-medium">{statusNotice}</p>}
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const isNew = !editingBannerId;
            const id = editingBannerId || makeSafeId('bnr');
            const existing = banners.find((b) => b.id === editingBannerId);
            await saveBannerAdmin(
              {
                id,
                title: bTitle.trim(),
                subtitle: bSub.trim(),
                image: bImg.trim(),
                position: bPos,
                buttonText: bBtn.trim() || 'Shop Now',
                link: bLink.trim() || 'shop',
                active: existing ? existing.active : true,
                displayOrder: existing ? existing.displayOrder : banners.length + 1,
              },
              isNew
            );
            setEditingBannerId(null);
            setBTitle('');
            setBSub('');
            setBBtn('Shop Now');
            setBLink('shop');
            setStatusNotice(isNew ? 'New banner added to live storefront.' : 'Banner updated successfully.');
          }}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              {editingBannerId ? 'Edit Hero / Promo Banner' : 'Add Hero / Promo Banner Slide'}
            </h2>
            {editingBannerId && (
              <button
                type="button"
                onClick={() => {
                  setEditingBannerId(null);
                  setBTitle('');
                  setBSub('');
                }}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900"
              >
                Cancel Edit
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input required value={bTitle} onChange={(e) => setBTitle(e.target.value)} placeholder="Banner Headline" className="rounded-lg border border-slate-300 focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs" />
            <input value={bSub} onChange={(e) => setBSub(e.target.value)} placeholder="Subtitle" className="rounded-lg border border-slate-300 focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs" />
            <select value={bPos} onChange={(e) => setBPos(e.target.value as Banner['position'])} className="rounded-lg border border-slate-300 focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs bg-white">
              <option value="hero">Hero Banner (Slider)</option>
              <option value="promo">Promo Banner</option>
              <option value="category">Category Banner</option>
            </select>
            <button type="submit" className="rounded-lg text-white text-xs font-semibold px-4 py-2 hover:opacity-95" style={{ background: 'var(--ku-gradient-primary)' }}>
              {editingBannerId ? 'Save Banner Changes' : 'Add Banner'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input value={bImg} onChange={(e) => setBImg(e.target.value)} placeholder="Banner Image URL" className="sm:col-span-2 rounded-lg border border-slate-300 focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs" />
            <input value={bBtn} onChange={(e) => setBBtn(e.target.value)} placeholder="CTA Button Label (e.g. Shop Harvest)" className="rounded-lg border border-slate-300 focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs" />
            <select value={bLink} onChange={(e) => setBLink(e.target.value)} className="rounded-lg border border-slate-300 focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs bg-white">
              <option value="shop">Catalog (/shop)</option>
              <option value="traceability">Traceability QR</option>
              <option value="track">Track Order</option>
              <option value="wholesale">Wholesale &amp; Bulk</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-semibold text-slate-500">Quick Studio Photos:</span>
            {bannerPresets.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setBImg(preset.url)}
                className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                  bImg === preset.url
                    ? 'border-[var(--ku-primary)] bg-[var(--ku-primary-soft)] text-[var(--ku-primary)]'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {banners.map((b) => (
            <div key={b.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-12 w-20 rounded-lg border border-slate-200 bg-slate-100 overflow-hidden shrink-0">
                  {b.image && <img src={b.image} alt={b.title} className="h-full w-full object-cover" />}
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">{b.title}</p>
                  <p className="text-[11px] text-slate-500 uppercase">
                    {b.position} · CTA: {b.buttonText || 'Shop Now'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setEditingBannerId(b.id);
                    setBTitle(b.title);
                    setBSub(b.subtitle || '');
                    setBImg(b.image);
                    setBPos(b.position);
                    setBBtn(b.buttonText || 'Shop Now');
                    setBLink(b.link || 'shop');
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-slate-900"
                >
                  <Pencil className="h-3 w-3" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void saveBannerAdmin({ ...b, active: !b.active }, false)}
                  className={`px-2 py-0.5 rounded font-semibold ${b.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}
                >
                  {b.active ? 'Active' : 'Hidden'}
                </button>
                <button type="button" onClick={() => void deleteDocAdmin('banners', b.id, b.title)} className="text-rose-600 font-semibold">
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'cms') {
    const pages = draftSettings.staticPages || {
      aboutUs: '',
      faq: '',
      privacyPolicy: '',
      returnPolicy: '',
      shippingPolicy: '',
    };

    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19] tracking-tight">Blog, CMS Pages & Reviews</h1>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const id = makeSafeId('blog');
            await saveBlogAdmin(
              {
                id,
                title: blTitle.trim(),
                slug: blTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                category: blCat,
                excerpt: blContent.slice(0, 140),
                content: blContent,
                image: '/src/assets/images/hero_organic_harvest_1795617024974.jpg',
                author: 'Khidmatul Editorial',
                published: true,
              },
              true
            );
            setBlTitle('');
            setBlContent('');
          }}
          className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-3"
        >
          <h2 className="text-sm font-semibold text-stone-900">Publish New Blog Article</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input required value={blTitle} onChange={(e) => setBlTitle(e.target.value)} placeholder="Article Title" className="sm:col-span-2 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs" />
            <input value={blCat} onChange={(e) => setBlCat(e.target.value)} placeholder="Category" className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs" />
          </div>
          <textarea required rows={3} value={blContent} onChange={(e) => setBlContent(e.target.value)} placeholder="Write article content..." className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs" />
          <button type="submit" className="px-4 py-2 rounded-lg text-white text-xs font-semibold hover:opacity-95" style={{ background: 'var(--ku-gradient-primary)' }}>
            Publish Article
          </button>
        </form>

        <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-stone-900">
            Customer Reviews &amp; Media Moderation ({reviews.length})
          </h2>
          {reviews.map((r) => {
            const linkedMedia = reviewMedia.filter((m) => m.review_id === r.id);
            const displayThumbs =
              linkedMedia.length > 0
                ? linkedMedia
                : (r.mediaItems || []).map((m) => ({
                    id: m.id,
                    media_type: m.media_type,
                    file_url: m.file_url,
                    thumbnail_url: m.thumbnail_url,
                    approval_status: r.approved ? 'approved' : 'pending',
                  }));

            return (
              <div
                key={r.id}
                className="flex flex-wrap items-start justify-between gap-3 text-xs border-t border-[#EBEDE7] pt-3"
              >
                <div className="max-w-xl space-y-2">
                  <div>
                    <p className="font-semibold text-stone-900">
                      {r.userName} · {r.productName || r.productId} ({r.rating}★)
                      <span
                        className={`ml-2 px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          r.approved
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {r.approved ? 'Approved' : 'Pending / Hidden'}
                      </span>
                    </p>
                    <p className="text-stone-600 mt-0.5">{r.comment}</p>
                  </div>

                  {displayThumbs.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {displayThumbs.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setPreviewReviewAttachment(m)}
                          className="relative h-14 w-14 rounded-lg overflow-hidden border border-[#E4E6DF] bg-stone-100 hover:border-[var(--ku-primary)]"
                          title="Preview customer attachment"
                        >
                          <img
                            src={m.thumbnail_url || m.file_url}
                            alt="Customer review upload"
                            className="h-full w-full object-cover"
                          />
                          {m.media_type === 'video' && (
                            <span className="absolute bottom-0.5 right-0.5 bg-black/75 text-white rounded p-0.5">
                              <Film className="h-2.5 w-2.5" />
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void moderateReviewAndMediaAdmin(r, { approved: true }, linkedMedia)}
                    className={`px-2.5 py-1 rounded border text-[11px] font-semibold ${
                      r.approved
                        ? 'bg-emerald-700 border-emerald-700 text-white'
                        : 'border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                    }`}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => void moderateReviewAndMediaAdmin(r, { approved: false }, linkedMedia)}
                    className="px-2.5 py-1 rounded border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] text-[11px] font-semibold text-stone-700 hover:bg-stone-50"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => void moderateReviewAndMediaAdmin(r, { featured: !r.featured }, linkedMedia)}
                    className={`px-2.5 py-1 rounded border text-[11px] font-semibold ${
                      r.featured
                        ? 'bg-amber-100 border-amber-300 text-amber-900'
                        : 'border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] text-amber-700 hover:bg-amber-50'
                    }`}
                  >
                    {r.featured ? 'Featured' : 'Feature'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteReviewAndMediaAdmin(r.id, linkedMedia)}
                    className="p-1.5 rounded border border-rose-200 text-rose-600 hover:bg-rose-50"
                    title="Delete review & attached media"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {previewReviewAttachment && (
          <div
            className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
            onClick={() => setPreviewReviewAttachment(null)}
          >
            <div
              className="w-full max-w-2xl bg-stone-950 rounded-2xl overflow-hidden border border-stone-800 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-2.5 flex items-center justify-between border-b border-stone-800 text-white text-xs">
                <span className="font-semibold">Customer Review Attachment</span>
                <button
                  type="button"
                  onClick={() => setPreviewReviewAttachment(null)}
                  className="text-stone-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="bg-black flex items-center justify-center max-h-[75vh]">
                {previewReviewAttachment.media_type === 'video' ? (
                  <video
                    src={previewReviewAttachment.file_url}
                    poster={previewReviewAttachment.thumbnail_url}
                    controls
                    playsInline
                    className="max-h-[75vh] w-full object-contain"
                  />
                ) : (
                  <img
                    src={previewReviewAttachment.file_url}
                    alt="Customer upload preview"
                    className="max-h-[75vh] object-contain"
                  />
                )}
              </div>
            </div>
          </div>
        )}

        <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-stone-900">Static Store Policies & About Us</h2>
          <textarea
            rows={2}
            value={pages.aboutUs}
            onChange={(e) => setDraftSettings({ ...draftSettings, staticPages: { ...pages, aboutUs: e.target.value } })}
            placeholder="About Us"
            className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs"
          />
          <textarea
            rows={2}
            value={pages.shippingPolicy}
            onChange={(e) => setDraftSettings({ ...draftSettings, staticPages: { ...pages, shippingPolicy: e.target.value } })}
            placeholder="Shipping Policy"
            className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs"
          />
          <button
            type="button"
            onClick={() => void saveSettingsAdmin(draftSettings)}
            className="px-4 py-2 rounded-lg text-white text-xs font-semibold hover:opacity-95"
            style={{ background: 'var(--ku-gradient-primary)' }}
          >
            Save CMS Pages
          </button>
        </div>

        <div className="bg-white border border-[#E4E6DF] rounded-xl divide-y divide-[#EBEDE7]">
          {blogs.map((post) => (
            <div key={post.id} className="px-5 py-3 flex justify-between text-xs">
              <span className="font-semibold text-stone-900">{post.title}</span>
              <button type="button" onClick={() => void deleteDocAdmin('blogs', post.id, post.title)} className="text-rose-600">
                Delete
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'delivery') {
    const allMethods: PaymentMethod[] = ['cod', 'bkash', 'nagad', 'rocket', 'sslcommerz', 'card'];
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19] tracking-tight">
          Delivery Zones & Payment Gateways
        </h1>

        <div className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-5">
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Free Delivery Threshold (BDT ৳)
            </label>
            <input
              type="number"
              value={draftSettings.freeDeliveryThreshold}
              onChange={(e) =>
                setDraftSettings({ ...draftSettings, freeDeliveryThreshold: Number(e.target.value) })
              }
              className="w-48 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-sm font-mono"
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-stone-700">Dynamic Delivery Zones</p>
            {draftSettings.deliveryZones.map((zone, idx) => (
              <div key={zone.id} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                <input
                  value={zone.name}
                  onChange={(e) => {
                    const next = [...draftSettings.deliveryZones];
                    next[idx] = { ...zone, name: e.target.value };
                    setDraftSettings({ ...draftSettings, deliveryZones: next });
                  }}
                  className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  value={zone.charge}
                  onChange={(e) => {
                    const next = [...draftSettings.deliveryZones];
                    next[idx] = { ...zone, charge: Number(e.target.value) };
                    setDraftSettings({ ...draftSettings, deliveryZones: next });
                  }}
                  className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs font-mono"
                />
                <input
                  value={zone.estimatedDays}
                  onChange={(e) => {
                    const next = [...draftSettings.deliveryZones];
                    next[idx] = { ...zone, estimatedDays: e.target.value };
                    setDraftSettings({ ...draftSettings, deliveryZones: next });
                  }}
                  className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs"
                />
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={zone.active}
                    onChange={(e) => {
                      const next = [...draftSettings.deliveryZones];
                      next[idx] = { ...zone, active: e.target.checked };
                      setDraftSettings({ ...draftSettings, deliveryZones: next });
                    }}
                  />
                  Enabled
                </label>
              </div>
            ))}
          </div>

          <div className="space-y-2 border-t border-[#EBEDE7] pt-4">
            <p className="text-xs font-semibold text-stone-700">Enabled Checkout Payment Methods</p>
            <div className="flex flex-wrap gap-3">
              {allMethods.map((m) => (
                <label key={m} className="flex items-center gap-2 text-xs uppercase border border-[#E4E6DF] px-3 py-2 rounded-lg">
                  <input
                    type="checkbox"
                    checked={draftSettings.enabledPayments.includes(m)}
                    onChange={(e) => {
                      const next = e.target.checked
                        ? [...draftSettings.enabledPayments, m]
                        : draftSettings.enabledPayments.filter((x) => x !== m);
                      setDraftSettings({ ...draftSettings, enabledPayments: next });
                    }}
                  />
                  {m}
                </label>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={async () => {
              await saveSettingsAdmin(draftSettings);
              setStatusNotice('Delivery & payment settings updated.');
            }}
            className="px-5 py-2.5 rounded-lg text-white text-xs font-semibold hover:opacity-95"
            style={{ background: 'var(--ku-gradient-primary)' }}
          >
            Save Delivery & Payment Rules
          </button>
          {statusNotice && <p className="text-xs text-[var(--ku-primary)] font-medium">{statusNotice}</p>}
        </div>
      </div>
    );
  }

  // SECTION: SETTINGS, TEMPLATE CUSTOMIZATION, ROLES, LOGS & BACKUP
  const themeDraft = {
    ...DEFAULT_THEME_SETTINGS,
    ...(draftSettings.theme || {}),
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19] tracking-tight">
        Template Design, Website Settings & Role Permissions
      </h1>

      {/* Template & Theme Customization */}
      <div className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EBEDE7] pb-3">
          <div>
            <h2 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
              <Palette className="h-4 w-4 text-[var(--ku-primary)]" />
              Template &amp; Theme Customization
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Customize store logo, favicon, brand palette, typography, header/footer layout, and card density live.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setDraftSettings({
                ...draftSettings,
                theme: { ...DEFAULT_THEME_SETTINGS },
              })
            }
            className="text-xs font-semibold text-[var(--ku-primary)] hover:underline"
          >
            Reset OfferTopUp Defaults
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-stone-700 mb-1">Custom Logo Image URL (optional)</label>
            <input
              value={themeDraft.logoUrl || ''}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  theme: { ...themeDraft, logoUrl: e.target.value },
                })
              }
              placeholder="https://... or /icon.svg (leave blank for leaf emblem)"
              className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block font-semibold text-stone-700 mb-1">Favicon URL</label>
            <input
              value={themeDraft.faviconUrl || ''}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  theme: { ...themeDraft, faviconUrl: e.target.value },
                })
              }
              placeholder="/icon.svg"
              className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-3 rounded-lg border border-[#E4E6DF] flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-stone-800">Primary Color</p>
              <p className="font-mono text-stone-500">{themeDraft.primaryColor}</p>
            </div>
            <input
              type="color"
              aria-label="Primary Brand Color"
              value={themeDraft.primaryColor}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  theme: { ...themeDraft, primaryColor: e.target.value },
                })
              }
              className="h-9 w-12 rounded cursor-pointer border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)]"
            />
          </div>

          <div className="p-3 rounded-lg border border-[#E4E6DF] flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-stone-800">Secondary Navy Ink</p>
              <p className="font-mono text-stone-500">{themeDraft.secondaryColor}</p>
            </div>
            <input
              type="color"
              aria-label="Secondary Brand Color"
              value={themeDraft.secondaryColor}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  theme: { ...themeDraft, secondaryColor: e.target.value },
                })
              }
              className="h-9 w-12 rounded cursor-pointer border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)]"
            />
          </div>

          <div className="p-3 rounded-lg border border-[#E4E6DF] flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-stone-800">Accent Highlight</p>
              <p className="font-mono text-stone-500">{themeDraft.accentColor}</p>
            </div>
            <input
              type="color"
              aria-label="Accent Color"
              value={themeDraft.accentColor}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  theme: { ...themeDraft, accentColor: e.target.value },
                })
              }
              className="h-9 w-12 rounded cursor-pointer border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-stone-700 mb-1">Theme Style</label>
            <select
              value={themeDraft.themeStyle}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  theme: { ...themeDraft, themeStyle: e.target.value as typeof themeDraft.themeStyle },
                })
              }
              className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-2.5 py-2 bg-white"
            >
              <option value="organic-minimal">Organic Minimal</option>
              <option value="heritage-editorial">Heritage Editorial</option>
              <option value="modern-market">Modern Market</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-stone-700 mb-1">Header Layout</label>
            <select
              value={themeDraft.headerLayout}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  theme: { ...themeDraft, headerLayout: e.target.value as typeof themeDraft.headerLayout },
                })
              }
              className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-2.5 py-2 bg-white"
            >
              <option value="classic">Classic Bar</option>
              <option value="centered">Centered Brand</option>
              <option value="compact">Compact</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-stone-700 mb-1">Footer Layout</label>
            <select
              value={themeDraft.footerLayout}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  theme: { ...themeDraft, footerLayout: e.target.value as typeof themeDraft.footerLayout },
                })
              }
              className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-2.5 py-2 bg-white"
            >
              <option value="4-column">4-Column Complete</option>
              <option value="minimal">Minimal Clean</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-stone-700 mb-1">Typography</label>
            <select
              value={themeDraft.typography}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  theme: { ...themeDraft, typography: e.target.value as typeof themeDraft.typography },
                })
              }
              className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-2.5 py-2 bg-white"
            >
              <option value="poppins-inter">Poppins + Inter</option>
              <option value="dm-sans-inter">DM Sans + Inter</option>
              <option value="editorial">Fraunces Editorial</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-stone-700 mb-1">Button Style</label>
            <select
              value={themeDraft.buttonStyle}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  theme: { ...themeDraft, buttonStyle: e.target.value as typeof themeDraft.buttonStyle },
                })
              }
              className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-2.5 py-2 bg-white"
            >
              <option value="rounded">Soft Rounded</option>
              <option value="pill">Pill Capsule</option>
              <option value="sharp">Crisp Square</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-stone-700 mb-1">Card Grid</label>
            <select
              value={themeDraft.productCardDensity}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  theme: { ...themeDraft, productCardDensity: e.target.value as typeof themeDraft.productCardDensity },
                })
              }
              className="w-full rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-2.5 py-2 bg-white"
            >
              <option value="comfortable">Comfortable (3 Col)</option>
              <option value="compact">Marketplace (4 Col)</option>
            </select>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700">
          <input
            type="checkbox"
            checked={themeDraft.darkMode}
            onChange={(e) =>
              setDraftSettings({
                ...draftSettings,
                theme: { ...themeDraft, darkMode: e.target.checked },
              })
            }
          />
          Enable Dark Mode by default for storefront visitors
        </label>
      </div>

      <div className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
        <h2 className="text-sm font-semibold text-stone-900">General Store Settings & Feature Toggles</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            value={draftSettings.storeName}
            onChange={(e) => setDraftSettings({ ...draftSettings, storeName: e.target.value })}
            placeholder="Store Name"
            className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs"
          />
          <input
            value={draftSettings.contactPhone || ''}
            onChange={(e) => setDraftSettings({ ...draftSettings, contactPhone: e.target.value })}
            placeholder="Contact Phone"
            className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs font-mono"
          />
          <input
            value={draftSettings.whatsappNumber || ''}
            onChange={(e) => setDraftSettings({ ...draftSettings, whatsappNumber: e.target.value })}
            placeholder="WhatsApp Number"
            className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs font-mono"
          />
          <input
            value={draftSettings.email || ''}
            onChange={(e) => setDraftSettings({ ...draftSettings, email: e.target.value })}
            placeholder="Support Email"
            className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs"
          />
          <input
            value={draftSettings.address || ''}
            onChange={(e) => setDraftSettings({ ...draftSettings, address: e.target.value })}
            placeholder="Business Address"
            className="sm:col-span-2 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs"
          />
        </div>
        <div className="flex flex-wrap gap-5 text-xs pt-1">
          <label className="flex items-center gap-2 font-medium">
            <input
              type="checkbox"
              checked={draftSettings.aiEnabled}
              onChange={(e) => setDraftSettings({ ...draftSettings, aiEnabled: e.target.checked })}
            />
            Enable AI Smart Search, Recommendations & Support Chat
          </label>
          <label className="flex items-center gap-2 font-medium text-amber-800">
            <input
              type="checkbox"
              checked={draftSettings.maintenanceMode}
              onChange={(e) => setDraftSettings({ ...draftSettings, maintenanceMode: e.target.checked })}
            />
            Storefront Maintenance Mode
          </label>
        </div>
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={async () => {
              await saveSettingsAdmin({ ...draftSettings, theme: themeDraft });
              setStatusNotice('Template design & store settings saved.');
            }}
            className="px-4 py-2 rounded-lg text-white text-xs font-semibold hover:opacity-95"
            style={{ background: 'var(--ku-gradient-primary)' }}
          >
            Save Template &amp; Settings
          </button>
          <button
            type="button"
            onClick={async () => {
              await seedStorefrontData(true);
              setStatusNotice('Storefront default organic catalog seeded to Firestore.');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] text-xs font-semibold"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Seed / Restore Default Catalog
          </button>
          <button
            type="button"
            onClick={async () => {
              const json = await exportDatabaseBackupJson();
              const blob = new Blob([json], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `khidmatul-backup-${new Date().toISOString().slice(0, 10)}.json`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] text-xs font-semibold"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON Backup
          </button>
        </div>
        {statusNotice && <p className="text-xs text-[var(--ku-primary)] font-medium">{statusNotice}</p>}
      </div>

      {/* Roles & Permissions */}
      <div className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
        <h2 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
          <Shield className="h-4 w-4 text-[var(--ku-primary)]" />
          10-Role Access Control Matrix & Staff Assignment
        </h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const def = ROLE_DEFINITIONS.find((r) => r.role === admRole);
            await saveAdminRoleUser(
              {
                uid: admUid.trim(),
                email: admEmail.trim(),
                name: admName.trim(),
                role: admRole,
                permissions: def?.permissions || ['View'],
                active: true,
              },
              true
            );
            setAdmUid('');
            setAdmEmail('');
            setAdmName('');
          }}
          className="grid grid-cols-1 sm:grid-cols-5 gap-2"
        >
          <input required value={admUid} onChange={(e) => setAdmUid(e.target.value)} placeholder="Firebase User UID" className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs font-mono" />
          <input required value={admEmail} onChange={(e) => setAdmEmail(e.target.value)} placeholder="Staff Email" className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs" />
          <input required value={admName} onChange={(e) => setAdmName(e.target.value)} placeholder="Staff Name" className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs" />
          <select value={admRole} onChange={(e) => setAdmRole(e.target.value as AdminUser['role'])} className="rounded-lg border border-[#D8DBD3] focus:outline-none focus:border-[var(--ku-primary)] px-3 py-2 text-xs bg-white">
            {ROLE_DEFINITIONS.map((r) => (
              <option key={r.role} value={r.role}>{r.role}</option>
            ))}
          </select>
          <button type="submit" className="rounded-lg text-white text-xs font-semibold px-3 py-2 hover:opacity-95" style={{ background: 'var(--ku-gradient-primary)' }}>
            Assign Staff Role
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F7F8F5] text-[#6B756D] text-left border-b border-[#E4E6DF]">
              <tr>
                <th className="px-3 py-2">Role</th>
                <th className="px-3 py-2">Permissions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBEDE7]">
              {ROLE_DEFINITIONS.map((r) => (
                <tr key={r.role}>
                  <td className="px-3 py-2 font-semibold text-stone-900">{r.role}</td>
                  <td className="px-3 py-2 text-stone-600">{r.permissions.join(' · ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {admins.length > 0 && (
          <div className="pt-2 space-y-1 text-xs">
            <p className="font-semibold text-stone-700">Assigned Staff Accounts</p>
            {admins.map((a) => (
              <div key={a.uid} className="flex justify-between py-1 border-t border-[#EBEDE7]">
                <span>{a.name} ({a.email}) — <strong>{a.role}</strong></span>
                <button type="button" onClick={() => void deleteDocAdmin('admins', a.uid, a.email)} className="text-rose-600">
                  Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* API Integrations & Credential Readiness Matrix */}
      <div className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
              <Server className="h-4 w-4 text-[var(--ku-primary)]" />
              Payment Gateways, Couriers &amp; Cloud Storage Readiness
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Live server configuration status. Cash on Delivery &amp; Manual Courier dispatch work out-of-the-box; third-party gateways require merchant credentials in server environment variables.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {[
            { label: 'Cash on Delivery (COD)', active: true, note: 'Active & Ready' },
            { label: 'Manual Courier Dispatch', active: true, note: 'Active & Ready' },
            { label: 'Gemini AI Search & Copy', active: Boolean(integrationStatus?.aiConfigured), note: integrationStatus?.aiConfigured ? 'Connected' : 'Requires GEMINI_API_KEY' },
            { label: 'bKash Merchant API', active: Boolean(integrationStatus?.bkashConfigured), note: integrationStatus?.bkashConfigured ? 'Connected' : 'Requires BKASH_* merchant env' },
            { label: 'Nagad Merchant API', active: Boolean(integrationStatus?.nagadConfigured), note: integrationStatus?.nagadConfigured ? 'Connected' : 'Requires NAGAD_* merchant env' },
            { label: 'Rocket Payment API', active: Boolean(integrationStatus?.rocketConfigured), note: integrationStatus?.rocketConfigured ? 'Connected' : 'Requires ROCKET_* merchant env' },
            { label: 'SSLCommerz Gateway', active: Boolean(integrationStatus?.sslcommerzConfigured), note: integrationStatus?.sslcommerzConfigured ? 'Connected' : 'Requires SSLCOMMERZ_* store env' },
            { label: 'Steadfast / Pathao / RedX / Paperfly', active: Boolean(integrationStatus?.steadfastConfigured || integrationStatus?.pathaoConfigured || integrationStatus?.redxConfigured || integrationStatus?.paperflyConfigured), note: 'Configure partner courier API keys in .env' },
            { label: 'Cloudflare R2 CDN Uploads', active: Boolean(integrationStatus?.r2Configured), note: integrationStatus?.r2Configured ? 'Connected' : 'Fallback local/URL media active' },
          ].map((item) => (
            <div key={item.label} className="p-3 rounded-lg border border-[#E4E6DF] bg-[#FAFBF8] flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-[#181E19]">{item.label}</p>
                <p className="text-[11px] text-[#6B756D] mt-0.5">{item.note}</p>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap ${
                  item.active
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-[#FBF5E6] text-[#8A5A10] border border-[#ECDCB4]'
                }`}
              >
                {item.active ? 'Ready' : 'Credentials Needed'}
              </span>
            </div>
          ))}
        </div>
        <div className="pt-2 border-t border-[#EBEDE7] text-[11px] font-mono text-[#5A655C]">
          REST Endpoints: /api/payment/initiate · /api/courier/create-shipment · /api/ai/forecast · /api/ai/generate-product-copy · /api/ai/marketing-copy · /api/media/upload
        </div>
      </div>

      {/* Activity Logs */}
      <div className="bg-white border border-[#E4E6DF] rounded-xl p-6 space-y-3">
        <h2 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-[var(--ku-primary)]" />
          Administrative Activity Logs
        </h2>
        <div className="max-h-56 overflow-y-auto divide-y divide-[#EBEDE7] text-xs">
          {activityLogs.slice(0, 25).map((log) => (
            <div key={log.id} className="py-2 flex justify-between gap-4">
              <span>
                <strong>{log.action}</strong> · {log.target} {log.details ? `— ${log.details}` : ''}
              </span>
              <span className="text-stone-500 whitespace-nowrap">{log.actorEmail}</span>
            </div>
          ))}
          {activityLogs.length === 0 && (
            <p className="text-stone-500 py-4">Admin actions will appear here with timestamps.</p>
          )}
        </div>
      </div>
    </div>
  );
};

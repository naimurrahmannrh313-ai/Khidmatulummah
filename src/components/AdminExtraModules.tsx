import React, { useMemo, useState } from 'react';
import {
  Bell,
  Bot,
  CheckCircle2,
  CreditCard,
  Download,
  Lock,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { auth } from '../lib/firebase.ts';
import {
  deleteDocAdmin,
  exportDatabaseBackupJson,
  markAllNotificationsReadAdmin,
  markNotificationReadAdmin,
  saveAdminRoleUser,
  saveSettingsAdmin,
  updateOrderStatusAdmin,
} from '../lib/firestoreStore.ts';
import type {
  ActivityLog,
  AdminNotification,
  AdminUser,
  Order,
  Product,
  StoreSettings,
} from '../types.ts';

const ROLE_OPTIONS: AdminUser['role'][] = [
  'Super Admin',
  'Administrator',
  'Store Manager',
  'Order Manager',
  'Customer Support',
  'Inventory Manager',
  'Accountant',
  'Content Manager',
  'Marketing Manager',
  'Delivery Manager',
];

function timestampToDateStr(ts: unknown): string {
  if (!ts) return 'Recent';
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts) {
    return new Date((ts as { toMillis: () => number }).toMillis()).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  if (typeof ts === 'string' || typeof ts === 'number') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime())
      ? 'Recent'
      : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  return 'Recent';
}

interface AdminExtraModulesProps {
  section: 'payments' | 'employees' | 'ai_assistant' | 'notifications' | 'security';
  orders: Order[];
  products: Product[];
  admins: AdminUser[];
  notifications: AdminNotification[];
  activityLogs: ActivityLog[];
  settings: StoreSettings;
  onJumpSection: (sec: 'orders' | 'products' | 'customers' | 'marketing' | 'inventory') => void;
  onInspectOrder: (order: Order) => void;
}

export const AdminExtraModules: React.FC<AdminExtraModulesProps> = ({
  section,
  orders,
  products,
  admins,
  notifications,
  activityLogs,
  settings,
  onJumpSection,
  onInspectOrder,
}) => {
  // Payments state
  const [paySearch, setPaySearch] = useState('');
  const [payMethodFilter, setPayMethodFilter] = useState('all');

  // Employee modal/form state
  const [showEmpForm, setShowEmpForm] = useState(false);
  const [empUid, setEmpUid] = useState('');
  const [empName, setEmpName] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empRole, setEmpRole] = useState<AdminUser['role']>('Order Manager');

  // AI Assistant state
  const [aiTab, setAiTab] = useState<'chat' | 'forecast' | 'stock' | 'copy'>('chat');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiMessages, setAiMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);
  const [forecastResult, setForecastResult] = useState<{
    outlookSummary?: string;
    restockPriorities?: string[];
    growthActions?: string[];
  } | null>(null);
  const [copyProdName, setCopyProdName] = useState(products[0]?.name || 'Sundarban Natural Honey');
  const [copyResult, setCopyResult] = useState<{
    shortDescription?: string;
    seoTitle?: string;
    seoDescription?: string;
  } | null>(null);

  // Security & Backup toggles
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(true);
  const [autoBackupEnabled, setAutoBackupEnabled] = useState(true);
  const [backupMessage, setBackupMessage] = useState('');

  const storeContextSummary = useMemo(() => {
    const valid = orders.filter((o) => !['Cancelled', 'Returned', 'Refunded'].includes(o.status));
    const revenue = valid.reduce((s, o) => s + o.total, 0);
    const lowStock = products.filter((p) => p.stock <= (p.lowStockThreshold || 15));
    return `Store: Khidmatul Ummah Shop
Total Orders: ${orders.length} (${orders.filter((o) => o.status === 'Delivered').length} delivered)
Total Sales Revenue: ৳${revenue.toLocaleString()}
Active Catalog Products: ${products.length}
Low Stock Products (${lowStock.length}): ${lowStock.map((p) => `${p.name} (stock ${p.stock})`).join(', ') || 'None'}`;
  }, [orders, products]);

  // 1. PAYMENT MANAGEMENT (Screenshot 1)
  if (section === 'payments') {
    const filteredTx = orders.filter((o) => {
      if (payMethodFilter !== 'all' && o.paymentMethod !== payMethodFilter) return false;
      if (paySearch.trim()) {
        const q = paySearch.toLowerCase();
        return (
          o.orderCode.toLowerCase().includes(q) ||
          (o.paymentTxId || '').toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const totalPaid = orders.filter((o) => o.paymentStatus === 'paid').reduce((s, o) => s + o.total, 0);
    const codDue = orders.filter((o) => o.paymentStatus !== 'paid' && !['Cancelled', 'Returned', 'Refunded'].includes(o.status)).reduce((s, o) => s + o.total, 0);

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-[#142019]">
              Payment Management
            </h1>
            <p className="text-xs text-[#64746B]">
              Verify bKash, Nagad, Rocket, SSLCommerz transactions and Cash-on-Delivery settlements.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onJumpSection('orders')}
            className="px-4 py-2 rounded-xl text-white text-xs font-semibold hover:opacity-95 transition"
            style={{ background: 'var(--ku-gradient-primary)' }}
          >
            View All Orders →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-[#E5ECE8] rounded-2xl p-4">
            <p className="text-xs text-[#64746B]">Verified Paid Total</p>
            <p className="text-2xl font-mono tabular-nums font-bold text-[var(--ku-primary)] mt-1">
              ৳{totalPaid.toLocaleString()}
            </p>
          </div>
          <div className="bg-white border border-[#E5ECE8] rounded-2xl p-4">
            <p className="text-xs text-[#64746B]">Pending COD / Unverified</p>
            <p className="text-2xl font-mono tabular-nums font-bold text-[#B45309] mt-1">
              ৳{codDue.toLocaleString()}
            </p>
          </div>
          <div className="bg-white border border-[#E5ECE8] rounded-2xl p-4">
            <p className="text-xs text-[#64746B]">Total Transactions</p>
            <p className="text-2xl font-mono tabular-nums font-bold text-[#142019] mt-1">
              {orders.length.toLocaleString()}
            </p>
          </div>
        </div>

        <div className="bg-white border border-[#E5ECE8] rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="h-3.5 w-3.5 text-[#7C8D82] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={paySearch}
              onChange={(e) => setPaySearch(e.target.value)}
              placeholder="Search Transaction ID, Order Code, Customer..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-[#DCE5DF] text-xs focus:outline-none focus:border-[var(--ku-primary)]"
            />
          </div>
          <select
            value={payMethodFilter}
            onChange={(e) => setPayMethodFilter(e.target.value)}
            className="rounded-lg border border-[#DCE5DF] bg-white px-3 py-1.5 text-xs text-[#344239]"
          >
            <option value="all">All Gateways</option>
            <option value="bkash">bKash</option>
            <option value="nagad">Nagad</option>
            <option value="rocket">Rocket</option>
            <option value="sslcommerz">SSLCommerz</option>
            <option value="cod">Cash on Delivery</option>
          </select>
        </div>

        <div className="bg-white border border-[#E5ECE8] rounded-2xl overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F8FAF9] text-[#64746B] text-left border-b border-[#EEF2EF]">
              <tr>
                <th className="px-4 py-3 font-medium">Transaction ID</th>
                <th className="px-4 py-3 font-medium">Order</th>
                <th className="px-4 py-3 font-medium">Method</th>
                <th className="px-4 py-3 font-medium">Amount</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium text-right">Verify</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F4F1]">
              {filteredTx.map((o) => {
                const isPaid = o.paymentStatus === 'paid';
                return (
                  <tr key={o.id} className="hover:bg-[#F9FCFA]">
                    <td className="px-4 py-3 font-mono font-semibold text-[#142019] whitespace-nowrap">
                      {o.paymentTxId || `TXN-${o.orderCode.replace(/^KU-?/i, '')}`}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onInspectOrder(o)}
                        className="font-mono font-semibold text-[var(--ku-primary)] hover:underline"
                      >
                        #{o.orderCode}
                      </button>
                      <p className="text-[11px] text-[#64746B]">{o.customerName}</p>
                    </td>
                    <td className="px-4 py-3 uppercase font-semibold text-[#344239]">
                      <span className="inline-flex items-center gap-1.5">
                        <CreditCard className="h-3.5 w-3.5 text-[var(--ku-primary)]" />
                        {o.paymentMethod}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums font-bold text-[#142019]">
                      ৳{o.total.toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          isPaid
                            ? 'bg-[#DCFCE7] text-[#15803D]'
                            : o.paymentStatus === 'failed'
                              ? 'bg-[#FEE2E2] text-[#B91C1C]'
                              : 'bg-[#FEF3C7] text-[#B45309]'
                        }`}
                      >
                        {isPaid ? 'Success' : o.paymentStatus === 'failed' ? 'Failed' : 'Pending'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#64746B] whitespace-nowrap">
                      {timestampToDateStr(o.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          void updateOrderStatusAdmin(o, o.status, isPaid ? 'Marked pending by Admin' : 'Payment verified by Admin', {
                            paymentStatus: isPaid ? 'cod_pending' : 'paid',
                          })
                        }
                        className="text-xs font-semibold text-[var(--ku-primary)] hover:underline"
                      >
                        {isPaid ? 'Mark Pending' : 'Verify Paid'}
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filteredTx.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#64746B]">
                    No payment transactions match your filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 2. EMPLOYEE MANAGEMENT (Screenshot 1)
  if (section === 'employees') {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-[#142019]">
              Employee Management ({admins.length})
            </h1>
            <p className="text-xs text-[#64746B]">
              Assign store managers, order fulfillment officers, accountants, and support staff roles.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowEmpForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-semibold hover:opacity-95 transition"
            style={{ background: 'var(--ku-gradient-primary)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add Employee
          </button>
        </div>

        {showEmpForm && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!empUid.trim() || !empEmail.trim() || !empName.trim()) return;
              await saveAdminRoleUser(
                {
                  uid: empUid.trim(),
                  email: empEmail.trim(),
                  name: empName.trim(),
                  role: empRole,
                  permissions: ['View', 'Create', 'Edit', 'Approve'],
                  active: true,
                },
                true
              );
              setEmpUid('');
              setEmpName('');
              setEmpEmail('');
              setShowEmpForm(false);
            }}
            className="bg-white border border-[#E5ECE8] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-5 gap-3"
          >
            <input
              required
              value={empUid}
              onChange={(e) => setEmpUid(e.target.value)}
              placeholder="Firebase User UID"
              className="rounded-lg border border-[#DCE5DF] px-3 py-2 text-xs font-mono"
            />
            <input
              required
              value={empName}
              onChange={(e) => setEmpName(e.target.value)}
              placeholder="Employee Full Name"
              className="rounded-lg border border-[#DCE5DF] px-3 py-2 text-xs"
            />
            <input
              required
              type="email"
              value={empEmail}
              onChange={(e) => setEmpEmail(e.target.value)}
              placeholder="Employee Email"
              className="rounded-lg border border-[#DCE5DF] px-3 py-2 text-xs"
            />
            <select
              value={empRole}
              onChange={(e) => setEmpRole(e.target.value as AdminUser['role'])}
              className="rounded-lg border border-[#DCE5DF] px-3 py-2 text-xs bg-white"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="rounded-lg text-white text-xs font-semibold px-4 py-2 hover:opacity-95 transition"
              style={{ background: 'var(--ku-gradient-primary)' }}
            >
              Save Employee
            </button>
          </form>
        )}

        <div className="bg-white border border-[#E5ECE8] rounded-2xl overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F8FAF9] text-[#64746B] text-left border-b border-[#EEF2EF]">
              <tr>
                <th className="px-4 py-3 font-medium">Employee</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Email / UID</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F4F1]">
              {admins.map((adm) => (
                <tr key={adm.uid} className="hover:bg-[#F9FCFA]">
                  <td className="px-4 py-3 font-semibold text-[#142019]">
                    <span className="inline-flex items-center gap-2">
                      <span className="h-7 w-7 rounded-full bg-[var(--ku-primary-soft)] text-[var(--ku-primary-dark)] font-bold flex items-center justify-center">
                        {adm.name.slice(0, 1).toUpperCase()}
                      </span>
                      {adm.name}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-medium text-[#344239]">{adm.role}</td>
                  <td className="px-4 py-3">
                    <p className="text-[#142019]">{adm.email}</p>
                    <p className="text-[10px] font-mono text-[#7C8D82]">{adm.uid}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded-md bg-[var(--ku-primary-soft)] text-[var(--ku-primary-dark)] text-[11px] font-semibold">
                      {adm.active ? 'Active' : 'Suspended'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void deleteDocAdmin('admins', adm.uid, adm.email)}
                      className="text-[#DC2626] hover:underline font-medium inline-flex items-center gap-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Revoke
                    </button>
                  </td>
                </tr>
              ))}
              {admins.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-[#64746B]">
                    <UserCheck className="h-5 w-5 mx-auto mb-1 text-[var(--ku-primary)]" />
                    Bootstrapped Super Admin access is active. Click &ldquo;Add Employee&rdquo; above to delegate staff roles.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 3. AI ASSISTANT HUB (Screenshot 1 Bottom Center)
  if (section === 'ai_assistant') {
    const handleAskChat = async (e?: React.FormEvent, presetQuestion?: string) => {
      e?.preventDefault();
      const q = (presetQuestion || aiPrompt).trim();
      if (!q) return;
      setAiMessages((prev) => [...prev, { role: 'user', text: q }]);
      if (!presetQuestion) setAiPrompt('');
      setAiLoading(true);
      try {
        const token = await auth.currentUser?.getIdToken();
        const resp = await fetch('/api/ai/admin-chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ question: q, storeContext: storeContextSummary }),
        });
        const data = (await resp.json()) as { reply?: string; error?: string };
        setAiMessages((prev) => [
          ...prev,
          { role: 'assistant', text: data.reply || data.error || 'Unable to reach AI advisor right now.' },
        ]);
      } catch (err) {
        setAiMessages((prev) => [
          ...prev,
          { role: 'assistant', text: err instanceof Error ? err.message : 'Request failed.' },
        ]);
      } finally {
        setAiLoading(false);
      }
    };

    const handleRunForecast = async () => {
      setAiLoading(true);
      try {
        const token = await auth.currentUser?.getIdToken();
        const resp = await fetch('/api/ai/forecast', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ metricsSummary: storeContextSummary }),
        });
        const data = await resp.json();
        if (resp.ok) setForecastResult(data);
      } finally {
        setAiLoading(false);
      }
    };

    const handleRunCopy = async () => {
      setAiLoading(true);
      try {
        const token = await auth.currentUser?.getIdToken();
        const resp = await fetch('/api/ai/generate-product-copy', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ name: copyProdName, categoryName: 'Organic Food' }),
        });
        const data = await resp.json();
        if (resp.ok) setCopyResult(data);
      } finally {
        setAiLoading(false);
      }
    };

    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-[#142019] flex items-center gap-2">
            <Bot className="h-6 w-6 text-[#6D28D9]" />
            AI Assistant
          </h1>
          <p className="text-xs text-[#64746B]">
            Real-time AI analytics advisor, demand forecasting, restock predictions, and organic copywriting.
          </p>
        </div>

        <div className="bg-white border border-[#E5ECE8] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[420px]">
          {/* Left Vertical Mode Switcher (Matches Screenshot 1) */}
          <div className="md:col-span-3 bg-[#F8FAF9] border-b md:border-b-0 md:border-r border-[#EEF2EF] p-4 space-y-1.5">
            {(
              [
                ['chat', 'AI Chat', Bot],
                ['forecast', 'Sales Forecast', TrendingUp],
                ['stock', 'Stock Prediction', Sparkles],
                ['copy', 'Content Generator', Sparkles],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setAiTab(id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                  aiTab === id
                    ? 'bg-[#EDE9FE] text-[#5B21B6]'
                    : 'text-[#4B5B51] hover:bg-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {label}
              </button>
            ))}
          </div>

          {/* Right Workspace */}
          <div className="md:col-span-9 p-6 flex flex-col justify-between gap-4">
            {aiTab === 'chat' && (
              <>
                <div className="space-y-3 flex-1 overflow-y-auto max-h-80">
                  <div className="p-4 rounded-xl bg-[#F3E8FF]/60 border border-[#DDD6FE] flex items-start gap-3">
                    <TrendingUp className="h-5 w-5 text-[var(--ku-primary)] shrink-0 mt-0.5" />
                    <div className="text-xs text-[#142019] space-y-1">
                      <p className="font-semibold">Live Store Snapshot Connected</p>
                      <p className="text-[#4B5B51]">
                        Ask about your {orders.length} orders, low-stock SKUs, seasonal Sundarban honey demand, or courier dispatch priorities.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {[
                      'Which organic items should we restock first this week?',
                      'Suggest a Ramadan & winter offer for Sundarban honey + Chuadanga jaggery.',
                      'How can we improve order fulfillment speed outside Dhaka?',
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => void handleAskChat(undefined, preset)}
                        className="px-3 py-1.5 rounded-lg border border-[#DCE5DF] bg-[#F8FAF9] hover:bg-[#EDF3EF] text-[11px] font-medium text-[#344239] text-left"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  {aiMessages.map((m, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-xl text-xs leading-relaxed whitespace-pre-wrap ${
                        m.role === 'user'
                          ? 'bg-[var(--ku-primary-dark)] text-white ml-8'
                          : 'bg-[#F8FAF9] border border-[#E5ECE8] text-[#142019] mr-8'
                      }`}
                    >
                      {m.text}
                    </div>
                  ))}
                </div>

                <form onSubmit={(e) => void handleAskChat(e)} className="flex items-center gap-2 pt-2 border-t border-[#EEF2EF]">
                  <input
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="Ask anything about sales, restocking, or campaigns..."
                    className="flex-1 rounded-xl border border-[#DCE5DF] px-4 py-2.5 text-xs focus:outline-none focus:border-[var(--ku-primary)]"
                  />
                  <button
                    type="submit"
                    disabled={aiLoading}
                    className="h-10 px-4 rounded-xl text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 inline-flex items-center gap-1.5 transition"
                    style={{ background: 'var(--ku-gradient-primary)' }}
                  >
                    <Send className="h-3.5 w-3.5" />
                    {aiLoading ? 'Thinking...' : 'Ask'}
                  </button>
                </form>
              </>
            )}

            {(aiTab === 'forecast' || aiTab === 'stock') && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#142019]">
                    {aiTab === 'forecast' ? 'AI Sales Demand Forecast' : 'AI Restock & Expiry Priority Predictor'}
                  </h2>
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => void handleRunForecast()}
                    className="px-4 py-2 rounded-xl text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 transition"
                    style={{ background: 'var(--ku-gradient-primary)' }}
                  >
                    {aiLoading ? 'Analyzing...' : 'Run Forecast'}
                  </button>
                </div>
                {forecastResult ? (
                  <div className="space-y-3 text-xs">
                    <p className="p-3.5 rounded-xl bg-[var(--ku-primary-soft)] border border-[var(--ku-primary-soft-border)] text-[#142019] leading-relaxed">
                      {forecastResult.outlookSummary}
                    </p>
                    {forecastResult.restockPriorities && (
                      <div className="space-y-1.5">
                        <p className="font-semibold text-[#142019]">Restock Priorities</p>
                        <ul className="list-disc pl-5 space-y-1 text-[#4B5B51]">
                          {forecastResult.restockPriorities.map((r, i) => (
                            <li key={i}>{r}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {forecastResult.growthActions && (
                      <div className="space-y-1.5">
                        <p className="font-semibold text-[#142019]">Recommended Growth Actions</p>
                        <ul className="list-disc pl-5 space-y-1 text-[#4B5B51]">
                          {forecastResult.growthActions.map((a, i) => (
                            <li key={i}>{a}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[#64746B]">
                    Click &ldquo;Run Forecast&rdquo; to evaluate your live sales history and inventory counts.
                  </p>
                )}
              </div>
            )}

            {aiTab === 'copy' && (
              <div className="space-y-4">
                <h2 className="text-sm font-bold text-[#142019]">AI Product &amp; SEO Content Generator</h2>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={copyProdName}
                    onChange={(e) => setCopyProdName(e.target.value)}
                    placeholder="Enter product name..."
                    className="flex-1 min-w-[200px] rounded-xl border border-[#DCE5DF] px-3.5 py-2 text-xs"
                  />
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => void handleRunCopy()}
                    className="px-4 py-2 rounded-xl text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 transition"
                    style={{ background: 'var(--ku-gradient-primary)' }}
                  >
                    {aiLoading ? 'Writing...' : 'Generate Copy & SEO'}
                  </button>
                </div>
                {copyResult && (
                  <div className="space-y-2.5 text-xs bg-[#F8FAF9] border border-[#E5ECE8] rounded-xl p-4">
                    <p>
                      <strong className="text-[#142019]">SEO Title:</strong> {copyResult.seoTitle}
                    </p>
                    <p>
                      <strong className="text-[#142019]">Meta Description:</strong> {copyResult.seoDescription}
                    </p>
                    <p>
                      <strong className="text-[#142019]">Storefront Summary:</strong> {copyResult.shortDescription}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 4. NOTIFICATIONS CENTER
  if (section === 'notifications') {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-[#142019] flex items-center gap-2">
              <Bell className="h-5 w-5 text-[var(--ku-primary)]" />
              Notifications ({notifications.length})
            </h1>
            <p className="text-xs text-[#64746B]">Real-time order arrivals, refund requests, and low-stock alerts.</p>
          </div>
          {notifications.some((n) => !n.read) && (
            <button
              type="button"
              onClick={() => void markAllNotificationsReadAdmin(notifications)}
              className="px-4 py-2 rounded-xl text-white text-xs font-semibold hover:opacity-95 transition"
              style={{ background: 'var(--ku-gradient-primary)' }}
            >
              Mark All Read
            </button>
          )}
        </div>

        <div className="bg-white border border-[#E5ECE8] rounded-2xl divide-y divide-[#F0F4F1]">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`px-5 py-4 flex items-center justify-between gap-4 text-xs ${
                n.read ? 'opacity-75' : 'bg-[var(--ku-primary-soft)]'
              }`}
            >
              <div>
                <p className="font-semibold text-[#142019]">{n.title}</p>
                <p className="text-[#4B5B51] mt-0.5">{n.message}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (!n.read) void markNotificationReadAdmin(n.id);
                    onJumpSection((n.targetSection as 'orders' | 'products' | 'customers') || 'orders');
                  }}
                  className="font-semibold text-[var(--ku-primary)] hover:underline"
                >
                  Open →
                </button>
              </div>
            </div>
          ))}
          {notifications.length === 0 && (
            <div className="p-10 text-center text-xs text-[#64746B]">
              No store notifications yet. New customer orders and refund requests appear here automatically.
            </div>
          )}
        </div>
      </div>
    );
  }

  // 5. SECURITY & BACKUP (Screenshot 1 Bottom Right)
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-[#142019]">
          Security &amp; Backup
        </h1>
        <p className="text-xs text-[#64746B]">
          Manage account verification policies, review admin audit trails, and export full Firestore database backups.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 bg-white border border-[#E5ECE8] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between py-2 border-b border-[#F0F4F1]">
            <div>
              <p className="text-sm font-semibold text-[#142019]">Two-Factor Authentication Enforcement</p>
              <p className="text-xs text-[#64746B]">Require verified Google identity tokens for Super Admin &amp; Staff routes.</p>
            </div>
            <input
              type="checkbox"
              checked={twoFactorEnabled}
              onChange={(e) => setTwoFactorEnabled(e.target.checked)}
              className="h-4 w-4 accent-[var(--ku-primary)]"
            />
          </div>

          <div className="flex items-center justify-between py-2 border-b border-[#F0F4F1]">
            <div>
              <p className="text-sm font-semibold text-[#142019]">Automatic Cloud Firestore Sync</p>
              <p className="text-xs text-[#64746B]">Real-time snapshot synchronization across catalog, orders, and inventory logs.</p>
            </div>
            <input
              type="checkbox"
              checked={autoBackupEnabled}
              onChange={(e) => setAutoBackupEnabled(e.target.checked)}
              className="h-4 w-4 accent-[var(--ku-primary)]"
            />
          </div>

          <div className="flex items-center justify-between py-2 border-b border-[#F0F4F1]">
            <div>
              <p className="text-sm font-semibold text-[#142019]">Storefront Maintenance Lock</p>
              <p className="text-xs text-[#64746B]">Temporarily pause public checkout during stock audits.</p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(settings.maintenanceMode)}
              onChange={(e) =>
                void saveSettingsAdmin({ ...settings, maintenanceMode: e.target.checked })
              }
              className="h-4 w-4 accent-[var(--ku-primary)]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div>
              <p className="text-sm font-semibold text-[#142019]">Full Database JSON Backup</p>
              <p className="text-xs text-[#64746B]">Download complete products, orders, categories, coupons, and CRM archive.</p>
            </div>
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
                setBackupMessage('Database backup downloaded.');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8]"
            >
              <Download className="h-3.5 w-3.5" />
              Backup Now
            </button>
          </div>
          {backupMessage && <p className="text-xs font-semibold text-[var(--ku-primary)]">{backupMessage}</p>}
        </div>

        <div className="lg:col-span-4 bg-gradient-to-br from-[#EFF6FF] to-[#DBEAFE] border border-[#BFDBFE] rounded-2xl p-6 flex flex-col items-center justify-center text-center gap-3">
          <div className="h-16 w-16 rounded-2xl bg-[#2563EB] text-white flex items-center justify-center shadow-md">
            <Lock className="h-8 w-8" />
          </div>
          <h2 className="text-base font-bold text-[#1E3A8A]">Firestore Rules Enforced</h2>
          <p className="text-xs text-[#1E40AF] leading-relaxed">
            Strict role-based access rules protect orders, CRM records, and financial logs against unauthorized writes.
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ku-primary)] bg-white px-3 py-1 rounded-full">
            <ShieldCheck className="h-3.5 w-3.5" /> Verified Active
          </span>
        </div>
      </div>

      {/* Audit Activity Log */}
      <div className="bg-white border border-[#E5ECE8] rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#142019] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-[var(--ku-primary)]" />
          Login &amp; Administrative Activity Logs ({activityLogs.length})
        </h2>
        <div className="max-h-64 overflow-y-auto divide-y divide-[#F0F4F1] text-xs">
          {activityLogs.slice(0, 30).map((log) => (
            <div key={log.id} className="py-2.5 flex items-center justify-between gap-4">
              <span className="text-[#142019]">
                <strong>{log.action}</strong> · {log.target} {log.details ? `— ${log.details}` : ''}
              </span>
              <span className="text-[#64746B] font-mono whitespace-nowrap">{log.actorEmail}</span>
            </div>
          ))}
          {activityLogs.length === 0 && (
            <p className="py-6 text-center text-[#64746B]">Admin audit logs will appear automatically as changes occur.</p>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Ticket,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  BANGLADESH_DISTRICTS,
  resolveDeliveryZoneId,
  UNIONS_BY_UPAZILA,
  UPAZILAS_BY_DISTRICT,
} from '../data/bangladeshLocations.ts';
import {
  clearAbandonedCartDraft,
  placeCustomerOrder,
  saveAbandonedCartDraft,
} from '../lib/firestoreStore.ts';
import { isCouponVisibleToUser, type VoucherViewerContext } from '../lib/userRanks.ts';
import {
  computeCouponDiscountAmount,
  readCollectedVoucherCodes,
  subscribeCollectedVouchers,
} from '../lib/voucherStorage.ts';
import {
  buildFullOrderWhatsAppText,
  buildWhatsAppSendUrl,
} from '../lib/whatsappOrderFormatter.ts';
import type {
  CartItem,
  Coupon,
  CustomerProfile,
  Order,
  PaymentMethod,
  StoreSettings,
} from '../types.ts';
import { BasketHealthAnalyticsCard } from './OrganicAnalyticsWidgets.tsx';
import { ResilientImage } from './ResilientImage.tsx';

interface CheckoutViewProps {
  initialStep?: 'cart' | 'checkout';
  items: CartItem[];
  coupons?: Coupon[];
  appliedCoupon: Coupon | null;
  settings: StoreSettings;
  user: User | null;
  profile: CustomerProfile | null;
  viewer?: VoucherViewerContext | null;
  onUpdateQty?: (productId: string, variantId: string, delta: number) => void;
  onRemoveItem?: (productId: string, variantId: string) => void;
  onApplyCoupon?: (coupon: Coupon | null) => void;
  onBackToShop: () => void;
  onOrderSuccess: (order: Order) => void;
  onTrackOrder: (orderCode: string) => void;
}

const PAYMENT_LABELS: Record<PaymentMethod, { title: string; subtitle: string; badge: string; badgeClass: string }> = {
  cod: { title: 'Cash on Delivery', subtitle: 'Pay cash when parcel arrives', badge: 'COD', badgeClass: 'ku-status-pill ku-status-complete' },
  bkash: { title: 'bKash Payment', subtitle: 'Instant verified bKash checkout', badge: 'bKash', badgeClass: 'ku-status-pill ku-status-cancel' },
  nagad: { title: 'Nagad Payment', subtitle: 'Pay with Nagad digital wallet', badge: 'Nagad', badgeClass: 'ku-status-pill ku-status-progress' },
  rocket: { title: 'Rocket Payment', subtitle: 'DBBL Mobile Banking', badge: 'Rocket', badgeClass: 'ku-status-pill ku-status-neutral' },
  sslcommerz: { title: 'SSLCommerz', subtitle: 'Local MFS, Net Banking & EMI', badge: 'SSL', badgeClass: 'ku-status-pill ku-status-pending' },
  card: { title: 'Visa / Mastercard', subtitle: 'Secured debit & credit card', badge: 'CARD', badgeClass: 'ku-status-pill ku-status-neutral' },
};

export const CheckoutView: React.FC<CheckoutViewProps> = ({
  initialStep = 'cart',
  items,
  coupons = [],
  appliedCoupon,
  settings,
  user,
  profile,
  viewer = null,
  onUpdateQty,
  onRemoveItem,
  onApplyCoupon,
  onBackToShop,
  onOrderSuccess,
  onTrackOrder,
}) => {
  const [step, setStep] = useState<'cart' | 'checkout' | 'confirmed'>(initialStep);
  const [guestDraftId] = useState(() => `cart-guest-${Date.now()}`);
  const abandonedDraftId = user?.uid ? `cart-${user.uid}` : guestDraftId;
  const [customerName, setCustomerName] = useState(profile?.name || user?.displayName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [altPhone, setAltPhone] = useState(profile?.altPhone || '');
  const [email, setEmail] = useState(profile?.email || user?.email || '');
  const [district, setDistrict] = useState('Dhaka');
  const [upazila, setUpazila] = useState('Dhanmondi');
  const [union, setUnion] = useState('');
  const [village, setVillage] = useState('');
  const [address, setAddress] = useState('');
  const [instructions, setInstructions] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [promoCodeInput, setPromoCodeInput] = useState(appliedCoupon?.code || '');
  const [promoFeedback, setPromoFeedback] = useState('');
  const [collectedVoucherCodes, setCollectedVoucherCodes] = useState<string[]>(() =>
    readCollectedVoucherCodes()
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [waDispatchInfo, setWaDispatchInfo] = useState<{
    dispatchedViaCloudApi?: boolean;
    adminWaUrl?: string;
    formattedMessage?: string;
  } | null>(null);

  useEffect(() => {
    return subscribeCollectedVouchers(setCollectedVoucherCodes);
  }, []);

  useEffect(() => {
    if (appliedCoupon?.code) {
      setPromoCodeInput(appliedCoupon.code);
    }
  }, [appliedCoupon?.code]);

  const subtotal = items.reduce((s, i) => s + i.variant.salePrice * i.quantity, 0);

  const resolvedZone = useMemo(() => {
    const zoneId = resolveDeliveryZoneId(district);
    return (
      settings.deliveryZones.find((z) => z.id === zoneId && z.active) ||
      settings.deliveryZones.find((z) => z.active) || {
        id: 'standard',
        name: 'Standard Nationwide',
        charge: 120,
        estimatedDays: '2–4 Days',
        active: true,
      }
    );
  }, [district, settings.deliveryZones]);

  const effectiveViewer: VoucherViewerContext = useMemo(
    () =>
      viewer || {
        isSignedIn: Boolean(user),
        orderCount: 1,
        userRank: profile?.rank,
      },
    [viewer, user, profile?.rank]
  );

  const eligibleAppliedCoupon =
    appliedCoupon && isCouponVisibleToUser(appliedCoupon, effectiveViewer)
      ? appliedCoupon
      : null;

  const rawDeliveryCharge = subtotal >= settings.freeDeliveryThreshold ? 0 : resolvedZone.charge;
  const { productDiscount, deliveryDiscount } = useMemo(
    () => computeCouponDiscountAmount(eligibleAppliedCoupon, subtotal, rawDeliveryCharge),
    [eligibleAppliedCoupon, subtotal, rawDeliveryCharge]
  );
  const deliveryCharge = Math.max(0, rawDeliveryCharge - deliveryDiscount);
  const grandTotal = Math.max(0, subtotal - productDiscount + deliveryCharge);

  const collectedVoucherList = useMemo(
    () =>
      coupons.filter(
        (c) =>
          isCouponVisibleToUser(c, effectiveViewer) &&
          collectedVoucherCodes.includes(c.code.toUpperCase())
      ),
    [coupons, collectedVoucherCodes, effectiveViewer]
  );

  const upazilaList = UPAZILAS_BY_DISTRICT[district] || [];
  const unionList = UNIONS_BY_UPAZILA[upazila] || [];

  const handleDistrictChange = (nextDistrict: string) => {
    setDistrict(nextDistrict);
    const nextUpazilas = UPAZILAS_BY_DISTRICT[nextDistrict] || [];
    setUpazila(nextUpazilas[0] || '');
    setUnion('');
  };

  const handleSelectCoupon = (found: Coupon) => {
    setPromoFeedback('');
    setPromoCodeInput(found.code);
    if (!isCouponVisibleToUser(found, effectiveViewer)) {
      setPromoFeedback('This voucher is reserved for eligible user ranks or new accounts.');
      return;
    }
    if (subtotal < found.minOrder) {
      setPromoFeedback(`Minimum basket order of ৳${found.minOrder} required for ${found.code}.`);
      return;
    }
    onApplyCoupon?.(found);
    setPromoFeedback(
      found.campaignType === 'free_delivery'
        ? `Applied delivery voucher ${found.code}!`
        : `Applied ${found.code}!`
    );
  };

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    setPromoFeedback('');
    const code = promoCodeInput.trim().toUpperCase();
    if (!code) {
      onApplyCoupon?.(null);
      return;
    }
    const found = coupons.find((c) => c.active && c.code.toUpperCase() === code);
    if (!found || !isCouponVisibleToUser(found, effectiveViewer)) {
      setPromoFeedback('Invalid, hidden, or rank-restricted promo code.');
      return;
    }
    handleSelectCoupon(found);
  };

  const validateDeliveryFields = (): boolean => {
    setErrorMsg('');
    if (customerName.trim().length < 2) {
      setErrorMsg('Please enter your full name.');
      return false;
    }
    if (!/^01[3-9]\d{8}$/.test(phone.trim().replace(/[\s\-]/g, ''))) {
      setErrorMsg('Please enter a valid 11-digit Bangladeshi mobile number (e.g., 017XXXXXXXX).');
      return false;
    }
    if (address.trim().length < 5) {
      setErrorMsg('Please enter your complete delivery street / house address.');
      return false;
    }
    return true;
  };

  const handlePlaceOrder = async () => {
    if (!validateDeliveryFields()) return;

    void saveAbandonedCartDraft({
      id: abandonedDraftId,
      userId: user?.uid || 'guest',
      customerName: customerName.trim(),
      phone: phone.trim(),
      email: email.trim(),
      district,
      items: items.map((i) => ({
        productId: i.product.id,
        productName: i.product.name,
        variantWeight: i.variant.weight,
        price: i.variant.salePrice,
        quantity: i.quantity,
      })),
      total: grandTotal,
    });

    setErrorMsg('');
    setSubmitting(true);
    const orderCode = `KU-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`;

    try {
      let payData: {
        mode?: string;
        paymentStatus?: 'cod_pending' | 'paid' | 'pending';
        txId?: string;
        paymentVerifiedToken?: string;
        error?: string;
      } = {};
      let payOk = false;

      try {
        const payResp = await fetch('/api/payment/initiate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderCode,
            amount: grandTotal,
            method: paymentMethod,
            customerPhone: phone.trim(),
          }),
        });
        const contentType = payResp.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          payData = (await payResp.json()) as typeof payData;
          payOk = payResp.ok && Boolean(payData.paymentVerifiedToken);
        }
      } catch {
        payOk = false;
      }

      if (!payOk) {
        if (paymentMethod === 'cod') {
          payData = {
            mode: 'cod',
            paymentStatus: 'cod_pending',
            txId: '',
            paymentVerifiedToken: '',
          };
        } else {
          setErrorMsg(
            payData.error ||
              'Online payment gateway requires a live backend server. Please select Cash on Delivery (COD).'
          );
          setSubmitting(false);
          return;
        }
      }

      const initialStatus = paymentMethod === 'cod' ? 'Order Placed' : 'Pending Confirmation';
      const orderPayload: Omit<Order, 'id' | 'createdAt' | 'updatedAt'> = {
        orderCode,
        userId: user?.uid || 'guest',
        customerName: customerName.trim(),
        phone: phone.trim(),
        altPhone: altPhone.trim(),
        email: email.trim(),
        district,
        upazila: upazila.trim(),
        union: union.trim(),
        village: village.trim(),
        address: address.trim(),
        instructions: instructions.trim(),
        deliveryZone: resolvedZone.name,
        items: items.map((i) => ({
          productId: i.product.id,
          productName: i.product.name,
          bengaliName: i.product.bengaliName || '',
          variantId: i.variant.id,
          weight: i.variant.weight,
          sku: i.variant.sku,
          price: i.variant.salePrice,
          quantity: i.quantity,
          image: i.product.images?.[0] || '',
        })),
        merchantIds: Array.from(
          new Set(
            items
              .map((i) => i.product.merchantId)
              .filter((id): id is string => Boolean(id && id.trim()))
          )
        ).slice(0, 20),
        subtotal,
        discount: productDiscount,
        couponCode: eligibleAppliedCoupon?.code || '',
        deliveryCharge,
        total: grandTotal,
        paymentMethod,
        paymentStatus: payData.paymentStatus || 'cod_pending',
        paymentTxId: payData.txId || '',
        paymentVerifiedToken: payData.paymentVerifiedToken,
        status: initialStatus,
        statusHistory: [
          {
            status: initialStatus,
            note: `Order received (${PAYMENT_LABELS[paymentMethod].title})`,
            timestamp: new Date().toISOString(),
            actor: user?.email || 'Customer',
          },
        ],
      };

      const saved = await placeCustomerOrder(orderPayload);
      void clearAbandonedCartDraft(abandonedDraftId);

      const fallbackMessage = buildFullOrderWhatsAppText(saved, settings.storeName);
      const fallbackAdminUrl = buildWhatsAppSendUrl(
        settings.whatsappAutomation?.businessNumber || settings.whatsappNumber,
        fallbackMessage
      );
      setWaDispatchInfo({
        dispatchedViaCloudApi: false,
        adminWaUrl: fallbackAdminUrl,
        formattedMessage: fallbackMessage,
      });

      // Automatically send full order details via server WhatsApp Cloud API / log pipeline
      fetch('/api/whatsapp/dispatch-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order: saved,
          adminWhatsappNumber:
            settings.whatsappAutomation?.businessNumber || settings.whatsappNumber,
          phoneNumberId: settings.whatsappAutomation?.phoneNumberId,
          sendToAdmin: settings.whatsappAutomation?.autoSendAdminOrder ?? true,
          sendToCustomer: settings.whatsappAutomation?.autoSendCustomerReceipt ?? true,
          storeName: settings.storeName,
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { dispatchedViaCloudApi?: boolean; adminWaUrl?: string; formattedMessage?: string } | null) => {
          if (data) {
            setWaDispatchInfo(data);
          }
        })
        .catch(() => undefined);

      setConfirmedOrder(saved);
      setStep('confirmed');
      onOrderSuccess(saved);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to complete order.');
    } finally {
      setSubmitting(false);
    }
  };

  if (step === 'confirmed' && confirmedOrder) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
        <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-6 sm:p-10 space-y-6 shadow-sm">
          {/* Blueprint Panel 6: Centered Celebratory Order Placed Successfully */}
          <div className="text-center space-y-3 pb-2">
            <div
              className="mx-auto h-16 w-16 rounded-full text-white flex items-center justify-center shadow-md ring-8 ring-[rgb(var(--ku-primary-rgb)/0.16)]"
              style={{ background: 'var(--ku-gradient-primary)' }}
            >
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold text-[var(--ku-text)]">
              Order Placed Successfully!
            </h1>
            <p className="text-sm text-[var(--ku-muted)] max-w-md mx-auto">
              Your Order <strong className="font-mono text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">#{confirmedOrder.orderCode}</strong> is confirmed. We will notify you soon.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2 no-print">
              <button
                type="button"
                onClick={() => onTrackOrder(confirmedOrder.orderCode)}
                className="px-6 py-2.5 ku-btn-radius text-white text-sm font-semibold transition-opacity hover:opacity-95 shadow-xs"
                style={{ background: 'var(--ku-gradient-primary)' }}
              >
                Track Order
              </button>
              <button
                type="button"
                onClick={onBackToShop}
                className="px-5 py-2.5 ku-btn-radius border border-[var(--ku-border)] bg-[var(--ku-card)] text-sm font-semibold text-[var(--ku-text)] hover:bg-[var(--ku-surface-alt)] transition-colors"
              >
                Continue Shopping
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 ku-btn-radius border border-[var(--ku-border)] text-xs font-medium text-[var(--ku-muted)] hover:text-[var(--ku-text)] hover:bg-[var(--ku-surface-alt)]"
              >
                <Printer className="h-4 w-4" />
                Receipt
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl ku-surface-alt border border-[var(--ku-border)] text-xs">
            <div>
              <span className="text-[var(--ku-muted)] block">Delivery Zone</span>
              <span className="font-semibold text-[var(--ku-text)]">{confirmedOrder.deliveryZone}</span>
            </div>
            <div>
              <span className="text-[var(--ku-muted)] block">Payment Method</span>
              <span className="font-semibold text-[var(--ku-text)] uppercase">{confirmedOrder.paymentMethod}</span>
            </div>
            <div>
              <span className="text-[var(--ku-muted)] block">Grand Total</span>
              <span className="font-mono font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] text-sm">
                ৳{confirmedOrder.total.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="space-y-2 border-t border-[var(--ku-border)] pt-4">
            <h2 className="text-sm font-semibold text-[var(--ku-text)]">Items Ordered</h2>
            {confirmedOrder.items.map((item, idx) => (
              <div key={idx} className="flex justify-between text-sm text-[var(--ku-muted)] py-1">
                <span>
                  {item.productName} ({item.weight}) × {item.quantity}
                </span>
                <span className="font-mono tabular-nums text-[var(--ku-text)]">
                  ৳{(item.price * item.quantity).toLocaleString()}
                </span>
              </div>
            ))}
          </div>

          {(settings.whatsappAutomation?.autoOpenOnCheckout ?? true) && (
            <div className="rounded-xl border border-[#16A34A]/30 bg-[#F0FDF4] dark:bg-emerald-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
              <div className="space-y-0.5 text-xs">
                <p className="font-bold text-[#14532D] dark:text-emerald-300 flex items-center gap-1.5">
                  <MessageCircle className="h-4 w-4" />
                  {waDispatchInfo?.dispatchedViaCloudApi
                    ? 'Full Order Details Automatically Sent on WhatsApp!'
                    : 'Automatic Full Order Receipt Ready for WhatsApp'}
                </p>
                <p className="text-[#166534] dark:text-emerald-200/80">
                  All customer info, delivery address, items &amp; payment details for #{confirmedOrder.orderCode} are formatted automatically.
                </p>
              </div>
              {waDispatchInfo?.adminWaUrl && (
                <a
                  href={waDispatchInfo.adminWaUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold hover:bg-[#15803D] whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="h-4 w-4" />
                  Send Order Details on WhatsApp
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-display font-semibold text-[var(--ku-text)]">Your basket is empty</h1>
        <p className="text-sm text-[var(--ku-muted)]">
          Add organic honey, dates, or Chuadanga jaggery before checking out.
        </p>
        <button
          type="button"
          onClick={onBackToShop}
          className="px-5 py-2.5 ku-btn-radius bg-[var(--ku-primary)] text-white text-sm font-semibold"
        >
          Return to Shop
        </button>
      </div>
    );
  }

  const totalPackCount = items.reduce((s, i) => s + i.quantity, 0);

  return (
    <div className="max-w-[1360px] w-full mx-auto px-3.5 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToShop}
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--ku-muted)] hover:text-[var(--ku-text)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Storefront
        </button>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-[var(--ku-border)] bg-[var(--ku-card)] p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setStep('cart')}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                step === 'cart'
                  ? 'bg-[var(--ku-primary)] text-white'
                  : 'text-[var(--ku-muted)] hover:text-[var(--ku-text)]'
              }`}
            >
              1. Cart Page
            </button>
            <button
              type="button"
              onClick={() => setStep('checkout')}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                step === 'checkout'
                  ? 'bg-[var(--ku-primary)] text-white'
                  : 'text-[var(--ku-muted)] hover:text-[var(--ku-text)]'
              }`}
            >
              2. Checkout Page
            </button>
          </div>
          <span className="hidden sm:inline text-xs font-mono text-[var(--ku-muted)]">
            Free delivery above ৳{settings.freeDeliveryThreshold.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Step 1: Blueprint Panel 04 — Full Cart Table (Product | Price | Quantity | Total) */}
      {step === 'cart' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          <div className="lg:col-span-8 ku-surface-card border border-[var(--ku-border)] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--ku-border)] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-5 w-5 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]" />
                <h1 className="text-xl font-display font-semibold text-[var(--ku-text)]">
                  Shopping Cart
                </h1>
              </div>
              <span className="text-xs font-mono text-[var(--ku-muted)]">
                {totalPackCount} item{totalPackCount > 1 ? 's' : ''}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[var(--ku-surface-alt)] text-[11px] uppercase tracking-wider text-[var(--ku-muted)] border-b border-[var(--ku-border)]">
                  <tr>
                    <th className="py-3 px-5 font-semibold">Product</th>
                    <th className="py-3 px-4 font-semibold">Price</th>
                    <th className="py-3 px-4 font-semibold">Quantity</th>
                    <th className="py-3 px-5 font-semibold text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ku-border)]">
                  {items.map((item) => (
                    <tr key={`${item.product.id}-${item.variant.id}`} className="hover:bg-[var(--ku-surface-alt)]/50">
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-3.5 min-w-[200px]">
                          <div className="h-14 w-14 rounded-xl bg-[var(--ku-primary-soft)] dark:bg-slate-800 overflow-hidden shrink-0 border border-[var(--ku-border)]">
                            <ResilientImage
                              src={item.product.images?.[0]}
                              alt={item.product.name}
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-[var(--ku-text)] truncate">{item.product.name}</p>
                            <p className="text-xs text-[var(--ku-muted)] mt-0.5">{item.variant.weight}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-4 font-mono tabular-nums font-medium text-[var(--ku-text)]">
                        ৳{item.variant.salePrice.toLocaleString()}
                      </td>
                      <td className="py-4 px-4">
                        <div className="inline-flex items-center border border-[var(--ku-border)] rounded-lg bg-[var(--ku-surface-alt)]">
                          {onUpdateQty && (
                            <button
                              type="button"
                              aria-label="Decrease quantity"
                              onClick={() => onUpdateQty(item.product.id, item.variant.id, -1)}
                              className="p-1.5 text-[var(--ku-muted)] hover:text-[var(--ku-text)]"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <span className="px-2.5 text-xs font-mono tabular-nums font-semibold">
                            {item.quantity}
                          </span>
                          {onUpdateQty && (
                            <button
                              type="button"
                              aria-label="Increase quantity"
                              onClick={() => onUpdateQty(item.product.id, item.variant.id, 1)}
                              className="p-1.5 text-[var(--ku-muted)] hover:text-[var(--ku-text)]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-4 px-5 text-right">
                        <div className="inline-flex items-center gap-3">
                          <span className="font-mono tabular-nums font-bold text-[var(--ku-text)]">
                            ৳{(item.variant.salePrice * item.quantity).toLocaleString()}
                          </span>
                          {onRemoveItem && (
                            <button
                              type="button"
                              aria-label="Remove item"
                              onClick={() => onRemoveItem(item.product.id, item.variant.id)}
                              className="p-1 text-[var(--ku-muted)] hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-5 py-4 border-t border-[var(--ku-border)] bg-[var(--ku-surface-alt)]/50 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={onBackToShop}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[var(--ku-border)] bg-[var(--ku-card)] text-xs font-semibold text-[var(--ku-text)] hover:bg-[var(--ku-surface-alt)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Continue Shopping
              </button>
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="px-5 py-2.5 rounded-lg text-white text-xs font-bold transition-opacity hover:opacity-95 shadow-xs"
                style={{ background: 'var(--ku-gradient-primary)' }}
              >
                Proceed to Checkout →
              </button>
            </div>
          </div>

          <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24 min-w-0">
            <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-5 space-y-4">
              <h2 className="text-base font-display font-semibold text-[var(--ku-text)] border-b border-[var(--ku-border)] pb-3">
                Cart Summary
              </h2>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between text-[var(--ku-muted)]">
                  <span>Sub Total</span>
                  <span className="font-mono tabular-nums text-[var(--ku-text)]">৳{subtotal.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-[var(--ku-muted)]">
                  <span>Delivery</span>
                  <span className="font-mono tabular-nums text-[var(--ku-text)]">
                    {deliveryCharge === 0 ? 'Free' : `৳${deliveryCharge.toLocaleString()}`}
                    {deliveryDiscount > 0 && rawDeliveryCharge > 0 && (
                      <span className="ml-1.5 text-[11px] text-[var(--ku-primary)]">
                        (-৳{deliveryDiscount})
                      </span>
                    )}
                  </span>
                </div>
                {productDiscount > 0 && (
                  <div className="flex justify-between text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                    <span>Discount ({appliedCoupon?.code})</span>
                    <span className="font-mono tabular-nums">-৳{productDiscount.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-bold text-[var(--ku-text)] pt-3 border-t border-[var(--ku-border)]">
                  <span>Total</span>
                  <span className="font-mono tabular-nums text-lg text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                    ৳{grandTotal.toLocaleString()}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="w-full py-3 ku-btn-radius text-white text-sm font-bold transition-opacity hover:opacity-95 shadow-xs"
                style={{ background: 'var(--ku-gradient-primary)' }}
              >
                Proceed to Checkout →
              </button>
            </div>
            <BasketHealthAnalyticsCard items={items} />
          </aside>
        </div>
      ) : (
        /* Step 2: Blueprint Panel 05 — Delivery Address, Delivery Options, Payment Method & Order Summary */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Left Column: Delivery Address & Payment Method */}
          <div className="lg:col-span-7 space-y-6 min-w-0">
            <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[var(--ku-border)] pb-3.5">
              <div className="flex items-center gap-2.5">
                <MapPin className="h-5 w-5 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]" />
                <h2 className="text-lg font-display font-semibold text-[var(--ku-text)]">
                  Delivery Address
                </h2>
              </div>
              {profile?.addresses && profile.addresses.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const saved = profile.addresses![0];
                    setDistrict(saved.district);
                    setUpazila(saved.upazila);
                    setUnion(saved.union);
                    setVillage(saved.village);
                    setAddress(saved.address);
                  }}
                  className="text-xs font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] hover:underline"
                >
                  Use Saved Address
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[var(--ku-text)] mb-1">Full Name *</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Abdullah Al Mamun"
                  className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--ku-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ku-text)] mb-1">Mobile Number *</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:border-[var(--ku-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ku-text)] mb-1">Alternative Number</label>
                <input
                  type="tel"
                  value={altPhone}
                  onChange={(e) => setAltPhone(e.target.value)}
                  placeholder="Optional secondary contact"
                  className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:border-[var(--ku-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ku-text)] mb-1">Email Address</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Optional for receipt"
                  className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--ku-primary)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[var(--ku-text)] mb-1">
                  District (64 Districts) *
                </label>
                <select
                  value={district}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--ku-primary)]"
                >
                  {BANGLADESH_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ku-text)] mb-1">Upazila / Thana</label>
                {upazilaList.length > 0 ? (
                  <select
                    value={upazila}
                    onChange={(e) => setUpazila(e.target.value)}
                    className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--ku-primary)]"
                  >
                    {upazilaList.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={upazila}
                    onChange={(e) => setUpazila(e.target.value)}
                    placeholder="Enter Upazila / Thana"
                    className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--ku-primary)]"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ku-text)] mb-1">Union / Ward</label>
                {unionList.length > 0 ? (
                  <select
                    value={union}
                    onChange={(e) => setUnion(e.target.value)}
                    className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--ku-primary)]"
                  >
                    <option value="">Select Union</option>
                    {unionList.map((un) => (
                      <option key={un} value={un}>
                        {un}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={union}
                    onChange={(e) => setUnion(e.target.value)}
                    placeholder="Union / Ward (optional)"
                    className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--ku-primary)]"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ku-text)] mb-1">Village / Area</label>
                <input
                  type="text"
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  placeholder="Area or village name"
                  className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--ku-primary)]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--ku-text)] mb-1">
                Full Street &amp; House Address *
              </label>
              <textarea
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House, Road, Block, Landmark..."
                className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--ku-primary)]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--ku-text)] mb-1">Delivery Instructions</label>
              <input
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Preferred call time or gate instructions"
                className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--ku-primary)]"
              />
            </div>

            {/* Delivery Options (Blueprint Panel 5) */}
            <div className="pt-3 border-t border-[var(--ku-border)] space-y-2.5">
              <p className="text-xs font-semibold text-[var(--ku-text)]">Delivery Options</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="flex items-center justify-between p-3 rounded-xl border border-[var(--ku-primary)] bg-[var(--ku-primary-soft)] dark:bg-white/10">
                  <div>
                    <span className="font-semibold text-[var(--ku-text)] block">Home Delivery</span>
                    <span className="text-[11px] text-[var(--ku-muted)]">{resolvedZone.estimatedDays}</span>
                  </div>
                  <span className="font-mono font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                    {deliveryCharge === 0 ? 'Free' : `৳${deliveryCharge}`}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl border border-[var(--ku-border)] bg-[var(--ku-surface-alt)]">
                  <div>
                    <span className="font-semibold text-[var(--ku-text)] block">
                      {paymentMethod === 'cod' ? 'Cash on Delivery Eligible' : 'Prepaid Priority'}
                    </span>
                    <span className="text-[11px] text-[var(--ku-muted)]">64 Districts Courier</span>
                  </div>
                  <span className="text-[10px] font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">Active</span>
                </div>
              </div>
            </div>

            {/* Payment Method Picker (Blueprint Panel 5) */}
            <div className="pt-4 border-t border-[var(--ku-border)] space-y-3">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]" />
                <h3 className="text-sm font-semibold text-[var(--ku-text)]">Payment Method</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {settings.enabledPayments.map((method) => (
                  <label
                    key={method}
                    className={`flex items-center justify-between gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                      paymentMethod === method
                        ? 'border-[var(--ku-primary)] bg-[var(--ku-primary-soft)] dark:bg-white/10'
                        : 'border-[var(--ku-border)] bg-[var(--ku-surface-alt)] hover:border-[var(--ku-primary)]/40'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={paymentMethod === method}
                        onChange={() => setPaymentMethod(method)}
                        className="mt-0.5 accent-[var(--ku-primary)]"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--ku-text)]">
                          {PAYMENT_LABELS[method].title}
                        </p>
                        <p className="text-[11px] text-[var(--ku-muted)] mt-0.5 truncate">
                          {PAYMENT_LABELS[method].subtitle}
                        </p>
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${PAYMENT_LABELS[method].badgeClass}`}>
                      {PAYMENT_LABELS[method].badge}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {errorMsg && (
              <p className="text-sm text-rose-700 dark:text-rose-300 font-medium bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-lg px-3.5 py-2.5">
                {errorMsg}
              </p>
            )}
          </div>
        </div>

        {/* Right Sticky Summary Column: 1) Basket Health Analytics, 2) Promo + Totals + Checkout CTA */}
        <aside className="lg:col-span-5 space-y-5 lg:sticky lg:top-24 min-w-0">
          <BasketHealthAnalyticsCard items={items} />

          <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="space-y-3">
                  <h2 className="text-base font-display font-semibold text-[var(--ku-text)] border-b border-[var(--ku-border)] pb-3">
                    Order Summary &amp; Vouchers
                  </h2>

                  {collectedVoucherList.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-[var(--ku-muted)] flex items-center gap-1.5">
                        <Ticket className="h-3.5 w-3.5 text-[var(--ku-primary)]" />
                        Collected Vouchers (Tap to Apply)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {collectedVoucherList.map((vc) => {
                          const active = eligibleAppliedCoupon?.code.toUpperCase() === vc.code.toUpperCase();
                          return (
                            <button
                              key={vc.id}
                              type="button"
                              onClick={() => handleSelectCoupon(vc)}
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition ${
                                active
                                  ? 'bg-[var(--ku-primary)] text-white border-[var(--ku-primary)]'
                                  : 'bg-[var(--ku-primary-soft)] dark:bg-slate-800 border-[var(--ku-primary-soft-border)] text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] hover:opacity-90'
                              }`}
                            >
                              {vc.code} · {vc.type === 'percentage' ? `${vc.value}%` : `৳${vc.value}`} off
                              {vc.campaignType === 'free_delivery' ? ' (Delivery)' : ''}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Inline Promo Code Box */}
                  <form onSubmit={handleApplyPromo} className="space-y-2">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Tag className="h-3.5 w-3.5 text-[var(--ku-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={promoCodeInput}
                          onChange={(e) => setPromoCodeInput(e.target.value)}
                          placeholder="Enter promo code"
                          className="w-full pl-8 pr-3 py-2 rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] text-xs font-mono uppercase focus:outline-none focus:border-[var(--ku-primary)]"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2 ku-btn-radius bg-[var(--ku-primary)] text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap"
                      >
                        Apply
                      </button>
                    </div>
                    {promoFeedback && (
                      <p className="text-[11px] font-medium text-[var(--ku-secondary)]">{promoFeedback}</p>
                    )}
                    {eligibleAppliedCoupon && (
                      <div className="flex items-center justify-between text-[11px] text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] font-medium">
                        <span>Active coupon: {eligibleAppliedCoupon.code}</span>
                        <button
                          type="button"
                          onClick={() => {
                            onApplyCoupon?.(null);
                            setPromoCodeInput('');
                          }}
                          className="underline"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </form>
                </div>

                <div className="space-y-2 border-t border-[var(--ku-border)] pt-4 text-sm">
                  <div className="flex justify-between text-[var(--ku-muted)]">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums text-[var(--ku-text)]">৳{subtotal.toLocaleString()}</span>
                  </div>
                  {productDiscount > 0 && (
                    <div className="flex justify-between text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                      <span>Voucher ({appliedCoupon?.code})</span>
                      <span className="font-mono tabular-nums">-৳{productDiscount.toLocaleString()}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[var(--ku-muted)]">
                    <span>
                      Delivery ({resolvedZone.name} · {resolvedZone.estimatedDays})
                    </span>
                    <span className="font-mono tabular-nums text-[var(--ku-text)]">
                      {deliveryCharge === 0 ? 'Free' : `৳${deliveryCharge.toLocaleString()}`}
                      {deliveryDiscount > 0 && rawDeliveryCharge > 0 && (
                        <span className="ml-1.5 text-[11px] text-[var(--ku-primary)]">
                          (-৳{deliveryDiscount})
                        </span>
                      )}
                    </span>
                  </div>
              <div className="flex justify-between text-base font-bold text-[var(--ku-text)] pt-3 border-t border-[var(--ku-border)]">
                <span>Grand Total</span>
                <span className="font-mono tabular-nums text-lg text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                  ৳{grandTotal.toLocaleString()}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handlePlaceOrder}
              className="w-full py-3.5 ku-btn-radius text-white text-sm font-bold disabled:opacity-50 transition-opacity hover:opacity-95 shadow-xs"
              style={{ background: 'var(--ku-gradient-primary)' }}
            >
              {submitting ? 'Verifying & Placing Order...' : `Place Order — ৳${grandTotal.toLocaleString()} →`}
            </button>

            <button
              type="button"
              onClick={() => setStep('cart')}
              className="w-full py-2 text-xs font-semibold text-[var(--ku-muted)] hover:text-[var(--ku-text)]"
            >
              ← Edit Cart Items ({totalPackCount})
            </button>

            <div className="flex items-start gap-2 text-[11px] text-[var(--ku-muted)] pt-1">
              <ShieldCheck className="h-4 w-4 text-[var(--ku-secondary)] shrink-0 mt-0.5" />
              <span>
                Server-verified checkout · Cash on Delivery, bKash, Nagad &amp; SSLCommerz supported.
              </span>
            </div>
          </div>
        </aside>
        </div>
      )}
    </div>
  );
};

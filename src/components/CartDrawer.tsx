import React, { useState } from 'react';
import { Minus, Plus, ShoppingBag, Tag, Trash2, Truck, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { CartItem, Coupon, Product, ProductVariant } from '../types.ts';
import { BasketHealthAnalyticsCard } from './OrganicAnalyticsWidgets.tsx';
import { ResilientImage } from './ResilientImage.tsx';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  recentlyViewed: Product[];
  coupons: Coupon[];
  appliedCoupon: Coupon | null;
  freeDeliveryThreshold: number;
  onUpdateQty: (productId: string, variantId: string, delta: number) => void;
  onChangeVariant: (productId: string, oldVariantId: string, newVariant: ProductVariant) => void;
  onRemoveItem: (productId: string, variantId: string) => void;
  onApplyCoupon: (coupon: Coupon | null) => void;
  onQuickAddProduct: (product: Product) => void;
  onViewFullCart?: () => void;
  onProceedCheckout: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  open,
  onClose,
  items,
  recentlyViewed,
  coupons,
  appliedCoupon,
  freeDeliveryThreshold,
  onUpdateQty,
  onChangeVariant,
  onRemoveItem,
  onApplyCoupon,
  onQuickAddProduct,
  onViewFullCart,
  onProceedCheckout,
}) => {
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState('');

  const subtotal = items.reduce((sum, item) => sum + item.variant.salePrice * item.quantity, 0);
  let discount = 0;
  if (appliedCoupon && subtotal >= appliedCoupon.minOrder) {
    discount =
      appliedCoupon.type === 'percentage'
        ? Math.min(
            Math.round((subtotal * appliedCoupon.value) / 100),
            appliedCoupon.maxDiscount || Infinity
          )
        : appliedCoupon.value;
  }
  const progressPct = Math.min(100, Math.round((subtotal / Math.max(1, freeDeliveryThreshold)) * 100));
  const remainingForFree = Math.max(0, freeDeliveryThreshold - subtotal);

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError('');
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    const found = coupons.find((c) => c.code.toUpperCase() === code && c.active);
    if (!found) {
      setCouponError('Invalid or expired coupon code.');
      return;
    }
    if (subtotal < found.minOrder) {
      setCouponError(`Minimum order ৳${found.minOrder.toLocaleString()} required for ${found.code}.`);
      return;
    }
    onApplyCoupon(found);
    setCouponInput('');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[var(--ku-card)] text-[var(--ku-text)] h-full flex flex-col shadow-2xl border-l border-[var(--ku-border)]"
          >
            <div className="px-6 py-4 border-b border-[var(--ku-border)] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-5 w-5 text-[var(--ku-primary)]" />
                <h2 className="text-lg font-display font-semibold">
                  Your Basket ({items.reduce((a, b) => a + b.quantity, 0)})
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close basket"
                className="p-2 rounded-lg text-[var(--ku-muted)] hover:bg-[var(--ku-surface-alt)] hover:text-[var(--ku-text)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Free delivery progress */}
            <div className="px-6 py-3 ku-surface-alt border-b border-[var(--ku-border)]">
              <div className="flex items-center gap-2 text-xs font-medium mb-1.5">
                <Truck className="h-4 w-4 text-[var(--ku-primary)]" />
                {remainingForFree === 0 ? (
                  <span className="text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] font-semibold">
                    Unlocked: Free nationwide delivery on this order
                  </span>
                ) : (
                  <span>
                    Add <strong className="font-mono tabular-nums">৳{remainingForFree.toLocaleString()}</strong> more for free delivery
                  </span>
                )}
              </div>
              <div className="h-1.5 w-full rounded-full bg-stone-200 dark:bg-stone-700 overflow-hidden">
                <div
                  className="h-full bg-[var(--ku-primary)] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Items */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              {items.length === 0 ? (
                <div className="py-16 text-center space-y-3">
                  <ShoppingBag className="h-10 w-10 mx-auto text-[var(--ku-muted)] opacity-50" />
                  <p className="text-sm font-medium">Your organic basket is empty</p>
                  <p className="text-xs text-[var(--ku-muted)]">
                    Explore pure Sundarban honey, Chuadanga Patali Gur, and Ajwa dates.
                  </p>
                </div>
              ) : (
                items.map((item) => (
                  <div
                    key={`${item.product.id}-${item.variant.id}`}
                    className="flex gap-3.5 pb-4 border-b border-[var(--ku-border)]"
                  >
                    <div className="h-20 w-20 rounded-lg ku-surface-alt overflow-hidden shrink-0 border border-[var(--ku-border)]">
                      <ResilientImage
                        src={item.product.images?.[0]}
                        alt={item.product.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold truncate">{item.product.name}</h3>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.product.id, item.variant.id)}
                          aria-label={`Remove ${item.product.name}`}
                          className="text-[var(--ku-muted)] hover:text-rose-600 p-0.5"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {item.product.variants.length > 1 ? (
                        <select
                          aria-label="Select weight"
                          value={item.variant.id}
                          onChange={(e) => {
                            const next = item.product.variants.find((v) => v.id === e.target.value);
                            if (next) onChangeVariant(item.product.id, item.variant.id, next);
                          }}
                          className="mt-1 text-xs border border-[var(--ku-border)] rounded px-2 py-0.5 ku-surface-alt text-[var(--ku-text)]"
                        >
                          {item.product.variants.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.weight} — ৳{v.salePrice}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <p className="text-xs text-[var(--ku-muted)] mt-0.5">{item.variant.weight}</p>
                      )}

                      <div className="mt-2.5 flex items-center justify-between">
                        <div className="inline-flex items-center border border-[var(--ku-border)] rounded-lg">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.product.id, item.variant.id, -1)}
                            aria-label="Decrease quantity"
                            className="p-1.5 text-[var(--ku-muted)] hover:bg-[var(--ku-surface-alt)]"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="px-3 text-xs font-mono tabular-nums font-semibold">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.product.id, item.variant.id, 1)}
                            aria-label="Increase quantity"
                            className="p-1.5 text-[var(--ku-muted)] hover:bg-[var(--ku-surface-alt)]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <span className="text-sm font-mono tabular-nums font-semibold">
                          ৳{(item.variant.salePrice * item.quantity).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}

              {/* Smart Basket Health & Purity Analytics */}
              {items.length > 0 && <BasketHealthAnalyticsCard items={items} />}

              {/* Recently Viewed */}
              {recentlyViewed.length > 0 && (
                <div className="pt-2">
                  <p className="text-xs font-semibold text-[var(--ku-muted)] mb-2.5">Recently Viewed</p>
                  <div className="space-y-2">
                    {recentlyViewed.slice(0, 2).map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-lg ku-surface-alt border border-[var(--ku-border)]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="h-10 w-10 rounded overflow-hidden shrink-0">
                            <ResilientImage src={p.images?.[0]} alt={p.name} className="h-full w-full object-cover" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-medium truncate">{p.name}</p>
                            <p className="text-xs font-mono tabular-nums text-[var(--ku-muted)]">৳{p.salePrice}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onQuickAddProduct(p)}
                          className="text-xs font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] hover:underline whitespace-nowrap shrink-0 px-2"
                        >
                          + Add
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer Totals & Coupon */}
            {items.length > 0 && (
              <div className="p-6 border-t border-[var(--ku-border)] ku-surface-alt space-y-4">
                <form onSubmit={handleApplyCoupon} className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="h-3.5 w-3.5 text-[var(--ku-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="Coupon (e.g. UMMAH15)"
                      className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-[var(--ku-border)] bg-[var(--ku-card)] text-[var(--ku-text)] focus:outline-none focus:border-[var(--ku-primary)]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold ku-btn-radius border border-[var(--ku-border)] bg-[var(--ku-card)] text-[var(--ku-text)] hover:opacity-90 whitespace-nowrap"
                  >
                    Apply
                  </button>
                </form>
                {couponError && <p className="text-xs text-rose-600">{couponError}</p>}
                {appliedCoupon && (
                  <div className="flex items-center justify-between text-xs text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] bg-[var(--ku-primary-soft)] dark:bg-white/10 border border-[var(--ku-primary-soft-border)] dark:border-white/15 px-3 py-2 rounded-lg">
                    <span>
                      Coupon <strong>{appliedCoupon.code}</strong> applied
                    </span>
                    <button
                      type="button"
                      onClick={() => onApplyCoupon(null)}
                      className="underline hover:no-underline"
                    >
                      Remove
                    </button>
                  </div>
                )}

                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between text-[var(--ku-muted)]">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">৳{subtotal.toLocaleString()}</span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                      <span>Discount</span>
                      <span className="font-mono tabular-nums">-৳{discount.toLocaleString()}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-semibold text-base pt-1.5 border-t border-[var(--ku-border)]">
                    <span>Estimated Total</span>
                    <span className="font-mono tabular-nums">৳{Math.max(0, subtotal - discount).toLocaleString()}</span>
                  </div>
                </div>

                <div className="flex gap-2">
                  {onViewFullCart && (
                    <button
                      type="button"
                      onClick={onViewFullCart}
                      className="px-3.5 py-3 ku-btn-radius border border-[var(--ku-border)] bg-[var(--ku-card)] text-xs font-semibold text-[var(--ku-text)] hover:bg-[var(--ku-surface-alt)] whitespace-nowrap"
                    >
                      View Cart
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onProceedCheckout}
                    className="flex-1 py-3 ku-btn-radius text-white text-sm font-semibold transition-opacity hover:opacity-95 shadow-xs"
                    style={{ background: 'var(--ku-gradient-primary)' }}
                  >
                    Proceed to Checkout →
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

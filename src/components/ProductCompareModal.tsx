import React from 'react';
import { ArrowRight, Check, Scale, ShoppingBag, Star, X } from 'lucide-react';
import type { Product, ProductVariant } from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface ProductCompareModalProps {
  open: boolean;
  products: Product[];
  onClose: () => void;
  onRemoveProduct: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product, variant: ProductVariant, qty: number) => void;
}

function getPer100gNumber(product: Product): number | null {
  const v = product.variants?.[0];
  const weight = v?.weight || '500g';
  const price = v?.salePrice ?? product.salePrice;
  const m = weight.trim().toLowerCase().match(/^(\d+(?:\.\d+)?)\s*(kg|g)$/);
  if (!m) return null;
  const qty = Number(m[1]);
  const grams = m[2] === 'kg' ? qty * 1000 : qty;
  if (!grams || grams <= 0) return null;
  return Math.round((price / grams) * 100);
}

export const ProductCompareModal: React.FC<ProductCompareModalProps> = ({
  open,
  products,
  onClose,
  onRemoveProduct,
  onSelectProduct,
  onAddToCart,
}) => {
  if (!open || products.length === 0) return null;

  const p1 = products[0];
  const p2 = products[1];
  const unit1 = p1 ? getPer100gNumber(p1) : null;
  const unit2 = p2 ? getPer100gNumber(p2) : null;

  const specLabels = Array.from(
    new Set([
      ...(p1?.specifications || []).map((s) => s.label),
      ...(p2?.specifications || []).map((s) => s.label),
    ])
  ).slice(0, 5);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Compare two organic products"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-[var(--ku-card)] text-[var(--ku-text)] rounded-2xl border border-[var(--ku-border)] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[var(--ku-border)] flex items-center justify-between bg-[var(--ku-surface-alt)]">
          <div className="flex items-center gap-2">
            <Scale className="h-5 w-5 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]" />
            <div>
              <h2 className="text-base sm:text-lg font-display font-bold text-[var(--ku-text)]">
                Compare Products
              </h2>
              <p className="text-[11px] text-[var(--ku-muted)]">
                Compare price, nutrition, pack weights, and verified ratings
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="p-2 rounded-lg text-[var(--ku-muted)] hover:bg-[var(--ku-primary-soft)] hover:text-[var(--ku-text)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 sm:p-6">
          <div className="grid grid-cols-2 gap-3 sm:gap-6">
            {[p1, p2].map((prod, idx) => {
              if (!prod) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="rounded-2xl border-2 border-dashed border-[var(--ku-border)] bg-[var(--ku-surface-alt)] p-6 flex flex-col items-center justify-center text-center gap-2 min-h-[260px]"
                  >
                    <Scale className="h-8 w-8 text-[var(--ku-muted)] opacity-50" />
                    <p className="text-sm font-semibold text-[var(--ku-text)]">Select a 2nd Product</p>
                    <p className="text-xs text-[var(--ku-muted)] max-w-[200px]">
                      Tap the compare icon on any product card to compare side by side.
                    </p>
                  </div>
                );
              }

              const firstVar: ProductVariant = prod.variants?.[0] || {
                id: `${prod.id}-std`,
                weight: '500g',
                sku: prod.sku,
                regularPrice: prod.regularPrice,
                salePrice: prod.salePrice,
                stock: prod.stock,
              };
              const unitVal = idx === 0 ? unit1 : unit2;
              const otherVal = idx === 0 ? unit2 : unit1;
              const isBetterUnit =
                unitVal !== null && otherVal !== null && unitVal < otherVal;

              return (
                <div
                  key={prod.id}
                  className="rounded-2xl border border-[var(--ku-border)] bg-[var(--ku-card)] overflow-hidden flex flex-col"
                >
                  <div className="relative aspect-[4/3] bg-[var(--ku-surface-alt)]">
                    <ResilientImage
                      src={prod.images?.[0]}
                      alt={prod.name}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => onRemoveProduct(prod.id)}
                      aria-label={`Remove ${prod.name} from compare`}
                      className="absolute top-2.5 right-2.5 h-7 w-7 rounded-full bg-[var(--ku-card)]/95 border border-[var(--ku-border)] flex items-center justify-center text-[var(--ku-muted)] hover:text-rose-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                    {isBetterUnit && (
                      <span
                        className="absolute bottom-2.5 left-2.5 px-2.5 py-0.5 rounded-md text-white text-[10px] font-semibold"
                        style={{ background: 'var(--ku-gradient-primary)' }}
                      >
                        Best Value / 100g
                      </span>
                    )}
                  </div>

                  <div className="p-3.5 sm:p-4 space-y-3 flex-1 flex flex-col">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[var(--ku-muted)]">
                        {prod.categoryName || 'Organic Harvest'}
                      </p>
                      <h3 className="text-sm sm:text-base font-semibold text-[var(--ku-text)] line-clamp-2 mt-0.5">
                        {prod.name}
                      </h3>
                      {prod.bengaliName && (
                        <p className="text-[11px] text-[var(--ku-muted)] line-clamp-1">{prod.bengaliName}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-lg font-mono font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                        ৳{firstVar.salePrice.toLocaleString()}
                      </span>
                      {firstVar.regularPrice > firstVar.salePrice && (
                        <span className="text-xs font-mono text-[var(--ku-muted)] line-through">
                          ৳{firstVar.regularPrice.toLocaleString()}
                        </span>
                      )}
                      {unitVal !== null && (
                        <span className="text-[11px] font-mono text-[var(--ku-muted)]">
                          (৳{unitVal}/100g)
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-xs border-y border-[var(--ku-border)] py-2">
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-[var(--ku-text)]">
                        <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                        {prod.rating.toFixed(1)} ({prod.reviewCount})
                      </span>
                      <span className={prod.stock > 0 ? 'text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] font-medium' : 'text-rose-700'}>
                        {prod.stock > 0 ? `${prod.stock} in stock` : 'Out of stock'}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <p className="font-semibold text-[var(--ku-text)]">Pack Sizes:</p>
                      <p className="text-[var(--ku-muted)] font-mono text-[11px]">
                        {(prod.variants || [firstVar]).map((v) => `${v.weight} (৳${v.salePrice})`).join(' · ')}
                      </p>
                    </div>

                    {prod.benefits && prod.benefits.length > 0 && (
                      <ul className="space-y-1 text-[11px] text-[var(--ku-muted)]">
                        {prod.benefits.slice(0, 2).map((b, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <Check className="h-3.5 w-3.5 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] shrink-0 mt-0.5" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="mt-auto pt-3 flex flex-col sm:flex-row gap-2">
                      <button
                        type="button"
                        disabled={prod.stock <= 0}
                        onClick={() => {
                          onAddToCart(prod, firstVar, 1);
                          onClose();
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-40 transition"
                        style={{ background: 'var(--ku-gradient-primary)' }}
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        Add to Cart
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProduct(prod);
                          onClose();
                        }}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--ku-border)] px-3 py-2 text-xs font-semibold text-[var(--ku-text)] hover:bg-[var(--ku-surface-alt)]"
                      >
                        Details
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Spec Comparison Table */}
          {p1 && p2 && specLabels.length > 0 && (
            <div className="mt-6 border border-[var(--ku-border)] rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-[var(--ku-surface-alt)] border-b border-[var(--ku-border)]">
                  <tr>
                    <th className="px-3.5 py-2.5 text-left font-semibold text-[var(--ku-muted)] w-1/4">
                      Specification
                    </th>
                    <th className="px-3.5 py-2.5 text-left font-semibold text-[var(--ku-text)] w-[37.5%]">
                      {p1.name}
                    </th>
                    <th className="px-3.5 py-2.5 text-left font-semibold text-[var(--ku-text)] w-[37.5%]">
                      {p2.name}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ku-border)]">
                  {specLabels.map((label) => (
                    <tr key={label}>
                      <td className="px-3.5 py-2.5 font-medium text-[var(--ku-muted)] bg-[var(--ku-surface-alt)]/50">
                        {label}
                      </td>
                      <td className="px-3.5 py-2.5 text-[var(--ku-text)]">
                        {p1.specifications?.find((s) => s.label === label)?.value || '—'}
                      </td>
                      <td className="px-3.5 py-2.5 text-[var(--ku-text)]">
                        {p2.specifications?.find((s) => s.label === label)?.value || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

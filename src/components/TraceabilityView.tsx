import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Camera,
  FlaskConical,
  MapPin,
  PackageCheck,
  Printer,
  QrCode,
  ScanLine,
  Search,
  ShieldCheck,
  ShoppingBag,
  UserCheck,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { Product, ProductBatch } from '../types.ts';
import {
  computeProductLabProfile,
  NutritionalRadarChart,
  OriginRouteMapSvg,
} from './OrganicAnalyticsWidgets.tsx';
import { ResilientImage } from './ResilientImage.tsx';

interface TraceabilityViewProps {
  batches: ProductBatch[];
  products?: Product[];
  initialBatchCode?: string;
  onSelectProduct?: (product: Product) => void;
}

export const TraceabilityView: React.FC<TraceabilityViewProps> = ({
  batches,
  products = [],
  initialBatchCode = '',
  onSelectProduct,
}) => {
  const [query, setQuery] = useState(initialBatchCode || batches[0]?.batchNumber || '');
  const [selected, setSelected] = useState<ProductBatch | null>(
    batches.find((b) => b.batchNumber.toLowerCase() === (initialBatchCode || '').toLowerCase()) ||
      batches[0] ||
      null
  );
  const [notFound, setNotFound] = useState(false);
  const [scanMode, setScanMode] = useState(false);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    setNotFound(false);
    const cleaned = query.trim().toLowerCase();
    const match = batches.find((b) => b.batchNumber.toLowerCase() === cleaned);
    if (match) {
      setSelected(match);
    } else {
      setSelected(null);
      setNotFound(true);
    }
  };

  const qrValue = selected
    ? `${window.location.origin}/?trace=${encodeURIComponent(selected.batchNumber)}`
    : window.location.origin;

  const matchedProduct = useMemo(() => {
    if (!selected) return null;
    return (
      products.find((p) => p.id === selected.productId) ||
      products.find((p) => p.name.toLowerCase() === selected.productName.toLowerCase()) ||
      null
    );
  }, [selected, products]);

  const syntheticProduct: Product | null = useMemo(() => {
    if (matchedProduct) return matchedProduct;
    if (!selected) return null;
    return {
      id: selected.productId || selected.id,
      name: selected.productName,
      slug: selected.batchNumber.toLowerCase(),
      categoryId: selected.productName.toLowerCase().includes('honey')
        ? 'cat-honey'
        : selected.productName.toLowerCase().includes('gur') || selected.productName.toLowerCase().includes('jaggery')
        ? 'cat-jaggery'
        : selected.productName.toLowerCase().includes('date') || selected.productName.toLowerCase().includes('ajwa')
        ? 'cat-dates'
        : selected.productName.toLowerCase().includes('ghee')
        ? 'cat-ghee'
        : 'cat-general',
      sku: selected.batchNumber,
      images: [],
      variants: [],
      regularPrice: 0,
      salePrice: 0,
      stock: 1,
      rating: 5,
      reviewCount: 0,
      featured: false,
      bestSeller: false,
      newArrival: false,
      isCombo: false,
      published: true,
    };
  }, [matchedProduct, selected]);

  const labProfile = syntheticProduct ? computeProductLabProfile(syntheticProduct) : null;

  const handleSimulateScan = (batch: ProductBatch) => {
    setQuery(batch.batchNumber);
    setSelected(batch);
    setNotFound(false);
    setScanMode(false);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="max-w-2xl space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--ku-secondary)]">
            Batch QR &amp; Lab Transparency
          </p>
          <h1 className="text-3xl sm:text-4xl font-display font-semibold text-[var(--ku-text)] text-balance">
            Verify Harvest Origin &amp; Lab Certificate
          </h1>
          <p className="text-sm sm:text-base text-[var(--ku-muted)] leading-relaxed">
            Every Khidmatul Ummah Shop jar carries a unique batch QR code linking directly to its harvest collective, lab assay scorecard, nutritional density profile, and packaging date.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setScanMode((s) => !s)}
          className={`inline-flex items-center gap-2 px-4 py-2.5 ku-btn-radius border text-xs font-semibold transition-colors whitespace-nowrap self-start ${
            scanMode
              ? 'bg-[var(--ku-primary)] border-[var(--ku-primary)] text-white'
              : 'bg-[var(--ku-card)] border-[var(--ku-border)] text-[var(--ku-text)] hover:border-[var(--ku-primary)]'
          }`}
        >
          <ScanLine className="h-4 w-4" />
          {scanMode ? 'Close QR Viewfinder' : 'Scan Harvest QR Frame'}
        </button>
      </div>

      {/* Interactive QR Scanner Viewfinder */}
      {scanMode && (
        <div className="ku-surface-card border border-[var(--ku-primary)]/40 rounded-2xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-5 flex flex-col items-center">
            <div className="relative h-56 w-56 rounded-2xl bg-[#081149] dark:bg-[#0B1117] flex flex-col items-center justify-center p-5 text-white overflow-hidden border border-white/15">
              {/* Viewfinder corner reticles */}
              <span className="absolute top-3 left-3 h-5 w-5 border-t-2 border-l-2 border-[var(--ku-accent)] rounded-tl-sm" />
              <span className="absolute top-3 right-3 h-5 w-5 border-t-2 border-r-2 border-[var(--ku-accent)] rounded-tr-sm" />
              <span className="absolute bottom-3 left-3 h-5 w-5 border-b-2 border-l-2 border-[var(--ku-accent)] rounded-bl-sm" />
              <span className="absolute bottom-3 right-3 h-5 w-5 border-b-2 border-r-2 border-[var(--ku-accent)] rounded-br-sm" />
              <div className="absolute inset-x-4 top-1/2 h-0.5 bg-[var(--ku-accent)]/75 shadow-[0_0_8px_rgba(213,168,71,0.85)]" />

              <Camera className="h-8 w-8 text-white/75 mb-2" />
              <p className="text-xs font-semibold text-center">Align Jar QR Label Inside Frame</p>
              <p className="text-[10px] text-white/65 text-center mt-1">
                Or select a lot on the right for instant verification
              </p>
            </div>
          </div>

          <div className="md:col-span-7 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--ku-secondary)]">
              Instant QR Lot Simulation
            </p>
            <h2 className="text-lg font-display font-semibold text-[var(--ku-text)]">
              Tap Any Active Harvest QR to Decode &amp; Inspect
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {batches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => handleSimulateScan(b)}
                  className="text-left p-3 rounded-xl ku-surface-alt border border-[var(--ku-border)] hover:border-[var(--ku-primary)] transition-colors flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-mono font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] truncate">
                      {b.batchNumber}
                    </p>
                    <p className="text-xs text-[var(--ku-text)] truncate mt-0.5">{b.productName}</p>
                  </div>
                  <QrCode className="h-4 w-4 text-[var(--ku-muted)] shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Lookup Bar */}
      <form onSubmit={handleLookup} className="flex flex-col sm:flex-row gap-3 max-w-xl">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-[var(--ku-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Enter Batch Number (e.g. BATCH-SH-2026-01)"
            className="w-full pl-10 pr-4 py-3 rounded-lg border border-[var(--ku-border)] bg-[var(--ku-card)] text-[var(--ku-text)] text-sm font-mono focus:outline-none focus:border-[var(--ku-primary)]"
          />
        </div>
        <button
          type="submit"
          className="px-6 py-3 ku-btn-radius bg-[var(--ku-primary)] text-white text-sm font-semibold hover:opacity-95 whitespace-nowrap"
        >
          Verify Batch
        </button>
      </form>

      {/* Quick Select Sample Batches */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-[var(--ku-muted)] font-medium">Active harvest lots:</span>
        {batches.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => {
              setQuery(b.batchNumber);
              setSelected(b);
              setNotFound(false);
            }}
            className={`px-3 py-1.5 rounded-lg border font-mono transition-colors ${
              selected?.id === b.id
                ? 'border-[var(--ku-primary)] bg-[var(--ku-primary)] text-white'
                : 'border-[var(--ku-border)] bg-[var(--ku-card)] text-[var(--ku-text)] hover:border-[var(--ku-primary)]/40'
            }`}
          >
            {b.batchNumber}
          </button>
        ))}
      </div>

      {notFound && (
        <div className="p-6 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-sm text-rose-800 dark:text-rose-200">
          No batch record matched <strong className="font-mono">{query}</strong>. Check the label on your jar or select one of the active batches above.
        </div>
      )}

      {selected && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start ku-surface-card border border-[var(--ku-border)] rounded-2xl p-6 sm:p-8">
            <div className="lg:col-span-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--ku-border)] pb-5">
                <div className="flex items-center gap-3.5 min-w-0">
                  {matchedProduct?.images?.[0] && (
                    <div className="h-14 w-14 rounded-xl overflow-hidden bg-[var(--ku-primary-soft)] dark:bg-slate-800 border border-[var(--ku-border)] shrink-0">
                      <ResilientImage
                        src={matchedProduct.images[0]}
                        alt={selected.productName}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-mono text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] font-semibold">
                      {selected.batchNumber}
                    </p>
                    <h2 className="text-xl sm:text-2xl font-display font-semibold text-[var(--ku-text)] mt-0.5 truncate">
                      {selected.productName}
                    </h2>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                    <ShieldCheck className="h-4 w-4" />
                    <span>{selected.verified ? 'Verified Lab & Harvest Lot' : 'Pending Audit'}</span>
                  </div>
                  {matchedProduct && onSelectProduct && (
                    <button
                      type="button"
                      onClick={() => onSelectProduct(matchedProduct)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 ku-btn-radius bg-[var(--ku-primary)] text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      Order This Harvest
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
                <div className="flex items-start gap-3">
                  <MapPin className="h-4 w-4 text-[var(--ku-primary)] mt-0.5 shrink-0" />
                  <div>
                    <span className="text-xs text-[var(--ku-muted)] block">Harvest Origin</span>
                    <span className="font-medium text-[var(--ku-text)]">{selected.origin}</span>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <UserCheck className="h-4 w-4 text-[var(--ku-primary)] mt-0.5 shrink-0" />
                  <div>
                    <span className="text-xs text-[var(--ku-muted)] block">Producer / Cooperative</span>
                    <span className="font-medium text-[var(--ku-text)]">{selected.supplierName}</span>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Calendar className="h-4 w-4 text-[var(--ku-primary)] mt-0.5 shrink-0" />
                  <div>
                    <span className="text-xs text-[var(--ku-muted)] block">Harvest / Production Timestamp</span>
                    <span className="font-mono tabular-nums font-medium text-[var(--ku-text)]">
                      {selected.productionDate}
                    </span>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <PackageCheck className="h-4 w-4 text-[var(--ku-primary)] mt-0.5 shrink-0" />
                  <div>
                    <span className="text-xs text-[var(--ku-muted)] block">Packaging &amp; Best Before</span>
                    <span className="font-mono tabular-nums font-medium text-[var(--ku-text)]">
                      {selected.packagingDate} → {selected.expiryDate}
                    </span>
                  </div>
                </div>
              </div>

              {selected.notes && (
                <div className="p-4 rounded-xl ku-surface-alt border border-[var(--ku-border)] text-sm text-[var(--ku-text)] leading-relaxed">
                  <span className="text-xs font-semibold text-[var(--ku-muted)] block mb-1">
                    Handling &amp; Quality Inspection Notes
                  </span>
                  {selected.notes}
                </div>
              )}

              {/* Lab Certificate Scorecard */}
              {labProfile && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  {labProfile.labChecks.map((chk) => (
                    <div
                      key={chk.label}
                      className="p-3 rounded-xl ku-surface-alt border border-[var(--ku-border)] space-y-1"
                    >
                      <span className="text-[11px] text-[var(--ku-muted)] block">{chk.label}</span>
                      <span className="font-mono text-xs font-bold text-[var(--ku-text)] block">
                        {chk.value}
                      </span>
                      <span className="text-[10px] font-semibold text-[var(--ku-secondary)] uppercase tracking-wider block">
                        {chk.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* QR Label Card */}
            <div className="lg:col-span-4 flex flex-col items-center text-center p-6 rounded-xl ku-surface-alt border border-[var(--ku-border)] space-y-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ku-text)]">
                <QrCode className="h-4 w-4 text-[var(--ku-primary)]" />
                <span>Scannable Batch Certificate</span>
              </div>
              <div className="p-4 bg-white rounded-xl border border-stone-200">
                <QRCodeSVG value={qrValue} size={164} level="M" fgColor="var(--ku-primary)" />
              </div>
              <p className="text-xs font-mono text-[var(--ku-muted)]">{selected.batchNumber}</p>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 ku-btn-radius border border-[var(--ku-border)] bg-[var(--ku-card)] text-xs font-semibold text-[var(--ku-text)] hover:opacity-90 no-print"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Batch Certificate
              </button>
            </div>
          </div>

          {/* Nutritional Radar & Origin Route Analytics for Verified Batch */}
          {labProfile && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-6 ku-surface-card border border-[var(--ku-border)] rounded-2xl p-6 space-y-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--ku-secondary)]">
                  <FlaskConical className="h-4 w-4" />
                  Batch Nutritional Scorecard
                </div>
                <NutritionalRadarChart
                  metrics={labProfile.radarMetrics}
                  purityScore={labProfile.purityScore}
                />
              </div>

              <div className="lg:col-span-6">
                <OriginRouteMapSvg
                  originLabel={selected.origin}
                  sortingHub={labProfile.routeNodes.sortingHub}
                  dispatchHub="Verified Customer Parcel"
                  distanceKm={labProfile.routeNodes.distanceKm}
                  collectiveName={selected.supplierName}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};


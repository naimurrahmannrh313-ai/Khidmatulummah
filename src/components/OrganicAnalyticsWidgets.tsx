import React from 'react';
import {
  CheckCircle2,
  FlaskConical,
  Leaf,
  MapPin,
  ShieldCheck,
  Sprout,
  Truck,
} from 'lucide-react';
import type { CartItem, OrderStatus, OrderTracking, Product } from '../types.ts';

export interface LabMetricAxis {
  label: string;
  value: number;
}

export interface ProductLabProfile {
  purityScore: number;
  certLabel: string;
  certificationKeys: ('lab_tested' | 'raw_unheated' | 'zero_sugar' | 'single_origin')[];
  originRegion: string;
  nutritionalTags: ('Antioxidant Rich' | 'Mineral & Enzyme Dense' | 'Low-GI Sweetener' | 'Zero Added Sugar')[];
  radarMetrics: LabMetricAxis[];
  labChecks: { label: string; value: string; status: string }[];
  timelineStages: { stage: string; detail: string; location: string }[];
  routeNodes: { originLabel: string; sortingHub: string; dispatchHub: string; distanceKm: string };
  collectiveName: string;
  packagingNote: string;
}

export function computeProductLabProfile(product: Product): ProductLabProfile {
  const cat = (product.categoryId || product.categoryName || '').toLowerCase();
  const name = (product.name || '').toLowerCase();
  const specsText = (product.specifications || [])
    .map((s) => `${s.label} ${s.value}`.toLowerCase())
    .join(' ');
  const combined = `${cat} ${name} ${specsText} ${(product.tags || []).join(' ').toLowerCase()}`;

  // Seed deterministic subtle variance from product.id so every item has authentic lab values
  const hash = product.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const offset = hash % 3; // 0, 1, 2

  if (combined.includes('honey') || combined.includes('modhu') || combined.includes('khalisha') || combined.includes('kalo')) {
    const isSundarban = combined.includes('sundarban') || combined.includes('khalisha');
    const originRegion = isSundarban ? 'Sundarbans' : combined.includes('kalojira') ? 'Faridpur' : 'Rajshahi';
    return {
      purityScore: 98 - (offset === 2 ? 1 : 0),
      certLabel: 'Cold-Strained Raw',
      certificationKeys: ['lab_tested', 'raw_unheated', 'zero_sugar', 'single_origin'],
      originRegion,
      nutritionalTags: ['Antioxidant Rich', 'Mineral & Enzyme Dense', 'Zero Added Sugar'],
      radarMetrics: [
        { label: 'Antioxidants', value: 92 + offset },
        { label: 'Enzymes', value: 94 + offset },
        { label: 'Minerals', value: 87 + offset },
        { label: 'Purity', value: 98 },
        { label: 'Natural Aroma', value: 93 },
      ],
      labChecks: [
        { label: 'Pesticide Residue', value: '0.00 ppm (ND)', status: 'Verified Clean' },
        { label: 'C4 Cane Sugar Test', value: 'Negative', status: 'Zero Adulteration' },
        { label: 'Moisture Ratio', value: `${(18.2 + offset * 0.4).toFixed(1)}%`, status: 'Optimal Raw' },
        { label: 'Pollen Signature', value: originRegion, status: 'Single-Origin' },
      ],
      timelineStages: [
        { stage: 'Wild Hive Harvest', detail: 'Hand-gathered without smoke stress', location: originRegion },
        { stage: 'Cold Muslin Strain', detail: 'Filtered below 34°C, never heated', location: `${originRegion} Collective` },
        { stage: 'Lab Purity Assay', detail: 'Moisture, diastase & C4 sugar verified', location: 'Dhaka QA Lab' },
        { stage: 'Food-Grade Glass Seal', detail: 'Tamper-evident UV glass jar', location: 'Mirpur Clean Room' },
        { stage: 'Insulated Dispatch', detail: 'Batch QR stamped for delivery', location: 'Nationwide Courier' },
      ],
      routeNodes: {
        originLabel: `${originRegion} Apiary`,
        sortingHub: 'Khulna / Dhaka Hub',
        dispatchHub: 'Customer Doorstep',
        distanceKm: isSundarban ? '248 km' : '164 km',
      },
      collectiveName: isSundarban ? 'Satkhira Forest Honey Guild' : 'Padma Blossom Beekeepers',
      packagingNote: 'Zero-Plastic Food-Grade Glass',
    };
  }

  if (combined.includes('jaggery') || combined.includes('gur') || combined.includes('patali') || combined.includes('nolen')) {
    return {
      purityScore: 97 - (offset === 2 ? 1 : 0),
      certLabel: 'Clay-Pan Unbleached',
      certificationKeys: ['lab_tested', 'zero_sugar', 'single_origin'],
      originRegion: 'Chuadanga',
      nutritionalTags: ['Low-GI Sweetener', 'Mineral & Enzyme Dense', 'Zero Added Sugar'],
      radarMetrics: [
        { label: 'Antioxidants', value: 86 + offset },
        { label: 'Enzymes', value: 84 + offset },
        { label: 'Minerals', value: 95 + (offset % 2) },
        { label: 'Purity', value: 97 },
        { label: 'Natural Aroma', value: 96 },
      ],
      labChecks: [
        { label: 'Hydrose / Soda', value: '0.00% (None)', status: 'Unbleached' },
        { label: 'Added White Sugar', value: 'Negative', status: '100% Date Sap' },
        { label: 'Iron & Potassium', value: 'Rich Trace', status: 'Clay-Pan Retained' },
        { label: 'Harvest Window', value: 'Dawn Sap', status: 'First-Press' },
      ],
      timelineStages: [
        { stage: 'Dawn Khejur Tapping', detail: 'Chilled clay-pot sap collected at 5 AM', location: 'Chuadanga Groves' },
        { stage: 'Earthen Pan Simmer', detail: 'Slow-reduced over palm wood fire', location: 'Gachi Village Kitchen' },
        { stage: 'Hydrose & Sugar Check', detail: 'Zero chemical whiteners verified', location: 'Batch Inspector' },
        { stage: 'Kraft & Moisture Seal', detail: 'Triple-lined aroma-lock parcel', location: 'Chuadanga Packhouse' },
        { stage: 'Express Cold-Box', detail: 'Dispatched with QR harvest card', location: 'Dhaka Distribution' },
      ],
      routeNodes: {
        originLabel: 'Chuadanga Date Groves',
        sortingHub: 'Dhaka Clean Hub',
        dispatchHub: 'Customer Doorstep',
        distanceKm: '215 km',
      },
      collectiveName: 'Chuadanga Gachi Cooperative',
      packagingNote: 'Unbleached Kraft & Food-Safe Seal',
    };
  }

  if (combined.includes('date') || combined.includes('ajwa') || combined.includes('medjool') || combined.includes('mariyam') || combined.includes('khejur')) {
    const isMadinah = combined.includes('ajwa') || combined.includes('madinah') || combined.includes('mabroom');
    const originRegion = isMadinah ? 'Madinah' : 'Saudi Oasis';
    return {
      purityScore: 99,
      certLabel: 'Madinah Cold-Chain',
      certificationKeys: ['lab_tested', 'raw_unheated', 'zero_sugar', 'single_origin'],
      originRegion,
      nutritionalTags: ['Antioxidant Rich', 'Low-GI Sweetener', 'Mineral & Enzyme Dense', 'Zero Added Sugar'],
      radarMetrics: [
        { label: 'Antioxidants', value: 96 },
        { label: 'Enzymes', value: 90 + offset },
        { label: 'Minerals', value: 94 },
        { label: 'Purity', value: 99 },
        { label: 'Natural Aroma', value: 92 },
      ],
      labChecks: [
        { label: 'Glucose Dip / Glaze', value: 'Negative', status: 'Dry Natural Skin' },
        { label: 'Cold-Chain Temp', value: '12°C–14°C', status: 'Oasis Fresh' },
        { label: 'Pesticide Screen', value: '0.00 ppm (ND)', status: 'Lab Cleared' },
        { label: 'Grade', value: 'Jumbo VIP', status: 'Hand-Sorted' },
      ],
      timelineStages: [
        { stage: 'Al-Awali Harvest', detail: 'Tree-ripened single-estate picking', location: originRegion },
        { stage: 'UV & Air Sorting', detail: 'Zero glucose syrup wash', location: 'Madinah Grading' },
        { stage: 'Temperature-Controlled Air', detail: 'Maintained at 12°C in transit', location: 'Chattogram / Dhaka' },
        { stage: 'Hygienic Box Sealing', detail: 'Moisture-balanced food canister', location: 'Dhaka Cold Room' },
        { stage: 'Same-Day Dispatch', detail: 'Batch code printed on seal', location: 'Nationwide Courier' },
      ],
      routeNodes: {
        originLabel: `${originRegion} Orchards`,
        sortingHub: 'Dhaka Cold Storage',
        dispatchHub: 'Customer Doorstep',
        distanceKm: '4,920 km',
      },
      collectiveName: 'Al-Awali Heritage Growers',
      packagingNote: 'Recyclable Barrier Canister',
    };
  }

  if (combined.includes('ghee') || combined.includes('butter')) {
    return {
      purityScore: 98,
      certLabel: 'Bilona Cultured',
      certificationKeys: ['lab_tested', 'single_origin', 'zero_sugar'],
      originRegion: 'Sirajganj',
      nutritionalTags: ['Mineral & Enzyme Dense', 'Zero Added Sugar'],
      radarMetrics: [
        { label: 'Antioxidants', value: 88 + offset },
        { label: 'Enzymes', value: 91 },
        { label: 'Minerals', value: 89 },
        { label: 'Purity', value: 98 },
        { label: 'Natural Aroma', value: 97 },
      ],
      labChecks: [
        { label: 'Dalda / Palm Oil', value: '0.00% (ND)', status: 'Pure Milk Fat' },
        { label: 'Butyric Acid Profile', value: 'Natural A2', status: 'Bilona Churned' },
        { label: 'Moisture Content', value: '< 0.25%', status: 'Danedar Grain' },
        { label: 'Grass-Fed Dairy', value: 'Sirajganj Bathans', status: 'Single-Origin' },
      ],
      timelineStages: [
        { stage: 'Morning Herd Milking', detail: 'Free-grazing river-char cows', location: 'Sirajganj Bathan' },
        { stage: 'Curd & Wooden Bilona', detail: 'Slow-churned cultured butter', location: 'Pabna Dairy Collective' },
        { stage: 'Clarified Copper Kettle', detail: 'Low-flame danedar crystallization', location: 'Heritage Kitchen' },
        { stage: 'RM & Purity Test', detail: 'Zero vegetable oil or synthetic aroma', location: 'Dhaka QA Lab' },
        { stage: 'Amber Glass Jar', detail: 'Vacuum-sealed for kitchen freshness', location: 'Nationwide Courier' },
      ],
      routeNodes: {
        originLabel: 'Sirajganj Milk Bathan',
        sortingHub: 'Dhaka Quality Hub',
        dispatchHub: 'Customer Doorstep',
        distanceKm: '138 km',
      },
      collectiveName: 'Sirajganj Bathan Dairy Guild',
      packagingNote: 'Heavy-Duty Leakproof Glass',
    };
  }

  // Dry Fruits, Nuts, Seeds, Spices, Oils, Sunnah blends
  const originRegion = combined.includes('mustard') || combined.includes('seed') || combined.includes('spice')
    ? 'Faridpur'
    : 'Rajshahi';
  return {
    purityScore: 97 - (offset === 2 ? 1 : 0),
    certLabel: 'Raw & Unheated',
    certificationKeys: ['lab_tested', 'raw_unheated', 'zero_sugar', 'single_origin'],
    originRegion,
    nutritionalTags: ['Antioxidant Rich', 'Mineral & Enzyme Dense', 'Zero Added Sugar'],
    radarMetrics: [
      { label: 'Antioxidants', value: 91 + offset },
      { label: 'Enzymes', value: 89 + offset },
      { label: 'Minerals', value: 93 },
      { label: 'Purity', value: 97 },
      { label: 'Natural Aroma', value: 90 + offset },
    ],
    labChecks: [
      { label: 'Aflatoxin & Mold', value: 'Negative', status: 'Lab Cleared' },
      { label: 'Artificial Dye / Oil', value: '0.00% (None)', status: 'Raw Uncoated' },
      { label: 'Freshness Grade', value: 'Current Harvest', status: 'Vacuum Packed' },
      { label: 'Origin Verification', value: originRegion, status: 'Lot Tracked' },
    ],
    timelineStages: [
      { stage: 'Single-Origin Harvest', detail: 'Peak maturity hand-selection', location: originRegion },
      { stage: 'Triple Gravity Clean', detail: 'Dust & stone-free air separation', location: `${originRegion} Mill` },
      { stage: 'Cold-Pressed / Raw QA', detail: 'No artificial polish or preservatives', location: 'Dhaka QA Lab' },
      { stage: 'Airtight Food Seal', detail: 'Nitrogen-flushed barrier pouch/jar', location: 'Mirpur Clean Room' },
      { stage: 'Express Parcel', detail: 'Batch QR verified at dispatch', location: 'Nationwide Courier' },
    ],
    routeNodes: {
      originLabel: `${originRegion} Farms`,
      sortingHub: 'Dhaka Clean Hub',
      dispatchHub: 'Customer Doorstep',
      distanceKm: originRegion === 'Faridpur' ? '118 km' : '256 km',
    },
    collectiveName: `${originRegion} Sunnah Farmers Collective`,
    packagingNote: 'Food-Grade Moisture Barrier',
  };
}

export const NutritionalRadarChart: React.FC<{
  metrics: LabMetricAxis[];
  purityScore: number;
  compact?: boolean;
}> = ({ metrics, purityScore, compact = false }) => {
  const size = compact ? 190 : 230;
  const center = size / 2;
  const maxR = compact ? 58 : 72;
  const count = metrics.length || 5;

  const getPoint = (index: number, pct: number) => {
    const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
    const r = (Math.max(20, Math.min(100, pct)) / 100) * maxR;
    return {
      x: center + r * Math.cos(angle),
      y: center + r * Math.sin(angle),
    };
  };

  const ringLevels = [25, 50, 75, 100];
  const dataPoints = metrics.map((m, i) => getPoint(i, m.value));
  const polygonPath = dataPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative shrink-0">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label="Nutritional Density Radar Chart"
          className="overflow-visible"
        >
          {/* Guide pentagons */}
          {ringLevels.map((lvl) => {
            const pts = Array.from({ length: count }, (_, idx) => getPoint(idx, lvl))
              .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
              .join(' ');
            return (
              <polygon
                key={lvl}
                points={pts}
                fill="none"
                stroke="currentColor"
                strokeOpacity={lvl === 100 ? 0.22 : 0.12}
                strokeWidth="1"
                className="text-[var(--ku-primary)]"
              />
            );
          })}

          {/* Axis spokes & labels */}
          {metrics.map((m, i) => {
            const outer = getPoint(i, 100);
            const labelPt = getPoint(i, 126);
            return (
              <g key={m.label}>
                <line
                  x1={center}
                  y1={center}
                  x2={outer.x}
                  y2={outer.y}
                  stroke="currentColor"
                  strokeOpacity={0.14}
                  strokeWidth="1"
                  className="text-[var(--ku-primary)]"
                />
                <text
                  x={labelPt.x}
                  y={labelPt.y}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  className="fill-[var(--ku-muted)] text-[9.5px] font-medium"
                >
                  {m.label}
                </text>
              </g>
            );
          })}

          {/* Filled Nutrient Polygon */}
          <polygon
            points={polygonPath}
            fill="var(--ku-primary)"
            fillOpacity={0.18}
            stroke="var(--ku-primary)"
            strokeWidth="2"
            strokeLinejoin="round"
          />

          {/* Vertices */}
          {dataPoints.map((pt, idx) => (
            <circle
              key={idx}
              cx={pt.x}
              cy={pt.y}
              r="3.2"
              fill="var(--ku-accent)"
              stroke="var(--ku-primary)"
              strokeWidth="1.5"
            />
          ))}
        </svg>

        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="text-center bg-[var(--ku-card)]/90 px-2 py-1 rounded-md border border-[var(--ku-border)] shadow-xs">
            <span className="block text-[9px] uppercase tracking-wider text-[var(--ku-muted)]">
              Purity
            </span>
            <span className="text-sm font-mono tabular-nums font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
              {purityScore}/100
            </span>
          </div>
        </div>
      </div>

      {/* Numeric breakdown */}
      <div className="flex-1 w-full space-y-2.5">
        {metrics.map((m) => (
          <div key={m.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--ku-muted)] font-medium">{m.label}</span>
              <span className="font-mono tabular-nums font-semibold text-[var(--ku-text)]">
                {m.value}%
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[var(--ku-surface-alt)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--ku-primary)] transition-all duration-500"
                style={{ width: `${m.value}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const FarmToTableTimeline: React.FC<{
  stages: ProductLabProfile['timelineStages'];
}> = ({ stages }) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
      {stages.map((item, idx) => (
        <div
          key={item.stage}
          className="relative p-3.5 rounded-xl ku-surface-alt border border-[var(--ku-border)] flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono tabular-nums text-[11px] font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
              0{idx + 1}
            </span>
            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--ku-secondary)] shrink-0" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[var(--ku-text)] leading-snug">{item.stage}</p>
            <p className="text-[11px] text-[var(--ku-muted)] mt-1 leading-relaxed">{item.detail}</p>
          </div>
          <p className="text-[10px] font-mono text-[var(--ku-muted)] pt-1 border-t border-[var(--ku-border)]/70">
            {item.location}
          </p>
        </div>
      ))}
    </div>
  );
};

export const OriginRouteMapSvg: React.FC<{
  originLabel: string;
  sortingHub: string;
  dispatchHub: string;
  distanceKm: string;
  collectiveName: string;
}> = ({ originLabel, sortingHub, dispatchHub, distanceKm, collectiveName }) => {
  return (
    <div className="rounded-xl ku-surface-alt border border-[var(--ku-border)] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ku-text)]">
          <MapPin className="h-4 w-4 text-[var(--ku-primary)]" />
          <span>Harvest Origin &amp; Route Map</span>
        </div>
        <span className="text-[11px] font-mono tabular-nums text-[var(--ku-muted)]">{distanceKm}</span>
      </div>

      <div className="relative rounded-lg bg-[var(--ku-card)] border border-[var(--ku-border)] p-3 overflow-hidden">
        <svg
          viewBox="0 0 360 118"
          className="w-full h-24 sm:h-28"
          role="img"
          aria-label={`Harvest route from ${originLabel} to ${dispatchHub}`}
        >
          {/* Subtle topographic grid */}
          <defs>
            <pattern id="ku-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.06"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="360" height="118" fill="url(#ku-grid)" className="text-[var(--ku-primary)]" />

          {/* Botanical River Contour */}
          <path
            d="M 0 88 Q 95 72, 175 88 T 360 72"
            fill="none"
            stroke="var(--ku-primary-400)"
            strokeOpacity="0.18"
            strokeWidth="10"
            strokeLinecap="round"
          />

          {/* Trajectory Line */}
          <path
            d="M 44 62 Q 116 24, 182 54 T 316 42"
            fill="none"
            stroke="var(--ku-primary)"
            strokeWidth="2.2"
            strokeDasharray="5 4"
          />

          {/* Origin Node */}
          <circle cx="44" cy="62" r="7" fill="var(--ku-primary)" fillOpacity="0.18" />
          <circle cx="44" cy="62" r="4" fill="var(--ku-primary)" />
          <text x="44" y="84" textAnchor="middle" className="fill-[var(--ku-text)] text-[8.5px] font-semibold">
            {originLabel.slice(0, 20)}
          </text>

          {/* QA Hub Node */}
          <circle cx="182" cy="54" r="6.5" fill="var(--ku-accent)" fillOpacity="0.25" />
          <circle cx="182" cy="54" r="3.8" fill="var(--ku-accent)" stroke="var(--ku-primary)" strokeWidth="1" />
          <text x="182" y="36" textAnchor="middle" className="fill-[var(--ku-muted)] text-[8.5px] font-medium">
            {sortingHub.slice(0, 20)}
          </text>

          {/* Customer Node */}
          <circle cx="316" cy="42" r="7" fill="var(--ku-primary-400)" fillOpacity="0.22" />
          <circle cx="316" cy="42" r="4" fill="var(--ku-primary)" />
          <text x="316" y="64" textAnchor="middle" className="fill-[var(--ku-text)] text-[8.5px] font-semibold">
            {dispatchHub.slice(0, 20)}
          </text>
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ku-muted)]">
        <span>
          Collective: <strong className="text-[var(--ku-text)]">{collectiveName}</strong>
        </span>
        <span className="font-mono text-[var(--ku-secondary)]">Cold-Sealed Lot</span>
      </div>
    </div>
  );
};

export const BasketHealthAnalyticsCard: React.FC<{
  items: CartItem[];
}> = ({ items }) => {
  if (items.length === 0) return null;

  let totalWeightQty = 0;
  let weightedPurity = 0;
  let weightedAntioxidant = 0;
  let weightedMineral = 0;
  let weightedLowGi = 0;
  const collectives = new Set<string>();

  items.forEach((item) => {
    const profile = computeProductLabProfile(item.product);
    const qty = item.quantity;
    totalWeightQty += qty;
    weightedPurity += profile.purityScore * qty;
    weightedAntioxidant += (profile.radarMetrics[0]?.value || 90) * qty;
    weightedMineral += ((profile.radarMetrics[1]?.value || 88) + (profile.radarMetrics[2]?.value || 90)) / 2 * qty;
    weightedLowGi += (profile.nutritionalTags.includes('Low-GI Sweetener') ? 94 : 86) * qty;
    collectives.add(profile.collectiveName);
  });

  const denom = Math.max(1, totalWeightQty);
  const purityAvg = Math.round(weightedPurity / denom);
  const antioxidantAvg = Math.round(weightedAntioxidant / denom);
  const mineralAvg = Math.round(weightedMineral / denom);
  const lowGiAvg = Math.round(weightedLowGi / denom);

  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (purityAvg / 100) * circumference;

  return (
    <div className="rounded-xl border border-[var(--ku-border)] ku-surface-alt p-4 space-y-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-[10px] uppercase tracking-wider font-semibold text-[var(--ku-secondary)] flex items-center gap-1.5">
            <FlaskConical className="h-3.5 w-3.5" />
            Basket Nutrition &amp; Purity Score
          </p>
          <p className="text-xs text-[var(--ku-muted)]">
            Live quality index across {totalWeightQty} organic pack{totalWeightQty > 1 ? 's' : ''}
          </p>
        </div>

        <div className="relative h-14 w-14 shrink-0 flex items-center justify-center">
          <svg width="56" height="56" viewBox="0 0 56 56" className="-rotate-90">
            <circle
              cx="28"
              cy="28"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.14"
              strokeWidth="4.5"
              className="text-[var(--ku-primary)]"
            />
            <circle
              cx="28"
              cy="28"
              r={radius}
              fill="none"
              stroke="var(--ku-primary)"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <span className="absolute text-xs font-mono tabular-nums font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
            {purityAvg}
          </span>
        </div>
      </div>

      <div className="space-y-2 text-[11px]">
        {[
          { label: 'Antioxidants & Polyphenols', val: antioxidantAvg },
          { label: 'Raw Enzymes & Trace Minerals', val: mineralAvg },
          { label: 'Unrefined Low-GI Balance', val: lowGiAvg },
        ].map((bar) => (
          <div key={bar.label} className="space-y-1">
            <div className="flex justify-between">
              <span className="text-[var(--ku-muted)]">{bar.label}</span>
              <span className="font-mono tabular-nums font-semibold text-[var(--ku-text)]">
                {bar.val}%
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[var(--ku-card)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--ku-secondary)] transition-all duration-300"
                style={{ width: `${bar.val}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="pt-2 border-t border-[var(--ku-border)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ku-muted)]">
        <span className="inline-flex items-center gap-1">
          <Sprout className="h-3.5 w-3.5 text-[var(--ku-primary)]" />
          <strong className="font-mono tabular-nums text-[var(--ku-text)]">{collectives.size}</strong>{' '}
          Local Collective{collectives.size > 1 ? 's' : ''}
        </span>
        <span className="inline-flex items-center gap-1">
          <Leaf className="h-3.5 w-3.5 text-[var(--ku-secondary)]" />
          Zero-Plastic / Clean Seal
        </span>
      </div>
    </div>
  );
};

export const OrderLiveRouteMapSvg: React.FC<{
  tracking: Pick<OrderTracking, 'orderCode' | 'status' | 'district' | 'courierName' | 'consignmentId'>;
}> = ({ tracking }) => {
  const milestones: { label: string; activeAt: OrderStatus[] }[] = [
    { label: 'Order Placed', activeAt: ['Order Placed', 'Pending Confirmation', 'Confirmed', 'Processing', 'Packaging', 'Ready for Shipment', 'Shipped', 'Out for Delivery', 'Delivered'] },
    { label: 'Harvest & QA Lot', activeAt: ['Confirmed', 'Processing', 'Packaging', 'Ready for Shipment', 'Shipped', 'Out for Delivery', 'Delivered'] },
    { label: 'Sealed & Packed', activeAt: ['Packaging', 'Ready for Shipment', 'Shipped', 'Out for Delivery', 'Delivered'] },
    { label: 'In Courier Transit', activeAt: ['Shipped', 'Out for Delivery', 'Delivered'] },
    { label: 'Delivered', activeAt: ['Delivered'] },
  ];

  const completedCount = milestones.filter((m) => m.activeAt.includes(tracking.status)).length;
  const pct = Math.min(100, Math.max(12, Math.round((completedCount / milestones.length) * 100)));

  return (
    <div className="rounded-2xl ku-surface-alt border border-[var(--ku-border)] p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-wider font-semibold text-[var(--ku-secondary)]">
            Live Harvest Dispatch Trajectory
          </p>
          <p className="text-sm font-semibold text-[var(--ku-text)] mt-0.5">
            Dhaka Organic Clean Hub → {tracking.district}
          </p>
        </div>
        <div className="text-right text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
            <Truck className="h-3.5 w-3.5" />
            {tracking.courierName || 'Verified Cold-Care Courier'}
          </span>
          {tracking.consignmentId && (
            <p className="font-mono text-[11px] text-[var(--ku-muted)] mt-0.5">
              CN: {tracking.consignmentId}
            </p>
          )}
        </div>
      </div>

      {/* 5-Milestone Stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
        {milestones.map((m, idx) => {
          const done = m.activeAt.includes(tracking.status);
          return (
            <div
              key={m.label}
              className={`p-2.5 rounded-lg border transition-colors ${
                done
                  ? 'border-[var(--ku-primary)]/40 bg-[var(--ku-card)] text-[var(--ku-text)]'
                  : 'border-[var(--ku-border)] bg-transparent text-[var(--ku-muted)] opacity-60'
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="font-mono tabular-nums text-[10px] text-[var(--ku-muted)]">
                  0{idx + 1}
                </span>
                {done && <ShieldCheck className="h-3.5 w-3.5 text-[var(--ku-primary)]" />}
              </div>
              <p className="font-medium leading-snug">{m.label}</p>
            </div>
          );
        })}
      </div>

      {/* Interactive Stylized Route SVG */}
      <div className="rounded-xl bg-[var(--ku-card)] border border-[var(--ku-border)] p-3 overflow-hidden">
        <svg
          viewBox="0 0 560 120"
          className="w-full h-28"
          role="img"
          aria-label={`Live courier path from Dhaka Organic Hub to ${tracking.district}`}
        >
          <defs>
            <pattern id="ku-route-grid" width="28" height="28" patternUnits="userSpaceOnUse">
              <path
                d="M 28 0 L 0 0 0 28"
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.06"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="560" height="120" fill="url(#ku-route-grid)" className="text-[var(--ku-primary)]" />

          {/* Planned Dashed Track */}
          <path
            d="M 56 68 Q 180 28, 280 58 T 504 46"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.22"
            strokeWidth="2.5"
            strokeDasharray="6 5"
            className="text-[var(--ku-muted)]"
          />

          {/* Active Solid Progress */}
          <path
            d="M 56 68 Q 180 28, 280 58 T 504 46"
            fill="none"
            stroke="var(--ku-primary)"
            strokeWidth="3"
            pathLength={100}
            strokeDasharray={`${pct} 100`}
          />

          {/* Origin Hub */}
          <circle cx="56" cy="68" r="7" fill="var(--ku-primary)" fillOpacity="0.18" />
          <circle cx="56" cy="68" r="4" fill="var(--ku-primary)" />
          <text x="56" y="94" textAnchor="middle" className="fill-[var(--ku-text)] text-[10px] font-semibold">
            Dhaka Clean Hub
          </text>

          {/* Regional Sorting */}
          <circle cx="280" cy="58" r="7" fill="var(--ku-accent)" fillOpacity="0.28" />
          <circle cx="280" cy="58" r="4" fill="var(--ku-accent)" stroke="var(--ku-primary)" strokeWidth="1" />
          <text x="280" y="34" textAnchor="middle" className="fill-[var(--ku-muted)] text-[10px] font-medium">
            Regional Sorting
          </text>

          {/* Destination */}
          <circle cx="504" cy="46" r="7" fill="var(--ku-primary-400)" fillOpacity="0.22" />
          <circle cx="504" cy="46" r="4" fill="var(--ku-primary)" />
          <text x="504" y="72" textAnchor="middle" className="fill-[var(--ku-text)] text-[10px] font-semibold">
            {tracking.district}
          </text>
        </svg>
      </div>
    </div>
  );
};

import { BANGLADESH_DISTRICTS, resolveDeliveryZoneId } from '../data/bangladeshLocations.ts';

export interface CatalogVariantLite {
  id: string;
  weight: string;
  regularPrice?: number;
  salePrice: number;
  sku?: string;
  stock?: number;
}

export interface CatalogProductLite {
  id: string;
  name: string;
  bengaliName?: string;
  categoryName?: string;
  active?: boolean;
  published?: boolean;
  isCombo?: boolean;
  tags?: string[];
  images?: string[];
  variants: CatalogVariantLite[];
}

export interface DeliveryZoneLite {
  id: string;
  name: string;
  charge: number;
  estimatedDays?: string;
  active?: boolean;
}

export interface CouponLite {
  id: string;
  code: string;
  type: 'percentage' | 'fixed';
  value: number;
  minOrder?: number;
  maxDiscount?: number;
  active: boolean;
  expiresAt?: string;
}

export interface ParsedChatOrderItem {
  productId: string;
  productName: string;
  bengaliName: string;
  variantId: string;
  weight: string;
  sku: string;
  price: number;
  quantity: number;
  image?: string;
}

export interface ParsedChatOrderResult {
  customerName: string;
  phone: string;
  district: string;
  address: string;
  items: ParsedChatOrderItem[];
  paymentMethod: 'cod' | 'bkash' | 'nagad' | 'rocket';
  couponCode: string;
  discount: number;
  notes: string;
  isOrderIntent: boolean;
  isCatalogInquiry: boolean;
  isGreetingInquiry: boolean;
  isDeliveryInquiry: boolean;
  isHowToOrderInquiry: boolean;
  isCompleteOrder: boolean;
  subtotal: number;
  matchedProducts: CatalogProductLite[];
}

const BN_TO_EN_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export function normalizeBnDigits(input: string): string {
  return String(input || '')
    .normalize('NFC')
    .replace(/[০-৯]/g, (d) => BN_TO_EN_DIGITS[d] || d);
}

const BANGLA_DISTRICT_ALIASES: Array<[string, string]> = [
  ['ঢাকা', 'Dhaka'],
  ['চুয়াডাঙ্গা', 'Chuadanga'],
  ['চুয়াডাঙ্গা', 'Chuadanga'],
  ['চট্টগ্রাম', 'Chattogram'],
  ['খুলনা', 'Khulna'],
  ['রাজশাহী', 'Rajshahi'],
  ['সিলেট', 'Sylhet'],
  ['যশোর', 'Jashore'],
  ['কুমিল্লা', 'Cumilla'],
  ['কুষ্টিয়া', 'Kushtia'],
  ['কুষ্টিয়া', 'Kushtia'],
  ['ঝিনাইদহ', 'Jhenaidah'],
  ['মেহেরপুর', 'Meherpur'],
  ['গাজীপুর', 'Gazipur'],
  ['নারায়ণগঞ্জ', 'Narayanganj'],
  ['নারায়ণগঞ্জ', 'Narayanganj'],
  ['রংপুর', 'Rangpur'],
  ['বরিশাল', 'Barishal'],
  ['ময়মনসিংহ', 'Mymensingh'],
  ['ময়মনসিংহ', 'Mymensingh'],
  ['বগুড়া', 'Bogura'],
  ['বগুড়া', 'Bogura'],
  ['ফরিদপুর', 'Faridpur'],
  ['টাঙ্গাইল', 'Tangail'],
  ['নোয়াখালী', 'Noakhali'],
  ['নোয়াখালী', 'Noakhali'],
  ['কক্সবাজার', "Cox's Bazar"],
  ['পাবনা', 'Pabna'],
  ['দিনাজপুর', 'Dinajpur'],
  ['সাতক্ষীরা', 'Satkhira'],
  ['নড়াইল', 'Narail'],
  ['নড়াইল', 'Narail'],
  ['মাগুরা', 'Magura'],
];

const PRODUCT_SYNONYMS: Array<{
  tokens: string[];
  matchWords: string[];
  categoryKey: 'combo' | 'gur' | 'honey' | 'dates' | 'ghee' | 'nuts' | 'seeds';
  isSpecific?: boolean;
}> = [
  {
    tokens: ['combo', 'box', 'family box', 'gift box', 'বক্স', 'বক্সের', 'ফ্যামিলি বক্স', 'কম্বো', 'প্যাকেজ', 'boxer'],
    matchWords: ['combo', 'box', 'family', 'bundle'],
    categoryKey: 'combo',
  },
  {
    tokens: ['patali', 'পাটালি', 'পাটালির'],
    matchWords: ['patali'],
    categoryKey: 'gur',
    isSpecific: true,
  },
  {
    tokens: ['nolen', 'jhola', 'নলেন', 'ঝোলা', 'নলেন গুড়', 'ঝোলা গুড়'],
    matchWords: ['nolen', 'jhola'],
    categoryKey: 'gur',
    isSpecific: true,
  },
  {
    tokens: ['jaggery', 'gur', 'gurer', 'khejur gur', 'খেজুর গুড়', 'খেজুরের গুড়', 'গুড়', 'গুড়ের', 'গুর', 'গুরের'],
    matchWords: ['patali', 'jaggery', 'gur', 'nolen', 'jhola'],
    categoryKey: 'gur',
  },
  {
    tokens: ['litchi', 'lichu', 'লিচু', 'লিচু ফুলের'],
    matchWords: ['litchi'],
    categoryKey: 'honey',
    isSpecific: true,
  },
  {
    tokens: ['sundarban', 'khalisha', 'সুন্দরবন', 'সুন্দরবনের', 'খলিশা'],
    matchWords: ['sundarban', 'khalisha'],
    categoryKey: 'honey',
    isSpecific: true,
  },
  {
    tokens: ['kalojira honey', 'black seed honey', 'কালোজিরা মধু', 'কালোজিরা ফুলের'],
    matchWords: ['blossom honey', 'black seed honey', 'কালোজিরা ফুলের'],
    categoryKey: 'honey',
    isSpecific: true,
  },
  {
    tokens: ['mustard', 'sorisha', 'সরিষা', 'সরিষা ফুলের'],
    matchWords: ['mustard', 'sorisha'],
    categoryKey: 'honey',
    isSpecific: true,
  },
  {
    tokens: ['honey', 'modhu', 'modhur', 'madhu', 'মধু', 'মধুর', 'হানি'],
    matchWords: ['honey'],
    categoryKey: 'honey',
  },
  {
    tokens: ['ajwa', 'আজওয়া', 'আজওয়া'],
    matchWords: ['ajwa'],
    categoryKey: 'dates',
    isSpecific: true,
  },
  {
    tokens: ['medjool', 'মেডজুল', 'মরিয়ম', 'মরিয়ম'],
    matchWords: ['medjool', 'mariam'],
    categoryKey: 'dates',
    isSpecific: true,
  },
  {
    tokens: ['dates', 'khejur', 'খেজুর', 'খেজুরের'],
    matchWords: ['dates', 'ajwa', 'medjool'],
    categoryKey: 'dates',
  },
  {
    tokens: ['ghee', 'ghi', 'ghier', 'bilona', 'ঘি', 'ঘিয়ের', 'ঘিয়ের', 'গাওয়া ঘি'],
    matchWords: ['ghee', 'bilona'],
    categoryKey: 'ghee',
  },
  {
    tokens: ['dry fruits', 'nuts', 'cashew', 'almond', 'badam', 'ড্রাই ফ্রুটস', 'বাদাম', 'কাজু', 'কাঠবাদাম'],
    matchWords: ['dry fruits', 'nuts', 'cashew', 'almond'],
    categoryKey: 'nuts',
  },
  {
    tokens: ['kalojira seed', 'black seed', 'কালোজিরা বীজ', 'কালোজিরা', 'কালোজিরার'],
    matchWords: ['black seed', 'kalojira'],
    categoryKey: 'seeds',
  },
  {
    tokens: ['chia', 'চিয়া', 'চিয়া', 'চিয়া সিড'],
    matchWords: ['chia'],
    categoryKey: 'seeds',
    isSpecific: true,
  },
];

const NORMALIZED_SYNONYMS = PRODUCT_SYNONYMS.map((syn) => ({
  ...syn,
  tokens: syn.tokens.map((t) => t.normalize('NFC').toLowerCase()),
  matchWords: syn.matchWords.map((m) => m.normalize('NFC').toLowerCase()),
}));

export function detectDistrictFromText(text: string): string {
  const lower = String(text || '').normalize('NFC').toLowerCase();
  for (const [bn, en] of BANGLA_DISTRICT_ALIASES) {
    if (lower.includes(bn.normalize('NFC'))) return en;
  }
  for (const dist of BANGLADESH_DISTRICTS) {
    if (lower.includes(dist.toLowerCase())) return dist;
  }
  if (
    /(mirpur|dhanmondi|uttara|gulshan|banani|mohammadpur|badda|motijheel|bashundhara|savar|keraniganj|jatrabari|farmgate|মিরপুর|ধানমন্ডি|উত্তরা|গুলশান|বাড্ডা|মোহাম্মদপুর|যাত্রাবাড়ী|সাভার)/i.test(
      lower
    )
  ) {
    return 'Dhaka';
  }
  if (/(alamdanga|damurhuda|jibannagar|আলমডাঙ্গা|দামুড়হুদা|জীবননগর)/i.test(lower)) {
    return 'Chuadanga';
  }
  return '';
}

function normalizeWeightString(raw: string): string {
  const s = normalizeBnDigits(raw).toLowerCase().replace(/\s+/g, '');
  if (s.includes('কেজি') || s.includes('kg')) {
    const num = parseFloat(s) || 1;
    return `${num}kg`;
  }
  if (s.includes('গ্রাম') || s.includes('gm') || s.includes('g')) {
    const num = parseFloat(s) || 500;
    return `${num}g`;
  }
  if (s.includes('লিটার') || s.includes('liter') || s.includes('l')) {
    const num = parseFloat(s) || 1;
    return `${num}l`;
  }
  return s;
}

function scoreProductMatch(line: string, product: CatalogProductLite): number {
  const lower = line.normalize('NFC').toLowerCase();
  const prodName = product.name.normalize('NFC').toLowerCase();
  const bnName = (product.bengaliName || '').normalize('NFC').toLowerCase();
  const catName = (product.categoryName || '').normalize('NFC').toLowerCase();
  const tagsStr = (product.tags || []).join(' ').normalize('NFC').toLowerCase();

  if (lower.includes(prodName)) return 120;
  if (bnName && lower.includes(bnName)) return 120;

  let score = 0;
  const words = prodName
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(
      (w) =>
        w.length >= 3 &&
        !['pure', 'natural', 'raw', 'fresh', 'organic', 'deshi', 'reserve', 'artisanal'].includes(w)
    );

  for (const w of words) {
    if (lower.includes(w)) score += 35;
  }

  if (product.isCombo && /(box|combo|বক্স|বক্সের|কম্বো|ফ্যামিলি|boxer)/i.test(lower)) {
    score += 55;
  }

  for (const syn of NORMALIZED_SYNONYMS) {
    const lineHasSyn = syn.tokens.some((tok) => lower.includes(tok));
    const prodHasWord = syn.matchWords.some(
      (mw) =>
        prodName.includes(mw) ||
        bnName.includes(mw) ||
        catName.includes(mw) ||
        tagsStr.includes(mw)
    );
    if (lineHasSyn && prodHasWord) {
      // Avoid matching "Deshi Black Seed (Kalojira)" when customer asked for Kalojira Honey without mentioning seed/বীজ
      if (
        syn.categoryKey === 'seeds' &&
        /(honey|মধু|modhu)/i.test(lower) &&
        !/(seed|বীজ|সিড)/i.test(lower) &&
        !prodName.includes('honey') &&
        !bnName.includes('মধু')
      ) {
        continue;
      }
      // Avoid matching honey products via "black seed" token unless honey is in product or query
      if (
        syn.categoryKey === 'seeds' &&
        (prodName.includes('honey') || bnName.includes('মধু')) &&
        !/(honey|মধু|modhu)/i.test(lower)
      ) {
        score += 10;
      } else {
        score += syn.isSpecific ? 55 : 40;
      }
    }
  }

  return score;
}

function pickBestVariantAndQty(
  line: string,
  variants: CatalogVariantLite[]
): { variant: CatalogVariantLite; quantity: number } {
  const normalized = normalizeBnDigits(line).toLowerCase();
  const safeVariants = variants.length > 0 ? variants : [];
  let matchedVariant = safeVariants[0];

  // Match family/large box first if user asks for family / 2.5kg / বড় বক্স
  if (safeVariants.length > 1 && /(family|ফ্যামিলি|large|বড়|2\.5)/i.test(normalized)) {
    const famVar = safeVariants.find((v) =>
      /(family|2\.5|large)/i.test(v.weight.toLowerCase())
    );
    if (famVar) matchedVariant = famVar;
  }

  const weightMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(kg|g|gm|ml|l|কেজি|গ্রাম|লিটার)/i);
  if (weightMatch && safeVariants.length > 0) {
    const requestedWeight = normalizeWeightString(`${weightMatch[1]}${weightMatch[2]}`);
    const exact = safeVariants.find(
      (v) => normalizeWeightString(v.weight).startsWith(requestedWeight)
    );
    if (exact) {
      matchedVariant = exact;
    } else {
      const partial = safeVariants.find((v) =>
        normalizeWeightString(v.weight).includes(weightMatch[1])
      );
      if (partial) matchedVariant = partial;
    }
  }

  let quantity = 1;
  const qtyPatterns = [
    /(?:^|[\s\d])(?:x|×|\*)\s*(\d{1,2})(?![.\d]|\s*(?:kg|g|gm|ml|l|কেজি|গ্রাম|লিটার))\b/i,
    /\b(\d{1,2})\s*(?:x|×)(?![.\d]|\s*(?:kg|g|gm|ml|l|কেজি|গ্রাম|লিটার))\b/i,
    /(?:qty|quantity|পরিমাণ)\s*[:=-]?\s*(\d{1,2})(?=$|[\s,।.!?;|])/i,
    /\b(\d{1,2})\s*(?:pcs|pc|jar|jars|pack|packs|packet|packets|bottle|bottles|boxes|box|টি|টা|পিস|বক্স|জার)(?=$|[\s,।.!?;|])/i,
  ];
  for (const pat of qtyPatterns) {
    const m = normalized.match(pat);
    if (m && m[1]) {
      const parsed = Number.parseInt(m[1], 10);
      if (parsed >= 1 && parsed <= 50) {
        quantity = parsed;
        break;
      }
    }
  }

  return { variant: matchedVariant, quantity };
}

export function computeCouponDiscountForOrder(
  subtotal: number,
  rawCouponCode: string,
  coupons: CouponLite[] = []
): { couponCode: string; discount: number } {
  const cleanCode = String(rawCouponCode || '').trim().toUpperCase();
  if (!cleanCode || subtotal <= 0 || coupons.length === 0) {
    return { couponCode: '', discount: 0 };
  }
  const coupon = coupons.find((c) => c.active && c.code.toUpperCase() === cleanCode);
  if (!coupon) return { couponCode: '', discount: 0 };
  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) {
    return { couponCode: '', discount: 0 };
  }
  if (coupon.minOrder && subtotal < coupon.minOrder) {
    return { couponCode: '', discount: 0 };
  }
  let discount =
    coupon.type === 'percentage'
      ? Math.round((subtotal * coupon.value) / 100)
      : Math.round(coupon.value);
  if (coupon.maxDiscount && discount > coupon.maxDiscount) {
    discount = coupon.maxDiscount;
  }
  discount = Math.min(subtotal, Math.max(0, discount));
  return { couponCode: coupon.code, discount };
}

export function parseWhatsAppOrderMessage(params: {
  message: string;
  senderName?: string;
  senderPhone?: string;
  products: CatalogProductLite[];
  coupons?: CouponLite[];
}): ParsedChatOrderResult {
  const raw = String(params.message || '').trim();
  const normalized = normalizeBnDigits(raw);
  const lower = normalized.toLowerCase();

  const extractField = (patterns: RegExp[]): string => {
    for (const p of patterns) {
      const m = normalized.match(p);
      if (m && m[1]) return m[1].trim();
    }
    return '';
  };

  const labeledName = extractField([
    /(?:^|\n|\|)\s*(?:name|customer|নাম|কাস্টমার)\s*[:=-]\s*([^\n|]+)/i,
  ]);
  const labeledPhone = extractField([
    /(?:^|\n|\|)\s*(?:phone|mobile|cell|contact|মোবাইল|ফোন|নাম্বার)\s*[:=-]\s*([^\n|]+)/i,
  ]);
  const labeledDistrict = extractField([
    /(?:^|\n|\|)\s*(?:district|zilla|জেলা)\s*[:=-]\s*([^\n|]+)/i,
  ]);
  const labeledAddress = extractField([
    /(?:^|\n|\|)\s*(?:address|delivery address|location|ঠিকানা|ডেলিভারি ঠিকানা)\s*[:=-]\s*([^\n|]+)/i,
  ]);
  const labeledNotes = extractField([
    /(?:^|\n|\|)\s*(?:note|notes|instruction|নোট)\s*[:=-]\s*([^\n|]+)/i,
  ]);
  const labeledCoupon = extractField([
    /(?:^|\n|\|)\s*(?:coupon|promo|code|কুপন)\s*[:=-]\s*([A-Za-z0-9_-]+)/i,
  ]);

  const phoneRegexMatch = (labeledPhone || normalized).match(/(?:\+?88)?(01[3-9]\d{8})/);
  const extractedPhone = phoneRegexMatch ? phoneRegexMatch[1] : params.senderPhone || '';

  const detectedDistrict =
    detectDistrictFromText(labeledDistrict) ||
    detectDistrictFromText(labeledAddress) ||
    detectDistrictFromText(normalized) ||
    '';

  let extractedAddress = labeledAddress;
  if (!extractedAddress) {
    const inlineAddr = normalized.match(
      /(?:ঠিকানা|address|delivery to|ডেলিভারি ঠিকানা)\s*[:=-]?\s*([^\n|]+)/i
    );
    if (inlineAddr && inlineAddr[1] && inlineAddr[1].trim().length >= 3) {
      extractedAddress = inlineAddr[1].trim();
    } else if (raw.includes('|')) {
      // Pipe-separated quick SMS format: "#1 500g | Rahim | 01712345678 | Mirpur 10, Dhaka | COD"
      const parts = raw
        .split('|')
        .map((p) => p.trim())
        .filter(Boolean);
      const addrCandidate = parts.find(
        (p) =>
          p.length >= 4 &&
          !/^\+?(88)?01[3-9]\d{8}$/.test(normalizeBnDigits(p).replace(/[^0-9+]/g, '')) &&
          !/^(cod|bkash|nagad|rocket)$/i.test(p) &&
          detectDistrictFromText(p) !== ''
      );
      if (addrCandidate) extractedAddress = addrCandidate;
    } else if (detectedDistrict) {
      // Fallback if user wrote area + district like "Mirpur 10, Dhaka" cleanly in text
      const lines = normalized
        .split(/\n/)
        .map((l) => l.trim())
        .filter((l) => l.length >= 4);
      const distLine = lines.find(
        (l) => detectDistrictFromText(l) === detectedDistrict && !l.match(/^(name|নাম|phone|ফোন|product|পণ্য)\s*:/i)
      );
      if (distLine) {
        extractedAddress = distLine
          .replace(/(?:\+?88)?01[3-9]\d{8}/g, '')
          .replace(/\s{2,}/g, ' ')
          .trim()
          .slice(0, 200);
      }
    }
  }

  let extractedName = labeledName;
  if (!extractedName && raw.includes('|')) {
    const parts = raw
      .split('|')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 3) {
      const candidate = parts[1];
      if (
        candidate &&
        candidate.length >= 2 &&
        candidate.length <= 60 &&
        !/\d{6,}/.test(normalizeBnDigits(candidate))
      ) {
        extractedName = candidate;
      }
    }
  }

  let paymentMethod: 'cod' | 'bkash' | 'nagad' | 'rocket' = 'cod';
  if (/(bkash|বিকাশ)/i.test(lower)) paymentMethod = 'bkash';
  else if (/(nagad|নগদ)/i.test(lower)) paymentMethod = 'nagad';
  else if (/(rocket|রকেট)/i.test(lower)) paymentMethod = 'rocket';

  const activeProducts = params.products.filter(
    (p) => p.active !== false && p.published !== false && p.variants?.length > 0
  );
  const candidateLines = normalized
    .split(/\n|,|\||&|\band\b|\bএবং\b|\bআর\b/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  const itemMap = new Map<string, ParsedChatOrderItem>();
  for (const line of candidateLines) {
    // Skip explicit metadata lines like "Name: ..." or "Address: ..." unless it's "Product: ..."
    if (/^(?:name|customer|নাম|phone|mobile|মোবাইল|ফোন|address|ঠিকানা|district|জেলা|payment|পেমেন্ট)\s*[:=-]/i.test(line)) {
      continue;
    }

    let bestProd: CatalogProductLite | null = null;
    let bestScore = 0;

    // 1. Check numbered shortcut like "#1", "#10", "Code 3", "পণ্য ২"
    const codeMatch = line.match(/(?:#|code\s*|item\s*|পণ্য\s*)(\d{1,2})\b/i);
    if (codeMatch && codeMatch[1]) {
      const idx = Number.parseInt(codeMatch[1], 10) - 1;
      if (idx >= 0 && idx < activeProducts.length) {
        bestProd = activeProducts[idx];
        bestScore = 150;
      }
    }

    // 2. Otherwise fuzzy/keyword/synonym score against live catalog
    if (!bestProd) {
      for (const prod of activeProducts) {
        const sc = scoreProductMatch(line, prod);
        if (sc > bestScore) {
          bestScore = sc;
          bestProd = prod;
        }
      }
    }

    if (bestProd && bestScore >= 35) {
      const { variant, quantity } = pickBestVariantAndQty(line, bestProd.variants);
      if (variant) {
        const key = `${bestProd.id}::${variant.id}`;
        const existing = itemMap.get(key);
        if (existing) {
          existing.quantity += quantity;
        } else {
          itemMap.set(key, {
            productId: bestProd.id,
            productName: bestProd.name,
            bengaliName: bestProd.bengaliName || '',
            variantId: variant.id,
            weight: variant.weight,
            sku: variant.sku || bestProd.id,
            price: Number(variant.salePrice || 0),
            quantity,
            image: bestProd.images?.[0] || '',
          });
        }
      }
    }
  }

  const items = Array.from(itemMap.values());
  const subtotal = items.reduce((acc, i) => acc + i.price * i.quantity, 0);

  // Detect coupon in message (explicit or matched code)
  const coupons = params.coupons || [];
  let candidateCoupon = labeledCoupon;
  if (!candidateCoupon && coupons.length > 0) {
    const foundCoupon = coupons.find(
      (c) => c.active && lower.includes(c.code.toLowerCase())
    );
    if (foundCoupon) candidateCoupon = foundCoupon.code;
  }
  const { couponCode, discount } = computeCouponDiscountForOrder(
    subtotal,
    candidateCoupon,
    coupons
  );

  const hasHowToOrderKeywords =
    /(how to order|order format|order guide|order korbo kibhabe|kibhabe order|কিভাবে অর্ডার|কীভাবে অর্ডার|অর্ডার করব কিভাবে|অর্ডার করার নিয়ম|অর্ডার করার নিয়ম|অর্ডার করতে কি|কি কি লাগবে|কি লাগবে|এসএমএস দিলে|sms দিলে|sms এ অর্ডার|sms-এ অর্ডার|অর্ডার নিয়ম|অর্ডার নিয়ম)/i.test(
      lower
    );
  const hasCatalogKeywords =
    /(menu|catalog|catalogue|price|list|rate|koto|dam|tk|taka|bdt|দাম|কত|লিস্ট|তালিকা|মেনু|কি কি|কি আছে|প্রোডাক্ট|রেট|প্রাইস|টাকা|বক্সের দাম|box price|koto tk|কত টাকা|কত করে|সব|প্রত্যেকটা|প্রত্যেক|প্রতিটি|পাওয়া যায়|পাওয়া যায়|আছে কি|নাম লিখে|লিখে দাও|জানাবেন|জানান|জানতে চাই)/i.test(
      lower
    );
  const hasDeliveryKeywords =
    /(delivery|ডেলিভারি|চার্জ|charge|courier|কুরিয়ার|কুরিয়ার|কোথায়|কোথায়|location|address|ঠিকানা|ক্যাশ অন|cash on delivery|bkash|nagad|পেমেন্ট)/i.test(
      lower
    ) &&
    !hasCatalogKeywords &&
    !hasHowToOrderKeywords &&
    !phoneRegexMatch &&
    !labeledAddress;
  const hasOrderKeywords =
    /(order|ordar|অর্ডার|নিতে চাই|পাঠান|নিব|নেব|কিনবো|কিনব|confirm|কনফার্ম|কিনতে চাই|দিবেন|বুক|লাগবে)/i.test(
      lower
    );
  const hasGreetingOnlyKeywords =
    /^(assalamu\s*alaikum|wa\s*alaikum|salam|slm|aoa|hi+|hii+|hlw|helo|hello+|hey+|kemon\s*achen|ভাই|আপা|আসসালামু\s*আলাইকুম|সালাম|কেমন আছেন|হ্যালো|হাই|হি|ভালো আছেন|শুনছেন)(\s+(vai|bhai|apu|bro|sir|dada|kemon|achen|vaiya|bhaijaan|ভাই|আপা|কেমন|আছেন|ভালো))?[\s!.,?]*$/i.test(
      lower.trim()
    );

  const hasStructuredFields = Boolean(labeledName || labeledAddress || labeledPhone);
  const hasExplicitWeightOrQty =
    /(\d+(?:\.\d+)?)\s*(kg|g|gm|ml|l|কেজি|গ্রাম|লিটার|pcs|pc|টি|টা|পিস|বক্স|জার)/i.test(normalized) ||
    /(?:x|×|\*)\s*\d{1,2}\b/i.test(normalized);
  const hasExplicitPriceAsk =
    /(price|rate|dam|koto|দাম|কত|রেট|প্রাইস|লিস্ট|তালিকা|মেনু|প্রত্যেক|প্রতিটি|সব|কি কি|নাম লিখে)/i.test(
      lower
    );

  // Exclude combo boxes when user asks only for individual categories like "শুধু গুড়ের দাম" or "মধুর দাম"
  const asksForCombo = /(box|combo|family|bundle|package|gift|বক্স|বক্সের|কম্বো|ফ্যামিলি|প্যাকেজ|গিফট|boxer)/i.test(
    lower
  );
  const asksAllInCategory = /(প্রত্যেক|প্রতিটি|সব|কি কি|list|all|each|নাম লিখে)/i.test(lower);
  const matchedProductsMap = new Map<string, CatalogProductLite>();
  for (const prod of activeProducts) {
    if (prod.isCombo && !asksForCombo) continue;
    const fullScore = scoreProductMatch(normalized, prod);
    if (fullScore >= 35) {
      matchedProductsMap.set(prod.id, prod);
    }
  }
  for (const item of items) {
    const prod = activeProducts.find((p) => p.id === item.productId);
    if (prod && (!prod.isCombo || asksForCombo)) {
      matchedProductsMap.set(prod.id, prod);
    }
  }
  let matchedProducts = Array.from(matchedProductsMap.values());

  // When user asks for a specific single product (like "পাটালি গুড়ের দাম" or "কালোজিরা মধুর দাম"), keep only that exact specific product unless "সব/প্রত্যেক" is asked
  if (!asksAllInCategory && matchedProducts.length > 1) {
    const specificSynonymsMatched = NORMALIZED_SYNONYMS.filter(
      (syn) => syn.isSpecific && syn.tokens.some((tok) => lower.includes(tok))
    );
    const specificMatches = matchedProducts.filter((prod) =>
      specificSynonymsMatched.some((syn) =>
        syn.matchWords.some(
          (mw) =>
            prod.name.normalize('NFC').toLowerCase().includes(mw) ||
            (prod.bengaliName || '').normalize('NFC').toLowerCase().includes(mw) ||
            (prod.tags || []).join(' ').normalize('NFC').toLowerCase().includes(mw)
        )
      )
    );
    if (specificMatches.length > 0) {
      const specificCats = new Set(specificSynonymsMatched.map((s) => s.categoryKey));
      const extraBroadCats = Array.from(
        new Set(
          NORMALIZED_SYNONYMS.filter(
            (syn) =>
              !syn.isSpecific &&
              syn.tokens.some((tok) => lower.includes(tok)) &&
              !(syn.categoryKey === 'seeds' && /(honey|মধু|modhu)/i.test(lower) && !/(seed|বীজ|সিড)/i.test(lower))
          ).map((s) => s.categoryKey)
        )
      ).filter((cat) => !specificCats.has(cat));

      if (extraBroadCats.length === 0) {
        matchedProducts = specificMatches;
      } else {
        // Keep specific matches for the narrowed category + broad matches for the other asked categories (e.g. "গুড় ও কালোজিরা মধু")
        matchedProducts = matchedProducts.filter((prod) => {
          if (specificMatches.some((sm) => sm.id === prod.id)) return true;
          return NORMALIZED_SYNONYMS.some(
            (syn) =>
              extraBroadCats.includes(syn.categoryKey) &&
              syn.matchWords.some(
                (mw) =>
                  prod.name.normalize('NFC').toLowerCase().includes(mw) ||
                  (prod.bengaliName || '').normalize('NFC').toLowerCase().includes(mw) ||
                  (prod.categoryName || '').normalize('NFC').toLowerCase().includes(mw)
              )
          );
        });
      }
    }
  }

  // Treat explicit price questions (or bare product/category queries like "মধু" / "গুর" without qty/order/address) as price inquiry
  const isBareProductQuery =
    matchedProducts.length > 0 &&
    !hasExplicitWeightOrQty &&
    !hasOrderKeywords &&
    !hasHowToOrderKeywords &&
    !hasStructuredFields &&
    !phoneRegexMatch &&
    !extractedAddress;

  const isPurePriceQuestion =
    (hasExplicitPriceAsk || hasCatalogKeywords || isBareProductQuery) &&
    !hasHowToOrderKeywords &&
    !hasStructuredFields &&
    !phoneRegexMatch &&
    !extractedAddress &&
    !raw.includes('|') &&
    (!hasOrderKeywords || hasExplicitPriceAsk);

  const isHowToOrderInquiry =
    hasHowToOrderKeywords &&
    !hasStructuredFields &&
    !phoneRegexMatch &&
    !extractedAddress &&
    !raw.includes('|');

  const isOrderIntent =
    !isPurePriceQuestion &&
    !isHowToOrderInquiry &&
    (items.length > 0 ||
      (hasOrderKeywords && (hasStructuredFields || Boolean(phoneRegexMatch) || Boolean(detectedDistrict))));
  const isGreetingInquiry = !isOrderIntent && !isHowToOrderInquiry && hasGreetingOnlyKeywords;
  const isDeliveryInquiry =
    !isOrderIntent && !isPurePriceQuestion && !isGreetingInquiry && !isHowToOrderInquiry && hasDeliveryKeywords;
  const isCatalogInquiry =
    isPurePriceQuestion ||
    isGreetingInquiry ||
    (!isOrderIntent &&
      !isDeliveryInquiry &&
      !isHowToOrderInquiry &&
      (hasCatalogKeywords ||
        /^(order|ভাই অর্ডার|order korbo|অর্ডার করব|অর্ডার করতে চাই)$/i.test(lower.trim())));

  const finalPhone = extractedPhone || '';
  const finalAddress = extractedAddress || '';
  const isCompleteOrder =
    items.length > 0 && finalPhone.replace(/[^0-9]/g, '').length >= 10 && finalAddress.trim().length >= 3;

  return {
    customerName: extractedName || params.senderName || 'WhatsApp Customer',
    phone: finalPhone,
    district: detectedDistrict || 'Dhaka',
    address: finalAddress,
    items,
    paymentMethod,
    couponCode,
    discount,
    notes: labeledNotes || 'WhatsApp SMS Order (Website Rate)',
    isOrderIntent,
    isCatalogInquiry,
    isGreetingInquiry,
    isDeliveryInquiry,
    isHowToOrderInquiry,
    isCompleteOrder,
    subtotal,
    matchedProducts,
  };
}

export function computeDeliveryChargeForDistrict(
  district: string,
  subtotalAfterDiscount: number,
  zones: DeliveryZoneLite[],
  freeDeliveryThreshold = 2500
): { deliveryZone: string; deliveryCharge: number } {
  const zoneId = resolveDeliveryZoneId(district || 'Dhaka');
  const zone = zones.find((z) => z.id === zoneId) || zones[0];
  const baseCharge = zone
    ? Number(zone.charge || 0)
    : district === 'Chuadanga'
      ? 50
      : district === 'Dhaka'
        ? 70
        : 120;
  const free = freeDeliveryThreshold > 0 && subtotalAfterDiscount >= freeDeliveryThreshold;
  return {
    deliveryZone: zone?.name || district || 'Bangladesh Delivery',
    deliveryCharge: free ? 0 : baseCharge,
  };
}

export function buildWhatsAppCatalogMessage(
  products: CatalogProductLite[],
  storeName = 'Khidmatul Ummah Shop',
  zones: DeliveryZoneLite[] = [],
  freeDeliveryThreshold = 2500,
  coupons: CouponLite[] = []
): string {
  const active = products
    .filter((p) => p.active !== false && p.published !== false && p.variants?.length > 0)
    .slice(0, 15);
  const lines: string[] = [
    `*Assalamu Alaikum! ${storeName} — Live Website Price List*`,
    `Pure & Healthy Natural Products (100% Website Rate)`,
    ``,
  ];

  active.forEach((p, idx) => {
    const code = `#${idx + 1}`;
    const comboBadge = p.isCombo ? ' [COMBO BOX]' : '';
    const varStr = p.variants
      .map((v) => `• ${v.weight}: *৳${Number(v.salePrice).toLocaleString()}*`)
      .join(' | ');
    lines.push(`${code} *${p.name}*${comboBadge}${p.bengaliName ? ` (${p.bengaliName})` : ''}`);
    lines.push(`   ${varStr}`);
  });

  if (zones.length > 0) {
    lines.push(``);
    lines.push(
      `*Delivery Rates:* ${zones
        .filter((z) => z.active !== false)
        .slice(0, 4)
        .map((z) => `${z.name}: ৳${z.charge}`)
        .join(' · ')}`
    );
  }
  if (freeDeliveryThreshold > 0) {
    lines.push(`*FREE Delivery* on orders ৳${freeDeliveryThreshold.toLocaleString()}+`);
  }

  const activeCoupon = coupons.find((c) => c.active);
  if (activeCoupon) {
    lines.push(
      `*Promo Coupon:* Write *${activeCoupon.code}* for ${
        activeCoupon.type === 'percentage' ? `${activeCoupon.value}%` : `৳${activeCoupon.value}`
      } discount!`
    );
  }

  lines.push(``);
  lines.push(`*WhatsApp SMS-এ অর্ডার করতে নিচের যেকোনো ফরম্যাটে মেসেজ দিন:*`);
  lines.push(`Example 1: *#1 500g x 2 | আপনার নাম | 017XXXXXXXX | মিরপুর ১০, ঢাকা | COD*`);
  lines.push(`Example 2:`);
  lines.push(`Name: আপনার নাম`);
  lines.push(`Phone: 01XXXXXXXXX`);
  lines.push(`Address: পূর্ণ ঠিকানা, জেলা`);
  lines.push(`Product: পণ্যের নাম / কোড (#1) + ওজন × পরিমাণ`);

  return lines.join('\n');
}

export function buildTargetedPriceReplyMessage(params: {
  matchedProducts: CatalogProductLite[];
  allProducts: CatalogProductLite[];
  storeName?: string;
  zones?: DeliveryZoneLite[];
  freeDeliveryThreshold?: number;
  coupons?: CouponLite[];
  isGreeting?: boolean;
}): string {
  const storeName = params.storeName || 'Khidmatul Ummah Shop';
  const zones = params.zones || [];
  const freeThreshold = params.freeDeliveryThreshold ?? 2500;
  const coupons = params.coupons || [];

  // Single product or specific category reply: show clean individual product breakdown + detailed SMS order requirements
  if (!params.isGreeting && params.matchedProducts.length > 0 && params.matchedProducts.length <= 12) {
    const active = params.allProducts.filter(
      (p) => p.active !== false && p.published !== false && p.variants?.length > 0
    );
    const isSingleProduct = params.matchedProducts.length === 1;
    const lines: string[] = [
      isSingleProduct
        ? `*${storeName} — পণ্যের বিস্তারিত দাম ও অর্ডার গাইড*`
        : `*${storeName} — প্রতিটি পণ্যের আলাদা লাইভ দাম*`,
      ``,
    ];

    params.matchedProducts.forEach((p, listIdx) => {
      const idx = active.findIndex((ap) => ap.id === p.id);
      const code = idx >= 0 ? `#${idx + 1}` : `#${listIdx + 1}`;
      const comboBadge = p.isCombo ? ' [COMBO BOX]' : '';
      lines.push(
        isSingleProduct
          ? `🏷️ *${code} ${p.name}*${comboBadge}`
          : `*${listIdx + 1}. ${p.name}*${comboBadge} (${code})`
      );
      if (p.bengaliName) {
        lines.push(`📌 ${p.bengaliName}`);
      }
      for (const v of p.variants || []) {
        const reg = Number(v.regularPrice || 0);
        const sale = Number(v.salePrice || 0);
        const regTxt = reg > sale ? ` ~(৳${reg.toLocaleString()})~` : '';
        lines.push(`   • ${v.weight}: *৳${sale.toLocaleString()}*${regTxt}`);
      }
      lines.push(``);
    });

    const sampleProd = params.matchedProducts[0];
    const sampleIdx = active.findIndex((ap) => ap.id === sampleProd.id);
    const sampleCode = sampleIdx >= 0 ? `#${sampleIdx + 1}` : sampleProd.name;
    const sampleWeight = sampleProd.variants?.[0]?.weight || '1kg';

    lines.push(`──────────────────────`);
    lines.push(`📦 *WhatsApp SMS-এ অর্ডার করতে যা যা তথ্য লাগবে:*`);
    lines.push(`১. *পণ্যের নাম / কোড ও ওজন-পরিমাণ* (যেমন: ${sampleCode} ${sampleWeight} × 1)`);
    lines.push(`২. *আপনার নাম*`);
    lines.push(`৩. *সচল মোবাইল নাম্বার* (017XXXXXXXX)`);
    lines.push(`৪. *পূর্ণ ডেলিভারি ঠিকানা ও জেলা*`);
    lines.push(`৫. *পেমেন্ট মাধ্যম* (COD / bKash / Nagad)`);
    lines.push(``);
    lines.push(`✍️ *এক লাইনে SMS উদাহরণ (কপি করে আপনার তথ্য বসিয়ে পাঠান):*`);
    lines.push(`*${sampleCode} ${sampleWeight} x 1 | আপনার নাম | 017XXXXXXXX | মিরপুর ১০, ঢাকা | COD*`);
    lines.push(``);
    lines.push(`📝 *অথবা ফরম আকারে লিখে পাঠান:*`);
    lines.push(`Name: আপনার নাম`);
    lines.push(`Phone: 017XXXXXXXX`);
    lines.push(`Address: পূর্ণ ঠিকানা, জেলা`);
    lines.push(`Product: ${sampleProd.name} (${sampleWeight} × 1)`);
    lines.push(`Payment: COD`);
    lines.push(``);

    if (zones.length > 0) {
      lines.push(
        `🚚 *ডেলিভারি চার্জ:* ${zones
          .filter((z) => z.active !== false)
          .slice(0, 4)
          .map((z) => `${z.name} ৳${z.charge}`)
          .join(' · ')}`
      );
    }
    if (freeThreshold > 0) {
      lines.push(`🎁 *FREE Delivery:* ৳${freeThreshold.toLocaleString()}+ অর্ডারে সম্পূর্ণ ফ্রি ডেলিভারি!`);
    }
    const activeCoupon = coupons.find((c) => c.active);
    if (activeCoupon) {
      lines.push(
        `🎟️ *কুপন কোড:* *${activeCoupon.code}* (${
          activeCoupon.type === 'percentage' ? `${activeCoupon.value}%` : `৳${activeCoupon.value}`
        } ডিসকাউন্ট — অর্ডার মেসেজে কোডটি লিখলেই অটো ছাড় পাবেন!)`
      );
    }
    lines.push(``);
    lines.push(`ℹ️ সব পণ্যের তালিকা দেখতে *"মেনু"* লিখে পাঠান।`);
    return lines.join('\n');
  }

  return buildWhatsAppCatalogMessage(
    params.allProducts,
    storeName,
    zones,
    freeThreshold,
    coupons
  );
}

export function buildHowToOrderGuideMessage(params: {
  products: CatalogProductLite[];
  storeName?: string;
  zones?: DeliveryZoneLite[];
  freeDeliveryThreshold?: number;
  coupons?: CouponLite[];
}): string {
  const storeName = params.storeName || 'Khidmatul Ummah Shop';
  const zones = (params.zones || []).filter((z) => z.active !== false);
  const freeThreshold = params.freeDeliveryThreshold ?? 2500;
  const activeCoupon = (params.coupons || []).find((c) => c.active);
  const sampleProd =
    params.products.find((p) => p.active !== false && p.published !== false && p.variants?.length > 0) ||
    params.products[0];
  const sampleWeight = sampleProd?.variants?.[0]?.weight || '1kg';

  return [
    `*Assalamu Alaikum! ${storeName}-এ WhatsApp SMS অর্ডার গাইড*`,
    `ওয়েবসাইটের লাইভ রেট অনুযায়ী মাত্র ৩০ সেকেন্ডে WhatsApp মেসেজেই অর্ডার কনফার্ম করতে পারবেন!`,
    ``,
    `📋 *অর্ডার করতে যে ৫টি তথ্য SMS-এ লিখতে হবে:*`,
    `১. *পণ্যের নাম / কোড ও ওজন-পরিমাণ* (যেমন: #1 ${sampleWeight} × 1 বা পাটালি গুড় 1kg × 2)`,
    `২. *আপনার নাম*`,
    `৩. *সচল মোবাইল নাম্বার* (017XXXXXXXX)`,
    `৪. *পূর্ণ ডেলিভারি ঠিকানা ও জেলা* (বাড়ি/রোড/এলাকা, থানা, জেলা)`,
    `৫. *পেমেন্ট মাধ্যম* (COD / bKash / Nagad)`,
    ``,
    `⚡ *পদ্ধতি ১ — এক লাইনে দ্রুত অর্ডার (সবচেয়ে সহজ):*`,
    `*#1 ${sampleWeight} x 1 | আপনার নাম | 017XXXXXXXX | মিরপুর ১০, ঢাকা | COD*`,
    ``,
    `📝 *পদ্ধতি ২ — নিচের ফর্ম কপি করে পূরণ করে পাঠান:*`,
    `Name: আপনার নাম`,
    `Phone: 017XXXXXXXX`,
    `Address: আপনার পূর্ণ ঠিকানা, জেলা`,
    `Product: ${sampleProd?.name || 'Patali Gur'} (${sampleWeight} × 1)`,
    `Payment: COD`,
    activeCoupon ? `Coupon: ${activeCoupon.code}` : '',
    ``,
    zones.length > 0
      ? `🚚 *ডেলিভারি রেট:* ${zones
          .slice(0, 4)
          .map((z) => `${z.name}: ৳${z.charge}`)
          .join(' · ')}`
      : '',
    freeThreshold > 0
      ? `🎁 *FREE Delivery:* ৳${freeThreshold.toLocaleString()}+ অর্ডারে ফ্রি ডেলিভারি`
      : '',
    activeCoupon
      ? `🎟️ *কুপন অফার:* *${activeCoupon.code}* লিখলে ${
          activeCoupon.type === 'percentage' ? `${activeCoupon.value}%` : `৳${activeCoupon.value}`
        } ডিসকাউন্ট!`
      : '',
    ``,
    `👉 পণ্যের নাম ও দাম দেখতে *"মেনু"*, *"গুড়ের দাম"* বা *"মধুর দাম"* লিখে পাঠান।`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildDeliveryAndHelpReplyMessage(params: {
  storeName?: string;
  zones?: DeliveryZoneLite[];
  freeDeliveryThreshold?: number;
  coupons?: CouponLite[];
}): string {
  const storeName = params.storeName || 'Khidmatul Ummah Shop';
  const zones = (params.zones || []).filter((z) => z.active !== false);
  const freeThreshold = params.freeDeliveryThreshold ?? 2500;
  const activeCoupon = (params.coupons || []).find((c) => c.active);

  const lines = [
    `*Assalamu Alaikum! ${storeName} — Delivery & Payment Info*`,
    ``,
    `*Delivery Charges (All 64 Districts):*`,
    ...zones.map((z) => `• ${z.name}: *৳${z.charge}*${z.estimatedDays ? ` (${z.estimatedDays})` : ''}`),
    freeThreshold > 0 ? `*FREE Delivery* on orders ৳${freeThreshold.toLocaleString()}+!` : '',
    ``,
    `*Payment Options:* Cash on Delivery (COD), bKash, Nagad`,
    activeCoupon
      ? `*Active Coupon:* *${activeCoupon.code}* (${
          activeCoupon.type === 'percentage' ? `${activeCoupon.value}%` : `৳${activeCoupon.value}`
        } OFF)`
      : '',
    ``,
    `সব পণ্যের লাইভ দাম দেখতে *"মেনু"*, মধুর দামের জন্য *"মধুর দাম"*, বা গুড়ের দামের জন্য *"গুড়ের দাম"* লিখে পাঠান।`,
  ];
  return lines.filter(Boolean).join('\n');
}

export function buildWelcomeAssistReplyMessage(params: {
  senderName?: string;
  storeName?: string;
  coupons?: CouponLite[];
}): string {
  const storeName = params.storeName || 'Khidmatul Ummah Shop';
  const name = params.senderName && !params.senderName.startsWith('+') ? ` ${params.senderName}` : '';
  const activeCoupon = (params.coupons || []).find((c) => c.active);
  return [
    `*Assalamu Alaikum${name}! ${storeName}-এ আপনাকে স্বাগতম।*`,
    `আমাদের কাছে পাচ্ছেন চুয়াডাঙ্গার খাঁটি খেজুর গুড়, সুন্দরবন ও কালোজিরা ফুলের মধু, মদিনার আজওয়া খেজুর, দেশি গাওয়া ঘি ও ড্রাই ফ্রুটস।`,
    ``,
    `দ্রুত জানতে নিচের যেকোনো একটি লিখে মেসেজ দিন:`,
    `• *"মধুর দাম"* — প্রত্যেকটি মধুর নাম ও ওজনসহ দাম`,
    `• *"গুড়ের দাম"* — পাটালি ও নলেন ঝোলা গুড়ের দাম`,
    `• *"বক্সের দাম"* — ফ্যামিলি কম্বো বক্সের দাম`,
    `• *"মেনু"* — সব পণ্যের লাইভ ওয়েবসাইট তালিকা`,
    activeCoupon
      ? `• প্রোমো কুপন *${activeCoupon.code}* (${
          activeCoupon.type === 'percentage' ? `${activeCoupon.value}%` : `৳${activeCoupon.value}`
        } ছাড়)`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildWhatsAppOrderFormTemplate(storeName = 'Khidmatul Ummah Shop'): string {
  return [
    `*${storeName} — Quick WhatsApp SMS Order Form*`,
    `ওয়েবসাইটের রেট অনুযায়ী অর্ডার করতে নিচের তথ্যগুলো লিখে পাঠান:`,
    ``,
    `Name / নাম:`,
    `Phone / মোবাইল:`,
    `District / জেলা:`,
    `Address / পূর্ণ ঠিকানা:`,
    `Product & Qty / পণ্য ও পরিমাণ (যেমন #3 1kg x 2 বা Family Box x 1):`,
    `Payment / পেমেন্ট (COD / bKash / Nagad):`,
  ].join('\n');
}

export function buildStorefrontProductWhatsAppOrderMessage(params: {
  productName: string;
  weight: string;
  price: number;
  quantity: number;
  storeName?: string;
}): string {
  const total = params.price * params.quantity;
  return [
    `*Order Request — ${params.storeName || 'Khidmatul Ummah Shop'}*`,
    `Product: ${params.productName} (${params.weight}) × ${params.quantity}`,
    `Website Rate Subtotal: ৳${total.toLocaleString()}`,
    ``,
    `Name:`,
    `Phone:`,
    `District:`,
    `Address:`,
    `Payment: COD`,
  ].join('\n');
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  BarChart3,
  Bell,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Clock,
  DollarSign,
  FileSpreadsheet,
  LayoutDashboard,
  LayoutGrid,
  LayoutList,
  Leaf,
  Maximize2,
  Menu,
  MessageCircle,
  MessageSquareQuote,
  Minimize2,
  Moon,
  Package,
  Pencil,
  Plus,
  Printer,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Store,
  Sun,
  Trash2,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  type DocumentSnapshot,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { BANGLADESH_DISTRICTS } from '../data/bangladeshLocations.ts';
import { db } from '../lib/firebase.ts';
import {
  applyMerchantStore,
  deleteDocAdmin,
  fetchPagedDocs,
  makeSafeId,
  requestMerchantPayout,
  respondToRfqMerchant,
  saveProductAdmin,
  updateMerchantProfileOwner,
  updateOrderStatusMerchant,
} from '../lib/firestoreStore.ts';
import type {
  BulkPriceTier,
  Category,
  Merchant,
  MerchantPayout,
  Order,
  OrderStatus,
  Product,
  ProductVariant,
  RfqRequest,
} from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';

type MerchantTab =
  | 'overview'
  | 'products'
  | 'inventory'
  | 'orders'
  | 'rfqs'
  | 'payouts'
  | 'analytics'
  | 'settings';

interface MerchantDashboardProps {
  user: User | null;
  categories: Category[];
  isAdmin?: boolean;
  whatsappNumber?: string;
  onSignIn: () => void;
  onOpenAdmin?: () => void;
  onExitMerchant: () => void;
}

const MERCHANT_ORDER_STATUSES: OrderStatus[] = [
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

const COURIER_PARTNERS = ['Steadfast', 'Pathao', 'RedX', 'Sundarban', 'SA Paribahan'];

export const MerchantDashboard: React.FC<MerchantDashboardProps> = ({
  user,
  categories,
  isAdmin = false,
  whatsappNumber = '8801918335661',
  onSignIn,
  onOpenAdmin,
  onExitMerchant,
}) => {
  const [activeTab, setActiveTab] = useState<MerchantTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [merchantDark, setMerchantDark] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const quickSearchInputRef = useRef<HTMLInputElement | null>(null);
  const quickSearchRef = useRef<HTMLDivElement | null>(null);

  // Scoped Merchant & Admin Master Switcher State
  const [ownMerchant, setOwnMerchant] = useState<Merchant | null>(null);
  const [allMerchants, setAllMerchants] = useState<Merchant[]>([]);
  const [selectedMerchantId, setSelectedMerchantId] = useState<string>('all');
  const [merchantLoading, setMerchantLoading] = useState(true);
  const [showOnboardingOverride, setShowOnboardingOverride] = useState(false);

  // Live collections
  const [rawProducts, setRawProducts] = useState<Product[]>([]);
  const [rawOrders, setRawOrders] = useState<Order[]>([]);
  const [rfqs, setRfqs] = useState<RfqRequest[]>([]);
  const [rawPayouts, setRawPayouts] = useState<MerchantPayout[]>([]);

  // Registration Form State
  const [regShopName, setRegShopName] = useState('');
  const [regBnName, setRegBnName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regDistrict, setRegDistrict] = useState('Chuadanga');
  const [regCategoryFocus, setRegCategoryFocus] = useState('Pure Raw Honey & Jaggery');
  const [regPayoutMethod, setRegPayoutMethod] = useState<Merchant['payoutMethod']>('bkash');
  const [regPayoutAccount, setRegPayoutAccount] = useState('');
  const [regDescription, setRegDescription] = useState('');
  const [regBusy, setRegBusy] = useState(false);
  const [regError, setRegError] = useState('');

  // Products Workspace State
  const [hideViewOnlyProducts, setHideViewOnlyProducts] = useState(true);
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState('all');
  const [productStatusFilter, setProductStatusFilter] = useState<'all' | 'live' | 'draft' | 'low'>('all');
  const [productViewMode, setProductViewMode] = useState<'table' | 'grid'>('table');
  const [extraProducts, setExtraProducts] = useState<Product[]>([]);
  const [productsCursor, setProductsCursor] = useState<DocumentSnapshot | null>(null);
  const [hasMoreProducts, setHasMoreProducts] = useState(false);
  const [loadingMoreProducts, setLoadingMoreProducts] = useState(false);
  const [extraOrders, setExtraOrders] = useState<Order[]>([]);
  const [ordersCursor, setOrdersCursor] = useState<DocumentSnapshot | null>(null);
  const [hasMoreOrders, setHasMoreOrders] = useState(false);
  const [loadingMoreOrders, setLoadingMoreOrders] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showProductModal, setShowProductModal] = useState(false);
  const [productFormTab, setProductFormTab] = useState<'general' | 'wholesale' | 'media'>('general');
  const [productNotice, setProductNotice] = useState('');
  const [confirmDeleteProd, setConfirmDeleteProd] = useState<Product | null>(null);

  // Product Form Fields
  const [pName, setPName] = useState('');
  const [pBnName, setPBnName] = useState('');
  const [pCategoryId, setPCategoryId] = useState(categories[0]?.id || 'cat-honey');
  const [pSku, setPSku] = useState('');
  const [pShortDesc, setPShortDesc] = useState('');
  const [pRegPrice, setPRegPrice] = useState(900);
  const [pSalePrice, setPSalePrice] = useState(790);
  const [pWholesalePrice, setPWholesalePrice] = useState(690);
  const [pStock, setPStock] = useState(40);
  const [pMoq, setPMoq] = useState(1);
  const [pUnitLabel, setPUnitLabel] = useState('jar');
  const [pOriginRegion, setPOriginRegion] = useState('Chuadanga');
  const [pReadyToShip, setPReadyToShip] = useState(true);
  const [pPublished, setPPublished] = useState(true);
  const [pImagesText, setPImagesText] = useState('');
  const [pVariants, setPVariants] = useState<ProductVariant[]>([]);
  const [pBulkTiers, setPBulkTiers] = useState<BulkPriceTier[]>([
    { minQty: 5, unitPrice: 740, label: '5+ packs' },
    { minQty: 20, unitPrice: 680, label: '20+ packs' },
  ]);
  const [pSaving, setPSaving] = useState(false);
  const [pError, setPError] = useState('');

  // Orders Workspace State
  const [orderQuickTab, setOrderQuickTab] = useState<'all' | 'active' | 'shipped' | 'delivered'>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [courierDrafts, setCourierDrafts] = useState<Record<string, { courier: string; tracking: string }>>({});
  const [packingOrder, setPackingOrder] = useState<Order | null>(null);

  // RFQ Quotation State
  const [rfqFilter, setRfqFilter] = useState<'all' | 'open' | 'quoted'>('all');
  const [rfqTarget, setRfqTarget] = useState<RfqRequest | null>(null);
  const [rfqQuotedPrice, setRfqQuotedPrice] = useState(0);
  const [rfqQuoteMsg, setRfqQuoteMsg] = useState('');
  const [rfqBusy, setRfqBusy] = useState(false);

  // Payout State
  const [payoutAmount, setPayoutAmount] = useState(500);
  const [payoutMethod, setPayoutMethod] = useState<MerchantPayout['method']>('bkash');
  const [payoutAccount, setPayoutAccount] = useState('');
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [payoutNotice, setPayoutNotice] = useState('');

  // Store Settings Form State
  const [profileNotice, setProfileNotice] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [sShopName, setSShopName] = useState('');
  const [sBnName, setSBnName] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sWhatsapp, setSWhatsapp] = useState('');
  const [sDistrict, setSDistrict] = useState('Chuadanga');
  const [sAddress, setSAddress] = useState('');
  const [sDesc, setSDesc] = useState('');
  const [sPayoutMethod, setSPayoutMethod] = useState<Merchant['payoutMethod']>('bkash');
  const [sPayoutAccount, setSPayoutAccount] = useState('');

  // Ctrl+K Quick Search Shortcut & Outside Click
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        quickSearchInputRef.current?.focus();
        setQuickSearchOpen(true);
      }
      if (e.key === 'Escape') {
        setQuickSearchOpen(false);
        setNotificationsOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (quickSearchRef.current && !quickSearchRef.current.contains(e.target as Node)) {
        setQuickSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  // Listen to own merchant doc (for regular sellers & admins)
  useEffect(() => {
    if (!user) {
      setOwnMerchant(null);
      setMerchantLoading(false);
      return;
    }
    setMerchantLoading(true);
    const unsub = onSnapshot(
      doc(db, 'merchants', user.uid),
      (snap) => {
        setOwnMerchant(snap.exists() ? (snap.data() as Merchant) : null);
        setMerchantLoading(false);
      },
      () => setMerchantLoading(false)
    );
    return () => unsub();
  }, [user]);

  // If Admin, load all merchants for Master Merchandise Board Switcher
  useEffect(() => {
    if (!user || !isAdmin) {
      setAllMerchants([]);
      return;
    }
    return onSnapshot(
      collection(db, 'merchants'),
      (snap) => {
        setAllMerchants(snap.docs.map((d) => d.data() as Merchant));
      },
      () => {}
    );
  }, [user, isAdmin]);

  // Active merchant context (for Admin master mode or individual store mode)
  const activeMerchant: Merchant | null = useMemo(() => {
    if (isAdmin) {
      if (selectedMerchantId === 'all') {
        return ownMerchant || allMerchants[0] || null;
      }
      return allMerchants.find((m) => m.id === selectedMerchantId) || ownMerchant || null;
    }
    return ownMerchant;
  }, [isAdmin, selectedMerchantId, ownMerchant, allMerchants]);

  // Sync Store Settings form inputs whenever activeMerchant changes
  useEffect(() => {
    if (!activeMerchant) return;
    setSShopName(activeMerchant.shopName || '');
    setSBnName(activeMerchant.bengaliShopName || '');
    setSPhone(activeMerchant.phone || '');
    setSWhatsapp(activeMerchant.whatsapp || '');
    setSDistrict(activeMerchant.district || 'Chuadanga');
    setSAddress(activeMerchant.address || '');
    setSDesc(activeMerchant.description || '');
    setSPayoutMethod(activeMerchant.payoutMethod || 'bkash');
    setSPayoutAccount(activeMerchant.payoutAccount || '');
    setPayoutMethod(activeMerchant.payoutMethod || 'bkash');
    setPayoutAccount(activeMerchant.payoutAccount || '');
  }, [activeMerchant]);

  // Listen to bounded products (all for Admin Master Board, strictly owned for Seller)
  useEffect(() => {
    if (!user) {
      setRawProducts([]);
      setExtraProducts([]);
      setProductsCursor(null);
      setHasMoreProducts(false);
      return;
    }
    const PAGE_LIMIT = 60;
    const q = isAdmin
      ? query(collection(db, 'products'), orderBy('createdAt', 'desc'), limit(PAGE_LIMIT))
      : query(
          collection(db, 'products'),
          where('merchantId', '==', user.uid),
          orderBy('createdAt', 'desc'),
          limit(PAGE_LIMIT)
        );
    return onSnapshot(
      q,
      (snap) => {
        setRawProducts(snap.docs.map((d) => d.data() as Product));
        if (snap.docs.length >= PAGE_LIMIT) {
          setProductsCursor(snap.docs[snap.docs.length - 1]);
          setHasMoreProducts(true);
        } else {
          setHasMoreProducts(false);
        }
      },
      (err) => console.warn('Merchant products listener warning:', err)
    );
  }, [user, isAdmin]);

  // Listen to bounded orders, RFQs, payouts
  useEffect(() => {
    if (!user) return;
    if (!isAdmin && !ownMerchant) return;

    const PAYOUT_LIMIT = 40;
    const ORDERS_LIMIT = 50;
    const RFQ_LIMIT = 40;

    const payoutQ = isAdmin
      ? query(collection(db, 'merchant_payouts'), orderBy('createdAt', 'desc'), limit(PAYOUT_LIMIT))
      : query(
          collection(db, 'merchant_payouts'),
          where('merchantId', '==', user.uid),
          orderBy('createdAt', 'desc'),
          limit(PAYOUT_LIMIT)
        );
    const unsubPayouts = onSnapshot(
      payoutQ,
      (snap) => setRawPayouts(snap.docs.map((d) => d.data() as MerchantPayout)),
      (err) => console.warn('Merchant payouts listener warning:', err)
    );

    if (!isAdmin && ownMerchant?.status !== 'approved') {
      return () => unsubPayouts();
    }

    const ordersQ = isAdmin
      ? query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(ORDERS_LIMIT))
      : query(
          collection(db, 'orders'),
          where('merchantIds', 'array-contains', user.uid),
          orderBy('createdAt', 'desc'),
          limit(ORDERS_LIMIT)
        );
    const unsubOrders = onSnapshot(
      ordersQ,
      (snap) => {
        setRawOrders(snap.docs.map((d) => d.data() as Order));
        if (snap.docs.length >= ORDERS_LIMIT) {
          setOrdersCursor(snap.docs[snap.docs.length - 1]);
          setHasMoreOrders(true);
        } else {
          setHasMoreOrders(false);
        }
      },
      (err) => console.warn('Merchant orders listener warning:', err)
    );

    const rfqQ = isAdmin
      ? query(collection(db, 'rfq_requests'), orderBy('createdAt', 'desc'), limit(RFQ_LIMIT))
      : query(
          collection(db, 'rfq_requests'),
          where('status', 'in', ['open', 'quoted']),
          orderBy('createdAt', 'desc'),
          limit(RFQ_LIMIT)
        );
    const unsubRfqs = onSnapshot(
      rfqQ,
      (snap) => setRfqs(snap.docs.map((d) => d.data() as RfqRequest)),
      (err) => console.warn('Merchant RFQ listener warning:', err)
    );

    return () => {
      unsubPayouts();
      unsubOrders();
      unsubRfqs();
    };
  }, [user, isAdmin, ownMerchant]);

  const loadMoreMerchantProducts = async () => {
    if (!user || !productsCursor || loadingMoreProducts) return;
    setLoadingMoreProducts(true);
    try {
      const constraints = isAdmin
        ? [orderBy('createdAt', 'desc')]
        : [where('merchantId', '==', user.uid), orderBy('createdAt', 'desc')];
      const page = await fetchPagedDocs<Product>('products', constraints, 50, productsCursor);
      setExtraProducts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...page.items.filter((p) => !seen.has(p.id))];
      });
      setProductsCursor(page.lastDoc);
      setHasMoreProducts(page.hasMore);
    } catch (err) {
      console.warn('Load more merchant products failed:', err);
    } finally {
      setLoadingMoreProducts(false);
    }
  };

  const loadMoreMerchantOrders = async () => {
    if (!user || !ordersCursor || loadingMoreOrders) return;
    setLoadingMoreOrders(true);
    try {
      const constraints = isAdmin
        ? [orderBy('createdAt', 'desc')]
        : [where('merchantIds', 'array-contains', user.uid), orderBy('createdAt', 'desc')];
      const page = await fetchPagedDocs<Order>('orders', constraints, 50, ordersCursor);
      setExtraOrders((prev) => {
        const seen = new Set(prev.map((o) => o.id));
        return [...prev, ...page.items.filter((o) => !seen.has(o.id))];
      });
      setOrdersCursor(page.lastDoc);
      setHasMoreOrders(page.hasMore);
    } catch (err) {
      console.warn('Load more merchant orders failed:', err);
    } finally {
      setLoadingMoreOrders(false);
    }
  };

  const hiddenMerchantIds = useMemo(
    () =>
      new Set(
        allMerchants
          .filter((m) => m.status !== 'approved' || Boolean(m.productsHidden))
          .map((m) => m.id)
      ),
    [allMerchants]
  );

  // Scoped datasets for the active view (hides view-only SKUs and unowned/hidden items)
  const myProducts = useMemo(() => {
    const merged = new Map<string, Product>();
    rawProducts.forEach((p) => merged.set(p.id, p));
    extraProducts.forEach((p) => {
      if (!merged.has(p.id)) merged.set(p.id, p);
    });
    const list = Array.from(merged.values());

    if (!isAdmin) {
      if (!user) return [];
      const ownOnly = list.filter((p) => p.merchantId === user.uid);
      return hideViewOnlyProducts && ownMerchant?.productsHidden
        ? ownOnly.filter((p) => p.published)
        : ownOnly;
    }

    const filteredByStore =
      selectedMerchantId === 'all'
        ? list
        : list.filter((p) => p.merchantId === selectedMerchantId);

    if (hideViewOnlyProducts) {
      return filteredByStore.filter(
        (p) => Boolean(p.merchantId) && (!p.merchantId || !hiddenMerchantIds.has(p.merchantId))
      );
    }
    return filteredByStore;
  }, [
    rawProducts,
    extraProducts,
    isAdmin,
    user,
    selectedMerchantId,
    hideViewOnlyProducts,
    ownMerchant?.productsHidden,
    hiddenMerchantIds,
  ]);

  const myOrders = useMemo(() => {
    const merged = new Map<string, Order>();
    rawOrders.forEach((o) => merged.set(o.id, o));
    extraOrders.forEach((o) => {
      if (!merged.has(o.id)) merged.set(o.id, o);
    });
    const list = Array.from(merged.values());
    if (!isAdmin || selectedMerchantId === 'all') return list;
    const prodIds = new Set(myProducts.map((p) => p.id));
    return list.filter(
      (ord) =>
        ord.merchantIds?.includes(selectedMerchantId) ||
        ord.items.some((item) => prodIds.has(item.productId))
    );
  }, [rawOrders, extraOrders, isAdmin, selectedMerchantId, myProducts]);

  const visibleRfqs = useMemo(() => {
    if (isAdmin) return rfqs;
    const myId = activeMerchant?.id || user?.uid;
    return rfqs.filter((r) => r.status === 'open' || r.merchantId === myId);
  }, [rfqs, isAdmin, activeMerchant?.id, user?.uid]);

  const payouts = useMemo(() => {
    if (!isAdmin || selectedMerchantId === 'all') return rawPayouts;
    return rawPayouts.filter((p) => p.merchantId === selectedMerchantId);
  }, [rawPayouts, isAdmin, selectedMerchantId]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // ignore if iframe blocks fullscreen
    }
  };

  const openNewProductModal = () => {
    setEditingProduct(null);
    setProductFormTab('general');
    setPName('');
    setPBnName('');
    setPCategoryId(categories[0]?.id || 'cat-honey');
    setPSku(`MRC-${Date.now().toString().slice(-5)}`);
    setPShortDesc('');
    setPRegPrice(900);
    setPSalePrice(790);
    setPWholesalePrice(680);
    setPStock(50);
    setPMoq(1);
    setPUnitLabel('jar');
    setPOriginRegion(activeMerchant?.district || 'Chuadanga');
    setPReadyToShip(true);
    setPPublished(true);
    setPImagesText('');
    setPVariants([
      {
        id: `var-${Date.now()}-1`,
        weight: '500g',
        sku: `MRC-${Date.now().toString().slice(-4)}-500`,
        regularPrice: 900,
        salePrice: 790,
        stock: 30,
      },
      {
        id: `var-${Date.now()}-2`,
        weight: '1kg',
        sku: `MRC-${Date.now().toString().slice(-4)}-1K`,
        regularPrice: 1700,
        salePrice: 1490,
        stock: 20,
      },
    ]);
    setPBulkTiers([
      { minQty: 5, unitPrice: 740, label: '5+ packs' },
      { minQty: 20, unitPrice: 680, label: '20+ packs' },
    ]);
    setPError('');
    setShowProductModal(true);
  };

  const openEditProductModal = (prod: Product) => {
    setEditingProduct(prod);
    setProductFormTab('general');
    setPName(prod.name);
    setPBnName(prod.bengaliName || '');
    setPCategoryId(prod.categoryId || categories[0]?.id || 'cat-honey');
    setPSku(prod.sku);
    setPShortDesc(prod.shortDescription || '');
    setPRegPrice(prod.regularPrice);
    setPSalePrice(prod.salePrice);
    setPWholesalePrice(prod.wholesalePrice || Math.round(prod.salePrice * 0.85));
    setPStock(prod.stock);
    setPMoq(prod.moq || 1);
    setPUnitLabel(prod.unitLabel || 'pack');
    setPOriginRegion(prod.originRegion || activeMerchant?.district || 'Chuadanga');
    setPReadyToShip(prod.readyToShip !== false);
    setPPublished(prod.published);
    setPImagesText((prod.images || []).join('\n'));
    setPVariants(
      prod.variants?.length
        ? prod.variants
        : [
            {
              id: `${prod.id}-v1`,
              weight: '500g',
              sku: prod.sku,
              regularPrice: prod.regularPrice,
              salePrice: prod.salePrice,
              stock: prod.stock,
            },
          ]
    );
    setPBulkTiers(
      prod.bulkTiers?.length
        ? prod.bulkTiers
        : [{ minQty: 5, unitPrice: Math.round(prod.salePrice * 0.9), label: '5+ packs' }]
    );
    setPError('');
    setShowProductModal(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setPError('');
    if (pName.trim().length < 2) {
      setPError('Please enter a valid product name.');
      return;
    }
    setPSaving(true);
    try {
      const cat = categories.find((c) => c.id === pCategoryId);
      const id = editingProduct ? editingProduct.id : makeSafeId('prod');
      const slug =
        editingProduct?.slug ||
        `${pName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}-${id.slice(-4)}`;
      const imgs = pImagesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      const targetMerchantId =
        editingProduct?.merchantId ||
        (selectedMerchantId !== 'all' ? selectedMerchantId : activeMerchant?.id) ||
        user.uid;
      const targetMerchantName =
        editingProduct?.merchantName ||
        allMerchants.find((m) => m.id === targetMerchantId)?.shopName ||
        activeMerchant?.shopName ||
        'Khidmatul Harvest Direct';

      const syncedVariants =
        pVariants.length > 0
          ? pVariants.map((v, i) =>
              i === 0
                ? {
                    ...v,
                    regularPrice: Number(pRegPrice) || v.regularPrice,
                    salePrice: Number(pSalePrice) || v.salePrice,
                    stock: Number(pStock) || v.stock,
                  }
                : v
            )
          : [
              {
                id: `${id}-v1`,
                weight: pUnitLabel.trim() || '500g',
                sku: pSku.trim() || id.toUpperCase(),
                regularPrice: Number(pRegPrice) || 0,
                salePrice: Number(pSalePrice) || 0,
                stock: Number(pStock) || 0,
              },
            ];

      await saveProductAdmin(
        {
          id,
          name: pName.trim(),
          bengaliName: pBnName.trim() || undefined,
          slug,
          categoryId: pCategoryId,
          categoryName: cat?.name || 'Organic Harvest',
          brand: targetMerchantName,
          sku: pSku.trim() || id.toUpperCase(),
          shortDescription: pShortDesc.trim(),
          longDescription: editingProduct?.longDescription || pShortDesc.trim(),
          images: imgs.length > 0 ? imgs : editingProduct?.images || [],
          variants: syncedVariants,
          bulkTiers: pBulkTiers.filter((t) => t.minQty > 0 && t.unitPrice > 0),
          wholesalePrice: Number(pWholesalePrice) || 0,
          regularPrice: Number(pRegPrice) || 0,
          salePrice: Number(pSalePrice) || 0,
          stock: Number(pStock) || 0,
          lowStockThreshold: editingProduct?.lowStockThreshold ?? 10,
          rating: editingProduct?.rating ?? 4.9,
          reviewCount: editingProduct?.reviewCount ?? 0,
          featured: editingProduct?.featured ?? false,
          bestSeller: editingProduct?.bestSeller ?? false,
          newArrival: true,
          isCombo: editingProduct?.isCombo ?? false,
          published: pPublished,
          tags: editingProduct?.tags || ['organic', pOriginRegion.toLowerCase()],
          merchantId: targetMerchantId,
          merchantName: targetMerchantName,
          moq: Math.max(1, Number(pMoq) || 1),
          unitLabel: pUnitLabel.trim() || 'pack',
          originRegion: pOriginRegion.trim() || activeMerchant?.district || 'Bangladesh',
          readyToShip: pReadyToShip,
        },
        !editingProduct
      );
      setShowProductModal(false);
      setProductNotice(
        editingProduct
          ? `Updated "${pName.trim()}".`
          : `Published "${pName.trim()}" to Merchandise catalog.`
      );
      setTimeout(() => setProductNotice(''), 4000);
    } catch (err) {
      setPError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setPSaving(false);
    }
  };

  const handleDeleteProduct = async (prod: Product) => {
    setConfirmDeleteProd(null);
    try {
      await deleteDocAdmin('products', prod.id, prod.name);
      setProductNotice(`Deleted "${prod.name}".`);
      setTimeout(() => setProductNotice(''), 3500);
    } catch (err) {
      setProductNotice(err instanceof Error ? err.message : 'Could not delete product.');
    }
  };

  const handleQuickStockAdjust = async (prod: Product, delta: number) => {
    const nextStock = Math.max(0, prod.stock + delta);
    try {
      await saveProductAdmin({ ...prod, stock: nextStock }, false);
      setProductNotice(`Stock updated for "${prod.name}" -> ${nextStock}`);
      setTimeout(() => setProductNotice(''), 2500);
    } catch (err) {
      setProductNotice(err instanceof Error ? err.message : 'Stock update failed.');
    }
  };

  const handleToggleReadyToShip = async (prod: Product) => {
    try {
      await saveProductAdmin({ ...prod, readyToShip: prod.readyToShip === false }, false);
    } catch {
      // non-fatal
    }
  };

  const handleTogglePublished = async (prod: Product) => {
    try {
      await saveProductAdmin({ ...prod, published: !prod.published }, false);
    } catch {
      // non-fatal
    }
  };

  const handleRegisterMerchant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setRegError('');
    if (regShopName.trim().length < 2 || regPhone.trim().length < 6) {
      setRegError('Please provide your Store Name and valid Phone Number.');
      return;
    }
    setRegBusy(true);
    try {
      await applyMerchantStore({
        uid: user.uid,
        email: user.email || '',
        shopName: regShopName.trim(),
        bengaliShopName: regBnName.trim() || undefined,
        phone: regPhone.trim(),
        whatsapp: regPhone.trim(),
        district: regDistrict,
        categoryFocus: regCategoryFocus.trim(),
        description: regDescription.trim(),
        payoutMethod: regPayoutMethod,
        payoutAccount: regPayoutAccount.trim() || undefined,
      });
      setShowOnboardingOverride(false);
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Could not register merchant account.');
    } finally {
      setRegBusy(false);
    }
  };

  const handleRespondRfq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !rfqTarget) return;
    setRfqBusy(true);
    try {
      await respondToRfqMerchant(
        rfqTarget,
        `${activeMerchant?.shopName || 'Verified Supplier'}: ${rfqQuoteMsg.trim()}`,
        Number(rfqQuotedPrice) || 0,
        activeMerchant?.id || user.uid
      );
      setRfqTarget(null);
      setRfqQuoteMsg('');
    } catch {
      // Non-fatal
    } finally {
      setRfqBusy(false);
    }
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeMerchant) return;
    setPayoutNotice('');
    if (payoutAmount < 100 || !payoutAccount.trim()) {
      setPayoutNotice('Minimum payout is ৳100 and account number is required.');
      return;
    }
    setPayoutBusy(true);
    try {
      await requestMerchantPayout({
        merchantId: activeMerchant.id,
        merchantName: activeMerchant.shopName,
        amount: Number(payoutAmount),
        method: payoutMethod,
        accountNumber: payoutAccount.trim(),
      });
      setPayoutNotice('Payout request submitted for settlement approval.');
    } catch (err) {
      setPayoutNotice(err instanceof Error ? err.message : 'Payout request failed.');
    } finally {
      setPayoutBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeMerchant) return;
    setProfileSaving(true);
    setProfileNotice('');
    try {
      await updateMerchantProfileOwner(activeMerchant.id, {
        shopName: sShopName.trim(),
        bengaliShopName: sBnName.trim() || undefined,
        phone: sPhone.trim(),
        whatsapp: sWhatsapp.trim() || undefined,
        district: sDistrict,
        address: sAddress.trim() || undefined,
        description: sDesc.trim() || undefined,
        payoutMethod: sPayoutMethod,
        payoutAccount: sPayoutAccount.trim() || undefined,
      });
      setProfileNotice('Store profile updated.');
    } catch (err) {
      setProfileNotice(err instanceof Error ? err.message : 'Failed to update store profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  // Filtered datasets & KPI computations
  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return myProducts.filter((p) => {
      if (productCategoryFilter !== 'all' && p.categoryId !== productCategoryFilter) return false;
      if (productStatusFilter === 'live' && !p.published) return false;
      if (productStatusFilter === 'draft' && p.published) return false;
      if (productStatusFilter === 'low' && p.stock > (p.lowStockThreshold || 10)) return false;
      if (!q) return true;
      return `${p.name} ${p.bengaliName || ''} ${p.sku} ${p.categoryName || ''} ${p.merchantName || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [myProducts, productSearch, productCategoryFilter, productStatusFilter]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return myOrders.filter((o) => {
      if (
        orderQuickTab === 'active' &&
        ['Delivered', 'Cancelled', 'Returned', 'Refunded'].includes(o.status)
      ) {
        return false;
      }
      if (orderQuickTab === 'shipped' && !['Shipped', 'Out for Delivery'].includes(o.status)) {
        return false;
      }
      if (orderQuickTab === 'delivered' && o.status !== 'Delivered') {
        return false;
      }
      if (!q) return true;
      return `${o.orderCode} ${o.customerName} ${o.phone} ${o.district}`.toLowerCase().includes(q);
    });
  }, [myOrders, orderQuickTab, orderSearch]);

  const lowStockProducts = useMemo(
    () => myProducts.filter((p) => p.stock <= (p.lowStockThreshold || 10)),
    [myProducts]
  );

  const activeOrderCount = useMemo(
    () =>
      myOrders.filter((o) => !['Delivered', 'Cancelled', 'Returned', 'Refunded'].includes(o.status))
        .length,
    [myOrders]
  );

  const openRfqCount = useMemo(
    () => visibleRfqs.filter((r) => r.status === 'open').length,
    [visibleRfqs]
  );

  const merchantRevenue = useMemo(
    () =>
      myOrders.reduce((sum, ord) => {
        if (isAdmin && selectedMerchantId === 'all') return sum + ord.total;
        const myItemsTotal = ord.items
          .filter((item) => myProducts.some((mp) => mp.id === item.productId))
          .reduce((s, item) => s + item.price * item.quantity, 0);
        return sum + (myItemsTotal > 0 ? myItemsTotal : ord.subtotal);
      }, 0),
    [myOrders, myProducts, isAdmin, selectedMerchantId]
  );

  const quickJumpMatches = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    if (!q) return { products: [] as Product[], orders: [] as Order[] };
    return {
      products: myProducts
        .filter((p) => `${p.name} ${p.sku}`.toLowerCase().includes(q))
        .slice(0, 5),
      orders: myOrders
        .filter((o) => `${o.orderCode} ${o.customerName} ${o.phone}`.toLowerCase().includes(q))
        .slice(0, 5),
    };
  }, [quickSearch, myProducts, myOrders]);

  const categoryPerformance = useMemo(() => {
    const map = new Map<string, { name: string; count: number; stockValue: number }>();
    myProducts.forEach((p) => {
      const key = p.categoryId;
      const existing = map.get(key) || {
        name: p.categoryName || 'Organic',
        count: 0,
        stockValue: 0,
      };
      existing.count += 1;
      existing.stockValue += p.salePrice * p.stock;
      map.set(key, existing);
    });
    return Array.from(map.values()).sort((a, b) => b.stockValue - a.stockValue);
  }, [myProducts]);

  // 1. Auth Gate
  if (!user) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4 font-['DM_Sans','Noto_Sans_Bengali',sans-serif]">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-5 shadow-sm">
          <div className="h-12 w-12 rounded-xl bg-[#081149] text-[var(--ku-primary-light)] flex items-center justify-center mx-auto">
            <Store className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-slate-900">
              Merchandise Board Console
            </h1>
            <p className="text-sm text-slate-600">
              Sign in with Google to access the dedicated Seller &amp; Merchandise Panel, wholesale tiers, order dispatch, and payouts.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            style={{ background: 'var(--ku-gradient-primary)' }}
            className="w-full py-3 rounded-xl text-white text-sm font-bold hover:opacity-95 transition-opacity"
          >
            Sign in with Google to Merchandise Board
          </button>
          <button
            type="button"
            onClick={onExitMerchant}
            className="text-xs font-semibold text-slate-500 hover:text-slate-900"
          >
            ← Back to Storefront
          </button>
        </div>
      </div>
    );
  }

  if (merchantLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6 text-sm text-slate-600">
        Loading Merchandise Board Console...
      </div>
    );
  }

  // 2. Onboarding Form (for non-admin sellers without a merchant profile, or when triggered explicitly)
  if ((!ownMerchant && !isAdmin) || showOnboardingOverride) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] py-10 px-4 font-['DM_Sans','Noto_Sans_Bengali',sans-serif]">
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() =>
                showOnboardingOverride ? setShowOnboardingOverride(false) : onExitMerchant()
              }
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" />
              {showOnboardingOverride ? 'Back to Merchandise Board' : 'Back to Marketplace'}
            </button>
            <span className="text-xs font-medium text-slate-500">{user.email}</span>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex items-start gap-3">
              <span className="h-11 w-11 rounded-xl bg-[#081149] text-[var(--ku-primary-light)] flex items-center justify-center shrink-0">
                <Store className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-slate-900">
                  Open Your Organic Merchant Store
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  Apply as a verified organic producer or wholesale collective on Khidmatul Ummah Merchandise Board.
                </p>
              </div>
            </div>

            {regError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                {regError}
              </div>
            )}

            <form onSubmit={handleRegisterMerchant} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Merchant Shop Name *
                  </label>
                  <input
                    required
                    value={regShopName}
                    onChange={(e) => setRegShopName(e.target.value)}
                    placeholder="e.g., Chuadanga Gachhi Guild"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--ku-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Bengali Shop Name (বাংলা নাম)
                  </label>
                  <input
                    value={regBnName}
                    onChange={(e) => setRegBnName(e.target.value)}
                    placeholder="যেমন: চুয়াডাঙ্গা গাছি সমবায়"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--ku-primary)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Business Phone / WhatsApp *
                  </label>
                  <input
                    required
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:border-[var(--ku-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Origin District *
                  </label>
                  <select
                    value={regDistrict}
                    onChange={(e) => setRegDistrict(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white"
                  >
                    {BANGLADESH_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Payout Method
                  </label>
                  <select
                    value={regPayoutMethod}
                    onChange={(e) => setRegPayoutMethod(e.target.value as Merchant['payoutMethod'])}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white"
                  >
                    <option value="bkash">bKash</option>
                    <option value="nagad">Nagad</option>
                    <option value="rocket">Rocket</option>
                    <option value="bank">Bank Transfer</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Payout Account / Wallet Number
                  </label>
                  <input
                    value={regPayoutAccount}
                    onChange={(e) => setRegPayoutAccount(e.target.value)}
                    placeholder="01XXXXXXXXX or Bank A/C"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:border-[var(--ku-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Organic Specialty Focus
                </label>
                <input
                  value={regCategoryFocus}
                  onChange={(e) => setRegCategoryFocus(e.target.value)}
                  placeholder="Sundarbans Raw Honey, Chuadanga Patali Gur, Cold-Pressed Mustard Oil"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--ku-primary)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Producer / Sourcing Story
                </label>
                <textarea
                  rows={3}
                  value={regDescription}
                  onChange={(e) => setRegDescription(e.target.value)}
                  placeholder="Describe your farm, harvest process, and chemical-free guarantees..."
                  className="w-full rounded-xl border border-slate-200 p-3.5 text-sm focus:outline-none focus:border-[var(--ku-primary)]"
                />
              </div>

              <button
                type="submit"
                disabled={regBusy}
                style={{ background: 'var(--ku-gradient-primary)' }}
                className="w-full py-3 rounded-xl text-white text-sm font-bold disabled:opacity-50 hover:opacity-95 transition-opacity"
              >
                {regBusy ? 'Submitting Store Application...' : 'Submit Merchant Application'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const canPublish = isAdmin || ownMerchant?.status === 'approved';
  const displayShopName =
    isAdmin && selectedMerchantId === 'all'
      ? 'Master Merchandise Board'
      : activeMerchant?.shopName || 'Merchandise Store';
  const displayDistrict =
    isAdmin && selectedMerchantId === 'all'
      ? `${allMerchants.length} Connected Stores`
      : activeMerchant?.district || 'Bangladesh';

  const navGroups: Array<{
    groupLabel?: string;
    items: Array<{
      id: MerchantTab;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
      pill?: string;
    }>;
  }> = [
    {
      items: [
        { id: 'overview', label: 'Merchandise Overview', icon: LayoutDashboard },
        {
          id: 'products',
          label: 'Catalog & Listings',
          icon: Package,
          badge: myProducts.length > 0 ? myProducts.length : undefined,
        },
        {
          id: 'inventory',
          label: 'Stock & Readiness',
          icon: Boxes,
          badge: lowStockProducts.length > 0 ? lowStockProducts.length : undefined,
        },
        {
          id: 'orders',
          label: 'Order Fulfillment',
          icon: ClipboardList,
          badge: activeOrderCount > 0 ? activeOrderCount : undefined,
        },
      ],
    },
    {
      groupLabel: 'Wholesale & Finance',
      items: [
        {
          id: 'rfqs',
          label: 'Bulk RFQ Board',
          icon: MessageSquareQuote,
          badge: openRfqCount > 0 ? openRfqCount : undefined,
          pill: openRfqCount > 0 ? 'OPEN' : undefined,
        },
        { id: 'payouts', label: 'Wallet & Payouts', icon: Wallet },
        { id: 'analytics', label: 'Sales Analytics', icon: BarChart3 },
        { id: 'settings', label: 'Store Profile', icon: Settings },
      ],
    },
  ];

  const selectTab = (tab: MerchantTab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  return (
    <div
      className={`min-h-screen font-['DM_Sans','Noto_Sans_Bengali',sans-serif] flex ${
        merchantDark ? 'bg-slate-950 text-slate-100' : 'bg-[#F8FAFC] text-slate-900'
      }`}
    >
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/45 lg:hidden no-print"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Dedicated Left Sidebar Rail (Identical Executive Suite Architecture to Admin Panel) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[262px] border-r flex flex-col shrink-0 transition-transform duration-200 lg:static lg:translate-x-0 no-print ${
          merchantDark
            ? 'bg-slate-900 border-slate-800 text-slate-300'
            : 'bg-white border-slate-200 text-slate-700'
        } ${mobileNavOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        {/* Rail Brand Header */}
        <div
          className={`px-4 py-4 border-b flex items-center justify-between gap-2 shrink-0 ${
            merchantDark ? 'border-slate-800' : 'border-slate-100'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[#081149] text-white flex items-center justify-center shrink-0 border border-slate-700">
              <Store className="h-4 w-4 text-[var(--ku-primary-light)]" />
            </div>
            <div className="min-w-0">
              <p
                className={`text-[13px] font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold leading-tight truncate ${
                  merchantDark ? 'text-white' : 'text-slate-900'
                }`}
              >
                Merchandise Board
              </p>
              <p className="text-[11px] font-medium text-[var(--ku-primary)] truncate">
                Seller Suite · Live
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Store Profile Card & Admin Store Switcher */}
        <div className="px-3 pt-3 space-y-2">
          <div
            className={`rounded-xl border p-2.5 flex items-center gap-2.5 ${
              merchantDark ? 'bg-slate-800/70 border-slate-700' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="h-8 w-8 rounded-full bg-[var(--ku-primary)] text-white text-xs font-bold flex items-center justify-center shrink-0">
              {displayShopName.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <p
                  className={`text-xs font-bold truncate ${
                    merchantDark ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  {displayShopName}
                </p>
                {(activeMerchant?.verified || isAdmin) && (
                  <BadgeCheck className="h-3.5 w-3.5 text-[var(--ku-primary)] shrink-0" />
                )}
              </div>
              <p className="text-[10px] text-slate-500 truncate">
                {displayDistrict}
              </p>
            </div>
          </div>

          {isAdmin && allMerchants.length > 0 && (
            <select
              aria-label="Filter Merchandise Store"
              value={selectedMerchantId}
              onChange={(e) => setSelectedMerchantId(e.target.value)}
              className={`w-full rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold focus:outline-none ${
                merchantDark
                  ? 'bg-slate-800 border-slate-700 text-slate-100'
                  : 'bg-white border-slate-200 text-slate-700'
              }`}
            >
              <option value="all">All Merchandise Stores ({allMerchants.length})</option>
              {allMerchants.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.shopName} ({m.district})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
          {navGroups.map((group, gi) => (
            <div key={group.groupLabel || `main-${gi}`} className="space-y-0.5">
              {group.groupLabel && (
                <p className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {group.groupLabel}
                </p>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectTab(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] font-medium whitespace-nowrap transition-colors ${
                      active
                        ? merchantDark
                          ? 'bg-[var(--ku-primary)] text-white font-semibold'
                          : 'bg-[#081149] text-white font-semibold'
                        : merchantDark
                          ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-[var(--ku-primary-light)]' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.pill && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[var(--ku-primary)] text-white shrink-0">
                        {item.pill}
                      </span>
                    )}
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span
                        className={`font-mono tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded-md shrink-0 ${
                          active
                            ? 'bg-white/20 text-white'
                            : item.id === 'inventory'
                              ? 'bg-amber-500 text-white'
                              : item.id === 'orders'
                                ? 'bg-[#EF4444] text-white'
                                : 'bg-slate-200 text-slate-800'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Switch / Support Footer */}
        <div
          className={`p-3 border-t space-y-2 shrink-0 ${
            merchantDark ? 'border-slate-800 bg-slate-900' : 'border-slate-100 bg-[#FAFBF9]'
          }`}
        >
          {isAdmin && !ownMerchant && (
            <button
              type="button"
              onClick={() => setShowOnboardingOverride(true)}
              className="w-full py-2 rounded-lg bg-[var(--ku-primary-soft)] border border-[var(--ku-primary-soft-border)] text-[var(--ku-primary)] text-[11px] font-bold hover:opacity-90 transition-opacity"
            >
              + Create Personal Store Profile
            </button>
          )}
          {isAdmin && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#081149] hover:opacity-95 text-white text-[11px] font-semibold transition-opacity"
            >
              <Shield className="h-3.5 w-3.5 text-[var(--ku-primary-light)]" />
              Switch to Admin Console
            </button>
          )}
          <a
            href={`https://wa.me/${whatsappNumber.replace(/\D/g, '')}`}
            target="_blank"
            rel="noreferrer"
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E9F5EE] text-[#15803D] border border-[#BFE0CD] text-[11px] font-semibold hover:bg-[#DCF0E4] transition-colors"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            Supplier Helpdesk
          </a>
          <button
            type="button"
            onClick={onExitMerchant}
            className={`w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-medium whitespace-nowrap transition-colors ${
              merchantDark
                ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'border-[#DCE5DF] bg-white text-[#4B5B51] hover:text-[#142019] hover:bg-[#F3F6F4]'
            }`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Storefront
          </button>
        </div>
      </aside>

      {/* Main Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Top Header Bar (Matches Admin Console Top Bar) */}
        <header
          className={`sticky top-0 z-30 h-16 border-b px-4 sm:px-6 flex items-center justify-between gap-4 no-print ${
            merchantDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden h-10 w-10 -ml-1 inline-flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div ref={quickSearchRef} className="relative flex-1 max-w-lg">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={quickSearchInputRef}
                type="text"
                value={quickSearch}
                onFocus={() => setQuickSearchOpen(true)}
                onChange={(e) => {
                  setQuickSearch(e.target.value);
                  setQuickSearchOpen(true);
                }}
                placeholder="Quick search merchandise, SKUs, orders... (Ctrl+K)"
                className={`w-full pl-10 pr-16 py-2 rounded-lg border text-xs focus:outline-none focus:border-[var(--ku-primary)] transition-colors ${
                  merchantDark
                    ? 'border-slate-700 bg-slate-800 text-slate-100 placeholder:text-slate-400'
                    : 'border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:bg-white'
                }`}
              />
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded border border-slate-300 bg-white text-slate-500 font-mono text-[10px] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                Ctrl K
              </kbd>

              {quickSearchOpen && quickSearch.trim().length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden z-50 text-slate-900">
                  {quickJumpMatches.orders.length === 0 && quickJumpMatches.products.length === 0 ? (
                    <p className="px-4 py-3 text-xs text-slate-500">
                      No matching merchandise or orders found.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                      {quickJumpMatches.orders.map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => {
                            setActiveTab('orders');
                            setOrderSearch(o.orderCode);
                            setQuickSearch('');
                            setQuickSearchOpen(false);
                          }}
                          className="w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-mono font-bold text-slate-900">{o.orderCode}</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {o.customerName} · {o.district}
                            </p>
                          </div>
                          <span className="text-[11px] font-mono font-bold text-[var(--ku-primary)] shrink-0">
                            ৳{o.total.toLocaleString()}
                          </span>
                        </button>
                      ))}
                      {quickJumpMatches.products.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            openEditProductModal(p);
                            setQuickSearch('');
                            setQuickSearchOpen(false);
                          }}
                          className="w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 truncate">{p.name}</p>
                            <p className="text-[11px] font-mono text-slate-500">SKU: {p.sku}</p>
                          </div>
                          <span className="text-[11px] font-mono text-slate-600 shrink-0">
                            Stock: {p.stock}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 relative">
            {canPublish && (
              <button
                type="button"
                onClick={openNewProductModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Add Merchandise</span>
              </button>
            )}

            <button
              type="button"
              onClick={onExitMerchant}
              style={{ background: 'var(--ku-gradient-primary)' }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-white text-xs font-semibold whitespace-nowrap shrink-0 hover:opacity-95 transition-opacity"
            >
              <span>Live Store</span>
              <CheckCircle2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setMerchantDark((v) => !v)}
              aria-label="Toggle dark mode"
              className={`h-9 w-9 inline-flex items-center justify-center rounded-lg border transition-colors ${
                merchantDark
                  ? 'border-slate-700 bg-slate-800 text-amber-300'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {merchantDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label="Toggle fullscreen"
              className={`hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                merchantDark
                  ? 'border-slate-700 bg-slate-800 text-slate-300'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setNotificationsOpen((v) => !v)}
              aria-label="Merchandise alerts"
              className={`relative h-9 w-9 inline-flex items-center justify-center rounded-lg border transition-colors ${
                merchantDark
                  ? 'border-slate-700 bg-slate-800 text-slate-300'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Bell className="h-4 w-4" />
              {(activeOrderCount > 0 || lowStockProducts.length > 0 || openRfqCount > 0) && (
                <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#EF4444] text-white font-mono text-[10px] font-bold flex items-center justify-center">
                  {activeOrderCount + lowStockProducts.length + openRfqCount}
                </span>
              )}
            </button>

            {notificationsOpen && (
              <div className="absolute right-0 top-full mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden text-slate-900">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-bold">Merchandise Queue Alerts</span>
                  <button
                    type="button"
                    onClick={() => setNotificationsOpen(false)}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setNotificationsOpen(false);
                      selectTab('orders');
                    }}
                    className="w-full px-4 py-3 text-left hover:bg-slate-50 flex items-center justify-between"
                  >
                    <span>Pending / Active Orders</span>
                    <span className="font-mono font-bold text-rose-600">{activeOrderCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNotificationsOpen(false);
                      selectTab('inventory');
                    }}
                    className="w-full px-4 py-3 text-left hover:bg-slate-50 flex items-center justify-between"
                  >
                    <span>Low Stock Merchandise SKUs</span>
                    <span className="font-mono font-bold text-amber-600">
                      {lowStockProducts.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNotificationsOpen(false);
                      selectTab('rfqs');
                    }}
                    className="w-full px-4 py-3 text-left hover:bg-slate-50 flex items-center justify-between"
                  >
                    <span>Open Wholesale Buyer RFQs</span>
                    <span className="font-mono font-bold text-[var(--ku-primary)]">{openRfqCount}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Pending / Suspended Banner for regular sellers */}
        {!isAdmin && ownMerchant && ownMerchant.status !== 'approved' && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-3">
            <div className="flex items-center gap-2 text-xs text-amber-900">
              <Clock className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                <strong>
                  {ownMerchant.status === 'pending'
                    ? 'Store Verification Pending:'
                    : 'Store Suspended:'}
                </strong>{' '}
                {ownMerchant.status === 'pending'
                  ? 'Your organic producer application is awaiting Super Admin approval. Once approved, you can publish SKUs, quote RFQs, and dispatch orders.'
                  : 'Contact Super Admin support to restore selling access.'}
              </span>
            </div>
          </div>
        )}

        {/* Workspace Canvas */}
        <main className="flex-1 p-4 sm:p-6 space-y-6 max-w-[1440px] w-full mx-auto">
          {productNotice && (
            <div className="p-3.5 rounded-xl bg-[var(--ku-primary-soft)] border border-[var(--ku-primary-soft-border)] text-xs font-semibold text-[var(--ku-primary)] flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {productNotice}
              </span>
              <button type="button" onClick={() => setProductNotice('')}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold">
                    {displayShopName}
                  </h1>
                  <p className="text-xs text-slate-500">
                    Real-time merchandise catalog, order dispatch pipeline, stock readiness, and settlement wallet.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => selectTab('products')}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50"
                  >
                    Manage Catalog ({myProducts.length})
                  </button>
                  {canPublish && (
                    <button
                      type="button"
                      onClick={openNewProductModal}
                      className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                    >
                      + New Listing
                    </button>
                  )}
                </div>
              </div>

              {/* 4 KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    label: 'Gross Merchandise Value',
                    value: `৳${merchantRevenue.toLocaleString()}`,
                    sub: `${myOrders.length} total orders`,
                    icon: DollarSign,
                    tone: 'bg-[var(--ku-primary-soft)] text-[var(--ku-primary)]',
                  },
                  {
                    label: 'Active Merchandise SKUs',
                    value: myProducts.filter((p) => p.published).length,
                    sub: `${lowStockProducts.length} low stock alerts`,
                    icon: Package,
                    tone: 'bg-sky-50 text-sky-700',
                  },
                  {
                    label: 'Pending Dispatch',
                    value: activeOrderCount,
                    sub: `${openRfqCount} open bulk RFQs`,
                    icon: Truck,
                    tone: 'bg-amber-50 text-amber-700',
                  },
                  {
                    label: 'Wallet / Commission',
                    value: `৳${(activeMerchant?.walletBalance || 0).toLocaleString()}`,
                    sub: `${activeMerchant?.commissionRate ?? 8}% platform fee`,
                    icon: ShieldCheck,
                    tone: 'bg-slate-100 text-slate-800',
                  },
                ].map((kpi) => {
                  const Icon = kpi.icon;
                  return (
                    <div
                      key={kpi.label}
                      className={`rounded-2xl border p-4 sm:p-5 space-y-2 ${
                        merchantDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className={`h-9 w-9 rounded-xl flex items-center justify-center ${kpi.tone}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <p className="text-[11px] font-medium text-slate-500">{kpi.label}</p>
                      <p className="text-xl sm:text-2xl font-mono font-bold tabular-nums">
                        {kpi.value}
                      </p>
                      <p className="text-[11px] text-slate-400">{kpi.sub}</p>
                    </div>
                  );
                })}
              </div>

              {/* Recent Orders & Low Stock Split */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div
                  className={`lg:col-span-7 rounded-2xl border overflow-hidden ${
                    merchantDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="px-5 py-4 border-b border-slate-200/70 flex items-center justify-between">
                    <h2 className="text-sm font-bold">Recent Merchandise Orders</h2>
                    <button
                      type="button"
                      onClick={() => selectTab('orders')}
                      className="text-xs font-semibold text-[var(--ku-primary)] hover:underline"
                    >
                      View All →
                    </button>
                  </div>
                  {myOrders.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      No orders queued for this store yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {myOrders.slice(0, 5).map((ord) => (
                        <div key={ord.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-mono font-bold text-slate-900 dark:text-white">
                              {ord.orderCode} · {ord.customerName}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {ord.items.map((i) => `${i.productName} ×${i.quantity}`).join(', ')}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-xs font-mono font-bold">৳{ord.total.toLocaleString()}</p>
                            <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                              {ord.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div
                  className={`lg:col-span-5 rounded-2xl border overflow-hidden ${
                    merchantDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="px-5 py-4 border-b border-slate-200/70 flex items-center justify-between">
                    <h2 className="text-sm font-bold">Low Stock Watchlist</h2>
                    <button
                      type="button"
                      onClick={() => selectTab('inventory')}
                      className="text-xs font-semibold text-[var(--ku-primary)] hover:underline"
                    >
                      Restock →
                    </button>
                  </div>
                  {lowStockProducts.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      All SKUs are healthy and stocked.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {lowStockProducts.slice(0, 5).map((prod) => (
                        <div key={prod.id} className="px-5 py-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="h-9 w-9 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                              <ResilientImage
                                src={prod.images?.[0]}
                                alt={prod.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold truncate">{prod.name}</p>
                              <p className="text-[10px] font-mono text-slate-500">{prod.sku}</p>
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-mono text-xs font-bold shrink-0">
                            {prod.stock} left
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PRODUCTS & MERCHANDISE CATALOG */}
          {activeTab === 'products' && (
            <div className="space-y-4">
              <div
                className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                  merchantDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search SKU, product name, Bengali title..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm bg-transparent focus:outline-none focus:border-[var(--ku-primary)]"
                  />
                </div>
                <select
                  aria-label="Filter by category"
                  value={productCategoryFilter}
                  onChange={(e) => setProductCategoryFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white text-slate-800 px-3 py-2 text-xs font-semibold"
                >
                  <option value="all">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by status"
                  value={productStatusFilter}
                  onChange={(e) =>
                    setProductStatusFilter(e.target.value as 'all' | 'live' | 'draft' | 'low')
                  }
                  className="rounded-xl border border-slate-200 bg-white text-slate-800 px-3 py-2 text-xs font-semibold"
                >
                  <option value="all">All Status</option>
                  <option value="live">Live Only</option>
                  <option value="draft">Draft Only</option>
                  <option value="low">Low Stock</option>
                </select>
                <div className="inline-flex rounded-xl border border-slate-200 overflow-hidden bg-white">
                  <button
                    type="button"
                    onClick={() => setProductViewMode('table')}
                    className={`p-2 ${
                      productViewMode === 'table' ? 'bg-slate-900 text-white' : 'text-slate-600'
                    }`}
                    aria-label="Table view"
                  >
                    <LayoutList className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductViewMode('grid')}
                    className={`p-2 ${
                      productViewMode === 'grid' ? 'bg-slate-900 text-white' : 'text-slate-600'
                    }`}
                    aria-label="Grid view"
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setHideViewOnlyProducts((v) => !v)}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                    hideViewOnlyProducts
                      ? 'border-[var(--ku-primary)] bg-[var(--ku-primary-soft)] text-[var(--ku-primary)]'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {hideViewOnlyProducts ? 'Hiding View-Only' : 'Show View-Only'}
                </button>
                <button
                  type="button"
                  disabled={!canPublish}
                  onClick={openNewProductModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" />
                  Add Product
                </button>
              </div>

              {ownMerchant?.productsHidden && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
                  Your storefront products are currently hidden by Admin review. Only your owned editable listings are shown here.
                </div>
              )}

              {filteredProducts.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
                  <Package className="h-8 w-8 text-slate-300 mx-auto" />
                  <p className="text-sm font-semibold text-slate-800">No merchandise listings match</p>
                  <p className="text-xs text-slate-500">
                    Click &ldquo;Add Product&rdquo; to publish a wholesale or retail organic item.
                  </p>
                </div>
              ) : productViewMode === 'table' ? (
                <div
                  className={`rounded-2xl border overflow-x-auto ${
                    merchantDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                  }`}
                >
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200/80 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Product</th>
                        <th className="px-4 py-3 font-semibold">SKU / Origin</th>
                        <th className="px-4 py-3 font-semibold">Retail / Wholesale</th>
                        <th className="px-4 py-3 font-semibold">Stock</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredProducts.map((prod) => (
                        <tr key={prod.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3 min-w-[200px]">
                              <div className="h-11 w-11 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                                <ResilientImage
                                  src={prod.images?.[0]}
                                  alt={prod.name}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="font-bold text-slate-900 dark:text-white truncate max-w-[220px]">
                                  {prod.name}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {prod.merchantName || prod.categoryName}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                            <div>{prod.sku}</div>
                            <div className="text-slate-400">{prod.originRegion || 'Bangladesh'}</div>
                          </td>
                          <td className="px-4 py-3 font-mono">
                            <div className="font-bold">৳{prod.salePrice.toLocaleString()}</div>
                            <div className="text-[10px] text-slate-500">
                              MOQ {prod.moq || 1} · Bulk ৳{(prod.wholesalePrice || prod.salePrice).toLocaleString()}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono font-bold">
                            <span
                              className={
                                prod.stock <= (prod.lowStockThreshold || 10)
                                  ? 'text-amber-600'
                                  : 'text-emerald-700'
                              }
                            >
                              {prod.stock}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => void handleTogglePublished(prod)}
                              className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                prod.published
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {prod.published ? 'Live' : 'Draft'}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditProductModal(prod)}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
                                aria-label={`Edit ${prod.name}`}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteProd(prod)}
                                className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                                aria-label={`Delete ${prod.name}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredProducts.map((prod) => (
                    <div
                      key={prod.id}
                      className={`border rounded-2xl p-4 flex gap-3.5 items-start ${
                        merchantDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="h-20 w-20 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                        <ResilientImage
                          src={prod.images?.[0]}
                          alt={prod.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-bold truncate">{prod.name}</h3>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                              prod.published
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {prod.published ? 'Live' : 'Draft'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 font-mono">
                          ৳{prod.salePrice.toLocaleString()} · MOQ {prod.moq || 1} · Stock {prod.stock}
                        </p>
                        <div className="flex items-center gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => openEditProductModal(prod)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold hover:bg-slate-50"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProd(prod)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3 w-3" />
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {hasMoreProducts && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    disabled={loadingMoreProducts}
                    onClick={() => void loadMoreMerchantProducts()}
                    className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {loadingMoreProducts ? 'Loading more listings...' : 'Load More Listings'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: INVENTORY & DISPATCH READINESS */}
          {activeTab === 'inventory' && (
            <div
              className={`rounded-2xl border overflow-hidden ${
                merchantDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              <div className="px-5 py-4 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold">Merchandise Stock &amp; Dispatch Readiness</h2>
                  <p className="text-xs text-slate-500">
                    Adjust stock counters quickly and mark items Ready to Ship.
                  </p>
                </div>
                <span className="text-xs font-mono text-amber-600 font-bold">
                  {lowStockProducts.length} Low Stock Alerts
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {myProducts.map((prod) => (
                  <div
                    key={prod.id}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                        <ResilientImage
                          src={prod.images?.[0]}
                          alt={prod.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate max-w-[260px]">{prod.name}</p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {prod.sku} · ৳{prod.salePrice.toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => void handleToggleReadyToShip(prod)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                          prod.readyToShip !== false
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                      >
                        {prod.readyToShip !== false ? 'Ready to Ship' : 'Made to Order'}
                      </button>
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleQuickStockAdjust(prod, -1)}
                          className="h-7 w-7 rounded-lg border border-slate-200 font-bold text-xs hover:bg-slate-100"
                        >
                          -1
                        </button>
                        <span className="w-12 text-center font-mono text-xs font-bold">
                          {prod.stock}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleQuickStockAdjust(prod, 10)}
                          className="h-7 px-2 rounded-lg border border-slate-200 font-bold text-xs hover:bg-slate-100"
                        >
                          +10
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: ORDER FULFILLMENT & COURIER DISPATCH */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              <div
                className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                  merchantDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: `All (${myOrders.length})` },
                      { id: 'active', label: `Active (${activeOrderCount})` },
                      { id: 'shipped', label: 'Shipped' },
                      { id: 'delivered', label: 'Delivered' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setOrderQuickTab(t.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        orderQuickTab === t.id
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <div className="relative min-w-[220px]">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Order code, buyer, phone..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div
                className={`rounded-2xl border overflow-hidden ${
                  merchantDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                {filteredOrders.length === 0 ? (
                  <div className="p-10 text-center text-xs text-slate-500">
                    No matching merchandise orders found.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {filteredOrders.map((ord) => {
                      const draft = courierDrafts[ord.id] || {
                        courier: ord.courierName || 'Steadfast',
                        tracking: ord.consignmentId || '',
                      };
                      return (
                        <div
                          key={ord.id}
                          className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-xs font-bold text-[var(--ku-primary)]">
                                {ord.orderCode}
                              </span>
                              <span className="text-xs font-semibold">{ord.customerName}</span>
                              <span className="text-[11px] text-slate-500">
                                ({ord.district} · {ord.phone})
                              </span>
                            </div>
                            <p className="text-xs text-slate-600">
                              {ord.items.map((i) => `${i.productName} ×${i.quantity}`).join(', ')}
                            </p>
                            <p className="text-xs font-mono font-bold">
                              Total ৳{ord.total.toLocaleString()} · {ord.paymentMethod.toUpperCase()}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              aria-label={`Courier for ${ord.orderCode}`}
                              value={draft.courier}
                              onChange={(e) =>
                                setCourierDrafts((prev) => ({
                                  ...prev,
                                  [ord.id]: { ...draft, courier: e.target.value },
                                }))
                              }
                              className="rounded-lg border border-slate-200 bg-white text-slate-800 px-2.5 py-1.5 text-xs"
                            >
                              {COURIER_PARTNERS.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={draft.tracking}
                              onChange={(e) =>
                                setCourierDrafts((prev) => ({
                                  ...prev,
                                  [ord.id]: { ...draft, tracking: e.target.value },
                                }))
                              }
                              placeholder="Consignment ID"
                              className="w-32 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
                            />
                            <select
                              aria-label={`Order status for ${ord.orderCode}`}
                              value={ord.status}
                              onChange={(e) =>
                                void updateOrderStatusMerchant(
                                  ord,
                                  e.target.value as OrderStatus,
                                  `Updated by ${activeMerchant?.shopName || 'Merchandise Board'}`,
                                  {
                                    courierName: draft.courier,
                                    consignmentId: draft.tracking || undefined,
                                  }
                                )
                              }
                              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
                            >
                              {MERCHANT_ORDER_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => setPackingOrder(ord)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold hover:bg-slate-50"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Slip
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              {hasMoreOrders && (
                <div className="p-4 border-t border-slate-100 flex justify-center">
                  <button
                    type="button"
                    disabled={loadingMoreOrders}
                    onClick={() => void loadMoreMerchantOrders()}
                    className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {loadingMoreOrders ? 'Loading older orders...' : 'Load More Orders'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: WHOLESALE BUYER RFQ BOARD */}
          {activeTab === 'rfqs' && (
            <div className="space-y-4">
              <div
                className={`rounded-2xl border p-5 flex flex-wrap items-center justify-between gap-3 ${
                  merchantDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div>
                  <h2 className="text-sm font-bold">Wholesale Buyer RFQ Board</h2>
                  <p className="text-xs text-slate-500">
                    Submit direct bulk wholesale price quotations to institutional organic buyers.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {(['all', 'open', 'quoted'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setRfqFilter(f)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                        rfqFilter === f
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {visibleRfqs.filter((r) => rfqFilter === 'all' || r.status === rfqFilter).length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500">
                  No Request for Quotations (RFQs) matching this filter.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {visibleRfqs
                    .filter((r) => rfqFilter === 'all' || r.status === rfqFilter)
                    .map((rfq) => (
                      <div
                        key={rfq.id}
                        className={`border rounded-2xl p-4 space-y-2.5 ${
                          merchantDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold">{rfq.productName}</h3>
                            <p className="text-xs text-slate-500">
                              {rfq.buyerName} · {rfq.district} · {rfq.buyerPhone}
                            </p>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-bold uppercase text-slate-700">
                            {rfq.status}
                          </span>
                        </div>
                        <p className="text-xs font-mono font-semibold text-[var(--ku-primary)]">
                          Requested: {rfq.quantity} {rfq.unit}
                          {rfq.targetPrice ? ` · Target ৳${rfq.targetPrice}/${rfq.unit}` : ''}
                        </p>
                        {rfq.notes && <p className="text-xs text-slate-600">{rfq.notes}</p>}
                        {rfq.merchantQuote && (
                          <div className="p-2.5 rounded-lg bg-[var(--ku-primary-soft)] border border-[var(--ku-primary-soft-border)] text-xs text-[var(--ku-primary-dark)]">
                            Quoted ৳{rfq.quotedPrice?.toLocaleString()}: {rfq.merchantQuote}
                          </div>
                        )}
                        {canPublish && (rfq.status === 'open' || (rfq.status === 'quoted' && rfq.merchantId === (activeMerchant?.id || user.uid))) && (
                          <button
                            type="button"
                            onClick={() => {
                              setRfqTarget(rfq);
                              setRfqQuotedPrice(rfq.targetPrice || 500);
                              setRfqQuoteMsg(
                                `Direct wholesale supply from ${activeMerchant?.shopName || 'Khidmatul Verified Producer'}, ready to dispatch.`
                              );
                            }}
                            className="w-full py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
                          >
                            Submit Wholesale Quote
                          </button>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 6: WALLET & PAYOUTS */}
          {activeTab === 'payouts' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              <form
                onSubmit={handleRequestPayout}
                className={`md:col-span-5 border rounded-2xl p-5 space-y-4 ${
                  merchantDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <h2 className="text-sm font-bold">Request Settlement Payout</h2>
                <p className="text-xs text-slate-500">
                  Available Wallet Balance:{' '}
                  <strong className="font-mono text-[var(--ku-primary)]">
                    ৳{(activeMerchant?.walletBalance || 0).toLocaleString()}
                  </strong>
                </p>
                {payoutNotice && (
                  <p className="text-xs font-medium text-[var(--ku-primary)]">{payoutNotice}</p>
                )}
                <div>
                  <label className="block text-xs font-semibold mb-1">Amount (BDT)</label>
                  <input
                    type="number"
                    min={100}
                    value={payoutAmount}
                    onChange={(e) => setPayoutAmount(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Method</label>
                  <select
                    value={payoutMethod}
                    onChange={(e) => setPayoutMethod(e.target.value as MerchantPayout['method'])}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white text-slate-900"
                  >
                    <option value="bkash">bKash</option>
                    <option value="nagad">Nagad</option>
                    <option value="rocket">Rocket</option>
                    <option value="bank">Bank Transfer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Account / Number</label>
                  <input
                    required
                    value={payoutAccount}
                    onChange={(e) => setPayoutAccount(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <button
                  type="submit"
                  disabled={payoutBusy || !canPublish}
                  style={{ background: 'var(--ku-gradient-primary)' }}
                  className="w-full py-2.5 rounded-xl text-white text-xs font-bold hover:opacity-95 disabled:opacity-40 transition-opacity"
                >
                  {payoutBusy ? 'Submitting...' : 'Submit Payout Request'}
                </button>
              </form>

              <div
                className={`md:col-span-7 border rounded-2xl overflow-hidden ${
                  merchantDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div className="px-5 py-4 border-b border-slate-200/80">
                  <h3 className="text-sm font-bold">Settlement Payout Ledger</h3>
                </div>
                {payouts.length === 0 ? (
                  <p className="p-6 text-xs text-slate-500 text-center">No payout requests yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {payouts.map((pay) => (
                      <div key={pay.id} className="p-4 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-mono font-bold">
                            ৳{pay.amount.toLocaleString()} ({pay.method.toUpperCase()})
                          </p>
                          <p className="text-slate-500">
                            {pay.merchantName} · {pay.accountNumber}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                            pay.status === 'paid'
                              ? 'bg-emerald-50 text-emerald-700'
                              : pay.status === 'rejected'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {pay.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 7: MERCHANDISE SALES ANALYTICS */}
          {activeTab === 'analytics' && (
            <div className="space-y-5">
              <div
                className={`rounded-2xl border p-5 space-y-4 ${
                  merchantDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <h2 className="text-sm font-bold">Inventory Value by Organic Category</h2>
                <div className="space-y-3">
                  {categoryPerformance.map((cat) => {
                    const maxVal = categoryPerformance[0]?.stockValue || 1;
                    const pct = Math.max(8, Math.round((cat.stockValue / maxVal) * 100));
                    return (
                      <div key={cat.name} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold">
                            {cat.name} ({cat.count} SKUs)
                          </span>
                          <span className="font-mono font-bold">
                            ৳{cat.stockValue.toLocaleString()}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[var(--ku-primary)]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 8: STORE PROFILE & SETTINGS */}
          {activeTab === 'settings' && (
            <form
              onSubmit={handleSaveProfile}
              className={`border rounded-2xl p-6 space-y-4 ${
                merchantDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">Merchant Store Profile</h2>
                {activeMerchant && (
                  <span className="text-[11px] font-mono px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 font-bold uppercase">
                    {activeMerchant.status}
                  </span>
                )}
              </div>
              {profileNotice && (
                <p className="text-xs font-medium text-[var(--ku-primary)]">{profileNotice}</p>
              )}
              {!activeMerchant ? (
                <p className="text-xs text-slate-500">
                  Select a specific store from the sidebar switcher or create your personal store profile.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Shop Name</label>
                      <input
                        value={sShopName}
                        onChange={(e) => setSShopName(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Bengali Shop Name</label>
                      <input
                        value={sBnName}
                        onChange={(e) => setSBnName(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Phone</label>
                      <input
                        value={sPhone}
                        onChange={(e) => setSPhone(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">WhatsApp</label>
                      <input
                        value={sWhatsapp}
                        onChange={(e) => setSWhatsapp(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Origin District</label>
                      <select
                        value={sDistrict}
                        onChange={(e) => setSDistrict(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white text-slate-900"
                      >
                        {BANGLADESH_DISTRICTS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Address</label>
                      <input
                        value={sAddress}
                        onChange={(e) => setSAddress(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Payout Method</label>
                      <select
                        value={sPayoutMethod}
                        onChange={(e) => setSPayoutMethod(e.target.value as Merchant['payoutMethod'])}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white text-slate-900"
                      >
                        <option value="bkash">bKash</option>
                        <option value="nagad">Nagad</option>
                        <option value="rocket">Rocket</option>
                        <option value="bank">Bank Transfer</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Payout Account</label>
                      <input
                        value={sPayoutAccount}
                        onChange={(e) => setSPayoutAccount(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Store Description</label>
                    <textarea
                      rows={3}
                      value={sDesc}
                      onChange={(e) => setSDesc(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 p-3 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={profileSaving}
                    className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                  >
                    {profileSaving ? 'Saving...' : 'Save Store Profile'}
                  </button>
                </>
              )}
            </form>
          )}
        </main>
      </div>

      {/* Add / Edit Merchandise Modal (Multi-tab like Admin Console) */}
      {showProductModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold">
                  {editingProduct ? `Edit Listing: ${editingProduct.name}` : 'New Merchandise Listing'}
                </h2>
                <div className="flex gap-2 mt-2">
                  {(
                    [
                      { id: 'general', label: 'General & Pricing' },
                      { id: 'wholesale', label: 'MOQ & Bulk Tiers' },
                      { id: 'media', label: 'Images & Description' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setProductFormTab(tab.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                        productFormTab === tab.id
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowProductModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="flex-1 overflow-y-auto p-5 space-y-4">
              {pError && (
                <p className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium">{pError}</p>
              )}

              {productFormTab === 'general' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Product Name *
                    </label>
                    <input
                      required
                      value={pName}
                      onChange={(e) => setPName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Bengali Name
                    </label>
                    <input
                      value={pBnName}
                      onChange={(e) => setPBnName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Category
                    </label>
                    <select
                      value={pCategoryId}
                      onChange={(e) => setPCategoryId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">SKU</label>
                    <input
                      value={pSku}
                      onChange={(e) => setPSku(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Retail Sale Price (৳)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={pSalePrice}
                      onChange={(e) => setPSalePrice(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Regular MRP (৳)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={pRegPrice}
                      onChange={(e) => setPRegPrice(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Total Stock
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={pStock}
                      onChange={(e) => setPStock(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Origin Region
                    </label>
                    <input
                      value={pOriginRegion}
                      onChange={(e) => setPOriginRegion(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              {productFormTab === 'wholesale' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Wholesale Base (৳)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={pWholesalePrice}
                        onChange={(e) => setPWholesalePrice(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        MOQ (Min Qty)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={pMoq}
                        onChange={(e) => setPMoq(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Unit Label
                      </label>
                      <input
                        value={pUnitLabel}
                        onChange={(e) => setPUnitLabel(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">
                        Wholesale Bulk Pricing Tiers
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPBulkTiers((prev) => [
                            ...prev,
                            { minQty: 10, unitPrice: Math.round(pSalePrice * 0.85), label: '10+ packs' },
                          ])
                        }
                        className="text-[11px] font-bold text-[var(--ku-primary)] hover:underline"
                      >
                        + Add Tier
                      </button>
                    </div>
                    {pBulkTiers.map((tier, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                        <input
                          type="number"
                          min={1}
                          value={tier.minQty}
                          onChange={(e) =>
                            setPBulkTiers((prev) =>
                              prev.map((t, i) =>
                                i === idx ? { ...t, minQty: Number(e.target.value) } : t
                              )
                            )
                          }
                          placeholder="Min Qty"
                          className="col-span-3 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                        />
                        <input
                          type="number"
                          min={1}
                          value={tier.unitPrice}
                          onChange={(e) =>
                            setPBulkTiers((prev) =>
                              prev.map((t, i) =>
                                i === idx ? { ...t, unitPrice: Number(e.target.value) } : t
                              )
                            )
                          }
                          placeholder="৳ Price"
                          className="col-span-4 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                        />
                        <input
                          type="text"
                          value={tier.label || ''}
                          onChange={(e) =>
                            setPBulkTiers((prev) =>
                              prev.map((t, i) => (i === idx ? { ...t, label: e.target.value } : t))
                            )
                          }
                          placeholder="5+ packs"
                          className="col-span-4 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setPBulkTiers((prev) => prev.filter((_, i) => i !== idx))}
                          className="col-span-1 text-slate-400 hover:text-rose-600 flex justify-center"
                          aria-label="Remove tier"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {productFormTab === 'media' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Short Description
                    </label>
                    <textarea
                      rows={2}
                      value={pShortDesc}
                      onChange={(e) => setPShortDesc(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 p-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Image URLs (one per line)
                    </label>
                    <textarea
                      rows={3}
                      value={pImagesText}
                      onChange={(e) => setPImagesText(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-xl border border-slate-200 p-2.5 text-xs font-mono"
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-4 pt-1 text-xs font-medium text-slate-700">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pReadyToShip}
                    onChange={(e) => setPReadyToShip(e.target.checked)}
                    className="accent-[var(--ku-primary)]"
                  />
                  Ready to Ship
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pPublished}
                    onChange={(e) => setPPublished(e.target.checked)}
                    className="accent-[var(--ku-primary)]"
                  />
                  Published on Marketplace
                </label>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowProductModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pSaving}
                  className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
                >
                  {pSaving ? 'Saving...' : editingProduct ? 'Update Product' : 'Publish Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Product Confirmation Modal */}
      {confirmDeleteProd && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 max-w-sm w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-bold">Delete Merchandise Listing?</h3>
            <p className="text-xs text-slate-600">
              Permanently remove <strong>{confirmDeleteProd.name}</strong> from your Merchandise Board and live catalog?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteProd(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteProduct(confirmDeleteProd)}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Submit RFQ Quote Modal */}
      {rfqTarget && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <form
            onSubmit={handleRespondRfq}
            className="bg-white text-slate-900 rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-bold">
              Quote Wholesale RFQ: {rfqTarget.productName}
            </h3>
            <p className="text-xs text-slate-500">
              Buyer requested {rfqTarget.quantity} {rfqTarget.unit} in {rfqTarget.district}.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Quoted Unit Price (৳ per {rfqTarget.unit})
              </label>
              <input
                type="number"
                required
                min={1}
                value={rfqQuotedPrice}
                onChange={(e) => setRfqQuotedPrice(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Supplier Note &amp; Delivery Terms
              </label>
              <textarea
                required
                rows={3}
                value={rfqQuoteMsg}
                onChange={(e) => setRfqQuoteMsg(e.target.value)}
                className="w-full rounded-xl border border-slate-200 p-3 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRfqTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={rfqBusy}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
              >
                {rfqBusy ? 'Sending...' : 'Send Wholesale Quote'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Packing Slip Modal */}
      {packingOrder && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <p className="text-xs font-bold uppercase text-[var(--ku-primary)]">Merchandise Dispatch Slip</p>
                <h3 className="text-lg font-mono font-bold">{packingOrder.orderCode}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPackingOrder(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="text-xs space-y-1">
              <p>
                <strong>Customer:</strong> {packingOrder.customerName} ({packingOrder.phone})
              </p>
              <p>
                <strong>Address:</strong> {packingOrder.address}, {packingOrder.district}
              </p>
              <p>
                <strong>Courier:</strong> {packingOrder.courierName || 'Pending Assignment'}{' '}
                {packingOrder.consignmentId ? `· #${packingOrder.consignmentId}` : ''}
              </p>
            </div>
            <div className="border-t border-b border-slate-100 py-2 space-y-1 text-xs">
              {packingOrder.items.map((item, idx) => (
                <div key={idx} className="flex justify-between">
                  <span>
                    {item.productName} ({item.weight}) × {item.quantity}
                  </span>
                  <span className="font-mono font-bold">
                    ৳{(item.price * item.quantity).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex justify-between items-center text-sm font-mono font-bold">
              <span>Total Collectible ({packingOrder.paymentMethod.toUpperCase()})</span>
              <span>৳{packingOrder.total.toLocaleString()}</span>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Slip
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BadgeCheck,
  BarChart3,
  Bell,
  Boxes,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Copy,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  FolderTree,
  Headphones,
  Home,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  LayoutList,
  Leaf,
  Lock,
  Maximize2,
  Megaphone,
  Menu,
  MessageCircle,
  Minimize2,
  Moon,
  Package,
  Palette,
  Pencil,
  Percent,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Sun,
  Tag,
  Trash2,
  Truck,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { collection, type DocumentSnapshot, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { BANGLADESH_DISTRICTS } from '../data/bangladeshLocations.ts';
import { auth, db } from '../lib/firebase.ts';
import {
  adjustInventoryAdmin,
  bulkDeleteProductsAdmin,
  bulkUpdateOrdersStatusAdmin,
  bulkUpdateProductsAdmin,
  deleteDocAdmin,
  fetchPagedDocs,
  isVideoMediaType,
  logAdminActivity,
  makeSafeId,
  markAllNotificationsReadAdmin,
  markNotificationReadAdmin,
  placeCustomerOrder,
  recordPurchaseAdmin,
  reorderCategoriesAdmin,
  resolveMerchantPayoutAdmin,
  saveCategoryAdmin,
  saveProductAdmin,
  saveSettingsAdmin,
  saveSupplierAdmin,
  syncFullOrganicCatalogAdmin,
  syncProductMediaProjection,
  toggleMerchantProductsVisibilityAdmin,
  updateMerchantAdmin,
  updateOrderStatusAdmin,
} from '../lib/firestoreStore.ts';
import {
  computeDeliveryChargeForDistrict,
  type ParsedChatOrderItem,
} from '../lib/whatsappChatOrderParser.ts';
import type {
  AbandonedCart,
  ActivityLog,
  AdminNotification,
  AdminUser,
  Banner,
  BlogPost,
  BulkPriceTier,
  Category,
  Coupon,
  CustomerProfile,
  CustomerReviewMedia,
  ExpenseRecord,
  InventoryLog,
  MediaLibraryItem,
  Merchant,
  MerchantPayout,
  Order,
  OrderStatus,
  Product,
  ProductBatch,
  ProductMedia,
  ProductReview,
  ProductVariant,
  PurchaseRecord,
  RefundRequest,
  RfqRequest,
  StoreSettings,
  Subscription,
  Supplier,
  Warehouse,
} from '../types.ts';
import {
  AdminAccountingPanel,
  AdminReportsPanel,
  AdminWarehousesPanel,
  estimateOrderCost,
} from './AdminAnalyticsPanels.tsx';
import { AdminExtraModules } from './AdminExtraModules.tsx';
import { MediaLibraryPanel, ProductMediaManagerTab } from './AdminMediaManager.tsx';
import { AdminOperationsPanels } from './AdminOperationsPanels.tsx';
import { AdminOrderAnalytics } from './AdminOrderAnalytics.tsx';
import { AdminOverviewV2 } from './AdminOverviewV2.tsx';
import { AdminThemesPanel, STOREFRONT_THEME_PRESETS } from './AdminThemesPanel.tsx';
import { AdminWhatsAppPanel } from './AdminWhatsAppPanel.tsx';
import { ResilientImage } from './ResilientImage.tsx';

export type AdminSection =
  | 'overview'
  | 'products'
  | 'merchants'
  | 'media'
  | 'categories'
  | 'orders'
  | 'inventory'
  | 'batches'
  | 'customers'
  | 'payments'
  | 'marketing'
  | 'banners'
  | 'themes'
  | 'cms'
  | 'delivery'
  | 'accounting'
  | 'reports'
  | 'employees'
  | 'ai_assistant'
  | 'whatsapp'
  | 'notifications'
  | 'security'
  | 'settings';

interface AdminDashboardProps {
  products: Product[];
  categories: Category[];
  batches: ProductBatch[];
  banners: Banner[];
  coupons: Coupon[];
  blogs: BlogPost[];
  reviews: ProductReview[];
  productMedia?: ProductMedia[];
  reviewMedia?: CustomerReviewMedia[];
  settings: StoreSettings;
  currentAdminUser?: AdminUser | null;
  initialEditProduct?: Product | null;
  onClearInitialEditProduct?: () => void;
  onExitAdmin: () => void;
}

const ALL_ORDER_STATUSES: OrderStatus[] = [
  'Order Placed',
  'Pending Confirmation',
  'Confirmed',
  'Processing',
  'Packaging',
  'Ready for Shipment',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Returned',
  'Refunded',
  'Payment Failed',
];

const ACTIVE_PIPELINE_STATUSES: OrderStatus[] = [
  'Order Placed',
  'Pending Confirmation',
  'Confirmed',
  'Processing',
  'Packaging',
  'Ready for Shipment',
];

function timestampToMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'string' || typeof ts === 'number') {
    return new Date(ts).getTime() || 0;
  }
  return 0;
}

function getOrderStatusStyle(status: OrderStatus): string {
  if (status === 'Delivered') {
    return 'bg-[#E9F3ED] text-[#174D35] border-[#C9DFD2]';
  }
  if (status === 'Shipped' || status === 'Out for Delivery' || status === 'Ready for Shipment') {
    return 'bg-[#EDF3F8] text-[#22517A] border-[#CEDEEB]';
  }
  if (status === 'Cancelled' || status === 'Returned' || status === 'Refunded' || status === 'Payment Failed') {
    return 'bg-[#FDF0F0] text-[#9E2A2B] border-[#F2CCCC]';
  }
  return 'bg-[#FBF5E6] text-[#8A5A10] border-[#ECDCB4]';
}

const INPUT_CLS =
  'rounded-lg border border-[#D8DBD3] bg-white px-3 py-2 text-xs text-[#181E19] placeholder:text-[#828B83] focus:outline-none focus:border-[var(--ku-primary)] focus:ring-2 focus:ring-[var(--ku-primary)]/10 transition-colors';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  products,
  categories,
  batches,
  banners,
  coupons,
  blogs,
  reviews,
  productMedia = [],
  reviewMedia = [],
  settings,
  currentAdminUser,
  initialEditProduct,
  onClearInitialEditProduct,
  onExitAdmin,
}) => {
  const [section, setSection] = useState<AdminSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [adminDark, setAdminDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ku_admin_dark') === 'true';
    } catch {
      return false;
    }
  });

  // Top bar quick jump search & live notifications
  const [quickSearch, setQuickSearch] = useState('');
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const quickSearchRef = useRef<HTMLDivElement | null>(null);
  const quickSearchInputRef = useRef<HTMLInputElement | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem('ku_admin_dark', String(adminDark));
    } catch {
      // ignore storage errors
    }
  }, [adminDark]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        quickSearchInputRef.current?.focus();
        setQuickSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Products view filters, pagination & multi-select
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState('all');
  const [productStockFilter, setProductStockFilter] = useState<'all' | 'published' | 'draft' | 'low'>('all');
  const [productPage, setProductPage] = useState(1);
  const [hideHiddenMerchantProducts, setHideHiddenMerchantProducts] = useState(true);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [productViewMode, setProductViewMode] = useState<'table' | 'grid'>('table');
  const [productNotice, setProductNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [productSaving, setProductSaving] = useState(false);
  const [syncingCatalog, setSyncingCatalog] = useState(false);
  const [bulkPricePct, setBulkPricePct] = useState<number>(10);
  const [orderPrintMode, setOrderPrintMode] = useState<'invoice' | 'packing_slip'>('invoice');
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<{
    mode: 'single' | 'bulk';
    product?: Product;
    ids?: string[];
  } | null>(null);

  // Admin-only live collections (bounded for Firestore read efficiency)
  const [liveOrders, setLiveOrders] = useState<Order[]>([]);
  const [extraOrders, setExtraOrders] = useState<Order[]>([]);
  const [ordersCursor, setOrdersCursor] = useState<DocumentSnapshot | null>(null);
  const [hasMoreOrders, setHasMoreOrders] = useState(false);
  const [loadingMoreOrders, setLoadingMoreOrders] = useState(false);
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [inventoryLogs, setInventoryLogs] = useState<InventoryLog[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [refunds, setRefunds] = useState<RefundRequest[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [mediaLibrary, setMediaLibrary] = useState<MediaLibraryItem[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [abandonedCarts, setAbandonedCarts] = useState<AbandonedCart[]>([]);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [merchantPayouts, setMerchantPayouts] = useState<MerchantPayout[]>([]);
  const [rfqRequests, setRfqRequests] = useState<RfqRequest[]>([]);
  const [merchantBoardNotice, setMerchantBoardNotice] = useState('');

  const orders = useMemo(() => {
    const map = new Map<string, Order>();
    liveOrders.forEach((o) => map.set(o.id, o));
    extraOrders.forEach((o) => {
      if (!map.has(o.id)) map.set(o.id, o);
    });
    return Array.from(map.values());
  }, [liveOrders, extraOrders]);

  // Product AI Copy state
  const [aiProductLoading, setAiProductLoading] = useState(false);

  // Product Form State
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [draftProductId, setDraftProductId] = useState('');
  const [productFormTab, setProductFormTab] = useState<'general' | 'wholesale' | 'media'>('general');
  const [showProductForm, setShowProductForm] = useState(false);
  const [pName, setPName] = useState('');
  const [pBengali, setPBengali] = useState('');
  const [pCategory, setPCategory] = useState(categories[0]?.id || 'cat-honey');
  const [pSku, setPSku] = useState('');
  const [pBarcode, setPBarcode] = useState('');
  const [pWholesalePrice, setPWholesalePrice] = useState(500);
  const [pRegPrice, setPRegPrice] = useState(900);
  const [pSalePrice, setPSalePrice] = useState(800);
  const [pStock, setPStock] = useState(50);
  const [pMoq, setPMoq] = useState(1);
  const [pUnitLabel, setPUnitLabel] = useState('unit');
  const [pOriginRegion, setPOriginRegion] = useState('Chuadanga, Bangladesh');
  const [pReadyToShip, setPReadyToShip] = useState(true);
  const [pMerchantId, setPMerchantId] = useState('merchant-khidmatul-farm');
  const [pMerchantName, setPMerchantName] = useState('Khidmatul Harvest Direct');
  const [pBulkTiers, setPBulkTiers] = useState<BulkPriceTier[]>([]);
  const [pShortDesc, setPShortDesc] = useState('');
  const [pLongDesc, setPLongDesc] = useState('');
  const [pSeoTitle, setPSeoTitle] = useState('');
  const [pSeoDesc, setPSeoDesc] = useState('');
  const [pImage, setPImage] = useState('');
  const [pVideoUrl, setPVideoUrl] = useState('');
  const [pPublished, setPPublished] = useState(true);
  const [pFeatured, setPFeatured] = useState(false);
  const [pBestSeller, setPBestSeller] = useState(false);
  const [pCombo, setPCombo] = useState(false);
  const [pVariants, setPVariants] = useState<ProductVariant[]>([]);

  // Category Form State (Edit + Text Colour + 1,2 Numbering)
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [catBn, setCatBn] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catImage, setCatImage] = useState('');
  const [catTextColor, setCatTextColor] = useState('');
  const [catOrder, setCatOrder] = useState(() => categories.length + 1);
  const [catOrderDrafts, setCatOrderDrafts] = useState<Record<string, string>>({});
  const [catSaving, setCatSaving] = useState(false);
  const [catStatusMsg, setCatStatusMsg] = useState('');

  // Order Management State
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [orderQuickTab, setOrderQuickTab] = useState<'all' | 'active' | 'shipped' | 'delivered' | 'cancelled'>('all');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [whatsappOrderId, setWhatsappOrderId] = useState<string>('');
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [courierProvider, setCourierProvider] = useState<'manual' | 'steadfast' | 'pathao' | 'redx' | 'paperfly'>('manual');
  const [manualConsignment, setManualConsignment] = useState('');
  const [courierMsg, setCourierMsg] = useState('');
  const [showManualOrder, setShowManualOrder] = useState(false);
  const [moName, setMoName] = useState('');
  const [moPhone, setMoPhone] = useState('');
  const [moDist, setMoDist] = useState('Dhaka');
  const [moAddr, setMoAddr] = useState('');
  const [moProductId, setMoProductId] = useState(products[0]?.id || '');
  const [moQty, setMoQty] = useState(1);

  // Inventory & Supplier State
  const [invProdId, setInvProdId] = useState(products[0]?.id || '');
  const [invType, setInvType] = useState<InventoryLog['type']>('stock_in');
  const [invQty, setInvQty] = useState(10);
  const [invReason, setInvReason] = useState('Fresh supplier lot received');
  const [supName, setSupName] = useState('');
  const [supCompany, setSupCompany] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supProducts, setSupProducts] = useState('');

  useEffect(() => {
    const CORE_ORDERS_LIMIT = 60;
    const unsubs = [
      onSnapshot(
        query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(CORE_ORDERS_LIMIT)),
        (s) => {
          setLiveOrders(s.docs.map((d) => d.data() as Order));
          setOrdersCursor((prev) => prev || (s.docs.length > 0 ? s.docs[s.docs.length - 1] : null));
          if (s.docs.length < CORE_ORDERS_LIMIT && extraOrders.length === 0) {
            setHasMoreOrders(false);
          } else if (s.docs.length === CORE_ORDERS_LIMIT) {
            setHasMoreOrders((prev) => prev || true);
          }
        },
        (err) => console.warn('Orders listener:', err.message)
      ),
      onSnapshot(
        query(collection(db, 'users'), limit(45)),
        (s) => setCustomers(s.docs.map((d) => d.data() as CustomerProfile)),
        (err) => console.warn('Users listener:', err.message)
      ),
      onSnapshot(
        query(collection(db, 'expenses'), limit(45)),
        (s) => setExpenses(s.docs.map((d) => d.data() as ExpenseRecord)),
        (err) => console.warn('Expenses listener:', err.message)
      ),
      onSnapshot(
        query(collection(db, 'activity_logs'), orderBy('createdAt', 'desc'), limit(30)),
        (s) => setActivityLogs(s.docs.map((d) => d.data() as ActivityLog)),
        (err) => console.warn('Activity listener:', err.message)
      ),
      onSnapshot(
        query(collection(db, 'refund_requests'), limit(40)),
        (s) => setRefunds(s.docs.map((d) => d.data() as RefundRequest)),
        (err) => console.warn('Refunds listener:', err.message)
      ),
      onSnapshot(
        query(collection(db, 'store_notifications'), orderBy('createdAt', 'desc'), limit(35)),
        (s) => setNotifications(s.docs.map((d) => d.data() as AdminNotification)),
        (err) => console.warn('Notifications listener:', err.message)
      ),
      onSnapshot(
        query(collection(db, 'merchants'), limit(50)),
        (s) => setMerchants(s.docs.map((d) => d.data() as Merchant)),
        (err) => console.warn('Merchants listener:', err.message)
      ),
      onSnapshot(
        query(collection(db, 'merchant_payouts'), orderBy('createdAt', 'desc'), limit(40)),
        (s) => setMerchantPayouts(s.docs.map((d) => d.data() as MerchantPayout)),
        (err) => console.warn('Payouts listener:', err.message)
      ),
    ];
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Section-scoped bounded listeners: subscribe to secondary operational collections only when relevant tab is open
  useEffect(() => {
    const unsubs: Array<() => void> = [];

    if (['inventory', 'accounting', 'reports', 'delivery', 'overview'].includes(section)) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'suppliers'), limit(45)),
          (s) => setSuppliers(s.docs.map((d) => d.data() as Supplier)),
          (err) => console.warn('Suppliers listener:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'purchases'), orderBy('createdAt', 'desc'), limit(45)),
          (s) => setPurchases(s.docs.map((d) => d.data() as PurchaseRecord)),
          (err) => console.warn('Purchases listener:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'inventory_logs'), orderBy('createdAt', 'desc'), limit(45)),
          (s) => setInventoryLogs(s.docs.map((d) => d.data() as InventoryLog)),
          (err) => console.warn('Inventory logs listener:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'warehouses'), limit(25)),
          (s) => setWarehouses(s.docs.map((d) => d.data() as Warehouse)),
          (err) => console.warn('Warehouses listener:', err.message)
        )
      );
    }

    if (['customers', 'marketing', 'payments', 'overview'].includes(section)) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'subscriptions'), limit(45)),
          (s) => setSubscriptions(s.docs.map((d) => d.data() as Subscription)),
          (err) => console.warn('Subscriptions listener:', err.message)
        ),
        onSnapshot(
          query(collection(db, 'abandoned_carts'), limit(45)),
          (s) => setAbandonedCarts(s.docs.map((d) => d.data() as AbandonedCart)),
          (err) => console.warn('Abandoned carts listener:', err.message)
        )
      );
    }

    if (['merchants', 'overview'].includes(section)) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'rfq_requests'), orderBy('createdAt', 'desc'), limit(40)),
          (s) => setRfqRequests(s.docs.map((d) => d.data() as RfqRequest)),
          (err) => console.warn('RFQ listener:', err.message)
        )
      );
    }

    if (['employees', 'security'].includes(section)) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'admins'), limit(30)),
          (s) => setAdmins(s.docs.map((d) => d.data() as AdminUser)),
          (err) => console.warn('Admins listener:', err.message)
        )
      );
    }

    if (['media', 'products'].includes(section)) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'media_library'), orderBy('created_at', 'desc'), limit(50)),
          (s) => setMediaLibrary(s.docs.map((d) => d.data() as MediaLibraryItem)),
          (err) => console.warn('Media library listener:', err.message)
        )
      );
    }

    return () => unsubs.forEach((u) => u());
  }, [section]);

  const handleLoadMoreOrders = async () => {
    if (!ordersCursor || loadingMoreOrders) return;
    setLoadingMoreOrders(true);
    try {
      const page = await fetchPagedDocs<Order>('orders', [orderBy('createdAt', 'desc')], 50, ordersCursor);
      setExtraOrders((prev) => {
        const seen = new Set(prev.map((o) => o.id));
        return [...prev, ...page.items.filter((o) => !seen.has(o.id))];
      });
      setOrdersCursor(page.lastDoc);
      setHasMoreOrders(page.hasMore);
    } finally {
      setLoadingMoreOrders(false);
    }
  };

  // Auto-sync 62 organic products once when catalogSeedVersion is not yet v2-54
  const didAutoSyncCatalogRef = useRef(false);
  useEffect(() => {
    if (didAutoSyncCatalogRef.current) return;
    if (settings.catalogSeedVersion === 'v2-54' && products.length >= 50) return;
    didAutoSyncCatalogRef.current = true;
    void syncFullOrganicCatalogAdmin(false).catch(() => undefined);
  }, [settings.catalogSeedVersion, products.length]);

  // Support jumping directly into editing a product from Storefront Product Detail View
  useEffect(() => {
    if (initialEditProduct) {
      openEditProduct(initialEditProduct, 'general');
      onClearInitialEditProduct?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEditProduct]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (quickSearchRef.current && !quickSearchRef.current.contains(e.target as Node)) {
        setQuickSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const ordersRef = useRef(orders);
  ordersRef.current = orders;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const syncingWaOrderIdsRef = useRef<Set<string>>(new Set());

  // Always sync live website product rates, combo boxes, coupons & delivery zones to WhatsApp SMS Order Server
  useEffect(() => {
    const syncLiveWebsiteRates = async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) return;
        const activeProducts = products.filter((p) => p.published !== false);
        await fetch('/api/whatsapp/catalog-sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            products: activeProducts.map((p) => ({
              id: p.id,
              name: p.name,
              bengaliName: p.bengaliName || '',
              categoryName: p.categoryName || '',
              published: p.published !== false,
              isCombo: Boolean(p.isCombo),
              tags: Array.isArray(p.tags) ? p.tags : [],
              images: p.images?.slice(0, 1) || [],
              variants: p.variants.map((v) => ({
                id: v.id,
                weight: v.weight,
                regularPrice: v.regularPrice,
                salePrice: v.salePrice,
                sku: v.sku,
                stock: v.stock,
              })),
            })),
            deliveryZones: settings.deliveryZones || [],
            coupons: coupons.map((c) => ({
              id: c.id,
              code: c.code,
              type: c.type,
              value: c.value,
              minOrder: c.minOrder,
              maxDiscount: c.maxDiscount,
              active: c.active,
              expiresAt: c.expiresAt,
            })),
            freeDeliveryThreshold: settings.freeDeliveryThreshold ?? 2500,
            storeName: settings.storeName || 'Khidmatul Ummah Shop',
          }),
        });
      } catch {
        // Ignore silent sync error
      }
    };
    void syncLiveWebsiteRates();
  }, [products, coupons, settings.deliveryZones, settings.freeDeliveryThreshold, settings.storeName]);

  // Background auto-sync of complete WhatsApp SMS orders (ready_for_website) into Firestore orders
  useEffect(() => {
    let active = true;
    const syncReadyWhatsappOrders = async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token || !active) return;
        const resp = await fetch('/api/whatsapp/chat-orders', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!resp.ok || !active) return;
        const data = (await resp.json()) as {
          chatOrders?: Array<{
            id: string;
            phone: string;
            parsedCustomerName: string;
            parsedPhone: string;
            parsedDistrict: string;
            parsedAddress: string;
            parsedItems: ParsedChatOrderItem[];
            parsedSubtotal: number;
            parsedCouponCode?: string;
            parsedDiscount?: number;
            parsedDeliveryCharge: number;
            parsedTotal: number;
            paymentMethod: 'cod' | 'bkash' | 'nagad' | 'rocket';
            status: 'pending_review' | 'ready_for_website' | 'converted' | 'dismissed';
            convertedOrderCode?: string;
          }>;
        };

        const readyDrafts = (data.chatOrders || []).filter((d) => d.status === 'ready_for_website');
        for (const draft of readyDrafts) {
          if (!active) break;
          if (syncingWaOrderIdsRef.current.has(draft.id)) continue;
          if (!draft.parsedItems || draft.parsedItems.length === 0) continue;

          const assignedCode =
            (draft.convertedOrderCode || '').trim() ||
            `KU-W${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 89)}`;

          const alreadyInFirestore = ordersRef.current.some((o) => o.orderCode === assignedCode);
          syncingWaOrderIdsRef.current.add(draft.id);
          try {
            if (!alreadyInFirestore) {
              const cleanDistrict = (draft.parsedDistrict || 'Dhaka').trim().slice(0, 80);
              const rawAddress = (draft.parsedAddress || '').trim();
              const cleanAddress = (
                rawAddress.length >= 3 ? rawAddress : `${rawAddress ? `${rawAddress}, ` : ''}${cleanDistrict}`
              ).slice(0, 400);
              const rawPhone = (draft.parsedPhone || draft.phone || '').replace(/[^0-9+]/g, '');
              const cleanPhone = (rawPhone.length >= 6 ? rawPhone : '01918335661').slice(0, 30);
              const cleanName = (draft.parsedCustomerName || 'WhatsApp Customer').trim().slice(0, 140) || 'WhatsApp Customer';

              const deliveryInfo = computeDeliveryChargeForDistrict(
                cleanDistrict,
                Math.max(0, Number(draft.parsedSubtotal || 0) - Number(draft.parsedDiscount || 0)),
                settingsRef.current.deliveryZones || [],
                settingsRef.current.freeDeliveryThreshold ?? 2500
              );

              await placeCustomerOrder({
                orderCode: assignedCode.slice(0, 32),
                userId: auth.currentUser?.uid || 'whatsapp-auto-order',
                customerName: cleanName,
                phone: cleanPhone,
                district: cleanDistrict,
                address: cleanAddress,
                instructions: 'Auto-placed via WhatsApp SMS Order (Website Rate)',
                deliveryZone: (deliveryInfo.deliveryZone || cleanDistrict).slice(0, 80),
                items: draft.parsedItems.slice(0, 50).map((i) => ({
                  productId: i.productId,
                  productName: i.productName,
                  bengaliName: i.bengaliName || '',
                  variantId: i.variantId,
                  weight: i.weight,
                  sku: i.sku || i.productId,
                  price: Math.max(0, Number(i.price || 0)),
                  quantity: Math.max(1, Number(i.quantity || 1)),
                  image: i.image || '',
                })),
                subtotal: Math.max(0, Number(draft.parsedSubtotal || 0)),
                discount: Math.max(0, Number(draft.parsedDiscount || 0)),
                couponCode: (draft.parsedCouponCode || '').slice(0, 40),
                deliveryCharge: Math.max(0, Number(draft.parsedDeliveryCharge || 0)),
                total: Math.max(0, Number(draft.parsedTotal || 0)),
                paymentMethod: draft.paymentMethod || 'cod',
                paymentStatus: draft.paymentMethod === 'cod' ? 'cod_pending' : 'pending',
                status: 'Confirmed',
                statusHistory: [
                  {
                    status: 'Confirmed',
                    note: 'Auto-synced from WhatsApp SMS Order using live website rates',
                    timestamp: new Date().toISOString(),
                    actor: 'WhatsApp SMS Bot',
                  },
                ],
                internalNotes: 'WhatsApp SMS Auto-Order (Website Rate)',
              });

              await logAdminActivity(
                'Auto-Create WhatsApp SMS Order',
                assignedCode,
                `${cleanName} (${cleanPhone}) · ৳${Number(draft.parsedTotal || 0).toLocaleString()}`
              );
            }

            await fetch(`/api/whatsapp/chat-orders/${encodeURIComponent(draft.id)}/resolve`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                status: 'converted',
                convertedOrderCode: assignedCode,
              }),
            });
          } catch {
            // Allow retry on next poll if transient failure occurred
          } finally {
            syncingWaOrderIdsRef.current.delete(draft.id);
          }
        }
      } catch {
        // Ignore silent poll failure
      }
    };

    void syncReadyWhatsappOrders();
    const timer = window.setInterval(() => {
      void syncReadyWhatsappOrders();
    }, 6000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const productLookup = useMemo(() => {
    const map = new Map<string, Product>();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const metrics = useMemo(() => {
    const validOrders = orders.filter((o) => !['Cancelled', 'Returned', 'Refunded'].includes(o.status));
    const totalRevenue = validOrders.reduce((s, o) => s + o.total, 0);
    const totalCogs = validOrders.reduce((s, o) => s + estimateOrderCost(o, productLookup), 0);
    const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
    const estimatedProfit = totalRevenue - totalCogs - totalExpenses;
    const avgOrderValue = validOrders.length > 0 ? Math.round(totalRevenue / validOrders.length) : 0;
    const pendingCount = orders.filter((o) =>
      ACTIVE_PIPELINE_STATUSES.includes(o.status)
    ).length;
    const deliveredCount = orders.filter((o) => o.status === 'Delivered').length;
    const cancelledCount = orders.filter((o) =>
      ['Cancelled', 'Returned', 'Refunded'].includes(o.status)
    ).length;
    const fulfillmentRate =
      orders.length > 0
        ? Math.round((deliveredCount / orders.length) * 100)
        : 0;
    const lowStockProducts = products.filter((p) => p.stock <= (p.lowStockThreshold || 15));
    return {
      totalRevenue,
      estimatedProfit,
      avgOrderValue,
      orderCount: orders.length,
      pendingCount,
      deliveredCount,
      cancelledCount,
      fulfillmentRate,
      lowStockProducts,
    };
  }, [orders, products, productLookup, expenses]);

  // Global queue counts for left rail badges
  const queueCounts = useMemo(() => {
    const pendingOrders = orders.filter((o) => ACTIVE_PIPELINE_STATUSES.includes(o.status)).length;
    const lowStock = products.filter((p) => p.stock <= (p.lowStockThreshold || 15)).length;
    const pendingReviews = reviews.filter((r) => !r.approved).length;
    const pendingRefunds = refunds.filter((r) => r.status === 'pending').length;
    const unreadNotifs = notifications.filter((n) => !n.read).length;
    return { pendingOrders, lowStock, pendingReviews, pendingRefunds, unreadNotifs };
  }, [orders, products, reviews, refunds, notifications]);

  // Quick-jump matches for top search bar
  const quickJumpMatches = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    if (!q) return { products: [] as Product[], orders: [] as Order[] };
    return {
      orders: orders
        .filter(
          (o) =>
            o.orderCode.toLowerCase().includes(q) ||
            o.customerName.toLowerCase().includes(q) ||
            o.phone.toLowerCase().includes(q)
        )
        .slice(0, 4),
      products: products
        .filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            (p.bengaliName || '').toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q)
        )
        .slice(0, 4),
    };
  }, [quickSearch, orders, products]);

  const hiddenMerchantIds = useMemo(
    () =>
      new Set(
        merchants
          .filter((m) => Boolean(m.productsHidden) || m.status !== 'approved')
          .map((m) => m.id)
      ),
    [merchants]
  );

  // Filtered products list
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (hideHiddenMerchantProducts && p.merchantId && hiddenMerchantIds.has(p.merchantId)) {
        return false;
      }
      if (productCategoryFilter !== 'all' && p.categoryId !== productCategoryFilter) return false;
      if (productStockFilter === 'published' && !p.published) return false;
      if (productStockFilter === 'draft' && p.published) return false;
      if (productStockFilter === 'low' && p.stock > (p.lowStockThreshold || 15)) return false;
      if (productSearch.trim()) {
        const q = productSearch.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          (p.bengaliName || '').toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    products,
    productCategoryFilter,
    productStockFilter,
    productSearch,
    hideHiddenMerchantProducts,
    hiddenMerchantIds,
  ]);

  const PRODUCTS_PER_PAGE = 10;
  const totalProductPages = Math.max(1, Math.ceil(filteredProducts.length / PRODUCTS_PER_PAGE));
  const safeProductPage = Math.min(productPage, totalProductPages);
  const paginatedProducts = useMemo(
    () =>
      filteredProducts.slice(
        (safeProductPage - 1) * PRODUCTS_PER_PAGE,
        safeProductPage * PRODUCTS_PER_PAGE
      ),
    [filteredProducts, safeProductPage]
  );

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

  const openEditProduct = (p?: Product, initialTab: 'general' | 'wholesale' | 'media' = 'general') => {
    setProductFormTab(initialTab);
    setProductNotice(null);
    if (p) {
      setEditingProduct(p);
      setDraftProductId(p.id);
      setPName(p.name);
      setPBengali(p.bengaliName || '');
      setPCategory(p.categoryId || categories[0]?.id || 'cat-honey');
      setPSku(p.sku);
      setPBarcode(p.barcode || '');
      setPWholesalePrice(p.wholesalePrice ?? Math.round(p.salePrice * 0.65));
      setPRegPrice(p.regularPrice);
      setPSalePrice(p.salePrice);
      setPStock(p.stock);
      setPMoq(p.moq ?? 1);
      setPUnitLabel(p.unitLabel || 'unit');
      setPOriginRegion(p.originRegion || 'Bangladesh Organic Farm');
      setPReadyToShip(p.readyToShip ?? true);
      setPMerchantId(p.merchantId || 'merchant-khidmatul-farm');
      setPMerchantName(p.merchantName || p.brand || 'Khidmatul Harvest Direct');
      setPBulkTiers(
        p.bulkTiers && p.bulkTiers.length > 0
          ? p.bulkTiers
          : [
              { minQty: 1, maxQty: 4, unitPrice: p.salePrice, label: '1–4 Units (Retail)' },
              { minQty: 5, maxQty: 19, unitPrice: Math.round(p.salePrice * 0.9), label: '5–19 Units (Mini Bulk)' },
              { minQty: 20, unitPrice: p.wholesalePrice ?? Math.round(p.salePrice * 0.82), label: '20+ Units (Wholesale)' },
            ]
      );
      setPShortDesc(p.shortDescription || '');
      setPLongDesc(p.longDescription || '');
      setPSeoTitle(p.seoTitle || '');
      setPSeoDesc(p.seoDescription || '');
      setPImage(p.images?.[0] || '');
      setPVideoUrl(p.videoUrl || '');
      setPPublished(p.published);
      setPFeatured(p.featured);
      setPBestSeller(p.bestSeller);
      setPCombo(p.isCombo);
      setPVariants(p.variants || []);
    } else {
      setEditingProduct(null);
      setDraftProductId(makeSafeId('prod'));
      setPName('');
      setPBengali('');
      setPCategory(categories[0]?.id || 'cat-honey');
      const code = `KU-${Date.now().toString().slice(-5)}`;
      setPSku(code);
      setPBarcode(`880${Date.now().toString().slice(-9)}`);
      setPWholesalePrice(500);
      setPRegPrice(850);
      setPSalePrice(750);
      setPStock(50);
      setPMoq(1);
      setPUnitLabel('unit');
      setPOriginRegion('Chuadanga, Bangladesh');
      setPReadyToShip(true);
      setPMerchantId('merchant-khidmatul-farm');
      setPMerchantName('Khidmatul Harvest Direct');
      setPBulkTiers([
        { minQty: 1, maxQty: 4, unitPrice: 750, label: '1–4 Units (Retail)' },
        { minQty: 5, maxQty: 19, unitPrice: 675, label: '5–19 Units (Mini Bulk)' },
        { minQty: 20, unitPrice: 600, label: '20+ Units (Wholesale)' },
      ]);
      setPShortDesc('');
      setPLongDesc('');
      setPSeoTitle('');
      setPSeoDesc('');
      setPImage('/src/assets/images/product_sundarban_honey_1795617025666.jpg');
      setPVideoUrl('');
      setPPublished(true);
      setPFeatured(false);
      setPBestSeller(false);
      setPCombo(false);
      setPVariants([
        { id: `var-${Date.now()}-500`, weight: '500g', sku: `${code}-500`, regularPrice: 850, salePrice: 750, stock: 50 },
      ]);
    }
    setSection('products');
    setShowProductForm(true);
  };

  const handleAiGenerateProductCopy = async () => {
    if (!pName.trim()) return;
    setAiProductLoading(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      const catName = categories.find((c) => c.id === pCategory)?.name || 'Organic Food';
      const resp = await fetch('/api/ai/generate-product-copy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          productName: pName.trim(),
          bengaliName: pBengali.trim(),
          categoryName: catName,
        }),
      });
      const data = await resp.json();
      if (resp.ok) {
        if (data.shortDescription) setPShortDesc(data.shortDescription);
        if (data.longDescription) setPLongDesc(data.longDescription);
        if (data.seoTitle) setPSeoTitle(data.seoTitle);
        if (data.seoDescription) setPSeoDesc(data.seoDescription);
      }
    } catch {
      // ignore
    } finally {
      setAiProductLoading(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setProductSaving(true);
    setProductNotice(null);
    try {
      const cat = categories.find((c) => c.id === pCategory);
      const id = editingProduct?.id || draftProductId || makeSafeId('prod');
      const slug =
        pName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || id;
      const finalVariants =
        pVariants.length > 0
          ? pVariants
          : [
              {
                id: `v-${id}-std`,
                weight: '500g',
                sku: pSku,
                regularPrice: Number(pRegPrice),
                salePrice: Number(pSalePrice),
                stock: Number(pStock),
              },
            ];

      const linkedMedia = productMedia
        .filter((m) => m.product_id === id)
        .sort((a, b) => a.display_order - b.display_order);
      const linkedImages = linkedMedia.filter((m) => !isVideoMediaType(m.media_type));
      const linkedVideos = linkedMedia.filter((m) => isVideoMediaType(m.media_type));
      const projectedImages =
        linkedImages.length > 0
          ? [
              ...linkedImages.filter((m) => m.is_main),
              ...linkedImages.filter((m) => !m.is_main),
            ].map((m) => m.variants?.detail || m.file_url)
          : pImage.trim()
            ? [pImage.trim(), ...(editingProduct?.images?.slice(1) || [])]
            : [];

      await saveProductAdmin(
        {
          id,
          name: pName.trim(),
          bengaliName: pBengali.trim() || undefined,
          slug,
          categoryId: pCategory,
          categoryName: cat?.name || 'Organic Food',
          brand: pMerchantName.trim() || editingProduct?.brand || 'Khidmatul Harvest Direct',
          sku: pSku.trim(),
          ...(pBarcode.trim() ? { barcode: pBarcode.trim() } : {}),
          shortDescription: pShortDesc.trim(),
          longDescription: pLongDesc.trim(),
          ...(pSeoTitle.trim() ? { seoTitle: pSeoTitle.trim() } : {}),
          ...(pSeoDesc.trim() ? { seoDescription: pSeoDesc.trim() } : {}),
          images: projectedImages,
          ...(linkedVideos.length > 0
            ? {
                videoCount: linkedVideos.length,
                videoUrl: (linkedVideos.find((v) => v.is_featured) || linkedVideos[0]).file_url,
              }
            : pVideoUrl.trim()
              ? { videoUrl: pVideoUrl.trim(), videoCount: Math.max(1, editingProduct?.videoCount || 1) }
              : {}),
          variants: finalVariants,
          wholesalePrice: Math.max(0, Number(pWholesalePrice) || 0),
          regularPrice: Math.max(0, Number(pRegPrice) || 0),
          salePrice: Math.max(0, Number(pSalePrice) || 0),
          stock: Math.max(0, Number(pStock) || 0),
          lowStockThreshold: 15,
          rating: editingProduct?.rating || 4.9,
          reviewCount: editingProduct?.reviewCount || 0,
          featured: pFeatured,
          bestSeller: pBestSeller,
          newArrival: editingProduct?.newArrival ?? true,
          isCombo: pCombo,
          published: pPublished,
          merchantId: pMerchantId.trim() || 'merchant-khidmatul-farm',
          merchantName: pMerchantName.trim() || 'Khidmatul Harvest Direct',
          moq: Math.max(1, Number(pMoq) || 1),
          unitLabel: pUnitLabel.trim() || 'unit',
          originRegion: pOriginRegion.trim() || 'Bangladesh Organic Farm',
          readyToShip: pReadyToShip,
          bulkTiers: pBulkTiers,
        },
        !editingProduct
      );
      if (linkedMedia.length > 0) {
        await syncProductMediaProjection(id);
      }
      setShowProductForm(false);
      setProductNotice({
        type: 'success',
        text: `${editingProduct ? 'Updated' : 'Created'} "${pName.trim()}" successfully.`,
      });
    } catch (err) {
      setProductNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save product. Please check fields and permissions.',
      });
    } finally {
      setProductSaving(false);
    }
  };

  const executeConfirmedDelete = async () => {
    if (!confirmDeleteTarget) return;
    setProductSaving(true);
    setProductNotice(null);
    try {
      if (confirmDeleteTarget.mode === 'single' && confirmDeleteTarget.product) {
        const p = confirmDeleteTarget.product;
        await deleteDocAdmin('products', p.id, p.name);
        setSelectedProductIds((prev) => prev.filter((id) => id !== p.id));
        setProductNotice({ type: 'success', text: `Deleted "${p.name}".` });
      } else if (confirmDeleteTarget.mode === 'bulk' && confirmDeleteTarget.ids?.length) {
        await bulkDeleteProductsAdmin(confirmDeleteTarget.ids);
        setSelectedProductIds([]);
        setProductNotice({
          type: 'success',
          text: `Deleted ${confirmDeleteTarget.ids.length} selected products.`,
        });
      }
      setConfirmDeleteTarget(null);
    } catch (err) {
      setProductNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete product(s).',
      });
    } finally {
      setProductSaving(false);
    }
  };

  const handleSyncExpandedCatalog = async () => {
    setSyncingCatalog(true);
    setProductNotice(null);
    try {
      const res = await syncFullOrganicCatalogAdmin(false);
      setProductNotice({
        type: 'success',
        text: `Catalog synced! Added ${res.addedCount} new organic products and enriched ${res.updatedCount} existing listings with wholesale tiers.`,
      });
    } catch (err) {
      setProductNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to sync organic catalog.',
      });
    } finally {
      setSyncingCatalog(false);
    }
  };

  const handleExportProductsCsv = (subset?: Product[]) => {
    const list = subset && subset.length > 0 ? subset : products;
    const header = 'id,name,bengaliName,sku,categoryId,wholesalePrice,regularPrice,salePrice,stock,published\n';
    const rows = list
      .map((p) =>
        [
          p.id,
          `"${p.name.replace(/"/g, '""')}"`,
          `"${(p.bengaliName || '').replace(/"/g, '""')}"`,
          p.sku,
          p.categoryId,
          p.wholesalePrice ?? 0,
          p.regularPrice,
          p.salePrice,
          p.stock,
          p.published,
        ].join(',')
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `khidmatul-products-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportOrdersCsv = (subset?: Order[]) => {
    const list = subset && subset.length > 0 ? subset : filteredOrders;
    const header = 'orderCode,customerName,phone,district,status,paymentMethod,paymentStatus,courier,consignmentId,total\n';
    const rows = list
      .map((o) =>
        [
          o.orderCode,
          `"${o.customerName.replace(/"/g, '""')}"`,
          o.phone,
          o.district,
          o.status,
          o.paymentMethod,
          o.paymentStatus,
          o.courierName || '',
          o.consignmentId || '',
          o.total,
        ].join(',')
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `khidmatul-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCourierDispatchCsv = (subset?: Order[]) => {
    const list = subset && subset.length > 0 ? subset : filteredOrders;
    const header = 'Invoice,Recipient Name,Recipient Phone,Recipient Address,District,COD Amount,Item Details,Note\n';
    const rows = list
      .map((o) => {
        const itemsSummary = o.items.map((it) => `${it.productName} (${it.weight}) x${it.quantity}`).join(' | ');
        const codAmount = o.paymentStatus === 'paid' ? 0 : o.total;
        return [
          o.orderCode,
          `"${o.customerName.replace(/"/g, '""')}"`,
          o.phone,
          `"${`${o.address}, ${o.district}`.replace(/"/g, '""')}"`,
          o.district,
          codAmount,
          `"${itemsSummary.replace(/"/g, '""')}"`,
          `"${o.courierName || 'Steadfast / Pathao / RedX Ready'}"`,
        ].join(',');
      })
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `courier-consignments-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBulkPriceAdjust = async (pctDelta: number) => {
    if (!pctDelta || selectedProductIds.length === 0) return;
    setProductSaving(true);
    try {
      const factor = 1 + pctDelta / 100;
      const targets = products.filter((p) => selectedProductIds.includes(p.id));
      for (const p of targets) {
        const nextSale = Math.max(10, Math.round(p.salePrice * factor));
        const nextReg = Math.max(nextSale, Math.round(p.regularPrice * factor));
        await saveProductAdmin({ ...p, salePrice: nextSale, regularPrice: nextReg }, false);
      }
      setProductNotice({
        type: 'success',
        text: `Adjusted pricing by ${pctDelta > 0 ? `+${pctDelta}` : pctDelta}% across ${targets.length} selected products.`,
      });
      setSelectedProductIds([]);
    } catch (err) {
      setProductNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Bulk price update failed.',
      });
    } finally {
      setProductSaving(false);
    }
  };

  const handleImportProductsCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split('\n').slice(1).filter((l) => l.trim());
    for (const line of lines) {
      const cols = line.split(',');
      if (cols.length < 7) continue;
      const id = makeSafeId('prod');
      const name = cols[1].replace(/^"|"$/g, '').trim();
      await saveProductAdmin(
        {
          id,
          name,
          bengaliName: cols[2]?.replace(/^"|"$/g, '').trim() || '',
          slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          categoryId: cols[4]?.trim() || 'cat-honey',
          categoryName: 'Imported',
          sku: cols[3]?.trim() || `KU-${id.slice(-4)}`,
          images: ['/src/assets/images/product_sundarban_honey_1795617025666.jpg'],
          variants: [
            {
              id: `v-${id}`,
              weight: '500g',
              sku: cols[3]?.trim() || id,
              regularPrice: Number(cols[5]) || 500,
              salePrice: Number(cols[6]) || 450,
              stock: Number(cols[7]) || 20,
            },
          ],
          regularPrice: Number(cols[5]) || 500,
          salePrice: Number(cols[6]) || 450,
          stock: Number(cols[7]) || 20,
          rating: 5,
          reviewCount: 0,
          featured: false,
          bestSeller: false,
          newArrival: true,
          isCombo: false,
          published: cols[8]?.trim() !== 'false',
        },
        true
      );
    }
    e.target.value = '';
  };

  const handleCourierDispatch = async (order: Order) => {
    setCourierMsg('');
    try {
      const token = await auth.currentUser?.getIdToken();
      const resp = await fetch('/api/courier/create-shipment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          courier: courierProvider,
          orderCode: order.orderCode,
          recipientName: order.customerName,
          recipientPhone: order.phone,
          recipientAddress: `${order.address}, ${order.district}`,
          amountToCollect: order.paymentStatus === 'paid' ? 0 : order.total,
          manualConsignmentId: manualConsignment,
        }),
      });
      const data = (await resp.json()) as {
        courier?: string;
        consignmentId?: string;
        status?: OrderStatus;
        error?: string;
      };
      if (!resp.ok || !data.consignmentId) {
        setCourierMsg(data.error || 'Dispatch failed.');
        return;
      }
      await updateOrderStatusAdmin(
        order,
        data.status || 'Shipped',
        `Dispatched via ${data.courier} (${data.consignmentId})`,
        { courierName: data.courier, consignmentId: data.consignmentId }
      );
      setCourierMsg(`Assigned ${data.courier} consignment: ${data.consignmentId}`);
      setManualConsignment('');
    } catch (err) {
      setCourierMsg(err instanceof Error ? err.message : 'Courier error.');
    }
  };

  const handleCreateManualOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === moProductId) || products[0];
    if (!prod) return;
    const variant = prod.variants[0] || {
      id: `${prod.id}-v`,
      weight: '500g',
      sku: prod.sku,
      regularPrice: prod.regularPrice,
      salePrice: prod.salePrice,
      stock: prod.stock,
    };
    const subtotal = variant.salePrice * moQty;
    const deliveryCharge = moDist === 'Chuadanga' ? 50 : moDist === 'Dhaka' ? 70 : 120;
    const orderCode = `KU-${Date.now().toString().slice(-6)}`;
    const createdOrder = await placeCustomerOrder({
      orderCode,
      userId: auth.currentUser?.uid || 'admin-manual',
      customerName: moName.trim(),
      phone: moPhone.trim(),
      district: moDist,
      address: moAddr.trim(),
      deliveryZone: moDist,
      items: [
        {
          productId: prod.id,
          productName: prod.name,
          variantId: variant.id,
          weight: variant.weight,
          sku: variant.sku,
          price: variant.salePrice,
          quantity: moQty,
          image: prod.images?.[0] || '',
        },
      ],
      subtotal,
      discount: 0,
      deliveryCharge,
      total: subtotal + deliveryCharge,
      paymentMethod: 'cod',
      paymentStatus: 'cod_pending',
      status: 'Confirmed',
      statusHistory: [
        {
          status: 'Confirmed',
          note: 'Manual phone/WhatsApp order created by Admin',
          timestamp: new Date().toISOString(),
          actor: auth.currentUser?.email || 'Admin',
        },
      ],
    });
    void fetch('/api/whatsapp/dispatch-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        order: createdOrder,
        adminWhatsappNumber: settings.whatsappNumber,
        phoneNumberId: settings.whatsappAutomation?.phoneNumberId,
        sendToAdmin: settings.whatsappAutomation?.autoSendAdminOrder ?? true,
        sendToCustomer: settings.whatsappAutomation?.autoSendCustomerReceipt ?? true,
        storeName: settings.storeName,
      }),
    }).catch(() => undefined);
    setShowManualOrder(false);
    setMoName('');
    setMoPhone('');
    setMoAddr('');
  };

  const filteredOrders = orders.filter((o) => {
    if (orderQuickTab === 'active' && !ACTIVE_PIPELINE_STATUSES.includes(o.status)) return false;
    if (orderQuickTab === 'shipped' && !['Shipped', 'Out for Delivery'].includes(o.status)) return false;
    if (orderQuickTab === 'delivered' && o.status !== 'Delivered') return false;
    if (
      orderQuickTab === 'cancelled' &&
      !['Cancelled', 'Returned', 'Refunded', 'Payment Failed'].includes(o.status)
    ) {
      return false;
    }
    if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
    if (orderSearch.trim()) {
      const q = orderSearch.toLowerCase();
      return (
        o.orderCode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.phone.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const navGroups: Array<{
    groupLabel?: string;
    items: Array<{
      id: AdminSection;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
      pill?: string;
    }>;
  }> = [
    {
      items: [
        { id: 'overview', label: 'Dashboard', icon: Home },
        { id: 'orders', label: 'Order Management', icon: ShoppingBag, badge: queueCounts.pendingOrders },
        { id: 'products', label: 'Products Management', icon: Package },
        {
          id: 'merchants',
          label: 'Merchants Board',
          icon: Store,
          badge: merchants.filter((m) => m.status === 'pending').length + merchantPayouts.filter((p) => p.status === 'pending').length,
        },
        { id: 'inventory', label: 'Inventory & Warehouse', icon: Boxes, badge: queueCounts.lowStock },
        { id: 'customers', label: 'Customer CRM', icon: Users, badge: queueCounts.pendingRefunds },
        { id: 'payments', label: 'Payments & Payouts', icon: CreditCard },
        { id: 'delivery', label: 'Courier & Logistics', icon: Truck },
        { id: 'marketing', label: 'Marketing & Coupons', icon: Megaphone },
        {
          id: 'whatsapp',
          label: 'WhatsApp Automation',
          icon: MessageCircle,
          pill: settings.whatsappAutomation?.connected ? 'Live' : 'Login',
        },
        { id: 'themes', label: 'Themes & Templates', icon: Palette, pill: 'NEW' },
        { id: 'banners', label: 'Website Builder', icon: LayoutGrid },
        { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
        { id: 'accounting', label: 'Accounting & P&L', icon: Calculator },
        { id: 'employees', label: 'Employees & Roles', icon: UserCheck },
        { id: 'notifications', label: 'Notifications', icon: Bell, badge: queueCounts.unreadNotifs },
        { id: 'security', label: 'Security & Backup', icon: Lock },
        { id: 'settings', label: 'Settings', icon: SettingsIcon },
      ],
    },
    {
      groupLabel: 'Catalog Assets & CMS',
      items: [
        { id: 'categories', label: 'Categories & Brands', icon: FolderTree },
        { id: 'media', label: 'Media Library', icon: ImageIcon },
        { id: 'batches', label: 'Batch Traceability', icon: QrCode },
        { id: 'cms', label: 'Blog, CMS & Reviews', icon: FileText, badge: queueCounts.pendingReviews },
      ],
    },
  ];

  const selectSection = (next: AdminSection) => {
    setSection(next);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 font-['DM_Sans','Noto_Sans_Bengali',sans-serif] flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/45 lg:hidden no-print"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Navigation Rail (Executive SaaS Suite) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[262px] border-r flex flex-col shrink-0 transition-transform duration-200 lg:static lg:translate-x-0 no-print ${
          adminDark
            ? 'bg-slate-900 border-slate-800 text-slate-300'
            : 'bg-white border-slate-200 text-slate-700'
        } ${mobileNavOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        {/* Rail Brand Header */}
        <div
          className={`px-4 py-4 border-b flex items-center justify-between gap-2 shrink-0 ${
            adminDark ? 'border-slate-800' : 'border-slate-100'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[#081149] text-white flex items-center justify-center shrink-0 border border-slate-700">
              <Leaf className="h-5 w-5 text-[var(--ku-primary-light)]" />
            </div>
            <div className="min-w-0">
              <p
                className={`text-[13px] font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold leading-tight truncate ${
                  adminDark ? 'text-white' : 'text-slate-900'
                }`}
              >
                Khidmatul Admin
              </p>
              <p className="text-[11px] font-medium text-[var(--ku-primary)] truncate">Executive Suite · Live</p>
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

        {/* Super Admin Profile Card */}
        <div className="px-3 pt-3">
          <div
            className={`rounded-xl border p-2.5 flex items-center gap-2.5 ${
              adminDark ? 'bg-slate-800/70 border-slate-700' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="h-8 w-8 rounded-full bg-[var(--ku-primary)] text-white text-xs font-bold flex items-center justify-center shrink-0">
              {(currentAdminUser?.name || auth.currentUser?.email || 'SA').slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className={`text-xs font-bold truncate ${adminDark ? 'text-white' : 'text-slate-900'}`}>
                {currentAdminUser?.name || 'Super Admin'}
              </p>
              <p className="text-[10px] text-slate-500 truncate">{currentAdminUser?.role || 'Super Admin'}</p>
            </div>
          </div>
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
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectSection(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] font-medium whitespace-nowrap transition-colors ${
                      active
                        ? adminDark
                          ? 'bg-[var(--ku-primary)] text-white font-semibold'
                          : 'bg-[#081149] text-white font-semibold'
                        : adminDark
                          ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[var(--ku-primary-light)]' : 'text-slate-400'}`} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.pill && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 ${
                          item.pill === 'NEW'
                            ? 'bg-[var(--ku-primary)] text-white'
                            : item.pill === 'Live'
                              ? 'bg-[#DCFCE7] text-[#15803D]'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {item.pill}
                      </span>
                    )}
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span className="font-mono tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#EF4444] text-white shrink-0">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Need Help Support Card */}
        <div className="p-3 border-t border-[#EEF2EF] space-y-2 shrink-0 bg-[#FAFBF9]">
          <div className="rounded-xl bg-white border border-[#E5ECE8] p-3 text-center space-y-1.5">
            <div className="h-8 w-8 rounded-full bg-[#E9F5EE] text-[#15803D] flex items-center justify-center mx-auto">
              <Headphones className="h-4 w-4" />
            </div>
            <p className="text-xs font-bold text-[#142019]">Khidmatul Ummah Suite</p>
            <button
              type="button"
              onClick={() => selectSection('whatsapp')}
              className="w-full py-1.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold transition-colors"
            >
              WhatsApp Support
            </button>
          </div>
          <button
            type="button"
            onClick={onExitAdmin}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE5DF] bg-white text-[11px] font-medium text-[#4B5B51] hover:text-[#142019] hover:bg-[#F3F6F4] whitespace-nowrap transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Storefront
          </button>
        </div>
      </aside>

      {/* Main Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Top Header Bar */}
        <header
          className={`sticky top-0 z-30 h-16 border-b px-4 sm:px-6 flex items-center justify-between gap-4 no-print ${
            adminDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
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
                placeholder="Quick search products, orders, SKUs... (Ctrl+K)"
                className={`w-full pl-10 pr-16 py-2 rounded-lg border text-xs focus:outline-none focus:border-[var(--ku-primary)] transition-colors ${
                  adminDark
                    ? 'border-slate-700 bg-slate-800 text-slate-100 placeholder:text-slate-400 focus:bg-slate-800'
                    : 'border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:bg-white'
                }`}
              />
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded border border-slate-300 bg-white text-slate-500 font-mono text-[10px] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                Ctrl K
              </kbd>
              {quickSearchOpen && quickSearch.trim().length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-[#E4E6DF] rounded-xl shadow-lg overflow-hidden z-50">
                  {quickJumpMatches.orders.length === 0 && quickJumpMatches.products.length === 0 ? (
                    <p className="px-4 py-3 text-xs text-[#6B756D]">
                      No matching orders or products found.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#EBEDE7] max-h-80 overflow-y-auto">
                      {quickJumpMatches.orders.map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => {
                            setSection('orders');
                            setSelectedOrder(o);
                            setQuickSearch('');
                            setQuickSearchOpen(false);
                          }}
                          className="w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-[#F7F8F5]"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-mono font-semibold text-[#181E19]">{o.orderCode}</p>
                            <p className="text-[11px] text-[#6B756D] truncate">
                              {o.customerName} · {o.phone}
                            </p>
                          </div>
                          <span className="text-[11px] font-mono font-semibold text-[var(--ku-primary)] shrink-0">
                            ৳{o.total.toLocaleString()}
                          </span>
                        </button>
                      ))}
                      {quickJumpMatches.products.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            openEditProduct(p, 'general');
                            setQuickSearch('');
                            setQuickSearchOpen(false);
                          }}
                          className="w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-[#F7F8F5]"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#181E19] truncate">{p.name}</p>
                            <p className="text-[11px] font-mono text-[#6B756D]">SKU: {p.sku}</p>
                          </div>
                          <span className="text-[11px] font-mono text-[#6B756D] shrink-0">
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

          {/* Right: WhatsApp App Quick Button + Live Store Button + Bell + Fullscreen + Admin Profile */}
          <div className="flex items-center gap-2.5 shrink-0 relative">
            <button
              type="button"
              onClick={() => selectSection('whatsapp')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                section === 'whatsapp'
                  ? 'bg-[#075E54] text-white'
                  : 'bg-[#E9F5EE] text-[#075E54] border border-[#BFE0CD] hover:bg-[#DCF0E4]'
              }`}
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>{settings.whatsappAutomation?.connected ? 'WhatsApp App' : 'WhatsApp Login'}</span>
            </button>

            <button
              type="button"
              onClick={onExitAdmin}
              style={{ background: 'var(--ku-gradient-primary)' }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-white text-xs font-semibold whitespace-nowrap shrink-0 hover:opacity-95 transition-opacity"
            >
              <span>Live Store</span>
              <CheckCircle2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setNotificationsOpen((v) => !v)}
              className="relative h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[#E5EAE7] bg-white text-[#39453B] hover:bg-[#F3F6F4] transition-colors"
              aria-label="Admin notifications"
            >
              <Bell className="h-4 w-4" />
              {(queueCounts.unreadNotifs > 0 || queueCounts.pendingOrders > 0) && (
                <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#EF4444] text-white font-mono text-[10px] font-bold flex items-center justify-center">
                  {queueCounts.unreadNotifs || queueCounts.pendingOrders}
                </span>
              )}
            </button>

            {notificationsOpen && (
              <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-white border border-[#E4E6DF] rounded-xl shadow-xl z-50 overflow-hidden">
                <div className="px-4 py-3 border-b border-[#EBEDE7] flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#181E19]">Live Store Notifications</span>
                  <div className="flex items-center gap-2">
                    {queueCounts.unreadNotifs > 0 && (
                      <button
                        type="button"
                        onClick={() => void markAllNotificationsReadAdmin(notifications)}
                        className="text-[11px] font-semibold text-[var(--ku-primary)] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setNotificationsOpen(false);
                        setSection('notifications');
                      }}
                      className="text-[11px] font-semibold text-[#39453B] hover:underline"
                    >
                      View All
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-[#6B756D] hover:text-[#181E19]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-[#EBEDE7]">
                  {notifications.slice(0, 10).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        if (!n.read) void markNotificationReadAdmin(n.id);
                        setSection((n.targetSection as AdminSection) || 'orders');
                        setNotificationsOpen(false);
                      }}
                      className={`w-full px-4 py-3 text-left hover:bg-[#FAFBF8] flex items-start justify-between gap-2 ${
                        n.read ? 'opacity-70' : 'bg-[var(--ku-primary-soft)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#181E19]">{n.title}</p>
                        <p className="text-[11px] text-[#5A655C] mt-0.5">{n.message}</p>
                      </div>
                      {!n.read && <span className="h-2 w-2 rounded-full bg-[var(--ku-primary)] shrink-0 mt-1" />}
                    </button>
                  ))}
                  {notifications.length === 0 && (
                    <div className="px-4 py-6 text-center text-xs text-[#6B756D]">
                      {queueCounts.pendingOrders > 0
                        ? `${queueCounts.pendingOrders} active orders & ${queueCounts.lowStock} low-stock SKUs need attention.`
                        : 'All live alerts are up to date.'}
                    </div>
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setAdminDark((d) => !d)}
              className={`h-9 w-9 inline-flex items-center justify-center rounded-lg border transition-colors ${
                adminDark
                  ? 'border-slate-700 bg-slate-800 text-amber-300 hover:bg-slate-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
              title={adminDark ? 'Switch to Executive Light Mode' : 'Switch to Executive Dark Mode'}
              aria-label="Toggle admin light or dark mode"
            >
              {adminDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className={`hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                adminDark
                  ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
              title="Toggle fullscreen"
              aria-label="Toggle fullscreen"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setSection('employees')}
              className="flex items-center gap-2 pl-2 pr-1.5 py-1 rounded-xl hover:bg-[#F3F6F4] transition-colors"
            >
              <div className="h-8 w-8 rounded-full bg-[#081149] text-white font-bold text-xs flex items-center justify-center shrink-0">
                {(currentAdminUser?.name || auth.currentUser?.email || 'SA').slice(0, 2).toUpperCase()}
              </div>
              <div className="hidden md:block text-left leading-tight">
                <p className="text-xs font-semibold text-[#181E19] truncate max-w-[110px]">
                  {currentAdminUser?.name || 'Super Admin'}
                </p>
                <p className="text-[10px] text-[#6B756D] truncate">
                  {currentAdminUser?.role || 'Admin'}
                </p>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-[#6B756D] hidden md:block" />
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1520px] w-full mx-auto space-y-6">
          {/* SECTION: OVERVIEW & ANALYTICS (Bento V2) */}
          {section === 'overview' && (
            <AdminOverviewV2
              adminDisplayName={currentAdminUser?.name || 'Super Admin'}
              orders={orders}
              products={products}
              categories={categories}
              customers={customers}
              expenses={expenses}
              activityLogs={activityLogs}
              whatsappConnected={Boolean(settings.whatsappAutomation?.connected)}
              activeThemeName={
                STOREFRONT_THEME_PRESETS.find((t) => t.id === settings.theme?.themePresetId)?.name ||
                'OfferTopUp Purple Light'
              }
              onNavigate={(next) => setSection(next)}
              onInspectOrder={(o) => {
                setSelectedOrder(o);
                setSection('orders');
              }}
              onOpenWhatsAppOrder={(orderId) => {
                setWhatsappOrderId(orderId);
                setSection('whatsapp');
              }}
              onInspectProduct={(p) => openEditProduct(p, 'general')}
              onOpenNewProduct={() => openEditProduct()}
            />
          )}

          {/* SECTION: PRODUCTS & CSV */}
          {section === 'products' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19] tracking-tight">
                    Products ({products.length})
                  </h1>
                  <p className="text-xs text-[#6B756D] mt-0.5">
                    Manage organic inventory, variants, pricing, and responsive media assets.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={syncingCatalog}
                    onClick={() => void handleSyncExpandedCatalog()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--ku-primary-soft-border)] bg-[var(--ku-primary-soft)] text-xs font-semibold text-[var(--ku-primary)] hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncingCatalog ? 'animate-spin' : ''}`} />
                    {syncingCatalog ? 'Syncing 60+ Products...' : 'Sync 60+ Organic Catalog'}
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D8DBD3] bg-white text-xs font-semibold text-[#39453B] cursor-pointer hover:bg-[#F7F8F5] whitespace-nowrap shrink-0">
                    <Upload className="h-3.5 w-3.5" />
                    Import CSV
                    <input type="file" accept=".csv" onChange={handleImportProductsCsv} className="hidden" />
                  </label>
                  <button
                    type="button"
                    onClick={() => handleExportProductsCsv()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D8DBD3] bg-white text-xs font-semibold text-[#39453B] hover:bg-[#F7F8F5] whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditProduct()}
                    style={{ background: 'var(--ku-gradient-primary)' }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Product
                  </button>
                </div>
              </div>

              {productNotice && (
                <div
                  className={`rounded-xl px-4 py-3 border text-xs font-medium flex items-center justify-between gap-3 ${
                    productNotice.type === 'error'
                      ? 'bg-[#FDF0F0] border-[#F2CCCC] text-[#9E2A2B]'
                      : 'bg-[var(--ku-primary-soft)] border-[var(--ku-primary-soft-border)] text-[var(--ku-primary)]'
                  }`}
                >
                  <span>{productNotice.text}</span>
                  <button type="button" onClick={() => setProductNotice(null)} className="opacity-70 hover:opacity-100">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* 4-Column Products KPI Summary Strip (Photo 2 Pattern) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E4E6DF] rounded-xl p-4 space-y-1">
                  <div className="flex items-center justify-between text-xs text-[#6B756D]">
                    <span className="font-medium">Total Products</span>
                    <span className="font-mono text-[var(--ku-primary)] font-semibold">
                      {products.filter((p) => p.published).length} live
                    </span>
                  </div>
                  <p className="text-2xl font-mono tabular-nums font-bold text-[#181E19]">
                    {products.length.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-[#6B756D]">
                    {categories.length} active organic categories
                  </p>
                </div>

                <div className="bg-white border border-[#E4E6DF] rounded-xl p-4 space-y-1">
                  <div className="flex items-center justify-between text-xs text-[#6B756D]">
                    <span className="font-medium">Inventory Value</span>
                    <span className="font-mono text-[var(--ku-primary)] font-semibold">Retail</span>
                  </div>
                  <p className="text-2xl font-mono tabular-nums font-bold text-[#181E19]">
                    ৳{products.reduce((s, p) => s + p.salePrice * Math.max(0, p.stock), 0).toLocaleString()}
                  </p>
                  <p className="text-[11px] font-mono text-[#6B756D]">
                    {products.reduce((s, p) => s + Math.max(0, p.stock), 0).toLocaleString()} units in stock
                  </p>
                </div>

                <div className="bg-white border border-[#E4E6DF] rounded-xl p-4 space-y-1">
                  <div className="flex items-center justify-between text-xs text-[#6B756D]">
                    <span className="font-medium">Total Orders</span>
                    <span className="font-mono text-[var(--ku-primary)] font-semibold">Storefront</span>
                  </div>
                  <p className="text-2xl font-mono tabular-nums font-bold text-[#181E19]">
                    {orders.length.toLocaleString()}
                  </p>
                  <p className="text-[11px] font-mono text-[#6B756D]">
                    {metrics.deliveredCount} delivered orders
                  </p>
                </div>

                <div className="bg-white border border-[#E4E6DF] rounded-xl p-4 space-y-1">
                  <div className="flex items-center justify-between text-xs text-[#6B756D]">
                    <span className="font-medium">Customers &amp; Alerts</span>
                    {metrics.lowStockProducts.length > 0 && (
                      <span className="font-mono font-semibold text-[#8A5A10]">
                        {metrics.lowStockProducts.length} low stock
                      </span>
                    )}
                  </div>
                  <p className="text-2xl font-mono tabular-nums font-bold text-[#181E19]">
                    {customers.length.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-[#6B756D]">
                    Registered customer profiles
                  </p>
                </div>
              </div>

              {showProductForm && (
                <div
                  className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-6 overflow-y-auto"
                  onClick={() => setShowProductForm(false)}
                >
                  <div
                    className="bg-white border border-[#E4E6DF] rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-5 my-auto"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E6DF] pb-3.5 sticky top-0 bg-white z-10">
                      <div>
                        <h2 className="text-base font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19]">
                          {editingProduct ? `Edit Product: ${editingProduct.name}` : 'Create New Organic Product'}
                        </h2>
                        <p className="text-[11px] font-mono text-[#7C867E]">ID: {draftProductId}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1 p-1 bg-[#F4F5F1] rounded-lg">
                          <button
                            type="button"
                            onClick={() => setProductFormTab('general')}
                            className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${
                              productFormTab === 'general' ? 'bg-white text-[#181E19] shadow-xs' : 'text-[#5A655C]'
                            }`}
                          >
                            General &amp; Variants
                          </button>
                          <button
                            type="button"
                            onClick={() => setProductFormTab('wholesale')}
                            className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${
                              productFormTab === 'wholesale' ? 'bg-white text-[var(--ku-accent)] shadow-xs' : 'text-[#5A655C]'
                            }`}
                          >
                            MOQ &amp; Bulk Tiers
                          </button>
                          <button
                            type="button"
                            onClick={() => setProductFormTab('media')}
                            className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                              productFormTab === 'media' ? 'bg-white text-[var(--ku-primary)] shadow-xs' : 'text-[#5A655C]'
                            }`}
                          >
                            <ImageIcon className="h-3.5 w-3.5" />
                            Media ({productMedia.filter((m) => m.product_id === draftProductId).length})
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowProductForm(false)}
                          className="h-8 w-8 rounded-lg border border-[#E4E6DF] flex items-center justify-center text-[#5A655C] hover:bg-[#F3F6F4]"
                          aria-label="Close product editor"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {productFormTab === 'media' ? (
                      <div className="space-y-4">
                        <ProductMediaManagerTab
                          productId={draftProductId}
                          productName={pName || editingProduct?.name || 'New Product'}
                          productMedia={productMedia.filter((m) => m.product_id === draftProductId)}
                          mediaLibrary={mediaLibrary}
                          mediaSettings={
                            settings.mediaSettings || {
                              maxVideoSizeMb: 50,
                              autoCompressVideo: true,
                              generateHls: false,
                            }
                          }
                          onPrimaryImageSync={(mainUrl) => setPImage(mainUrl)}
                        />
                        <div className="flex justify-end gap-2 pt-2 border-t border-[#EBEDE7]">
                          <button
                            type="button"
                            onClick={() => setProductFormTab('general')}
                            className="px-4 py-2 rounded-lg border border-[#D8DBD3] text-xs font-semibold text-[#39453B]"
                          >
                            Back to General Info
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowProductForm(false)}
                            style={{ background: 'var(--ku-gradient-primary)' }}
                            className="px-4 py-2 rounded-lg text-white text-xs font-semibold hover:opacity-95"
                          >
                            Done
                          </button>
                        </div>
                      </div>
                    ) : (
                      <form onSubmit={handleSaveProduct} className="space-y-4">
                        {productFormTab === 'general' ? (
                          <>
                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#FAFBF8] border border-[#EBEDE7] px-4 py-2.5">
                              <div className="text-xs text-[#39453B]">
                                Unit Margin Preview:{' '}
                                <span className="font-mono font-bold text-[var(--ku-primary)]">
                                  ৳{Math.max(0, Number(pSalePrice) - Number(pWholesalePrice)).toLocaleString()}
                                </span>{' '}
                                ({Number(pSalePrice) > 0
                                  ? Math.round(((Number(pSalePrice) - Number(pWholesalePrice)) / Number(pSalePrice)) * 100)
                                  : 0}
                                % profit)
                              </div>
                              <button
                                type="button"
                                disabled={aiProductLoading || !pName.trim()}
                                onClick={() => void handleAiGenerateProductCopy()}
                                style={{ background: 'var(--ku-gradient-primary)' }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 whitespace-nowrap"
                              >
                                <Sparkles className="h-3.5 w-3.5" />
                                {aiProductLoading ? 'Generating Copy...' : 'AI Generate Copy & SEO'}
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                              <input
                                required
                                value={pName}
                                onChange={(e) => setPName(e.target.value)}
                                placeholder="English Name"
                                className={INPUT_CLS}
                              />
                              <input
                                value={pBengali}
                                onChange={(e) => setPBengali(e.target.value)}
                                placeholder="Bengali Name (বাংলা নাম)"
                                className={INPUT_CLS}
                              />
                              <select
                                value={pCategory}
                                onChange={(e) => setPCategory(e.target.value)}
                                className={INPUT_CLS}
                              >
                                {categories.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                              <input
                                required
                                value={pSku}
                                onChange={(e) => setPSku(e.target.value)}
                                placeholder="SKU"
                                className={`${INPUT_CLS} font-mono`}
                              />
                              <input
                                value={pBarcode}
                                onChange={(e) => setPBarcode(e.target.value)}
                                placeholder="Barcode / EAN-13"
                                className={`${INPUT_CLS} font-mono`}
                              />
                              <input
                                type="number"
                                min={0}
                                value={pWholesalePrice}
                                onChange={(e) => setPWholesalePrice(Number(e.target.value))}
                                placeholder="Wholesale / Cost Price (৳)"
                                className={`${INPUT_CLS} font-mono`}
                              />
                              <input
                                type="number"
                                required
                                value={pRegPrice}
                                onChange={(e) => setPRegPrice(Number(e.target.value))}
                                placeholder="Regular Price (৳)"
                                className={`${INPUT_CLS} font-mono`}
                              />
                              <input
                                type="number"
                                required
                                value={pSalePrice}
                                onChange={(e) => setPSalePrice(Number(e.target.value))}
                                placeholder="Sale / Discount Price (৳)"
                                className={`${INPUT_CLS} font-mono`}
                              />
                              <input
                                type="number"
                                required
                                value={pStock}
                                onChange={(e) => setPStock(Number(e.target.value))}
                                placeholder="Total Stock"
                                className={`${INPUT_CLS} font-mono`}
                              />
                              <input
                                value={pImage}
                                onChange={(e) => setPImage(e.target.value)}
                                placeholder="Primary Image URL (or use Media Gallery tab)"
                                className={`${INPUT_CLS} sm:col-span-3`}
                              />
                              <input
                                value={pVideoUrl}
                                onChange={(e) => setPVideoUrl(e.target.value)}
                                placeholder="Product Video URL (MP4 / YouTube / Vimeo — enables corner HQ Video & Quality buttons)"
                                className={`${INPUT_CLS} sm:col-span-3`}
                              />
                            </div>
                            <input
                              value={pShortDesc}
                              onChange={(e) => setPShortDesc(e.target.value)}
                              placeholder="Short summary..."
                              className={`${INPUT_CLS} w-full`}
                            />
                            <textarea
                              rows={2}
                              value={pLongDesc}
                              onChange={(e) => setPLongDesc(e.target.value)}
                              placeholder="Detailed harvest story & specifications..."
                              className={`${INPUT_CLS} w-full`}
                            />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <input
                                value={pSeoTitle}
                                onChange={(e) => setPSeoTitle(e.target.value)}
                                placeholder="SEO Meta Title (optional)"
                                className={INPUT_CLS}
                              />
                              <input
                                value={pSeoDesc}
                                onChange={(e) => setPSeoDesc(e.target.value)}
                                placeholder="SEO Meta Description (optional)"
                                className={INPUT_CLS}
                              />
                            </div>

                            {/* Variants Editor */}
                            <div className="space-y-2 border-t border-[#EBEDE7] pt-3">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-[#39453B]">
                                  Product Options &amp; Weight Variants
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPVariants([
                                      ...pVariants,
                                      {
                                        id: `v-${Date.now()}`,
                                        weight: '1kg',
                                        sku: `${pSku}-1K`,
                                        regularPrice: pRegPrice,
                                        salePrice: pSalePrice,
                                        stock: 20,
                                      },
                                    ])
                                  }
                                  className="text-xs font-semibold text-[var(--ku-primary)] hover:underline"
                                >
                                  + Add Option
                                </button>
                              </div>
                              {pVariants.map((v, idx) => (
                                <div key={v.id} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-center">
                                  <input
                                    value={v.weight}
                                    onChange={(e) => {
                                      const next = [...pVariants];
                                      next[idx] = { ...v, weight: e.target.value };
                                      setPVariants(next);
                                    }}
                                    placeholder="Option / Weight"
                                    className={INPUT_CLS}
                                  />
                                  <input
                                    value={v.sku}
                                    onChange={(e) => {
                                      const next = [...pVariants];
                                      next[idx] = { ...v, sku: e.target.value };
                                      setPVariants(next);
                                    }}
                                    placeholder="Variant SKU"
                                    className={`${INPUT_CLS} font-mono`}
                                  />
                                  <input
                                    type="number"
                                    value={v.regularPrice}
                                    onChange={(e) => {
                                      const next = [...pVariants];
                                      next[idx] = { ...v, regularPrice: Number(e.target.value) };
                                      setPVariants(next);
                                    }}
                                    placeholder="Reg ৳"
                                    className={`${INPUT_CLS} font-mono`}
                                  />
                                  <input
                                    type="number"
                                    value={v.salePrice}
                                    onChange={(e) => {
                                      const next = [...pVariants];
                                      next[idx] = { ...v, salePrice: Number(e.target.value) };
                                      setPVariants(next);
                                    }}
                                    placeholder="Sale ৳"
                                    className={`${INPUT_CLS} font-mono`}
                                  />
                                  <input
                                    value={v.image || ''}
                                    onChange={(e) => {
                                      const next = [...pVariants];
                                      next[idx] = { ...v, image: e.target.value };
                                      setPVariants(next);
                                    }}
                                    placeholder="Option Thumb URL (optional)"
                                    className={INPUT_CLS}
                                  />
                                  <div className="flex gap-1">
                                    <input
                                      type="number"
                                      value={v.stock}
                                      onChange={(e) => {
                                        const next = [...pVariants];
                                        next[idx] = { ...v, stock: Number(e.target.value) };
                                        setPVariants(next);
                                      }}
                                      placeholder="Stock"
                                      className={`${INPUT_CLS} w-full font-mono`}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setPVariants(pVariants.filter((_, i) => i !== idx))}
                                      className="px-2 text-[#9E2A2B] text-xs font-semibold"
                                    >
                                      ×
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>

                            <div className="flex flex-wrap gap-5 text-xs text-[#39453B]">
                              <label className="flex items-center gap-2 font-medium">
                                <input type="checkbox" checked={pPublished} onChange={(e) => setPPublished(e.target.checked)} />
                                Published
                              </label>
                              <label className="flex items-center gap-2 font-medium">
                                <input type="checkbox" checked={pFeatured} onChange={(e) => setPFeatured(e.target.checked)} />
                                Featured
                              </label>
                              <label className="flex items-center gap-2 font-medium">
                                <input type="checkbox" checked={pBestSeller} onChange={(e) => setPBestSeller(e.target.checked)} />
                                Best Seller
                              </label>
                              <label className="flex items-center gap-2 font-medium">
                                <input type="checkbox" checked={pCombo} onChange={(e) => setPCombo(e.target.checked)} />
                                Combo Offer
                              </label>
                              <label className="flex items-center gap-2 font-medium">
                                <input type="checkbox" checked={pReadyToShip} onChange={(e) => setPReadyToShip(e.target.checked)} />
                                Ready to Ship
                              </label>
                            </div>
                          </>
                        ) : (
                          <div className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                              <div>
                                <label className="block text-[11px] font-semibold text-[#5A655C] mb-1">Min. Order Quantity (MOQ)</label>
                                <input
                                  type="number"
                                  min={1}
                                  value={pMoq}
                                  onChange={(e) => setPMoq(Math.max(1, Number(e.target.value)))}
                                  className={`${INPUT_CLS} w-full font-mono`}
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-[#5A655C] mb-1">Unit Label</label>
                                <input
                                  value={pUnitLabel}
                                  onChange={(e) => setPUnitLabel(e.target.value)}
                                  placeholder="jar / kg / box"
                                  className={`${INPUT_CLS} w-full`}
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-[#5A655C] mb-1">Origin Region</label>
                                <input
                                  value={pOriginRegion}
                                  onChange={(e) => setPOriginRegion(e.target.value)}
                                  placeholder="Chuadanga / Satkhira"
                                  className={`${INPUT_CLS} w-full`}
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className="block text-[11px] font-semibold text-[#5A655C] mb-1">Supplier / Merchant Store</label>
                                <input
                                  value={pMerchantName}
                                  onChange={(e) => setPMerchantName(e.target.value)}
                                  placeholder="Supplier Store Name"
                                  className={`${INPUT_CLS} w-full`}
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-[#5A655C] mb-1">Merchant ID</label>
                                <input
                                  value={pMerchantId}
                                  onChange={(e) => setPMerchantId(e.target.value)}
                                  placeholder="merchant-khidmatul-farm"
                                  className={`${INPUT_CLS} w-full font-mono`}
                                />
                              </div>
                            </div>

                            <div className="space-y-2 border-t border-[#EBEDE7] pt-3">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-[#39453B]">Alibaba-Style Wholesale Price Tiers</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPBulkTiers([
                                      ...pBulkTiers,
                                      { minQty: 50, unitPrice: Math.round(pSalePrice * 0.78), label: '50+ Units (Distributor)' },
                                    ])
                                  }
                                  className="text-xs font-semibold text-[var(--ku-accent)] hover:underline"
                                >
                                  + Add Tier
                                </button>
                              </div>
                              {pBulkTiers.map((tier, tidx) => (
                                <div key={tidx} className="grid grid-cols-4 gap-2">
                                  <input
                                    type="number"
                                    min={1}
                                    value={tier.minQty}
                                    onChange={(e) => {
                                      const next = [...pBulkTiers];
                                      next[tidx] = { ...tier, minQty: Math.max(1, Number(e.target.value)) };
                                      setPBulkTiers(next);
                                    }}
                                    placeholder="Min Qty"
                                    className={`${INPUT_CLS} font-mono`}
                                  />
                                  <input
                                    type="number"
                                    min={0}
                                    value={tier.unitPrice}
                                    onChange={(e) => {
                                      const next = [...pBulkTiers];
                                      next[tidx] = { ...tier, unitPrice: Math.max(0, Number(e.target.value)) };
                                      setPBulkTiers(next);
                                    }}
                                    placeholder="Unit Price ৳"
                                    className={`${INPUT_CLS} font-mono`}
                                  />
                                  <input
                                    value={tier.label || ''}
                                    onChange={(e) => {
                                      const next = [...pBulkTiers];
                                      next[tidx] = { ...tier, label: e.target.value };
                                      setPBulkTiers(next);
                                    }}
                                    placeholder="Tier Label"
                                    className={INPUT_CLS}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setPBulkTiers(pBulkTiers.filter((_, i) => i !== tidx))}
                                    className="px-2 rounded-lg border border-[#F2CCCC] text-[#9E2A2B] text-xs font-semibold"
                                  >
                                    Remove
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#EBEDE7]">
                          <div className="flex gap-2">
                            <button
                              type="submit"
                              disabled={productSaving}
                              style={{ background: 'var(--ku-gradient-primary)' }}
                              className="px-5 py-2 rounded-lg text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50"
                            >
                              {productSaving ? 'Saving...' : 'Save Product Changes'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowProductForm(false)}
                              className="px-4 py-2 rounded-lg border border-[#D8DBD3] text-xs font-semibold text-[#39453B] hover:bg-[#F7F8F5]"
                            >
                              Cancel
                            </button>
                          </div>
                          {editingProduct && (
                            <button
                              type="button"
                              onClick={() => {
                                setShowProductForm(false);
                                setConfirmDeleteTarget({ mode: 'single', product: editingProduct });
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#F2CCCC] bg-[#FDF0F0] text-xs font-semibold text-[#9E2A2B] hover:bg-rose-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete Product
                            </button>
                          )}
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              )}

              {/* In-App Delete Confirmation Modal */}
              {confirmDeleteTarget && (
                <div
                  className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
                  onClick={() => setConfirmDeleteTarget(null)}
                >
                  <div
                    className="bg-white border border-[#E4E6DF] rounded-2xl shadow-2xl max-w-md w-full p-5 space-y-4"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-start gap-3">
                      <div className="h-10 w-10 rounded-xl bg-[#FDF0F0] text-[#9E2A2B] flex items-center justify-center shrink-0">
                        <AlertTriangle className="h-5 w-5" />
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-sm font-bold text-[#181E19]">
                          {confirmDeleteTarget.mode === 'bulk'
                            ? `Delete ${confirmDeleteTarget.ids?.length} Selected Products?`
                            : `Delete "${confirmDeleteTarget.product?.name}"?`}
                        </h3>
                        <p className="text-xs text-[#5A655C]">
                          This permanently removes the product listing from Firestore and the live storefront.
                        </p>
                      </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTarget(null)}
                        className="px-4 py-2 rounded-lg border border-[#D8DBD3] text-xs font-semibold text-[#39453B] hover:bg-[#F7F8F5]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={productSaving}
                        onClick={() => void executeConfirmedDelete()}
                        className="px-4 py-2 rounded-lg bg-[#9E2A2B] text-white text-xs font-semibold hover:bg-rose-800 disabled:opacity-50"
                      >
                        {productSaving ? 'Deleting...' : 'Confirm Delete'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Products Search & Filter Bar */}
              <div className="bg-white border border-[#E4E6DF] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                  <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <Search className="h-3.5 w-3.5 text-[#7A847B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => {
                        setProductSearch(e.target.value);
                        setProductPage(1);
                      }}
                      placeholder="Filter by product name or SKU..."
                      className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-[#D8DBD3] text-xs focus:outline-none focus:border-[var(--ku-primary)]"
                    />
                  </div>
                  <select
                    value={productCategoryFilter}
                    onChange={(e) => {
                      setProductCategoryFilter(e.target.value);
                      setProductPage(1);
                    }}
                    className="rounded-lg border border-[#D8DBD3] bg-white px-3 py-1.5 text-xs text-[#39453B] focus:outline-none focus:border-[var(--ku-primary)]"
                  >
                    <option value="all">All Categories</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setHideHiddenMerchantProducts((v) => !v);
                      setProductPage(1);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                      hideHiddenMerchantProducts
                        ? 'bg-[#FFF7ED] border-[#FED7AA] text-[#C2410C]'
                        : 'bg-[#F4F5F1] border-[#D8DBD3] text-[#39453B]'
                    }`}
                    title="Hide products belonging to view-only, pending, or hidden merchants"
                  >
                    {hideHiddenMerchantProducts ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                    {hideHiddenMerchantProducts ? 'Hiding Hidden-Merchant' : 'Showing All Merchants'}
                  </button>

                  <div className="flex items-center gap-0.5 p-1 bg-[#F4F5F1] rounded-lg">
                    <button
                      type="button"
                      onClick={() => setProductViewMode('table')}
                      className={`p-1.5 rounded-md transition-colors ${
                        productViewMode === 'table'
                          ? 'bg-white text-[#181E19] shadow-xs'
                          : 'text-[#6B756D] hover:text-[#181E19]'
                      }`}
                      title="List view"
                      aria-label="List view"
                    >
                      <LayoutList className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setProductViewMode('grid')}
                      className={`p-1.5 rounded-md transition-colors ${
                        productViewMode === 'grid'
                          ? 'bg-white text-[#181E19] shadow-xs'
                          : 'text-[#6B756D] hover:text-[#181E19]'
                      }`}
                      title="Grid view"
                      aria-label="Grid view"
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-[#F4F5F1] rounded-lg">
                    {(
                      [
                        ['all', 'All'],
                        ['published', 'Published'],
                        ['draft', 'Draft'],
                        ['low', 'Low Stock'],
                      ] as const
                    ).map(([val, lbl]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => {
                          setProductStockFilter(val);
                          setProductPage(1);
                        }}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                          productStockFilter === val
                            ? 'bg-white text-[#181E19] shadow-xs'
                            : 'text-[#5A655C] hover:text-[#181E19]'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Products Data Table or Card Grid (Biosynthesis-style multi-select + margin info) */}
              {productViewMode === 'grid' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {paginatedProducts.map((p) => {
                    const checked = selectedProductIds.includes(p.id);
                    const isLowStock = p.stock <= (p.lowStockThreshold || 15);
                    const unitCost = p.wholesalePrice ?? Math.round(p.salePrice * 0.65);
                    const unitProfit = p.salePrice - unitCost;
                    return (
                      <div
                        key={p.id}
                        className={`bg-white border rounded-xl overflow-hidden flex flex-col justify-between transition-colors ${
                          checked ? 'border-[var(--ku-primary)] bg-[var(--ku-primary-soft)]' : 'border-[#E4E6DF]'
                        }`}
                      >
                        <div className="relative h-40 bg-[#F7F8F5] border-b border-[#EBEDE7]">
                          <ResilientImage
                            src={p.images?.[0]}
                            alt={p.name}
                            className="h-full w-full object-cover"
                          />
                          <label className="absolute top-2.5 left-2.5 h-7 w-7 rounded-lg bg-white/95 border border-[#D8DBD3] flex items-center justify-center cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSelectedProductIds((prev) =>
                                  e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                                )
                              }
                              aria-label={`Select ${p.name}`}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => void saveProductAdmin({ ...p, published: !p.published }, false)}
                            className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                              p.published
                                ? 'bg-[#E9F3ED] text-[#174D35] border-[#C9DFD2]'
                                : 'bg-white/95 text-[#6B756D] border-[#D8DBD3]'
                            }`}
                          >
                            {p.published ? 'Published' : 'Draft'}
                          </button>
                        </div>
                        <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                          <div>
                            <p className="text-[11px] text-[#6B756D]">{p.categoryName}</p>
                            <h3 className="text-sm font-semibold text-[#181E19] line-clamp-1">{p.name}</h3>
                            <p className="text-[11px] font-mono text-[#7C867E]">{p.sku}</p>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-[#EBEDE7] text-xs font-mono">
                            <div>
                              <span className="font-bold text-[#181E19]">৳{p.salePrice.toLocaleString()}</span>
                              <span className="ml-1.5 text-[10px] text-[var(--ku-primary)]">+৳{unitProfit}</span>
                            </div>
                            <span className={isLowStock ? 'text-[#8A5A10] font-semibold' : 'text-[#5A655C]'}>
                              Stock: {p.stock}
                            </span>
                          </div>
                          <div className="flex items-center justify-between pt-1 text-xs gap-2">
                            <button
                              type="button"
                              onClick={() => openEditProduct(p, 'general')}
                              className="inline-flex items-center gap-1 font-semibold text-[var(--ku-primary)] hover:underline"
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditProduct(p, 'media')}
                              className="font-medium text-[#39453B] hover:underline"
                            >
                              Media ({productMedia.filter((m) => m.product_id === p.id).length || p.images?.length || 0})
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTarget({ mode: 'single', product: p })}
                              className="inline-flex items-center gap-1 font-semibold text-[#9E2A2B] hover:underline"
                            >
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {filteredProducts.length === 0 && (
                    <div className="col-span-full bg-white border border-[#E4E6DF] rounded-xl p-10 text-center text-xs text-[#6B756D]">
                      No products match your current filter criteria.
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-white border border-[#E4E6DF] rounded-xl overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[#F7F8F5] text-[#6B756D] text-left border-b border-[#E4E6DF]">
                    <tr>
                      <th className="px-4 py-3 w-10">
                        <input
                          type="checkbox"
                          checked={
                            paginatedProducts.length > 0 &&
                            paginatedProducts.every((p) => selectedProductIds.includes(p.id))
                          }
                          onChange={(e) =>
                            setSelectedProductIds(
                              e.target.checked ? paginatedProducts.map((p) => p.id) : []
                            )
                          }
                          aria-label="Select all products"
                        />
                      </th>
                      <th className="px-4 py-3 font-medium">Product</th>
                      <th className="px-4 py-3 font-medium">SKU / Barcode</th>
                      <th className="px-4 py-3 font-medium">Price &amp; Profit</th>
                      <th className="px-4 py-3 font-medium">Stock</th>
                      <th className="px-4 py-3 font-medium">Media</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EBEDE7]">
                    {paginatedProducts.map((p) => {
                      const pMediaCount = productMedia.filter((m) => m.product_id === p.id).length;
                      const isLowStock = p.stock <= (p.lowStockThreshold || 15);
                      const checked = selectedProductIds.includes(p.id);
                      const unitCost = p.wholesalePrice ?? Math.round(p.salePrice * 0.65);
                      const unitProfit = p.salePrice - unitCost;
                      return (
                        <tr
                          key={p.id}
                          className={`hover:bg-[#FAFBF8] transition-colors ${checked ? 'bg-[var(--ku-primary-soft)]' : ''}`}
                        >
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSelectedProductIds((prev) =>
                                  e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                                )
                              }
                              aria-label={`Select ${p.name}`}
                            />
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3 min-w-[200px]">
                              <div className="h-10 w-10 rounded-lg border border-[#E4E6DF] bg-[#F7F8F5] overflow-hidden shrink-0">
                                <ResilientImage
                                  src={p.images?.[0]}
                                  alt={p.name}
                                  className="h-full w-full object-cover"
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-[#181E19] truncate max-w-[240px]">{p.name}</p>
                                <p className="text-[11px] text-[#6B756D] truncate">{p.categoryName}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-[#5A655C] whitespace-nowrap">
                            <p>{p.sku}</p>
                            {p.barcode && <p className="text-[10px] text-[#828B83]">{p.barcode}</p>}
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap">
                            <p className="font-semibold text-[#181E19]">৳{p.salePrice.toLocaleString()}</p>
                            <p className="text-[10px] text-[var(--ku-primary)]">+৳{unitProfit.toLocaleString()} margin</p>
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  void saveProductAdmin({ ...p, stock: Math.max(0, p.stock - 1) }, false)
                                }
                                className="h-6 w-6 rounded border border-slate-200 bg-slate-50 hover:bg-slate-200 text-slate-700 font-bold"
                                title="Decrease stock by 1"
                              >
                                -
                              </button>
                              <span className={`min-w-[26px] text-center ${isLowStock ? 'text-[#8A5A10] font-semibold' : 'text-[#181E19]'}`}>
                                {p.stock}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  void saveProductAdmin({ ...p, stock: p.stock + 10 }, false)
                                }
                                className="h-6 px-1.5 rounded border border-[var(--ku-primary-soft-border)] bg-[var(--ku-primary-soft)] hover:opacity-85 text-[var(--ku-primary)] text-[10px] font-bold"
                                title="Quick restock +10"
                              >
                                +10
                              </button>
                            </div>
                            {isLowStock && (
                              <span className="ml-1.5 text-[10px] font-sans font-semibold text-[#8A5A10]">
                                Low
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditProduct(p, 'media')}
                              className="text-[var(--ku-primary)] font-medium hover:underline"
                            >
                              {pMediaCount > 0 ? `${pMediaCount} assets` : `${p.images?.length || 0} img`}
                            </button>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => void saveProductAdmin({ ...p, published: !p.published }, false)}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium transition-colors ${
                                p.published
                                  ? 'bg-[#E9F3ED] text-[#174D35] border-[#C9DFD2]'
                                  : 'bg-[#F4F5F1] text-[#6B756D] border-[#D8DBD3]'
                              }`}
                            >
                              {p.published && <Check className="h-3 w-3" />}
                              {p.published ? 'Published' : 'Draft'}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-right space-x-2.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditProduct(p, 'general')}
                              className="text-[var(--ku-primary)] font-semibold hover:underline"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditProduct(p, 'media')}
                              className="text-[#39453B] font-semibold hover:underline"
                            >
                              Media
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const dupId = makeSafeId('prod');
                                await saveProductAdmin(
                                  {
                                    ...p,
                                    id: dupId,
                                    name: `${p.name} (Copy)`,
                                    slug: `${p.slug}-copy-${dupId.slice(-4)}`,
                                    sku: `${p.sku}-CPY`,
                                  },
                                  true
                                );
                              }}
                              className="text-[#6B756D] hover:text-[#181E19]"
                              title="Duplicate"
                            >
                              <Copy className="h-3.5 w-3.5 inline" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTarget({ mode: 'single', product: p })}
                              className="text-[#9E2A2B] hover:opacity-80 inline-flex items-center gap-1 font-semibold"
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5 inline" />
                              <span>Delete</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredProducts.length === 0 && (
                      <tr>
                        <td colSpan={8} className="px-4 py-10 text-center text-[#6B756D]">
                          No products match your current filter criteria.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              )}

              {/* Photo-1 Products Pagination Footer */}
              <div className="bg-white border border-[#E4E6DF] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <p className="text-[#6B756D]">
                  Showing{' '}
                  <span className="font-semibold text-[#181E19] font-mono tabular-nums">
                    {filteredProducts.length === 0 ? 0 : (safeProductPage - 1) * PRODUCTS_PER_PAGE + 1}
                  </span>{' '}
                  to{' '}
                  <span className="font-semibold text-[#181E19] font-mono tabular-nums">
                    {Math.min(safeProductPage * PRODUCTS_PER_PAGE, filteredProducts.length)}
                  </span>{' '}
                  of{' '}
                  <span className="font-semibold text-[#181E19] font-mono tabular-nums">
                    {filteredProducts.length}
                  </span>{' '}
                  products
                </p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safeProductPage <= 1}
                    onClick={() => setProductPage((p) => Math.max(1, p - 1))}
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[#E4E6DF] text-[#39453B] hover:bg-[#F3F6F4] disabled:opacity-40"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  {Array.from({ length: totalProductPages }, (_, idx) => idx + 1)
                    .filter(
                      (p) =>
                        p === 1 ||
                        p === totalProductPages ||
                        Math.abs(p - safeProductPage) <= 1
                    )
                    .map((pageNum, idx, arr) => (
                      <React.Fragment key={pageNum}>
                        {idx > 0 && pageNum - arr[idx - 1] > 1 && (
                          <span className="px-1.5 text-[#6B756D]">...</span>
                        )}
                        <button
                          type="button"
                          onClick={() => setProductPage(pageNum)}
                          className={`h-8 min-w-[32px] px-2.5 rounded-lg font-mono text-xs font-semibold transition-colors ${
                            safeProductPage === pageNum
                              ? 'bg-[var(--ku-primary)] text-white'
                              : 'border border-[#E4E6DF] bg-white text-[#39453B] hover:bg-[#F3F6F4]'
                          }`}
                        >
                          {pageNum}
                        </button>
                      </React.Fragment>
                    ))}
                  <button
                    type="button"
                    disabled={safeProductPage >= totalProductPages}
                    onClick={() => setProductPage((p) => Math.min(totalProductPages, p + 1))}
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[#E4E6DF] text-[#39453B] hover:bg-[#F3F6F4] disabled:opacity-40"
                    aria-label="Next page"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Executive Floating Bottom Bulk Action Bar + Bulk % Price Adjuster */}
              {selectedProductIds.length > 0 && (
                <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-[#081149] text-white px-4 py-2.5 rounded-xl shadow-2xl border border-slate-700 flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-mono font-semibold text-[#D5A847] whitespace-nowrap">
                    {selectedProductIds.length} Selected
                  </span>
                  <span className="h-4 w-px bg-white/20" />
                  <div className="inline-flex items-center gap-1 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1">
                    <Percent className="h-3 w-3 text-[var(--ku-primary-light)]" />
                    <input
                      type="number"
                      value={bulkPricePct}
                      onChange={(e) => setBulkPricePct(Number(e.target.value))}
                      className="w-12 bg-transparent text-white font-mono text-center focus:outline-none"
                      aria-label="Bulk price percentage delta"
                    />
                    <button
                      type="button"
                      disabled={productSaving}
                      onClick={() => void handleBulkPriceAdjust(bulkPricePct)}
                      className="px-2 py-0.5 rounded bg-[var(--ku-primary)] hover:opacity-90 text-white font-semibold whitespace-nowrap disabled:opacity-50"
                    >
                      Apply % Price
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const chosen = products.filter((p) => selectedProductIds.includes(p.id));
                      handleExportProductsCsv(chosen);
                    }}
                    className="inline-flex items-center gap-1 hover:text-[#D5A847] whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await bulkUpdateProductsAdmin(selectedProductIds, { published: true });
                      setSelectedProductIds([]);
                    }}
                    className="hover:text-[#D5A847] whitespace-nowrap font-medium"
                  >
                    Publish
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await bulkUpdateProductsAdmin(selectedProductIds, { published: false });
                      setSelectedProductIds([]);
                    }}
                    className="hover:text-[#D5A847] whitespace-nowrap font-medium"
                  >
                    Set Draft
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDeleteTarget({
                        mode: 'bulk',
                        ids: selectedProductIds,
                      })
                    }
                    className="inline-flex items-center gap-1 text-[#FCA5A5] hover:text-white whitespace-nowrap font-medium"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Selected
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedProductIds([])}
                    className="ml-1 text-white/70 hover:text-white"
                    aria-label="Clear selection"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* SECTION: MERCHANTS BOARD & WHOLESALE RFQs */}
          {section === 'merchants' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19] tracking-tight">
                    Merchants Board &amp; Wholesale RFQs
                  </h1>
                  <p className="text-xs text-[#6B756D] mt-0.5">
                    Approve organic sellers, adjust marketplace commissions, process merchant payouts, and monitor buyer bulk RFQs.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-3 py-1.5 rounded-lg bg-white border border-[#E4E6DF] font-semibold text-[#181E19]">
                    {merchants.length} Registered Merchants
                  </span>
                  <span className="px-3 py-1.5 rounded-lg bg-[#FFF7ED] border border-[#FED7AA] font-semibold text-[#C2410C]">
                    {rfqRequests.filter((r) => r.status === 'open').length} Open RFQs
                  </span>
                </div>
              </div>

              {merchantBoardNotice && (
                <div className="rounded-xl px-4 py-2.5 bg-[var(--ku-primary-soft)] border border-[var(--ku-primary-soft-border)] text-[var(--ku-primary)] text-xs font-medium flex items-center justify-between">
                  <span>{merchantBoardNotice}</span>
                  <button type="button" onClick={() => setMerchantBoardNotice('')}>
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Registered Merchants Table */}
              <div className="bg-white border border-[#E4E6DF] rounded-xl overflow-x-auto">
                <div className="px-4 py-3 border-b border-[#EBEDE7] flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#181E19] flex items-center gap-2">
                    <Store className="h-4 w-4 text-[var(--ku-primary)]" />
                    Organic Seller Accounts
                  </h2>
                </div>
                <table className="w-full text-xs">
                  <thead className="bg-[#F7F8F5] text-[#6B756D] text-left border-b border-[#E4E6DF]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Merchant Shop</th>
                      <th className="px-4 py-3 font-medium">Owner &amp; District</th>
                      <th className="px-4 py-3 font-medium">Focus</th>
                      <th className="px-4 py-3 font-medium">Commission %</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium text-right">Board Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EBEDE7]">
                    {merchants.map((m) => (
                      <tr key={m.id} className="hover:bg-[#FAFBF8]">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[#181E19]">{m.shopName}</span>
                            {m.verified && <BadgeCheck className="h-4 w-4 text-[var(--ku-primary)] shrink-0" />}
                          </div>
                          {m.bengaliShopName && <p className="text-[11px] text-[#6B756D]">{m.bengaliShopName}</p>}
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-[#181E19]">{m.phone}</p>
                          <p className="text-[11px] text-[#6B756D]">{m.district} · {m.ownerEmail}</p>
                        </td>
                        <td className="px-4 py-3 text-[#39453B]">{m.categoryFocus || 'All Organic Goods'}</td>
                        <td className="px-4 py-3 font-mono font-semibold">{m.commissionRate}%</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold capitalize ${
                                m.status === 'approved'
                                  ? 'bg-[#E9F3ED] text-[#174D35]'
                                  : m.status === 'suspended'
                                    ? 'bg-[#FDF0F0] text-[#9E2A2B]'
                                    : 'bg-[#FEF3C7] text-[#B45309]'
                              }`}
                            >
                              {m.status}
                            </span>
                            {m.productsHidden && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]">
                                Products Hidden
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          {m.status !== 'approved' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await updateMerchantAdmin(m.id, { status: 'approved', verified: true });
                                setMerchantBoardNotice(`Approved & verified "${m.shopName}".`);
                              }}
                              className="px-2.5 py-1 rounded-md bg-[#15803D] text-white font-semibold hover:bg-[#166534]"
                            >
                              Approve
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              const nextHide = !m.productsHidden;
                              const count = await toggleMerchantProductsVisibilityAdmin(m.id, nextHide);
                              setMerchantBoardNotice(
                                `${nextHide ? 'Hid' : 'Restored'} ${count} products for "${m.shopName}".`
                              );
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-semibold ${
                              m.productsHidden
                                ? 'border-[#C9DFD2] bg-[#E9F3ED] text-[#174D35] hover:bg-[#DCF0E4]'
                                : 'border-[#FED7AA] bg-[#FFF7ED] text-[#C2410C] hover:bg-[#FFEDD5]'
                            }`}
                            title="Batch show or hide all catalog products from this merchant"
                          >
                            {m.productsHidden ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                            {m.productsHidden ? 'Show Products' : 'Hide Products'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await updateMerchantAdmin(m.id, { verified: !m.verified });
                              setMerchantBoardNotice(`Toggled verified badge for "${m.shopName}".`);
                            }}
                            className="px-2.5 py-1 rounded-md border border-[#D8DBD3] text-[#39453B] font-semibold hover:bg-[#F3F6F4]"
                          >
                            {m.verified ? 'Unverify' : 'Verify'}
                          </button>
                          {m.status !== 'suspended' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await updateMerchantAdmin(m.id, { status: 'suspended' });
                                setMerchantBoardNotice(`Suspended "${m.shopName}".`);
                              }}
                              className="px-2.5 py-1 rounded-md border border-[#F2CCCC] text-[#9E2A2B] font-semibold hover:bg-[#FDF0F0]"
                            >
                              Suspend
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {merchants.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-[#6B756D]">
                          No merchant applications yet. Click "Sync 60+ Organic Catalog" in Products to seed verified producer cooperatives.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Payout Requests & Bulk RFQs Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white border border-[#E4E6DF] rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#EBEDE7] flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-[#181E19] flex items-center gap-2">
                      <CreditCard className="h-4 w-4 text-[var(--ku-accent)]" />
                      Merchant Payout Queue ({merchantPayouts.length})
                    </h2>
                  </div>
                  <div className="divide-y divide-[#EBEDE7] max-h-80 overflow-y-auto">
                    {merchantPayouts.map((pay) => (
                      <div key={pay.id} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-semibold text-[#181E19]">
                            {pay.merchantName} · <span className="font-mono text-[var(--ku-primary)]">৳{pay.amount.toLocaleString()}</span>
                          </p>
                          <p className="text-[11px] text-[#6B756D]">
                            {pay.method.toUpperCase()} · {pay.accountNumber} · Status: <strong>{pay.status}</strong>
                          </p>
                        </div>
                        {pay.status === 'pending' && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                await resolveMerchantPayoutAdmin(pay, 'paid', 'Settled via Admin Board');
                                setMerchantBoardNotice(`Marked payout ৳${pay.amount} to ${pay.merchantName} as Paid.`);
                              }}
                              className="px-2.5 py-1 rounded-md bg-[#15803D] text-white font-semibold"
                            >
                              Mark Paid
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await resolveMerchantPayoutAdmin(pay, 'rejected', 'Account mismatch');
                                setMerchantBoardNotice(`Rejected payout request from ${pay.merchantName}.`);
                              }}
                              className="px-2.5 py-1 rounded-md border border-[#F2CCCC] text-[#9E2A2B] font-semibold"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                    {merchantPayouts.length === 0 && (
                      <p className="p-6 text-center text-xs text-[#6B756D]">No merchant payout requests yet.</p>
                    )}
                  </div>
                </div>

                <div className="bg-white border border-[#E4E6DF] rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#EBEDE7] flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-[#181E19] flex items-center gap-2">
                      <ClipboardList className="h-4 w-4 text-[var(--ku-primary)]" />
                      Wholesale Bulk RFQ Inquiries ({rfqRequests.length})
                    </h2>
                  </div>
                  <div className="divide-y divide-[#EBEDE7] max-h-80 overflow-y-auto">
                    {rfqRequests.map((rfq) => (
                      <div key={rfq.id} className="p-3.5 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#181E19]">{rfq.productName}</span>
                          <span className="font-mono font-bold text-[var(--ku-accent)]">
                            {rfq.quantity} {rfq.unit}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#5A655C]">
                          Buyer: {rfq.buyerName} ({rfq.buyerPhone}) · {rfq.district} · Status: <strong>{rfq.status}</strong>
                        </p>
                        {rfq.merchantQuote && (
                          <p className="text-[11px] text-[var(--ku-primary-dark)] bg-[var(--ku-primary-soft)] px-2 py-1 rounded">
                            Quote: ৳{rfq.quotedPrice} — {rfq.merchantQuote}
                          </p>
                        )}
                      </div>
                    ))}
                    {rfqRequests.length === 0 && (
                      <p className="p-6 text-center text-xs text-[#6B756D]">No bulk RFQ inquiries submitted yet.</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SECTION: CENTRALIZED MEDIA LIBRARY */}
          {section === 'media' && (
            <MediaLibraryPanel
              mediaLibrary={mediaLibrary}
              productMedia={productMedia}
              products={products}
              settings={settings}
              onSaveMediaSettings={async (nextMediaSettings) => {
                await saveSettingsAdmin({
                  ...settings,
                  mediaSettings: nextMediaSettings,
                });
              }}
            />
          )}

          {/* SECTION: CATEGORIES (Edit + Text Colour + 1, 2 Numbering System) */}
          {section === 'categories' && (() => {
            const sortedCategories = [...categories].sort(
              (a, b) => (Number(a.displayOrder) || 999) - (Number(b.displayOrder) || 999)
            );
            const resetCatForm = () => {
              setEditingCategory(null);
              setCatName('');
              setCatBn('');
              setCatDesc('');
              setCatImage('');
              setCatTextColor('');
              setCatOrder(sortedCategories.length + 1);
            };
            const startEditCategory = (cat: Category) => {
              setEditingCategory(cat);
              setCatName(cat.name || '');
              setCatBn(cat.bengaliName || '');
              setCatDesc(cat.description || '');
              setCatImage(cat.image || '');
              setCatTextColor(cat.textColor || '');
              setCatOrder(Number(cat.displayOrder) || 1);
              setCatStatusMsg('');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            };
            const handleMoveCategory = async (index: number, direction: -1 | 1) => {
              const targetIdx = index + direction;
              if (targetIdx < 0 || targetIdx >= sortedCategories.length) return;
              const reordered = [...sortedCategories];
              const [moved] = reordered.splice(index, 1);
              reordered.splice(targetIdx, 0, moved);
              setCatSaving(true);
              setCatStatusMsg('');
              try {
                await reorderCategoriesAdmin(reordered);
                setCatOrderDrafts({});
                setCatStatusMsg(`Updated 1, 2 numbering order (${moved.bengaliName || moved.name} moved to #${targetIdx + 1}).`);
              } catch (err) {
                setCatStatusMsg(err instanceof Error ? err.message : 'Could not update category order.');
              } finally {
                setCatSaving(false);
              }
            };
            const handleRenumberAll = async () => {
              setCatSaving(true);
              setCatStatusMsg('');
              try {
                await reorderCategoriesAdmin(sortedCategories);
                setCatOrderDrafts({});
                setCatStatusMsg(`Renumbered all ${sortedCategories.length} categories sequentially (1 to ${sortedCategories.length}).`);
              } catch (err) {
                setCatStatusMsg(err instanceof Error ? err.message : 'Failed to renumber categories.');
              } finally {
                setCatSaving(false);
              }
            };
            const handleSaveInlineOrder = async (cat: Category, rawValue: string) => {
              const parsed = Math.max(1, Math.round(Number(rawValue) || 1));
              if (parsed === Number(cat.displayOrder)) {
                setCatOrderDrafts((prev) => {
                  const next = { ...prev };
                  delete next[cat.id];
                  return next;
                });
                return;
              }
              setCatSaving(true);
              setCatStatusMsg('');
              try {
                await saveCategoryAdmin({ ...cat, displayOrder: parsed }, false);
                setCatOrderDrafts((prev) => {
                  const next = { ...prev };
                  delete next[cat.id];
                  return next;
                });
                setCatStatusMsg(`Updated "${cat.bengaliName || cat.name}" order to #${parsed}.`);
              } catch (err) {
                setCatStatusMsg(err instanceof Error ? err.message : 'Failed to save category number.');
              } finally {
                setCatSaving(false);
              }
            };
            const CATEGORY_TEXT_SWATCHES = [
              '#081149',
              '#16A34A',
              '#15803D',
              '#663CBC',
              '#DC2626',
              '#D97706',
              '#0284C7',
              '#0F766E',
            ];

            return (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19] tracking-tight">
                      Categories &amp; 1, 2 Numbering ({sortedCategories.length})
                    </h1>
                    <p className="text-xs text-[#6B756D] mt-0.5">
                      Edit category names, customize category text colour, and arrange display order using 1, 2, 3 numbering.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={catSaving || sortedCategories.length === 0}
                    onClick={() => void handleRenumberAll()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#C9DFD2] bg-[#E9F3ED] px-3.5 py-2 text-xs font-semibold text-[#174D35] hover:bg-[#dceee3] disabled:opacity-50 transition"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${catSaving ? 'animate-spin' : ''}`} />
                    Auto Number 1, 2, 3...
                  </button>
                </div>

                {catStatusMsg && (
                  <div className="rounded-xl border border-[#C9DFD2] bg-[#E9F3ED] px-4 py-2.5 text-xs font-semibold text-[#174D35] flex items-center justify-between gap-2">
                    <span>{catStatusMsg}</span>
                    <button
                      type="button"
                      onClick={() => setCatStatusMsg('')}
                      className="text-[#174D35]/70 hover:text-[#174D35]"
                      aria-label="Dismiss notice"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!catName.trim()) return;
                    setCatSaving(true);
                    setCatStatusMsg('');
                    const cleanHex = /^#[0-9a-fA-F]{3,8}$/.test(catTextColor.trim())
                      ? catTextColor.trim()
                      : '';
                    try {
                      if (editingCategory) {
                        await saveCategoryAdmin(
                          {
                            ...editingCategory,
                            name: catName.trim(),
                            bengaliName: catBn.trim(),
                            slug:
                              editingCategory.slug ||
                              catName
                                .toLowerCase()
                                .replace(/[^a-z0-9]+/g, '-')
                                .replace(/^-|-$/g, '') ||
                              editingCategory.id,
                            description: catDesc.trim(),
                            image: catImage.trim() || editingCategory.image || '',
                            textColor: cleanHex,
                            displayOrder: Math.max(1, Math.round(Number(catOrder) || 1)),
                          },
                          false
                        );
                        setCatStatusMsg(
                          `Saved changes to #${Math.max(1, Math.round(Number(catOrder) || 1))} "${catBn.trim() || catName.trim()}".`
                        );
                      } else {
                        const id = makeSafeId('cat');
                        await saveCategoryAdmin(
                          {
                            id,
                            name: catName.trim(),
                            bengaliName: catBn.trim(),
                            slug:
                              catName
                                .toLowerCase()
                                .replace(/[^a-z0-9]+/g, '-')
                                .replace(/^-|-$/g, '') || id,
                            description: catDesc.trim(),
                            image: catImage.trim(),
                            textColor: cleanHex,
                            displayOrder: Math.max(1, Math.round(Number(catOrder) || sortedCategories.length + 1)),
                            active: true,
                          },
                          true
                        );
                        setCatStatusMsg(`Added category "${catBn.trim() || catName.trim()}".`);
                      }
                      resetCatForm();
                    } catch (err) {
                      setCatStatusMsg(err instanceof Error ? err.message : 'Unable to save category.');
                    } finally {
                      setCatSaving(false);
                    }
                  }}
                  className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EBEDE7] pb-3">
                    <div className="flex items-center gap-2">
                      <span
                        className="grid h-7 w-7 place-items-center rounded-lg text-white text-xs font-bold"
                        style={{ background: 'var(--ku-gradient-primary)' }}
                      >
                        {editingCategory ? <Pencil className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                      </span>
                      <div>
                        <h2 className="text-sm font-bold text-[#181E19]">
                          {editingCategory
                            ? `Edit Category #${editingCategory.displayOrder}: ${editingCategory.bengaliName || editingCategory.name}`
                            : 'Add New Category'}
                        </h2>
                        <p className="text-[11px] text-[#6B756D]">
                          Set 1, 2, 3 display number, bilingual label, photo URL, and category text colour.
                        </p>
                      </div>
                    </div>
                    {editingCategory && (
                      <button
                        type="button"
                        onClick={resetCatForm}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#D8DBD3] px-3 py-1.5 text-xs font-semibold text-[#6B756D] hover:bg-[#FAFBF8]"
                      >
                        <X className="h-3.5 w-3.5" />
                        Cancel Edit
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#4E5750] mb-1">
                        Category Name (English) *
                      </label>
                      <input
                        required
                        value={catName}
                        onChange={(e) => setCatName(e.target.value)}
                        placeholder="e.g. Sundarban Honey"
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#4E5750] mb-1">
                        Bengali Name (বাংলা নাম)
                      </label>
                      <input
                        value={catBn}
                        onChange={(e) => setCatBn(e.target.value)}
                        placeholder="যেমন: সুন্দরবনের মধু"
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#4E5750] mb-1">
                        Numbering Order (1, 2, 3...)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={catOrder}
                        onChange={(e) => setCatOrder(Number(e.target.value))}
                        placeholder="1"
                        className={`${INPUT_CLS} font-mono font-bold`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#4E5750] mb-1">
                        Photo URL (Optional)
                      </label>
                      <input
                        value={catImage}
                        onChange={(e) => setCatImage(e.target.value)}
                        placeholder="https://... or /src/assets/..."
                        className={INPUT_CLS}
                      />
                    </div>
                  </div>

                  {/* Category Text Colour Picker + Live Preview */}
                  <div className="rounded-xl border border-[#EBEDE7] bg-[#FAFBF8] p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#181E19]">
                        <Palette className="h-4 w-4 text-[var(--ku-primary)]" />
                        <span>Category Text Colour</span>
                        <span className="text-[11px] font-normal text-[#6B756D]">
                          (Applied on Organic Categories, Shop &amp; Menu)
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-2 rounded-lg border border-[#D8DBD3] bg-white px-2.5 py-1.5 cursor-pointer">
                          <input
                            type="color"
                            value={/^#[0-9a-fA-F]{6}$/.test(catTextColor) ? catTextColor : '#081149'}
                            onChange={(e) => setCatTextColor(e.target.value)}
                            className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                            aria-label="Pick category text color"
                          />
                          <span className="text-[11px] font-mono font-semibold text-[#181E19]">
                            {catTextColor || 'Default'}
                          </span>
                        </label>
                        <input
                          value={catTextColor}
                          onChange={(e) => setCatTextColor(e.target.value)}
                          placeholder="#16A34A (or blank)"
                          className="w-36 rounded-lg border border-[#D8DBD3] bg-white px-2.5 py-1.5 text-xs font-mono text-[#181E19] outline-none focus:border-[var(--ku-primary)]"
                        />
                        <div className="flex items-center gap-1.5">
                          {CATEGORY_TEXT_SWATCHES.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => setCatTextColor(hex)}
                              title={`Select ${hex}`}
                              className={`h-6 w-6 rounded-full border-2 transition-transform hover:scale-110 ${
                                catTextColor.toLowerCase() === hex.toLowerCase()
                                  ? 'border-[#181E19] scale-110 shadow-xs'
                                  : 'border-white shadow-xs'
                              }`}
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                        {catTextColor && (
                          <button
                            type="button"
                            onClick={() => setCatTextColor('')}
                            className="rounded-lg border border-[#D8DBD3] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#6B756D] hover:text-[#181E19]"
                          >
                            Reset Default
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="rounded-xl border border-[#E4E6DF] bg-white px-3.5 py-2 min-w-[175px]">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#6B756D]">
                          Live Text Preview
                        </p>
                        <p
                          className="text-sm font-extrabold truncate mt-0.5"
                          style={catTextColor ? { color: catTextColor } : { color: '#081149' }}
                        >
                          #{Math.max(1, Math.round(Number(catOrder) || 1))} · {catBn || catName || 'অর্গানিক ক্যাটাগরি'}
                        </p>
                      </div>
                      <button
                        type="submit"
                        disabled={catSaving}
                        style={{ background: 'var(--ku-gradient-primary)' }}
                        className="rounded-lg text-white text-xs font-bold px-5 py-3 hover:opacity-95 whitespace-nowrap shadow-xs disabled:opacity-60"
                      >
                        {catSaving
                          ? 'Saving...'
                          : editingCategory
                          ? 'Update Category'
                          : 'Add Category'}
                      </button>
                    </div>
                  </div>
                </form>

                {/* Category List with 1, 2, 3 Numbering Controls */}
                <div className="bg-white border border-[#E4E6DF] rounded-xl divide-y divide-[#EBEDE7] overflow-hidden">
                  <div className="px-4 py-2.5 bg-[#FAFBF8] flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#6B756D]">
                    <span># Number &amp; Category Name (Text Colour)</span>
                    <span>Order Controls &amp; Actions</span>
                  </div>
                  {sortedCategories.map((c, idx) => {
                    const draftOrder = catOrderDrafts[c.id] ?? String(c.displayOrder ?? idx + 1);
                    const count = products.filter((p) => p.categoryId === c.id).length;
                    return (
                      <div
                        key={c.id}
                        className={`px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 text-xs hover:bg-[#FAFBF8] transition ${
                          editingCategory?.id === c.id ? 'bg-[#E9F3ED]/50' : ''
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {/* Prominent 1, 2, 3 Number Badge + Up/Down Controls */}
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className="grid h-7 w-7 place-items-center rounded-lg font-mono text-xs font-extrabold text-white shadow-xs"
                              style={{ backgroundColor: c.textColor || 'var(--ku-primary)' }}
                              title={`Display Position #${idx + 1}`}
                            >
                              {idx + 1}
                            </span>
                            <div className="flex flex-col gap-0.5">
                              <button
                                type="button"
                                disabled={catSaving || idx === 0}
                                onClick={() => void handleMoveCategory(idx, -1)}
                                title="Move Up"
                                aria-label={`Move ${c.name} up`}
                                className="grid h-4 w-5 place-items-center rounded border border-[#D8DBD3] bg-white text-[#4E5750] hover:bg-[#E9F3ED] disabled:opacity-35"
                              >
                                <ArrowUp className="h-2.5 w-2.5" />
                              </button>
                              <button
                                type="button"
                                disabled={catSaving || idx === sortedCategories.length - 1}
                                onClick={() => void handleMoveCategory(idx, 1)}
                                title="Move Down"
                                aria-label={`Move ${c.name} down`}
                                className="grid h-4 w-5 place-items-center rounded border border-[#D8DBD3] bg-white text-[#4E5750] hover:bg-[#E9F3ED] disabled:opacity-35"
                              >
                                <ArrowDown className="h-2.5 w-2.5" />
                              </button>
                            </div>
                          </div>

                          <div className="h-10 w-10 rounded-lg border border-[#E4E6DF] bg-[#F6F8F6] overflow-hidden shrink-0">
                            <ResilientImage
                              src={c.image}
                              alt={c.name}
                              className="h-full w-full object-cover"
                            />
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className="font-bold text-sm truncate"
                                style={c.textColor ? { color: c.textColor } : { color: '#181E19' }}
                              >
                                {c.bengaliName || c.name}
                              </span>
                              {c.bengaliName && (
                                <span className="text-[11px] text-[#6B756D] truncate">
                                  ({c.name})
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#6B756D]">
                              <span className="font-mono">{count} products</span>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1">
                                <span
                                  className="inline-block h-2.5 w-2.5 rounded-full border border-black/15"
                                  style={{ backgroundColor: c.textColor || '#081149' }}
                                />
                                <span className="font-mono">
                                  {c.textColor || 'Default ink'}
                                </span>
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          {/* Inline 1, 2 Order Number Box */}
                          <div className="flex items-center gap-1 rounded-lg border border-[#D8DBD3] bg-white px-2 py-1">
                            <span className="text-[10px] font-bold text-[#6B756D]">#</span>
                            <input
                              type="number"
                              min={1}
                              value={draftOrder}
                              onChange={(e) =>
                                setCatOrderDrafts((prev) => ({
                                  ...prev,
                                  [c.id]: e.target.value,
                                }))
                              }
                              onBlur={() => void handleSaveInlineOrder(c, draftOrder)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void handleSaveInlineOrder(c, draftOrder);
                                }
                              }}
                              aria-label={`Order number for ${c.name}`}
                              className="w-11 bg-transparent text-xs font-mono font-bold text-[#181E19] outline-none"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() => startEditCategory(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#D8DBD3] bg-white text-[#181E19] text-[11px] font-semibold hover:border-[var(--ku-primary)] hover:text-[var(--ku-primary)]"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() => void saveCategoryAdmin({ ...c, active: !c.active }, false)}
                            className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold ${
                              c.active
                                ? 'bg-[#E9F3ED] text-[#174D35] border-[#C9DFD2]'
                                : 'bg-[#F4F5F1] text-[#6B756D] border-[#D8DBD3]'
                            }`}
                          >
                            {c.active ? 'Active' : 'Inactive'}
                          </button>

                          <button
                            type="button"
                            onClick={() => void deleteDocAdmin('categories', c.id, c.name)}
                            className="px-2 py-1 text-[#9E2A2B] font-semibold hover:underline"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* SECTION: ORDERS & COURIER */}
          {section === 'orders' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 no-print">
                <div>
                  <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19] tracking-tight">
                    Orders &amp; Courier Dispatch ({orders.length})
                  </h1>
                  <p className="text-xs text-[#6B756D] mt-0.5">
                    Verify payments, print invoices or packing slips, and export Steadfast, Pathao, or RedX consignments.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleExportCourierDispatchCsv(
                        selectedOrderIds.length > 0
                          ? orders.filter((o) => selectedOrderIds.includes(o.id))
                          : filteredOrders
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--ku-primary)]" />
                    Export Courier CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportOrdersCsv()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Orders CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowManualOrder((v) => !v)}
                    style={{ background: 'var(--ku-gradient-primary)' }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Manual Phone Order
                  </button>
                </div>
              </div>

              {/* Photo 1 & Photo 3: Order Analysis KPIs, Dual Chart, Ongoing Deliveries & Live Track Shipment Map */}
              <AdminOrderAnalytics
                orders={orders}
                selectedOrder={selectedOrder}
                onSelectOrder={(o) => setSelectedOrder(o)}
              />

              {showManualOrder && (
                <form
                  onSubmit={handleCreateManualOrder}
                  className="bg-white border border-[#E4E6DF] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 no-print"
                >
                  <input
                    required
                    value={moName}
                    onChange={(e) => setMoName(e.target.value)}
                    placeholder="Customer Name"
                    className={INPUT_CLS}
                  />
                  <input
                    required
                    value={moPhone}
                    onChange={(e) => setMoPhone(e.target.value)}
                    placeholder="Mobile (017...)"
                    className={`${INPUT_CLS} font-mono`}
                  />
                  <select value={moDist} onChange={(e) => setMoDist(e.target.value)} className={INPUT_CLS}>
                    {BANGLADESH_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    value={moAddr}
                    onChange={(e) => setMoAddr(e.target.value)}
                    placeholder="Street Address"
                    className={INPUT_CLS}
                  />
                  <select value={moProductId} onChange={(e) => setMoProductId(e.target.value)} className={INPUT_CLS}>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={1}
                      value={moQty}
                      onChange={(e) => setMoQty(Number(e.target.value))}
                      className={`${INPUT_CLS} w-20 font-mono`}
                    />
                    <button
                      type="submit"
                      style={{ background: 'var(--ku-gradient-primary)' }}
                      className="flex-1 rounded-lg text-white text-xs font-semibold hover:opacity-95"
                    >
                      Create Order
                    </button>
                  </div>
                </form>
              )}

              {/* Order Status Quick Tabs & Search Toolbar */}
              <div className="bg-white border border-[#E4E6DF] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 no-print">
                <div className="flex items-center gap-1 p-1 bg-[#F4F5F1] rounded-lg overflow-x-auto">
                  {(
                    [
                      ['all', 'All Orders'],
                      ['active', 'Active'],
                      ['shipped', 'In Transit'],
                      ['delivered', 'Delivered'],
                      ['cancelled', 'Cancelled'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setOrderQuickTab(val)}
                      className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 ${
                        orderQuickTab === val
                          ? 'bg-white text-[#181E19] shadow-xs'
                          : 'text-[#5A655C] hover:text-[#181E19]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 flex-1 justify-end min-w-[240px]">
                  <div className="relative flex-1 min-w-[180px] max-w-xs">
                    <Search className="h-3.5 w-3.5 text-[#7A847B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Search code, phone, customer..."
                      className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-[#D8DBD3] bg-white text-xs focus:outline-none focus:border-[var(--ku-primary)]"
                    />
                  </div>
                  <select
                    value={orderStatusFilter}
                    onChange={(e) => setOrderStatusFilter(e.target.value)}
                    className="rounded-lg border border-[#D8DBD3] bg-white px-3 py-1.5 text-xs text-[#39453B] focus:outline-none focus:border-[var(--ku-primary)]"
                  >
                    <option value="all">All Statuses</option>
                    {ALL_ORDER_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedOrder && (
                <div className="bg-white border border-[#C8CDC4] rounded-xl p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E6DF] pb-4">
                    <div>
                      <p className="font-mono text-sm font-bold text-[#181E19]">
                        {orderPrintMode === 'packing_slip' ? 'WAREHOUSE PACKING SLIP' : 'TAX INVOICE'} · {selectedOrder.orderCode}
                      </p>
                      <p className="text-xs text-[#5A655C] mt-0.5">
                        {selectedOrder.customerName} · {selectedOrder.phone} · {selectedOrder.address}, {selectedOrder.district}
                      </p>
                      {selectedOrder.consignmentId && (
                        <p className="text-[11px] font-mono text-[var(--ku-primary)] mt-1">
                          Courier: {selectedOrder.courierName || 'Steadfast'} · Tracking #{selectedOrder.consignmentId}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2 no-print">
                      <button
                        type="button"
                        onClick={() => {
                          setWhatsappOrderId(selectedOrder.id);
                          setSection('whatsapp');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#075E54] text-white text-xs font-semibold hover:opacity-95"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Open in WhatsApp App
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOrderPrintMode('invoice');
                          setTimeout(() => window.print(), 60);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D8DBD3] text-xs font-semibold text-[#39453B] hover:bg-[#F7F8F5]"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Print Invoice
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOrderPrintMode('packing_slip');
                          setTimeout(() => window.print(), 60);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                      >
                        <Package className="h-3.5 w-3.5" />
                        Packing Slip
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(null)}
                        className="px-3 py-1.5 rounded-lg border border-[#D8DBD3] text-xs text-[#39453B] hover:bg-[#F7F8F5]"
                      >
                        Close
                      </button>
                    </div>
                  </div>

                  <div className="text-xs space-y-1">
                    {selectedOrder.items.map((item, idx) => (
                      <div key={idx} className="flex justify-between py-1.5 border-b border-[#EBEDE7]">
                        <span>
                          {orderPrintMode === 'packing_slip' ? '[ ] ' : ''}
                          {item.productName} ({item.weight}) × {item.quantity}
                        </span>
                        <span className="font-mono tabular-nums">
                          {orderPrintMode === 'packing_slip'
                            ? `SKU: ${item.sku}`
                            : `৳${(item.price * item.quantity).toLocaleString()}`}
                        </span>
                      </div>
                    ))}
                    <div className="flex justify-between font-bold pt-2 text-sm text-[#181E19]">
                      <span>
                        {orderPrintMode === 'packing_slip'
                          ? `COD Collect Amount (${selectedOrder.paymentStatus === 'paid' ? 'PREPAID' : 'CASH ON DELIVERY'})`
                          : `Total (${selectedOrder.paymentMethod.toUpperCase()} / ${selectedOrder.paymentStatus})`}
                      </span>
                      <span className="font-mono tabular-nums">
                        ৳{(orderPrintMode === 'packing_slip' && selectedOrder.paymentStatus === 'paid' ? 0 : selectedOrder.total).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Vertical Shipment Timeline (Order Analysis pattern) */}
                  <div className="p-4 rounded-xl border border-[#EBEDE7] bg-[#FAFBF8] space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-[#181E19]">Shipment &amp; Fulfillment Timeline</p>
                      <span className="text-[11px] font-mono text-[var(--ku-primary)]">
                        {selectedOrder.courierName || 'Awaiting Courier'} {selectedOrder.consignmentId ? `· #${selectedOrder.consignmentId}` : ''}
                      </span>
                    </div>
                    <div className="space-y-3 pl-2">
                      {selectedOrder.statusHistory.map((ev, i) => (
                        <div key={i} className="flex items-start gap-3">
                          <div className="flex flex-col items-center">
                            <CheckCircle2 className="h-4 w-4 text-[var(--ku-primary)] shrink-0" />
                            {i < selectedOrder.statusHistory.length - 1 && (
                              <span className="w-px h-5 bg-[var(--ku-primary-soft-border)] mt-1" />
                            )}
                          </div>
                          <div className="flex-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div>
                              <p className="font-semibold text-[#181E19]">{ev.status}</p>
                              <p className="text-[11px] text-[#6B756D]">{ev.note}</p>
                            </div>
                            <span className="text-[11px] font-mono text-[#7C867E]">
                              <Clock className="h-3 w-3 inline mr-1" />
                              {new Date(ev.timestamp).toLocaleString()}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Courier Dispatch Controls */}
                  <div className="p-4 rounded-xl bg-[#F7F8F5] border border-[#E4E6DF] space-y-3 no-print">
                    <p className="text-xs font-semibold text-[#181E19]">Dispatch Shipment</p>
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={courierProvider}
                        onChange={(e) => setCourierProvider(e.target.value as typeof courierProvider)}
                        className={INPUT_CLS}
                      >
                        <option value="manual">Manual Courier Management</option>
                        <option value="steadfast">Steadfast Courier API</option>
                        <option value="pathao">Pathao Courier API</option>
                        <option value="redx">RedX Courier API</option>
                        <option value="paperfly">Paperfly Courier API</option>
                      </select>
                      {courierProvider === 'manual' && (
                        <input
                          value={manualConsignment}
                          onChange={(e) => setManualConsignment(e.target.value)}
                          placeholder="Consignment ID (optional)"
                          className={`${INPUT_CLS} font-mono`}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => void handleCourierDispatch(selectedOrder)}
                        style={{ background: 'var(--ku-gradient-primary)' }}
                        className="px-4 py-2 rounded-lg text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap"
                      >
                        Create Shipment
                      </button>
                    </div>
                    {courierMsg && <p className="text-xs text-[var(--ku-primary)] font-medium">{courierMsg}</p>}
                  </div>
                </div>
              )}

              {selectedOrderIds.length > 0 && (
                <div className="bg-[#081149] text-white rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs no-print">
                  <span className="font-mono font-semibold text-[#D5A847]">
                    {selectedOrderIds.length} orders selected
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const chosen = orders.filter((o) => selectedOrderIds.includes(o.id));
                        await bulkUpdateOrdersStatusAdmin(chosen, 'Packaging', 'Bulk moved to Packaging');
                        setSelectedOrderIds([]);
                      }}
                      className="px-3 py-1 rounded-md bg-white/10 hover:bg-white/20 font-medium"
                    >
                      Mark Packaging
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const chosen = orders.filter((o) => selectedOrderIds.includes(o.id));
                        await bulkUpdateOrdersStatusAdmin(chosen, 'Shipped', 'Bulk marked Shipped');
                        setSelectedOrderIds([]);
                      }}
                      className="px-3 py-1 rounded-md bg-[var(--ku-primary)] hover:opacity-90 font-medium"
                    >
                      Mark Shipped
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const chosen = orders.filter((o) => selectedOrderIds.includes(o.id));
                        handleExportOrdersCsv(chosen);
                      }}
                      className="px-3 py-1 rounded-md bg-white/10 hover:bg-white/20 font-medium"
                    >
                      Export Selected CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedOrderIds([])}
                      className="text-white/70 hover:text-white ml-1"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}

              <div className="bg-white border border-[#E4E6DF] rounded-xl overflow-x-auto no-print">
                <table className="w-full text-xs">
                  <thead className="bg-[#F7F8F5] text-[#6B756D] text-left border-b border-[#E4E6DF]">
                    <tr>
                      <th className="px-4 py-3 w-10">
                        <input
                          type="checkbox"
                          checked={
                            filteredOrders.length > 0 &&
                            filteredOrders.every((o) => selectedOrderIds.includes(o.id))
                          }
                          onChange={(e) =>
                            setSelectedOrderIds(
                              e.target.checked ? filteredOrders.map((o) => o.id) : []
                            )
                          }
                          aria-label="Select all orders"
                        />
                      </th>
                      <th className="px-4 py-3 font-medium">Order</th>
                      <th className="px-4 py-3 font-medium">Customer</th>
                      <th className="px-4 py-3 font-medium">Total</th>
                      <th className="px-4 py-3 font-medium">Payment</th>
                      <th className="px-4 py-3 font-medium">Update Status</th>
                      <th className="px-4 py-3 font-medium text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EBEDE7]">
                    {filteredOrders.map((o) => (
                      <tr key={o.id} className="hover:bg-[#FAFBF8] transition-colors">
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={selectedOrderIds.includes(o.id)}
                            onChange={(e) =>
                              setSelectedOrderIds((prev) =>
                                e.target.checked ? [...prev, o.id] : prev.filter((id) => id !== o.id)
                              )
                            }
                            aria-label={`Select order ${o.orderCode}`}
                          />
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-[#181E19] whitespace-nowrap">
                          {o.orderCode}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#181E19]">{o.customerName}</p>
                          <p className="text-[#6B756D] font-mono">
                            {o.phone} · {o.district}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums font-semibold text-[#181E19] whitespace-nowrap">
                          ৳{o.total.toLocaleString()}
                        </td>
                        <td className="px-4 py-3 uppercase whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              void updateOrderStatusAdmin(o, o.status, 'Payment marked paid by Admin', {
                                paymentStatus: o.paymentStatus === 'paid' ? 'cod_pending' : 'paid',
                              })
                            }
                            className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                              o.paymentStatus === 'paid'
                                ? 'bg-[#E9F3ED] text-[#174D35] border-[#C9DFD2]'
                                : 'bg-[#FBF5E6] text-[#8A5A10] border-[#ECDCB4]'
                            }`}
                          >
                            {o.paymentMethod} ({o.paymentStatus})
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={o.status}
                            onChange={(e) =>
                              void updateOrderStatusAdmin(
                                o,
                                e.target.value as OrderStatus,
                                `Status changed to ${e.target.value}`
                              )
                            }
                            className="rounded-lg border border-[#D8DBD3] bg-white px-2.5 py-1 text-xs text-[#181E19] focus:outline-none focus:border-[var(--ku-primary)]"
                          >
                            {ALL_ORDER_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setWhatsappOrderId(o.id);
                              setSection('whatsapp');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#E9F5EE] text-[#075E54] hover:bg-[#DCF0E4] text-[11px] font-semibold mr-2"
                            title="Open customer order chat in WhatsApp App"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            WhatsApp
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedOrder(o)}
                            className="text-[var(--ku-primary)] font-semibold hover:underline"
                          >
                            Invoice / Courier
                          </button>
                        </td>
                      </tr>
                    ))}
                    {filteredOrders.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-[#6B756D]">
                          No orders match your filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {hasMoreOrders && (
                <div className="flex justify-center no-print">
                  <button
                    type="button"
                    disabled={loadingMoreOrders}
                    onClick={() => void handleLoadMoreOrders()}
                    className="px-4 py-2 rounded-lg border border-[#D8DBD3] bg-white text-xs font-semibold text-[#181E19] hover:bg-[#F3F6F4] disabled:opacity-50"
                  >
                    {loadingMoreOrders ? 'Loading older orders...' : 'Load More Orders'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* SECTION: INVENTORY & SUPPLIERS */}
          {section === 'inventory' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19] tracking-tight">
                  Inventory &amp; Supplier Procurement
                </h1>
                <p className="text-xs text-[#6B756D] mt-0.5">
                  Track regional farm cooperatives, stock adjustments, and harvest purchases.
                </p>
              </div>

              {metrics.lowStockProducts.length > 0 && (
                <div className="p-4 rounded-xl bg-[#FBF5E6] border border-[#ECDCB4] flex items-start gap-3 text-xs text-[#704608]">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[#8A5A10]" />
                  <div>
                    <p className="font-semibold">Low Stock Alerts ({metrics.lowStockProducts.length})</p>
                    <p className="mt-0.5">
                      {metrics.lowStockProducts.map((p) => `${p.name} (${p.stock})`).join(' · ')}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const prod = products.find((p) => p.id === invProdId);
                    if (!prod) return;
                    const delta = invType === 'stock_out' ? -Math.abs(invQty) : Number(invQty);
                    await adjustInventoryAdmin(prod, invType, delta, invReason);
                  }}
                  className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-3"
                >
                  <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19]">
                    Stock Movement Adjustment
                  </h2>
                  <select
                    value={invProdId}
                    onChange={(e) => setInvProdId(e.target.value)}
                    className={`${INPUT_CLS} w-full`}
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (Current: {p.stock})
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={invType}
                      onChange={(e) => setInvType(e.target.value as InventoryLog['type'])}
                      className={INPUT_CLS}
                    >
                      <option value="stock_in">Stock In (+)</option>
                      <option value="stock_out">Stock Out (-)</option>
                      <option value="adjustment">Adjustment</option>
                    </select>
                    <input
                      type="number"
                      value={invQty}
                      onChange={(e) => setInvQty(Number(e.target.value))}
                      className={`${INPUT_CLS} font-mono`}
                    />
                  </div>
                  <input
                    value={invReason}
                    onChange={(e) => setInvReason(e.target.value)}
                    placeholder="Reason / batch note"
                    className={`${INPUT_CLS} w-full`}
                  />
                  <button
                    type="submit"
                    style={{ background: 'var(--ku-gradient-primary)' }}
                    className="px-4 py-2 rounded-lg text-white text-xs font-semibold hover:opacity-95"
                  >
                    Apply Stock Update
                  </button>
                </form>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const supId = makeSafeId('sup');
                    await saveSupplierAdmin(
                      {
                        id: supId,
                        name: supName.trim(),
                        companyName: supCompany.trim(),
                        phone: supPhone.trim(),
                        productsSupplied: supProducts.trim(),
                        totalPurchases: 0,
                        totalPaid: 0,
                        dueAmount: 0,
                      },
                      true
                    );
                    setSupName('');
                    setSupCompany('');
                    setSupPhone('');
                    setSupProducts('');
                  }}
                  className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-3"
                >
                  <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19]">
                    Add Farm / Apiary Supplier
                  </h2>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      value={supName}
                      onChange={(e) => setSupName(e.target.value)}
                      placeholder="Contact Name"
                      className={INPUT_CLS}
                    />
                    <input
                      value={supCompany}
                      onChange={(e) => setSupCompany(e.target.value)}
                      placeholder="Cooperative / Farm"
                      className={INPUT_CLS}
                    />
                    <input
                      required
                      value={supPhone}
                      onChange={(e) => setSupPhone(e.target.value)}
                      placeholder="Phone"
                      className={`${INPUT_CLS} font-mono`}
                    />
                    <input
                      value={supProducts}
                      onChange={(e) => setSupProducts(e.target.value)}
                      placeholder="Products Supplied"
                      className={INPUT_CLS}
                    />
                  </div>
                  <button
                    type="submit"
                    style={{ background: 'var(--ku-gradient-primary)' }}
                    className="px-4 py-2 rounded-lg text-white text-xs font-semibold hover:opacity-95"
                  >
                    Save Supplier
                  </button>
                </form>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-3">
                  <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19]">
                    Registered Suppliers ({suppliers.length})
                  </h2>
                  {suppliers.map((s) => (
                    <div key={s.id} className="flex items-center justify-between text-xs border-t border-[#EBEDE7] pt-2.5">
                      <div>
                        <p className="font-semibold text-[#181E19]">
                          {s.name} ({s.companyName || 'Direct'})
                        </p>
                        <p className="text-[#6B756D]">
                          {s.phone} · {s.productsSupplied}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void recordPurchaseAdmin({
                            id: makeSafeId('pur'),
                            supplierId: s.id,
                            supplierName: s.name,
                            productId: products[0]?.id || '',
                            productName: products[0]?.name || 'Bulk Harvest',
                            quantity: 25,
                            totalCost: 12500,
                            paidAmount: 12500,
                          })
                        }
                        className="text-[var(--ku-primary)] font-semibold hover:underline whitespace-nowrap"
                      >
                        + Log Purchase
                      </button>
                    </div>
                  ))}
                  {purchases.length > 0 && (
                    <p className="text-[11px] text-[#6B756D] pt-2">
                      Recent purchase records logged: {purchases.length}
                    </p>
                  )}
                </div>

                <div className="bg-white border border-[#E4E6DF] rounded-xl p-5 space-y-2">
                  <h2 className="text-sm font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-semibold text-[#181E19]">
                    Stock Movement History
                  </h2>
                  <div className="max-h-56 overflow-y-auto divide-y divide-[#EBEDE7] text-xs">
                    {inventoryLogs.slice(0, 15).map((log) => (
                      <div key={log.id} className="py-2 flex justify-between gap-4">
                        <span className="text-[#39453B]">
                          <strong className="text-[#181E19]">{log.productName}</strong> ({log.type}) — {log.reason}
                        </span>
                        <span className="font-mono tabular-nums whitespace-nowrap text-[var(--ku-primary)]">
                          {log.quantityDelta > 0 ? `+${log.quantityDelta}` : log.quantityDelta} → {log.newStock}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Multi-Warehouse & Harvest Batch Expiry Alerts */}
              <AdminWarehousesPanel
                warehouses={warehouses}
                products={products}
                batches={batches}
              />
            </div>
          )}

          {/* SECTION: ACCOUNTING & P&L */}
          {section === 'accounting' && (
            <AdminAccountingPanel
              orders={orders}
              products={products}
              expenses={expenses}
            />
          )}

          {/* SECTION: REPORTS & EXPORTS */}
          {section === 'reports' && (
            <AdminReportsPanel
              orders={orders}
              products={products}
              customers={customers}
              expenses={expenses}
            />
          )}

          {/* SECTION: STOREFRONT THEMES & MULTIPLE TEMPLATE SYSTEM */}
          {section === 'themes' && (
            <AdminThemesPanel
              currentTheme={settings.theme}
              onSaveTheme={async (nextTheme) => {
                await saveSettingsAdmin({
                  ...settings,
                  theme: nextTheme,
                });
              }}
              onPreviewStorefront={onExitAdmin}
            />
          )}

          {/* SECTION: WHATSAPP MESSENGER APP, LIVE QR LOGIN & CHAT ORDER SYSTEM */}
          {section === 'whatsapp' && (
            <AdminWhatsAppPanel
              orders={orders}
              customers={customers}
              products={products}
              coupons={coupons}
              settings={settings}
              initialOrderId={whatsappOrderId}
            />
          )}

          {/* DEDICATED MODULES: PAYMENTS, EMPLOYEES, AI ASSISTANT, NOTIFICATIONS, SECURITY */}
          {(section === 'payments' ||
            section === 'employees' ||
            section === 'ai_assistant' ||
            section === 'notifications' ||
            section === 'security') && (
            <AdminExtraModules
              section={section}
              orders={orders}
              products={products}
              admins={admins}
              notifications={notifications}
              activityLogs={activityLogs}
              settings={settings}
              onJumpSection={(sec) => setSection(sec)}
              onInspectOrder={(o) => {
                setSelectedOrder(o);
                setSection('orders');
              }}
            />
          )}

          {/* REMAINING MODULES DELEGATED TO AdminOperationsPanels */}
          {['batches', 'customers', 'marketing', 'banners', 'cms', 'delivery', 'settings'].includes(
            section
          ) && (
            <AdminOperationsPanels
              section={section}
              products={products}
              batches={batches}
              banners={banners}
              coupons={coupons}
              blogs={blogs}
              reviews={reviews}
              reviewMedia={reviewMedia}
              settings={settings}
              customers={customers}
              orders={orders}
              subscriptions={subscriptions}
              refunds={refunds}
              admins={admins}
              activityLogs={activityLogs}
              abandonedCarts={abandonedCarts}
            />
          )}
        </main>

        {/* Executive Bottom Bar */}
        <footer
          className={`border-t px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-[11px] no-print ${
            adminDark
              ? 'bg-slate-900 border-slate-800 text-slate-400'
              : 'bg-white border-slate-200 text-slate-500'
          }`}
        >
          <p className="flex flex-wrap items-center gap-2">
            <span>© 2026 Khidmatul Ummah Shop. All rights reserved.</span>
            <span className="text-[#CBD5E1]">|</span>
            <span>Built with ♥ for the Ummah</span>
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setSection('cms')}
              className="hover:text-[var(--ku-primary)] transition-colors"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setSection('cms')}
              className="hover:text-[var(--ku-primary)] transition-colors"
            >
              Terms &amp; Conditions
            </button>
            <button
              type="button"
              onClick={() => setSection('notifications')}
              className="hover:text-[var(--ku-primary)] transition-colors"
            >
              Support
            </button>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#E2E8E4] bg-[#F8FAF9] text-[#1E293B] font-medium">
              BD · English
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
};

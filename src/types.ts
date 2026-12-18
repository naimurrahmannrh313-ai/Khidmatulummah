export type WeightUnit = '250g' | '500g' | '750g' | '1kg' | '2kg' | string;

export interface ProductVariant {
  id: string;
  weight: WeightUnit;
  sku: string;
  regularPrice: number;
  salePrice: number;
  stock: number;
  image?: string;
}

export interface ProductSpecification {
  label: string;
  value: string;
}

export interface BulkPriceTier {
  minQty: number;
  maxQty?: number;
  unitPrice: number;
  label?: string;
}

export interface Product {
  id: string;
  name: string;
  bengaliName?: string;
  slug: string;
  categoryId: string;
  categoryName?: string;
  subcategory?: string;
  brand?: string;
  sku: string;
  barcode?: string;
  shortDescription?: string;
  longDescription?: string;
  benefits?: string[];
  specifications?: ProductSpecification[];
  images: string[];
  videoUrl?: string;
  videoCount?: number;
  variants: ProductVariant[];
  wholesalePrice?: number;
  regularPrice: number;
  salePrice: number;
  stock: number;
  lowStockThreshold?: number;
  rating: number;
  reviewCount: number;
  featured: boolean;
  bestSeller: boolean;
  newArrival: boolean;
  isCombo: boolean;
  published: boolean;
  tags?: string[];
  seoTitle?: string;
  seoDescription?: string;
  merchantId?: string;
  merchantName?: string;
  moq?: number;
  unitLabel?: string;
  bulkTiers?: BulkPriceTier[];
  originRegion?: string;
  readyToShip?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  name: string;
  bengaliName?: string;
  slug: string;
  description?: string;
  image?: string;
  textColor?: string;
  displayOrder: number;
  active: boolean;
  seoTitle?: string;
  seoDescription?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductBatch {
  id: string;
  batchNumber: string;
  productId: string;
  productName: string;
  origin: string;
  supplierName: string;
  productionDate: string;
  packagingDate: string;
  expiryDate: string;
  notes?: string;
  verified: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type OrderStatus =
  | 'Order Placed'
  | 'Pending Confirmation'
  | 'Confirmed'
  | 'Processing'
  | 'Packaging'
  | 'Ready for Shipment'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Returned'
  | 'Refunded'
  | 'Payment Failed';

export type PaymentMethod = 'cod' | 'bkash' | 'nagad' | 'rocket' | 'sslcommerz' | 'card';
export type PaymentStatus = 'pending' | 'cod_pending' | 'paid' | 'failed' | 'refunded';

export interface OrderItem {
  productId: string;
  productName: string;
  bengaliName?: string;
  variantId: string;
  weight: string;
  sku: string;
  price: number;
  quantity: number;
  image: string;
}

export interface OrderStatusEvent {
  status: OrderStatus;
  note: string;
  timestamp: string;
  actor: string;
}

export interface Order {
  id: string;
  orderCode: string;
  userId: string;
  customerName: string;
  phone: string;
  altPhone?: string;
  email?: string;
  district: string;
  upazila?: string;
  union?: string;
  village?: string;
  address: string;
  instructions?: string;
  deliveryZone?: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  deliveryCharge: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentTxId?: string;
  paymentVerifiedToken?: string;
  status: OrderStatus;
  statusHistory: OrderStatusEvent[];
  courierName?: string;
  consignmentId?: string;
  adminNotes?: string;
  internalNotes?: string;
  merchantIds?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderTracking {
  orderCode: string;
  status: OrderStatus;
  statusHistory: OrderStatusEvent[];
  courierName?: string;
  consignmentId?: string;
  district: string;
  itemCount: number;
  total: number;
  paymentStatus: PaymentStatus;
  updatedAt?: unknown;
}

export interface ReviewMediaSummary {
  id: string;
  media_type: 'image' | 'video';
  file_url: string;
  thumbnail_url?: string;
}

export interface ProductReview {
  id: string;
  productId: string;
  productName?: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  mediaItems?: ReviewMediaSummary[];
  approved: boolean;
  featured: boolean;
  adminReply?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ProductMediaType =
  | 'image'
  | 'video'
  | 'lifestyle'
  | 'usage_video'
  | 'packaging'
  | 'detail'
  | 'size_comparison'
  | 'youtube'
  | 'vimeo';

export interface MediaImageVariants {
  thumbnail?: string;
  card?: string;
  detail?: string;
  highRes?: string;
  mobile?: string;
  webpUrl?: string;
  avifUrl?: string;
}

export interface ProductMedia {
  id: string;
  product_id: string;
  media_type: ProductMediaType;
  file_url: string;
  thumbnail_url?: string;
  variants?: MediaImageVariants;
  title?: string;
  alt_text?: string;
  description?: string;
  file_size: number;
  duration?: number;
  width?: number;
  height?: number;
  display_order: number;
  is_featured: boolean;
  is_main?: boolean;
  processing_status?: 'ready' | 'processing' | 'failed';
  hls_url?: string;
  job_id?: string;
  created_at?: unknown;
  updated_at?: unknown;
}

export interface CustomerReviewMedia {
  id: string;
  review_id: string;
  product_id: string;
  user_id: string;
  media_type: 'image' | 'video';
  file_url: string;
  thumbnail_url?: string;
  approval_status: 'pending' | 'approved' | 'rejected';
  created_at?: unknown;
}

export interface MediaLibraryItem {
  id: string;
  file_name: string;
  file_type: 'image' | 'video';
  mime_type?: string;
  file_url: string;
  thumbnail_url?: string;
  variants?: MediaImageVariants;
  file_size: number;
  width?: number;
  height?: number;
  duration?: number;
  uploaded_by: string;
  product_ids?: string[];
  created_at?: unknown;
}

export type RankName =
  | 'Bronze'
  | 'Silver'
  | 'Gold'
  | 'Platinum'
  | 'Diamond'
  | 'Heroic'
  | 'Master'
  | 'Grand Master';

export type VoucherAudienceType = 'hidden' | 'new_users' | 'ranks' | 'all';

export interface Coupon {
  id: string;
  code: string;
  title?: string;
  campaignType?: 'coupon' | 'flash_sale' | 'bogo' | 'bundle' | 'free_delivery';
  type: 'percentage' | 'fixed';
  value: number;
  minOrder: number;
  maxDiscount?: number;
  usageLimit?: number;
  usedCount?: number;
  startsAt?: string;
  expiresAt?: string;
  active: boolean;
  collectible?: boolean;
  audienceType?: VoucherAudienceType;
  targetRanks?: string[];
  description?: string;
  terms?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Banner {
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  image: string;
  buttonText?: string;
  link?: string;
  position: 'hero' | 'promo' | 'category';
  active: boolean;
  displayOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  category: string;
  excerpt?: string;
  content: string;
  image?: string;
  author?: string;
  published: boolean;
  seoTitle?: string;
  seoDescription?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Subscription {
  id: string;
  userId: string;
  customerName?: string;
  phone?: string;
  district?: string;
  address?: string;
  productId: string;
  productName: string;
  variantLabel: string;
  quantity: number;
  frequency: 'weekly' | 'monthly';
  price: number;
  status: 'active' | 'paused' | 'cancelled';
  nextDeliveryDate?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Supplier {
  id: string;
  name: string;
  companyName?: string;
  phone: string;
  address?: string;
  productsSupplied?: string;
  totalPurchases?: number;
  totalPaid?: number;
  dueAmount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PurchaseRecord {
  id: string;
  supplierId: string;
  supplierName?: string;
  productId: string;
  productName?: string;
  quantity: number;
  unitCost?: number;
  totalCost: number;
  paidAmount?: number;
  notes?: string;
  createdAt?: unknown;
}

export interface InventoryLog {
  id: string;
  productId: string;
  productName?: string;
  type: 'stock_in' | 'stock_out' | 'adjustment';
  quantityDelta: number;
  previousStock?: number;
  newStock: number;
  reason?: string;
  performedBy?: string;
  createdAt?: unknown;
}

export interface ActivityLog {
  id: string;
  actorUid: string;
  actorEmail?: string;
  action: string;
  target: string;
  details?: string;
  createdAt?: unknown;
}

export interface RefundRequest {
  id: string;
  orderId: string;
  orderCode: string;
  userId: string;
  reason: string;
  amount: number;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomerAddress {
  id: string;
  label: string;
  district: string;
  upazila: string;
  union: string;
  village: string;
  address: string;
}

export interface CustomerProfile {
  uid: string;
  name: string;
  email: string;
  phone?: string;
  altPhone?: string;
  addresses?: CustomerAddress[];
  wishlist?: string[];
  loyaltyPoints: number;
  walletBalance?: number;
  referralCode?: string;
  group: 'Regular' | 'VIP' | 'Wholesale';
  rank?: RankName;
  blocked: boolean;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminUser {
  uid: string;
  email: string;
  name: string;
  role:
    | 'Super Admin'
    | 'Administrator'
    | 'Store Manager'
    | 'Order Manager'
    | 'Customer Support'
    | 'Inventory Manager'
    | 'Accountant'
    | 'Content Manager'
    | 'Marketing Manager'
    | 'Delivery Manager';
  permissions?: string[];
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DeliveryZoneRule {
  id: string;
  name: string;
  charge: number;
  estimatedDays: string;
  active: boolean;
}

export interface ThemeSettings {
  logoUrl?: string;
  faviconUrl?: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  canvasColor?: string;
  surfaceColor?: string;
  headerBgColor?: string;
  themeStyle: 'organic-minimal' | 'heritage-editorial' | 'modern-market';
  themePresetId?: string;
  multiThemeEnabled?: boolean;
  headerLayout: 'classic' | 'centered' | 'compact';
  footerLayout: '4-column' | 'minimal';
  typography: 'poppins-inter' | 'dm-sans-inter' | 'editorial';
  buttonStyle: 'rounded' | 'pill' | 'sharp';
  productCardDensity: 'comfortable' | 'compact';
  darkMode: boolean;
}

export interface WhatsAppMessageTemplates {
  orderPlaced: string;
  orderConfirmed: string;
  shippedTracking: string;
  deliveredReview: string;
  abandonedCart: string;
}

export interface StoreSettings {
  storeName: string;
  tagline?: string;
  announcementText?: string;
  announcementEnabled?: boolean;
  contactPhone?: string;
  whatsappNumber?: string;
  email?: string;
  address?: string;
  tradeLicense?: string;
  freeDeliveryThreshold: number;
  deliveryZones: DeliveryZoneRule[];
  enabledPayments: PaymentMethod[];
  homepageSections?: {
    showHero: boolean;
    showCategories: boolean;
    showFlashSale?: boolean;
    flashSaleTitle?: string;
    flashSaleSubtitle?: string;
    flashSaleEndAt?: string;
    showVouchers?: boolean;
    showSuppliers?: boolean;
    showBestSellers?: boolean;
    showPromoBanner?: boolean;
    showFeatured: boolean;
    showCombos?: boolean;
    showHoneyCollection: boolean;
    showJaggeryCollection: boolean;
    showDatesAndGhee: boolean;
    showWhyChooseUs?: boolean;
    showTraceability: boolean;
    showReviews: boolean;
    showBlog: boolean;
    showNewsletter: boolean;
  };
  staticPages?: {
    aboutUs: string;
    faq: string;
    privacyPolicy: string;
    returnPolicy: string;
    shippingPolicy: string;
  };
  theme?: ThemeSettings;
  mediaSettings?: {
    maxVideoSizeMb: number;
    autoCompressVideo: boolean;
    generateHls: boolean;
  };
  whatsappAutomation?: {
    connected: boolean;
    loginMethod: 'qr_pairing' | 'phone_otp' | 'cloud_api';
    businessNumber: string;
    phoneNumberId?: string;
    wabaId?: string;
    faceVerifiedAt?: string;
    faceVerifiedBy?: string;
    autoSendAdminOrder: boolean;
    autoSendCustomerReceipt: boolean;
    autoOpenOnCheckout: boolean;
    templates?: WhatsAppMessageTemplates;
  };
  maintenanceMode: boolean;
  aiEnabled: boolean;
  catalogSeedVersion?: string;
  updatedAt?: unknown;
}

export interface CartItem {
  product: Product;
  variant: ProductVariant;
  quantity: number;
}

export type ExpenseCategory =
  | 'Product Cost'
  | 'Delivery'
  | 'Packaging'
  | 'Salary'
  | 'Marketing'
  | 'Other';

export interface ExpenseRecord {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  notes?: string;
  recordedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Warehouse {
  id: string;
  name: string;
  district: string;
  address: string;
  managerName?: string;
  phone?: string;
  capacityUnits?: number;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AbandonedCartItem {
  productId: string;
  productName: string;
  variantWeight: string;
  price: number;
  quantity: number;
}

export interface AbandonedCart {
  id: string;
  userId?: string;
  customerName?: string;
  phone?: string;
  email?: string;
  district?: string;
  items: AbandonedCartItem[];
  total: number;
  recovered: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminNotification {
  id: string;
  type: 'order' | 'low_stock' | 'refund' | 'review';
  title: string;
  message: string;
  targetSection: string;
  read: boolean;
  createdAt?: unknown;
}

export interface Merchant {
  id: string;
  ownerUid: string;
  ownerEmail: string;
  shopName: string;
  bengaliShopName?: string;
  slug?: string;
  phone: string;
  whatsapp?: string;
  district: string;
  address?: string;
  categoryFocus?: string;
  description?: string;
  logoUrl?: string;
  bannerUrl?: string;
  status: 'pending' | 'approved' | 'suspended';
  verified: boolean;
  productsHidden?: boolean;
  commissionRate: number;
  rating?: number;
  totalSales?: number;
  totalOrders?: number;
  walletBalance: number;
  payoutMethod?: 'bkash' | 'nagad' | 'rocket' | 'bank';
  payoutAccount?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RfqRequest {
  id: string;
  userId: string;
  buyerName: string;
  buyerPhone: string;
  district: string;
  productName: string;
  categoryId?: string;
  quantity: number;
  unit: string;
  targetPrice?: number;
  notes?: string;
  merchantId?: string;
  status: 'open' | 'quoted' | 'accepted' | 'closed';
  merchantQuote?: string;
  quotedPrice?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MerchantPayout {
  id: string;
  merchantId: string;
  merchantName: string;
  amount: number;
  method: 'bkash' | 'nagad' | 'rocket' | 'bank';
  accountNumber: string;
  status: 'pending' | 'paid' | 'rejected';
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}


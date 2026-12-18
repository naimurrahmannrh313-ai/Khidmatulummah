import {
  collection,
  doc,
  type DocumentSnapshot,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  type QueryConstraint,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore';
import {
  SEED_BANNERS,
  SEED_BATCHES,
  SEED_BLOGS,
  SEED_CATEGORIES,
  SEED_COUPONS,
  SEED_MERCHANTS,
  SEED_PRODUCTS,
  SEED_REVIEWS,
  SEED_SETTINGS,
} from '../data/seedCatalog.ts';
import type {
  AbandonedCart,
  AbandonedCartItem,
  ActivityLog,
  AdminNotification,
  AdminUser,
  Banner,
  BlogPost,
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
  OrderTracking,
  Product,
  ProductBatch,
  ProductMedia,
  ProductReview,
  PurchaseRecord,
  RefundRequest,
  ReviewMediaSummary,
  RfqRequest,
  StoreSettings,
  Subscription,
  Supplier,
  Warehouse,
} from '../types.ts';
import { auth, db, handleFirestoreError, OperationType } from './firebase.ts';

const BOOTSTRAPPED_ADMIN_EMAIL = 'naimurrahmannrh313@gmail.com';
let cachedAdminCheck: { uid: string; isAdmin: boolean } | null = null;

async function canWriteAdminActivity(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  if (user.email === BOOTSTRAPPED_ADMIN_EMAIL) return true;
  if (cachedAdminCheck?.uid === user.uid) return cachedAdminCheck.isAdmin;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    const isAdmin = snap.exists();
    cachedAdminCheck = { uid: user.uid, isAdmin };
    return isAdmin;
  } catch {
    return false;
  }
}

function appendActivityToBatch(
  batch: WriteBatch,
  now: ReturnType<typeof serverTimestamp>,
  action: string,
  target: string,
  details?: string
) {
  const user = auth.currentUser;
  if (!user) return;
  const id = makeSafeId('act');
  batch.set(doc(db, 'activity_logs', id), {
    id,
    actorUid: user.uid,
    actorEmail: user.email || '',
    action: action.slice(0, 120),
    target: target.slice(0, 160),
    details: (details || '').slice(0, 600),
    createdAt: now,
  });
}

export interface PagedResult<T> {
  items: T[];
  lastDoc: DocumentSnapshot | null;
  hasMore: boolean;
}

export async function fetchPagedDocs<T>(
  colName: string,
  constraints: QueryConstraint[],
  pageSize = 25,
  cursor?: DocumentSnapshot | null
): Promise<PagedResult<T>> {
  const pageConstraints = [...constraints];
  if (cursor) {
    pageConstraints.push(startAfter(cursor));
  }
  pageConstraints.push(limit(pageSize + 1));
  const snap = await getDocs(query(collection(db, colName), ...pageConstraints));
  const hasMore = snap.docs.length > pageSize;
  const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
  return {
    items: docs.map((d) => d.data() as T),
    lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
    hasMore,
  };
}

function omitUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

export async function logAdminActivity(action: string, target: string, details?: string) {
  const user = auth.currentUser;
  if (!user) return;
  const id = makeSafeId('act');
  try {
    await setDoc(doc(db, 'activity_logs', id), {
      id,
      actorUid: user.uid,
      actorEmail: user.email || '',
      action: action.slice(0, 120),
      target: target.slice(0, 160),
      details: (details || '').slice(0, 600),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Activity log write skipped:', err);
  }
}

export async function seedStorefrontData(force = false): Promise<boolean> {
  try {
    if (!force) {
      const existingProducts = await getDocs(query(collection(db, 'products'), limit(1)));
      if (!existingProducts.empty) return false;
    }

    const existingCreatedAt = new Map<string, unknown>();
    if (force) {
      const cols = ['categories', 'products', 'batches', 'banners', 'coupons', 'blogs', 'reviews', 'merchants'];
      const snaps = await Promise.all(cols.map((c) => getDocs(query(collection(db, c), limit(300)))));
      snaps.forEach((snap, idx) => {
        const colName = cols[idx];
        snap.docs.forEach((d) => {
          const data = d.data();
          if (data?.createdAt) {
            existingCreatedAt.set(`${colName}/${d.id}`, data.createdAt);
          }
        });
      });
    }

    const now = serverTimestamp();
    const createdAtFor = (col: string, id: string) =>
      existingCreatedAt.get(`${col}/${id}`) ?? now;

    const ops: Array<{ col: string; id: string; data: Record<string, unknown> }> = [];

    for (const cat of SEED_CATEGORIES) {
      ops.push({ col: 'categories', id: cat.id, data: omitUndefined({ ...cat, createdAt: createdAtFor('categories', cat.id), updatedAt: now }) });
    }
    for (const prod of SEED_PRODUCTS) {
      ops.push({ col: 'products', id: prod.id, data: omitUndefined({ ...prod, createdAt: createdAtFor('products', prod.id), updatedAt: now }) });
    }
    for (const bt of SEED_BATCHES) {
      ops.push({ col: 'batches', id: bt.id, data: omitUndefined({ ...bt, createdAt: createdAtFor('batches', bt.id), updatedAt: now }) });
    }
    for (const bnr of SEED_BANNERS) {
      ops.push({ col: 'banners', id: bnr.id, data: omitUndefined({ ...bnr, createdAt: createdAtFor('banners', bnr.id), updatedAt: now }) });
    }
    for (const coup of SEED_COUPONS) {
      ops.push({ col: 'coupons', id: coup.id, data: omitUndefined({ ...coup, createdAt: createdAtFor('coupons', coup.id), updatedAt: now }) });
    }
    for (const blg of SEED_BLOGS) {
      ops.push({ col: 'blogs', id: blg.id, data: omitUndefined({ ...blg, createdAt: createdAtFor('blogs', blg.id), updatedAt: now }) });
    }
    for (const rev of SEED_REVIEWS) {
      ops.push({ col: 'reviews', id: rev.id, data: omitUndefined({ ...rev, createdAt: createdAtFor('reviews', rev.id), updatedAt: now }) });
    }
    for (const merch of SEED_MERCHANTS) {
      ops.push({ col: 'merchants', id: merch.id, data: omitUndefined({ ...merch, createdAt: createdAtFor('merchants', merch.id), updatedAt: now }) });
    }
    ops.push({ col: 'settings', id: 'storefront', data: omitUndefined({ ...SEED_SETTINGS, catalogSeedVersion: 'v2-54', updatedAt: now }) });

    // Commit in chunks <= 200 to stay safely within Firestore batch limits
    for (let i = 0; i < ops.length; i += 200) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + 200)) {
        batch.set(doc(db, op.col, op.id), op.data);
      }
      await batch.commit();
    }

    await logAdminActivity('Seed Storefront Catalog', 'storefront', `Populated ${SEED_PRODUCTS.length} organic products, ${SEED_CATEGORIES.length} categories, and ${SEED_MERCHANTS.length} verified merchants.`);
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seedStorefrontData');
  }
}

export async function syncFullOrganicCatalogAdmin(overwriteExisting = false): Promise<{ addedCount: number; updatedCount: number }> {
  try {
    const [existingCatSnap, existingProdSnap, existingMerchSnap, existingSettingsSnap] = await Promise.all([
      getDocs(query(collection(db, 'categories'), limit(100))),
      getDocs(query(collection(db, 'products'), limit(300))),
      getDocs(query(collection(db, 'merchants'), limit(100))),
      getDoc(doc(db, 'settings', 'storefront')),
    ]);

    const existingCats = new Map(existingCatSnap.docs.map((d) => [d.id, d.data()]));
    const existingProds = new Map(existingProdSnap.docs.map((d) => [d.id, d.data()]));
    const existingMerchs = new Map(existingMerchSnap.docs.map((d) => [d.id, d.data()]));
    const now = serverTimestamp();

    const ops: Array<{ col: string; id: string; data: Record<string, unknown> }> = [];
    let addedCount = 0;
    let updatedCount = 0;

    for (const cat of SEED_CATEGORIES) {
      const prev = existingCats.get(cat.id);
      if (!prev || overwriteExisting) {
        ops.push({
          col: 'categories',
          id: cat.id,
          data: omitUndefined({ ...cat, createdAt: prev?.createdAt ?? now, updatedAt: now }),
        });
      }
    }

    for (const merch of SEED_MERCHANTS) {
      const prev = existingMerchs.get(merch.id);
      if (!prev || overwriteExisting) {
        ops.push({
          col: 'merchants',
          id: merch.id,
          data: omitUndefined({ ...merch, createdAt: prev?.createdAt ?? now, updatedAt: now }),
        });
      }
    }

    for (const prod of SEED_PRODUCTS) {
      const prev = existingProds.get(prod.id);
      if (!prev) {
        addedCount++;
        ops.push({
          col: 'products',
          id: prod.id,
          data: omitUndefined({ ...prod, createdAt: now, updatedAt: now }),
        });
      } else if (overwriteExisting || !prev.bulkTiers || !prev.merchantId) {
        updatedCount++;
        ops.push({
          col: 'products',
          id: prod.id,
          data: omitUndefined({
            ...prod,
            ...prev,
            merchantId: prev.merchantId || prod.merchantId,
            merchantName: prev.merchantName || prod.merchantName,
            moq: prev.moq || prod.moq || 1,
            unitLabel: prev.unitLabel || prod.unitLabel || 'unit',
            bulkTiers: prev.bulkTiers || prod.bulkTiers,
            originRegion: prev.originRegion || prod.originRegion,
            readyToShip: prev.readyToShip ?? true,
            createdAt: prev.createdAt ?? now,
            updatedAt: now,
          }),
        });
      }
    }

    const currentSettings = existingSettingsSnap.exists() ? (existingSettingsSnap.data() as StoreSettings) : SEED_SETTINGS;
    ops.push({
      col: 'settings',
      id: 'storefront',
      data: omitUndefined({
        ...currentSettings,
        catalogSeedVersion: 'v2-54',
        updatedAt: now,
      }),
    });

    for (let i = 0; i < ops.length; i += 200) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + 200)) {
        batch.set(doc(db, op.col, op.id), op.data);
      }
      await batch.commit();
    }

    await logAdminActivity('Sync 50+ Organic Catalog', 'products', `Added ${addedCount}, Enriched ${updatedCount}`);
    return { addedCount, updatedCount };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'syncFullOrganicCatalogAdmin');
  }
}

export async function ensureUserProfile(uid: string, name: string, email: string): Promise<CustomerProfile> {
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as CustomerProfile;
    }
    const profile: CustomerProfile = {
      uid,
      name: (name || 'Valued Customer').slice(0, 120),
      email: email.slice(0, 200),
      phone: '',
      altPhone: '',
      addresses: [],
      wishlist: [],
      loyaltyPoints: 0,
      walletBalance: 0,
      referralCode: `KU-${uid.slice(0, 6).toUpperCase()}`,
      group: 'Regular',
      blocked: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profile);
    return profile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updateCustomerProfileFields(
  uid: string,
  updates: Partial<Pick<CustomerProfile, 'name' | 'phone' | 'altPhone' | 'addresses' | 'wishlist'>>
) {
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function placeCustomerOrder(orderData: Omit<Order, 'id' | 'createdAt' | 'updatedAt'>): Promise<Order> {
  const id = orderData.orderCode; // Matches orderCode so existsAfter in orderTracking validates atomically
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const orderDoc: Order = {
    ...orderData,
    id,
    createdAt: now,
    updatedAt: now,
  };

  const trackingDoc: OrderTracking = {
    orderCode: orderData.orderCode,
    status: orderData.status,
    statusHistory: orderData.statusHistory,
    courierName: orderData.courierName || '',
    consignmentId: orderData.consignmentId || '',
    district: orderData.district,
    itemCount: orderData.items.reduce((acc, i) => acc + i.quantity, 0),
    total: orderData.total,
    paymentStatus: orderData.paymentStatus,
    updatedAt: now,
  };

  batch.set(doc(db, 'orders', id), orderDoc);
  batch.set(doc(db, 'orderTracking', orderData.orderCode), trackingDoc);

  try {
    await batch.commit();
    void createAdminNotification({
      type: 'order',
      title: `New Order ${orderData.orderCode}`,
      message: `${orderData.customerName} placed an order worth ৳${orderData.total.toLocaleString()} (${orderData.district}).`,
      targetSection: 'orders',
    });
    return orderDoc;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `orders/${id}`);
  }
}

export async function lookupOrderTracking(orderCode: string): Promise<OrderTracking | null> {
  const cleanCode = orderCode.trim().toUpperCase();
  if (!/^[A-Z0-9\-]+$/.test(cleanCode)) return null;
  try {
    const snap = await getDoc(doc(db, 'orderTracking', cleanCode));
    return snap.exists() ? (snap.data() as OrderTracking) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `orderTracking/${cleanCode}`);
  }
}

export async function fetchCustomerOrdersPage(
  uid: string,
  pageSize = 25,
  cursor?: DocumentSnapshot | null
): Promise<PagedResult<Order>> {
  try {
    return await fetchPagedDocs<Order>(
      'orders',
      [where('userId', '==', uid), orderBy('createdAt', 'desc')],
      pageSize,
      cursor
    );
  } catch {
    try {
      const q2 = query(collection(db, 'orders'), where('userId', '==', uid), limit(pageSize));
      const snap = await getDocs(q2);
      return {
        items: snap.docs.map((d) => d.data() as Order),
        lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
        hasMore: false,
      };
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, 'orders');
    }
  }
}

export async function fetchCustomerOrders(uid: string): Promise<Order[]> {
  const res = await fetchCustomerOrdersPage(uid, 25);
  return res.items;
}

export async function updateOrderStatusAdmin(
  order: Order,
  newStatus: OrderStatus,
  note: string,
  extra?: { courierName?: string; consignmentId?: string; paymentStatus?: Order['paymentStatus']; adminNotes?: string; internalNotes?: string }
) {
  const actor = auth.currentUser?.email || 'Admin';
  const nextHistory = [
    ...order.statusHistory,
    {
      status: newStatus,
      note: note || `Status updated to ${newStatus}`,
      timestamp: new Date().toISOString(),
      actor,
    },
  ];
  const now = serverTimestamp();
  const batch = writeBatch(db);

  batch.update(doc(db, 'orders', order.id), {
    status: newStatus,
    statusHistory: nextHistory,
    ...(extra?.courierName !== undefined ? { courierName: extra.courierName } : {}),
    ...(extra?.consignmentId !== undefined ? { consignmentId: extra.consignmentId } : {}),
    ...(extra?.paymentStatus !== undefined ? { paymentStatus: extra.paymentStatus } : {}),
    ...(extra?.adminNotes !== undefined ? { adminNotes: extra.adminNotes } : {}),
    ...(extra?.internalNotes !== undefined ? { internalNotes: extra.internalNotes } : {}),
    updatedAt: now,
  });

  batch.update(doc(db, 'orderTracking', order.orderCode), {
    status: newStatus,
    statusHistory: nextHistory,
    ...(extra?.courierName !== undefined ? { courierName: extra.courierName } : {}),
    ...(extra?.consignmentId !== undefined ? { consignmentId: extra.consignmentId } : {}),
    ...(extra?.paymentStatus !== undefined ? { paymentStatus: extra.paymentStatus } : {}),
    updatedAt: now,
  });

  appendActivityToBatch(batch, now, 'Update Order Status', order.orderCode, `${order.status} -> ${newStatus}`);

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function saveProductAdmin(product: Omit<Product, 'createdAt' | 'updatedAt'>, isNew: boolean) {
  const now = serverTimestamp();
  const safeId = product.id.replace(/[^a-zA-Z0-9_\-]/g, '') || makeSafeId('prod');
  const ref = doc(db, 'products', safeId);

  const sanitizedVariants = (product.variants || []).slice(0, 12).map((v) =>
    omitUndefined({
      id: v.id || makeSafeId('var'),
      weight: String(v.weight || '500g').slice(0, 40),
      sku: String(v.sku || product.sku).slice(0, 60),
      regularPrice: Math.max(0, Number(v.regularPrice) || 0),
      salePrice: Math.max(0, Number(v.salePrice) || 0),
      stock: Math.max(0, Number(v.stock) || 0),
      image: v.image ? String(v.image).trim().slice(0, 500) : undefined,
    } as Record<string, unknown>)
  );

  const sanitizedTiers = product.bulkTiers?.slice(0, 6).map((t) =>
    omitUndefined({
      minQty: Math.max(1, Number(t.minQty) || 1),
      maxQty: t.maxQty ? Math.max(1, Number(t.maxQty)) : undefined,
      unitPrice: Math.max(0, Number(t.unitPrice) || 0),
      label: t.label ? String(t.label).slice(0, 60) : undefined,
    } as Record<string, unknown>)
  );

  const cleanPayload = omitUndefined({
    ...product,
    id: safeId,
    name: String(product.name || '').trim().slice(0, 180),
    bengaliName: product.bengaliName ? String(product.bengaliName).trim().slice(0, 180) : undefined,
    slug: String(product.slug || safeId).trim().slice(0, 180),
    categoryId: String(product.categoryId || 'cat-honey').trim().slice(0, 128),
    categoryName: product.categoryName ? String(product.categoryName).slice(0, 120) : undefined,
    sku: String(product.sku || safeId.toUpperCase()).trim().slice(0, 80),
    shortDescription: product.shortDescription ? String(product.shortDescription).slice(0, 500) : undefined,
    longDescription: product.longDescription ? String(product.longDescription).slice(0, 8000) : undefined,
    images: (product.images || []).filter(Boolean).slice(0, 25),
    videoUrl: product.videoUrl ? String(product.videoUrl).trim().slice(0, 500) : undefined,
    videoCount: product.videoUrl ? Math.max(1, Number(product.videoCount) || 1) : product.videoCount,
    variants: sanitizedVariants,
    bulkTiers: sanitizedTiers && sanitizedTiers.length > 0 ? sanitizedTiers : undefined,
    wholesalePrice: product.wholesalePrice !== undefined ? Math.max(0, Number(product.wholesalePrice) || 0) : undefined,
    regularPrice: Math.max(0, Number(product.regularPrice) || 0),
    salePrice: Math.max(0, Number(product.salePrice) || 0),
    stock: Math.max(0, Number(product.stock) || 0),
    moq: product.moq !== undefined ? Math.min(10000, Math.max(1, Number(product.moq) || 1)) : 1,
    unitLabel: product.unitLabel ? String(product.unitLabel).slice(0, 40) : 'unit',
    originRegion: product.originRegion ? String(product.originRegion).slice(0, 100) : undefined,
    merchantId: product.merchantId ? String(product.merchantId).slice(0, 128) : undefined,
    merchantName: product.merchantName ? String(product.merchantName).slice(0, 140) : undefined,
    readyToShip: product.readyToShip ?? true,
    published: Boolean(product.published),
  } as Record<string, unknown>);

  try {
    const [snap, isAdminActor] = await Promise.all([
      isNew ? Promise.resolve(null) : getDoc(ref),
      canWriteAdminActivity(),
    ]);
    const createdAt = snap && snap.exists() ? snap.data().createdAt : now;
    const batch = writeBatch(db);
    batch.set(ref, { ...cleanPayload, createdAt, updatedAt: now });
    if (isAdminActor) {
      appendActivityToBatch(
        batch,
        now,
        isNew ? 'Create Product' : 'Update Product',
        product.name,
        `SKU: ${product.sku}`
      );
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `products/${safeId}`);
  }
}

export async function deleteDocAdmin(col: string, id: string, label: string) {
  try {
    const now = serverTimestamp();
    const batch = writeBatch(db);
    batch.delete(doc(db, col, id));
    if (col === 'products') {
      const mediaSnap = await getDocs(
        query(collection(db, 'product_media'), where('product_id', '==', id), limit(50))
      );
      mediaSnap.docs.forEach((m) => {
        batch.delete(doc(db, 'product_media', m.id));
      });
    }
    if (await canWriteAdminActivity()) {
      appendActivityToBatch(batch, now, `Delete ${col}`, label, `ID: ${id}`);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${col}/${id}`);
  }
}

export async function saveCategoryAdmin(cat: Omit<Category, 'createdAt' | 'updatedAt'>, isNew: boolean) {
  const now = serverTimestamp();
  const ref = doc(db, 'categories', cat.id);
  try {
    const snap = isNew ? null : await getDoc(ref);
    const createdAt = snap && snap.exists() ? snap.data().createdAt : now;
    const batch = writeBatch(db);
    batch.set(ref, omitUndefined({ ...cat, createdAt, updatedAt: now }));
    appendActivityToBatch(batch, now, isNew ? 'Create Category' : 'Update Category', cat.name);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `categories/${cat.id}`);
  }
}

export async function reorderCategoriesAdmin(orderedCategories: Category[]) {
  if (orderedCategories.length === 0) return;
  const now = serverTimestamp();
  try {
    const snaps = await Promise.all(
      orderedCategories.map((c) => getDoc(doc(db, 'categories', c.id)))
    );
    const batch = writeBatch(db);
    orderedCategories.forEach((cat, idx) => {
      const ref = doc(db, 'categories', cat.id);
      const snap = snaps[idx];
      const existingData = snap && snap.exists() ? snap.data() : null;
      const createdAt = existingData?.createdAt ?? now;
      const cleanPayload = omitUndefined({
        id: cat.id,
        name: cat.name,
        bengaliName: cat.bengaliName,
        slug: cat.slug,
        description: cat.description,
        image: cat.image,
        textColor: cat.textColor,
        displayOrder: idx + 1,
        active: cat.active,
        seoTitle: cat.seoTitle,
        seoDescription: cat.seoDescription,
        createdAt,
        updatedAt: now,
      });
      batch.set(ref, cleanPayload);
    });
    appendActivityToBatch(
      batch,
      now,
      'Reorder Categories',
      `${orderedCategories.length} categories renumbered (1-${orderedCategories.length})`
    );
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'categories/reorder');
  }
}

export async function saveBatchAdmin(batchItem: Omit<ProductBatch, 'createdAt' | 'updatedAt'>, isNew: boolean) {
  const now = serverTimestamp();
  const ref = doc(db, 'batches', batchItem.id);
  try {
    const snap = isNew ? null : await getDoc(ref);
    const createdAt = snap && snap.exists() ? snap.data().createdAt : now;
    const batch = writeBatch(db);
    batch.set(ref, { ...batchItem, createdAt, updatedAt: now });
    appendActivityToBatch(batch, now, isNew ? 'Create Batch' : 'Update Batch', batchItem.batchNumber, batchItem.productName);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `batches/${batchItem.id}`);
  }
}

export async function saveBannerAdmin(banner: Omit<Banner, 'createdAt' | 'updatedAt'>, isNew: boolean) {
  const now = serverTimestamp();
  const ref = doc(db, 'banners', banner.id);
  try {
    const snap = isNew ? null : await getDoc(ref);
    const createdAt = snap && snap.exists() ? snap.data().createdAt : now;
    const batch = writeBatch(db);
    batch.set(ref, { ...banner, createdAt, updatedAt: now });
    appendActivityToBatch(batch, now, isNew ? 'Create Banner' : 'Update Banner', banner.title);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `banners/${banner.id}`);
  }
}

export async function saveCouponAdmin(coupon: Omit<Coupon, 'createdAt' | 'updatedAt'>, isNew: boolean) {
  const now = serverTimestamp();
  const safeId = coupon.id.replace(/[^a-zA-Z0-9_\-]/g, '') || makeSafeId('coup');
  const ref = doc(db, 'coupons', safeId);
  const cleanPayload = omitUndefined({
    id: safeId,
    code: String(coupon.code || '').trim().toUpperCase().slice(0, 40),
    title: coupon.title ? String(coupon.title).trim().slice(0, 140) : undefined,
    campaignType: coupon.campaignType || 'coupon',
    type: coupon.type === 'fixed' ? 'fixed' : 'percentage',
    value: Math.max(0, Number(coupon.value) || 0),
    minOrder: Math.max(0, Number(coupon.minOrder) || 0),
    maxDiscount: coupon.maxDiscount !== undefined ? Math.max(0, Number(coupon.maxDiscount) || 0) : undefined,
    usageLimit: coupon.usageLimit !== undefined ? Math.max(0, Number(coupon.usageLimit) || 0) : undefined,
    usedCount: coupon.usedCount !== undefined ? Math.max(0, Number(coupon.usedCount) || 0) : 0,
    startsAt: coupon.startsAt ? String(coupon.startsAt).trim().slice(0, 40) : undefined,
    expiresAt: coupon.expiresAt ? String(coupon.expiresAt).trim().slice(0, 40) : undefined,
    active: Boolean(coupon.active),
    collectible: coupon.collectible !== undefined ? Boolean(coupon.collectible) : true,
    audienceType: coupon.audienceType || 'hidden',
    targetRanks: Array.isArray(coupon.targetRanks)
      ? coupon.targetRanks.filter((r) => typeof r === 'string' && r.trim()).slice(0, 10)
      : undefined,
    description: coupon.description ? String(coupon.description).trim().slice(0, 300) : undefined,
    terms: coupon.terms ? String(coupon.terms).trim().slice(0, 600) : undefined,
  } as Record<string, unknown>);
  try {
    const snap = isNew ? null : await getDoc(ref);
    const createdAt = snap && snap.exists() ? snap.data().createdAt : now;
    const batch = writeBatch(db);
    batch.set(ref, { ...cleanPayload, createdAt, updatedAt: now });
    appendActivityToBatch(batch, now, isNew ? 'Create Coupon' : 'Update Coupon', String(cleanPayload.code || safeId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `coupons/${safeId}`);
  }
}

export async function saveBlogAdmin(post: Omit<BlogPost, 'createdAt' | 'updatedAt'>, isNew: boolean) {
  const now = serverTimestamp();
  const ref = doc(db, 'blogs', post.id);
  try {
    const snap = isNew ? null : await getDoc(ref);
    const createdAt = snap && snap.exists() ? snap.data().createdAt : now;
    const batch = writeBatch(db);
    batch.set(ref, { ...post, createdAt, updatedAt: now });
    appendActivityToBatch(batch, now, isNew ? 'Create Blog' : 'Update Blog', post.title);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `blogs/${post.id}`);
  }
}

export async function saveSettingsAdmin(settings: StoreSettings) {
  try {
    const now = serverTimestamp();
    const batch = writeBatch(db);
    batch.set(doc(db, 'settings', 'storefront'), {
      ...settings,
      updatedAt: now,
    });
    appendActivityToBatch(batch, now, 'Update Storefront Settings', 'settings/storefront');
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/storefront');
  }
}

export async function adjustInventoryAdmin(
  product: Product,
  type: InventoryLog['type'],
  quantityDelta: number,
  reason: string
) {
  const previousStock = product.stock;
  const newStock = Math.max(0, previousStock + quantityDelta);
  const logId = makeSafeId('inv');
  const now = serverTimestamp();
  const batch = writeBatch(db);

  batch.update(doc(db, 'products', product.id), {
    stock: newStock,
    updatedAt: now,
  });
  batch.set(doc(db, 'inventory_logs', logId), {
    id: logId,
    productId: product.id,
    productName: product.name,
    type,
    quantityDelta,
    previousStock,
    newStock,
    reason: reason.slice(0, 300),
    performedBy: auth.currentUser?.email || 'Admin',
    createdAt: now,
  });
  appendActivityToBatch(batch, now, 'Adjust Inventory', product.name, `${previousStock} -> ${newStock} (${reason})`);

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `products/${product.id}`);
  }
}

export async function saveSupplierAdmin(supplier: Omit<Supplier, 'createdAt' | 'updatedAt'>, isNew: boolean) {
  const now = serverTimestamp();
  const ref = doc(db, 'suppliers', supplier.id);
  try {
    const snap = isNew ? null : await getDoc(ref);
    const createdAt = snap && snap.exists() ? snap.data().createdAt : now;
    const batch = writeBatch(db);
    batch.set(ref, { ...supplier, createdAt, updatedAt: now });
    appendActivityToBatch(batch, now, isNew ? 'Create Supplier' : 'Update Supplier', supplier.name);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `suppliers/${supplier.id}`);
  }
}

export async function recordPurchaseAdmin(purchase: Omit<PurchaseRecord, 'createdAt'>) {
  try {
    const now = serverTimestamp();
    const batch = writeBatch(db);
    batch.set(doc(db, 'purchases', purchase.id), {
      ...purchase,
      createdAt: now,
    });
    appendActivityToBatch(batch, now, 'Record Supplier Purchase', purchase.productName || purchase.productId, `Qty: ${purchase.quantity}, Cost: ${purchase.totalCost}`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `purchases/${purchase.id}`);
  }
}

export async function submitProductReview(review: Omit<ProductReview, 'id' | 'approved' | 'featured' | 'createdAt' | 'updatedAt'>) {
  const id = makeSafeId('rev');
  const now = serverTimestamp();
  try {
    await setDoc(doc(db, 'reviews', id), {
      ...review,
      id,
      approved: false,
      featured: false,
      createdAt: now,
      updatedAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reviews/${id}`);
  }
}

export async function moderateReviewAdmin(review: ProductReview, updates: { approved?: boolean; featured?: boolean; adminReply?: string }) {
  try {
    await updateDoc(doc(db, 'reviews', review.id), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    await logAdminActivity('Moderate Review', review.id, `Approved: ${updates.approved ?? review.approved}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reviews/${review.id}`);
  }
}

export async function createSubscription(sub: Omit<Subscription, 'id' | 'status' | 'createdAt' | 'updatedAt'>) {
  const id = makeSafeId('sub');
  const now = serverTimestamp();
  try {
    await setDoc(doc(db, 'subscriptions', id), {
      ...sub,
      id,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `subscriptions/${id}`);
  }
}

export async function updateSubscriptionStatus(subId: string, status: Subscription['status'], frequency?: Subscription['frequency']) {
  try {
    await updateDoc(doc(db, 'subscriptions', subId), {
      status,
      ...(frequency ? { frequency } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `subscriptions/${subId}`);
  }
}

export async function subscribeNewsletter(email: string) {
  const id = makeSafeId('news');
  try {
    await setDoc(doc(db, 'subscribers', id), {
      id,
      email: email.trim().slice(0, 200),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `subscribers/${id}`);
  }
}

export async function createRefundRequest(req: Omit<RefundRequest, 'id' | 'status' | 'createdAt' | 'updatedAt'>) {
  const id = makeSafeId('ref');
  const now = serverTimestamp();
  try {
    await setDoc(doc(db, 'refund_requests', id), {
      ...req,
      id,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });
    void createAdminNotification({
      type: 'refund',
      title: `Refund Request ${req.orderCode}`,
      message: `Customer requested refund of ৳${req.amount.toLocaleString()}: ${req.reason.slice(0, 100)}`,
      targetSection: 'orders',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `refund_requests/${id}`);
  }
}

export async function updateRefundStatusAdmin(req: RefundRequest, status: RefundRequest['status'], adminNote: string) {
  try {
    const now = serverTimestamp();
    const batch = writeBatch(db);
    batch.update(doc(db, 'refund_requests', req.id), {
      status,
      adminNote: adminNote.slice(0, 500),
      updatedAt: now,
    });
    appendActivityToBatch(batch, now, 'Update Refund Request', req.orderCode, `Status: ${status}`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `refund_requests/${req.id}`);
  }
}

export async function saveAdminRoleUser(adminUser: Omit<AdminUser, 'createdAt' | 'updatedAt'>, isNew: boolean) {
  const now = serverTimestamp();
  const ref = doc(db, 'admins', adminUser.uid);
  try {
    const snap = isNew ? null : await getDoc(ref);
    const createdAt = snap && snap.exists() ? snap.data().createdAt : now;
    const batch = writeBatch(db);
    batch.set(ref, { ...adminUser, createdAt, updatedAt: now });
    appendActivityToBatch(batch, now, isNew ? 'Assign Admin Role' : 'Update Admin Role', adminUser.email, adminUser.role);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `admins/${adminUser.uid}`);
  }
}

export async function updateCustomerAdmin(
  uid: string,
  updates: {
    group?: CustomerProfile['group'];
    rank?: CustomerProfile['rank'];
    blocked?: boolean;
    loyaltyPoints?: number;
    walletBalance?: number;
    notes?: string;
  }
) {
  try {
    const now = serverTimestamp();
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      ...updates,
      updatedAt: now,
    });
    appendActivityToBatch(batch, now, 'Update Customer', uid, JSON.stringify(updates).slice(0, 200));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function exportDatabaseBackupJson(): Promise<string> {
  const cols = ['categories', 'products', 'batches', 'orders', 'coupons', 'banners', 'blogs', 'suppliers', 'settings'];
  const backup: Record<string, unknown[]> = {};
  for (const colName of cols) {
    const snap = await getDocs(query(collection(db, colName), limit(500)));
    backup[colName] = snap.docs.map((d) => ({ _docId: d.id, ...d.data() }));
  }
  await logAdminActivity('Export Database Backup', 'full-backup', `Collections: ${cols.length} (max 500/col)`);
  return JSON.stringify({ exportedAt: new Date().toISOString(), collections: backup }, null, 2);
}

const VIDEO_MEDIA_TYPES = new Set(['video', 'usage_video', 'youtube', 'vimeo']);

export function isVideoMediaType(mediaType: ProductMedia['media_type']): boolean {
  return VIDEO_MEDIA_TYPES.has(mediaType);
}

export async function syncProductMediaProjection(productId: string) {
  try {
    const prodRef = doc(db, 'products', productId);
    const prodSnap = await getDoc(prodRef);
    if (!prodSnap.exists()) return;

    const mediaSnap = await getDocs(
      query(collection(db, 'product_media'), where('product_id', '==', productId))
    );
    const items = mediaSnap.docs
      .map((d) => d.data() as ProductMedia)
      .sort((a, b) => a.display_order - b.display_order);

    const imageItems = items.filter((m) => !isVideoMediaType(m.media_type));
    const videoItems = items.filter((m) => isVideoMediaType(m.media_type));

    // Put main image first, then remaining ordered images
    const orderedImages = [
      ...imageItems.filter((m) => m.is_main),
      ...imageItems.filter((m) => !m.is_main),
    ]
      .map((m) => m.variants?.detail || m.file_url)
      .filter(Boolean)
      .slice(0, 25);

    const featuredVideo = videoItems.find((v) => v.is_featured) || videoItems[0];

    await updateDoc(prodRef, {
      ...(orderedImages.length > 0 ? { images: orderedImages } : {}),
      videoCount: videoItems.length,
      videoUrl: featuredVideo ? featuredVideo.file_url : '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('syncProductMediaProjection skipped:', err);
  }
}

export async function saveProductMediaAdmin(
  item: Omit<ProductMedia, 'created_at' | 'updated_at'>,
  isNew: boolean,
  syncProduct = true
) {
  const now = serverTimestamp();
  const ref = doc(db, 'product_media', item.id);
  try {
    const snap = isNew ? null : await getDoc(ref);
    const createdAt = snap && snap.exists() ? snap.data().created_at : now;
    const payload = omitUndefined({
      ...item,
      created_at: createdAt,
      updated_at: now,
    });
    await setDoc(ref, payload);
    if (syncProduct) {
      await syncProductMediaProjection(item.product_id);
    }
    await logAdminActivity(isNew ? 'Add Product Media' : 'Update Product Media', item.product_id, item.title || item.media_type);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `product_media/${item.id}`);
  }
}

export async function deleteProductMediaAdmin(item: ProductMedia) {
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    batch.delete(doc(db, 'product_media', item.id));
    if (await canWriteAdminActivity()) {
      appendActivityToBatch(batch, now, 'Delete Product Media', item.product_id, item.id);
    }
    await batch.commit();
    await syncProductMediaProjection(item.product_id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `product_media/${item.id}`);
  }
}

export async function batchReorderProductMediaAdmin(productId: string, orderedItems: ProductMedia[]) {
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    orderedItems.forEach((item, idx) => {
      batch.update(doc(db, 'product_media', item.id), {
        display_order: idx,
        updated_at: now,
      });
    });
    await batch.commit();
    await syncProductMediaProjection(productId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `product_media/${productId}`);
  }
}

export async function setMainProductMediaAdmin(
  productId: string,
  targetMediaId: string,
  items: ProductMedia[]
) {
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    items.forEach((item) => {
      if (!isVideoMediaType(item.media_type)) {
        batch.update(doc(db, 'product_media', item.id), {
          is_main: item.id === targetMediaId,
          updated_at: now,
        });
      }
    });
    await batch.commit();
    await syncProductMediaProjection(productId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `product_media/${targetMediaId}`);
  }
}

export async function setFeaturedProductMediaAdmin(
  productId: string,
  targetMediaId: string,
  items: ProductMedia[]
) {
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    items.forEach((item) => {
      batch.update(doc(db, 'product_media', item.id), {
        is_featured: item.id === targetMediaId,
        updated_at: now,
      });
    });
    await batch.commit();
    await syncProductMediaProjection(productId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `product_media/${targetMediaId}`);
  }
}

export async function saveMediaLibraryItemAdmin(item: Omit<MediaLibraryItem, 'created_at'>) {
  try {
    const payload = omitUndefined({
      ...item,
      created_at: serverTimestamp(),
    });
    await setDoc(doc(db, 'media_library', item.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `media_library/${item.id}`);
  }
}

export async function deleteMediaLibraryItemsAdmin(items: MediaLibraryItem[]) {
  try {
    const now = serverTimestamp();
    const batch = writeBatch(db);
    for (const item of items) {
      batch.delete(doc(db, 'media_library', item.id));
    }
    appendActivityToBatch(batch, now, 'Bulk Delete Media Library', `${items.length} assets`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'media_library/bulk');
  }
}

export async function submitProductReviewWithMedia(
  review: Omit<ProductReview, 'id' | 'approved' | 'featured' | 'mediaItems' | 'createdAt' | 'updatedAt'>,
  uploadedMedia: Array<{ media_type: 'image' | 'video'; file_url: string; thumbnail_url?: string }>
) {
  const reviewId = makeSafeId('rev');
  const now = serverTimestamp();
  const batch = writeBatch(db);

  const mediaSummaries: ReviewMediaSummary[] = [];
  for (const m of uploadedMedia) {
    const mediaId = makeSafeId('crm');
    mediaSummaries.push({
      id: mediaId,
      media_type: m.media_type,
      file_url: m.file_url,
      ...(m.thumbnail_url ? { thumbnail_url: m.thumbnail_url } : {}),
    });
    const mediaDoc: Record<string, unknown> = {
      id: mediaId,
      review_id: reviewId,
      product_id: review.productId,
      user_id: review.userId,
      media_type: m.media_type,
      file_url: m.file_url,
      approval_status: 'pending',
      created_at: now,
    };
    if (m.thumbnail_url) mediaDoc.thumbnail_url = m.thumbnail_url;
    batch.set(doc(db, 'customer_review_media', mediaId), mediaDoc);
  }

  const reviewDoc: Record<string, unknown> = {
    ...omitUndefined(review as Record<string, unknown>),
    id: reviewId,
    approved: false,
    featured: false,
    createdAt: now,
    updatedAt: now,
  };
  if (mediaSummaries.length > 0) {
    reviewDoc.mediaItems = mediaSummaries;
  }

  batch.set(doc(db, 'reviews', reviewId), reviewDoc);

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reviews/${reviewId}`);
  }
}

export async function moderateReviewAndMediaAdmin(
  review: ProductReview,
  updates: { approved?: boolean; featured?: boolean; adminReply?: string },
  linkedMedia: CustomerReviewMedia[]
) {
  try {
    const now = serverTimestamp();
    const batch = writeBatch(db);
    batch.update(doc(db, 'reviews', review.id), {
      ...omitUndefined(updates as Record<string, unknown>),
      updatedAt: now,
    });
    if (updates.approved !== undefined && linkedMedia.length > 0) {
      const nextStatus: CustomerReviewMedia['approval_status'] = updates.approved
        ? 'approved'
        : 'rejected';
      linkedMedia.forEach((m) => {
        batch.update(doc(db, 'customer_review_media', m.id), {
          approval_status: nextStatus,
        });
      });
    }
    appendActivityToBatch(
      batch,
      now,
      'Moderate Review',
      review.id,
      `Approved: ${updates.approved ?? review.approved}`
    );
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reviews/${review.id}`);
  }
}

export async function deleteReviewAndMediaAdmin(reviewId: string, linkedMedia: CustomerReviewMedia[]) {
  try {
    const now = serverTimestamp();
    const batch = writeBatch(db);
    batch.delete(doc(db, 'reviews', reviewId));
    linkedMedia.forEach((m) => {
      batch.delete(doc(db, 'customer_review_media', m.id));
    });
    appendActivityToBatch(batch, now, 'Delete Review', reviewId, `Removed ${linkedMedia.length} media attachments`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `reviews/${reviewId}`);
  }
}

export async function saveExpenseAdmin(expense: Omit<ExpenseRecord, 'createdAt' | 'updatedAt'>, isNew: boolean) {
  const now = serverTimestamp();
  const ref = doc(db, 'expenses', expense.id);
  try {
    const snap = isNew ? null : await getDoc(ref);
    const createdAt = snap && snap.exists() ? snap.data().createdAt : now;
    const batch = writeBatch(db);
    batch.set(ref, omitUndefined({
      ...expense,
      createdAt,
      updatedAt: now,
    } as Record<string, unknown>));
    appendActivityToBatch(batch, now, isNew ? 'Record Expense' : 'Update Expense', expense.title, `${expense.category}: ৳${expense.amount}`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `expenses/${expense.id}`);
  }
}

export async function saveWarehouseAdmin(warehouse: Omit<Warehouse, 'createdAt' | 'updatedAt'>, isNew: boolean) {
  const now = serverTimestamp();
  const ref = doc(db, 'warehouses', warehouse.id);
  try {
    const snap = isNew ? null : await getDoc(ref);
    const createdAt = snap && snap.exists() ? snap.data().createdAt : now;
    const batch = writeBatch(db);
    batch.set(ref, omitUndefined({
      ...warehouse,
      createdAt,
      updatedAt: now,
    } as Record<string, unknown>));
    appendActivityToBatch(batch, now, isNew ? 'Create Warehouse' : 'Update Warehouse', warehouse.name, warehouse.district);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `warehouses/${warehouse.id}`);
  }
}

export async function transferWarehouseStockAdmin(params: {
  product: Product;
  fromWarehouse: string;
  toWarehouse: string;
  quantity: number;
  note?: string;
}) {
  const logId = makeSafeId('inv');
  const now = serverTimestamp();
  const reason = `Transfer ${params.quantity} units: ${params.fromWarehouse} -> ${params.toWarehouse}${params.note ? ` (${params.note})` : ''}`.slice(0, 300);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'inventory_logs', logId), {
      id: logId,
      productId: params.product.id,
      productName: params.product.name,
      type: 'adjustment',
      quantityDelta: 0,
      previousStock: params.product.stock,
      newStock: params.product.stock,
      reason,
      performedBy: auth.currentUser?.email || 'Admin',
      createdAt: now,
    });
    appendActivityToBatch(batch, now, 'Warehouse Transfer', params.product.name, reason);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `inventory_logs/${logId}`);
  }
}

export async function createAdminNotification(notif: Omit<AdminNotification, 'id' | 'read' | 'createdAt'>) {
  if (!auth.currentUser) return;
  const id = makeSafeId('ntf');
  try {
    await setDoc(doc(db, 'store_notifications', id), {
      id,
      type: notif.type,
      title: notif.title.slice(0, 160),
      message: notif.message.slice(0, 400),
      targetSection: notif.targetSection.slice(0, 60),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Notification create skipped:', err);
  }
}

export async function markNotificationReadAdmin(notifId: string) {
  try {
    await updateDoc(doc(db, 'store_notifications', notifId), {
      read: true,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `store_notifications/${notifId}`);
  }
}

export async function markAllNotificationsReadAdmin(notifs: AdminNotification[]) {
  const unread = notifs.filter((n) => !n.read);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    unread.slice(0, 100).forEach((n) => {
      batch.update(doc(db, 'store_notifications', n.id), { read: true });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'store_notifications/batch');
  }
}

export async function saveAbandonedCartDraft(payload: {
  id: string;
  userId?: string;
  customerName?: string;
  phone?: string;
  email?: string;
  district?: string;
  items: AbandonedCartItem[];
  total: number;
}) {
  if (!payload.items.length) return;
  if (!auth.currentUser || !payload.userId || payload.userId !== auth.currentUser.uid) return;

  const now = serverTimestamp();
  const ref = doc(db, 'abandoned_carts', payload.id);
  const cleanPayload = omitUndefined({
    id: payload.id,
    userId: auth.currentUser.uid,
    customerName: payload.customerName?.slice(0, 140),
    phone: payload.phone?.slice(0, 30),
    email: payload.email?.slice(0, 200),
    district: payload.district?.slice(0, 80),
    items: payload.items.slice(0, 40),
    total: Math.max(0, Number(payload.total) || 0),
    recovered: false,
  } as Record<string, unknown>);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ...cleanPayload,
        updatedAt: now,
      });
      return;
    }
    await setDoc(ref, {
      ...cleanPayload,
      createdAt: now,
      updatedAt: now,
    });
  } catch (err) {
    console.warn('Abandoned cart draft sync skipped:', err);
  }
}

export async function clearAbandonedCartDraft(cartId: string) {
  if (!auth.currentUser) return;
  try {
    const { deleteDoc } = await import('firebase/firestore');
    await deleteDoc(doc(db, 'abandoned_carts', cartId));
  } catch {
    // Ignore if cart does not exist or lacks privileges
  }
}

export async function markAbandonedCartRecoveredAdmin(cartId: string, recovered = true) {
  try {
    const now = serverTimestamp();
    const batch = writeBatch(db);
    batch.update(doc(db, 'abandoned_carts', cartId), {
      recovered,
      updatedAt: now,
    });
    appendActivityToBatch(batch, now, 'Mark Abandoned Cart Recovered', cartId, `Recovered: ${recovered}`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `abandoned_carts/${cartId}`);
  }
}

export async function bulkUpdateProductsAdmin(productIds: string[], updates: { published?: boolean }) {
  if (productIds.length === 0) return;
  try {
    const now = serverTimestamp();
    const cleanUpdates = omitUndefined(updates as Record<string, unknown>);
    for (let i = 0; i < productIds.length; i += 200) {
      const batch = writeBatch(db);
      productIds.slice(i, i + 200).forEach((id) => {
        batch.update(doc(db, 'products', id), {
          ...cleanUpdates,
          updatedAt: now,
        });
      });
      if (i === 0) {
        appendActivityToBatch(batch, now, 'Bulk Update Products', `${productIds.length} items`, JSON.stringify(updates));
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'products/bulk');
  }
}

export async function bulkDeleteProductsAdmin(productIds: string[]) {
  if (productIds.length === 0) return;
  try {
    const now = serverTimestamp();
    for (let i = 0; i < productIds.length; i += 200) {
      const batch = writeBatch(db);
      productIds.slice(i, i + 200).forEach((id) => {
        batch.delete(doc(db, 'products', id));
      });
      if (i === 0) {
        appendActivityToBatch(batch, now, 'Bulk Delete Products', `${productIds.length} items`);
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'products/bulk');
  }
}

export async function bulkUpdateOrdersStatusAdmin(ordersToUpdate: Order[], newStatus: OrderStatus, note: string) {
  if (ordersToUpdate.length === 0) return;
  const actor = auth.currentUser?.email || 'Admin';
  const now = serverTimestamp();
  try {
    for (let i = 0; i < ordersToUpdate.length; i += 100) {
      const batch = writeBatch(db);
      ordersToUpdate.slice(i, i + 100).forEach((order) => {
        const nextHistory = [
          ...order.statusHistory,
          {
            status: newStatus,
            note: note || `Bulk updated to ${newStatus}`,
            timestamp: new Date().toISOString(),
            actor,
          },
        ];
        batch.update(doc(db, 'orders', order.id), {
          status: newStatus,
          statusHistory: nextHistory,
          updatedAt: now,
        });
        batch.update(doc(db, 'orderTracking', order.orderCode), {
          status: newStatus,
          statusHistory: nextHistory,
          updatedAt: now,
        });
      });
      if (i === 0) {
        appendActivityToBatch(batch, now, 'Bulk Update Orders', `${ordersToUpdate.length} orders`, `-> ${newStatus}`);
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'orders/bulk');
  }
}

export async function applyMerchantStore(input: {
  uid: string;
  email: string;
  shopName: string;
  bengaliShopName?: string;
  phone: string;
  whatsapp?: string;
  district: string;
  address?: string;
  categoryFocus?: string;
  description?: string;
  payoutMethod?: Merchant['payoutMethod'];
  payoutAccount?: string;
}): Promise<Merchant> {
  const now = serverTimestamp();
  const slug = input.shopName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 140) || `merchant-${input.uid.slice(0, 6)}`;

  const payload: Merchant = {
    id: input.uid,
    ownerUid: input.uid,
    ownerEmail: input.email.slice(0, 200),
    shopName: input.shopName.trim().slice(0, 140),
    bengaliShopName: input.bengaliShopName?.trim().slice(0, 140),
    slug,
    phone: input.phone.trim().slice(0, 30),
    whatsapp: input.whatsapp?.trim().slice(0, 30),
    district: input.district.trim().slice(0, 80),
    address: input.address?.trim().slice(0, 300),
    categoryFocus: input.categoryFocus?.trim().slice(0, 120),
    description: input.description?.trim().slice(0, 1000),
    status: 'pending',
    verified: false,
    commissionRate: 8,
    rating: 5.0,
    totalSales: 0,
    totalOrders: 0,
    walletBalance: 0,
    payoutMethod: input.payoutMethod || 'bkash',
    payoutAccount: input.payoutAccount?.trim().slice(0, 120),
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'merchants', input.uid), omitUndefined(payload as unknown as Record<string, unknown>));
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `merchants/${input.uid}`);
  }
}

export async function updateMerchantProfileOwner(
  merchantId: string,
  updates: Partial<
    Pick<
      Merchant,
      | 'shopName'
      | 'bengaliShopName'
      | 'slug'
      | 'phone'
      | 'whatsapp'
      | 'district'
      | 'address'
      | 'categoryFocus'
      | 'description'
      | 'logoUrl'
      | 'bannerUrl'
      | 'payoutMethod'
      | 'payoutAccount'
    >
  >
) {
  try {
    await updateDoc(doc(db, 'merchants', merchantId), {
      ...omitUndefined(updates as Record<string, unknown>),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `merchants/${merchantId}`);
  }
}

export async function updateMerchantAdmin(
  merchantId: string,
  updates: Partial<Pick<Merchant, 'status' | 'verified' | 'commissionRate' | 'walletBalance' | 'productsHidden'>>
) {
  try {
    const now = serverTimestamp();
    const batch = writeBatch(db);
    batch.update(doc(db, 'merchants', merchantId), {
      ...omitUndefined(updates as Record<string, unknown>),
      updatedAt: now,
    });
    appendActivityToBatch(batch, now, 'Update Merchant Status', merchantId, JSON.stringify(updates).slice(0, 180));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `merchants/${merchantId}`);
  }
}

export async function toggleMerchantProductsVisibilityAdmin(merchantId: string, hide: boolean): Promise<number> {
  try {
    const now = serverTimestamp();
    const prodSnap = await getDocs(
      query(collection(db, 'products'), where('merchantId', '==', merchantId), limit(250))
    );
    const docs = prodSnap.docs;

    const firstBatch = writeBatch(db);
    firstBatch.update(doc(db, 'merchants', merchantId), {
      productsHidden: hide,
      updatedAt: now,
    });
    docs.slice(0, 180).forEach((d) => {
      firstBatch.update(doc(db, 'products', d.id), {
        published: !hide,
        updatedAt: now,
      });
    });
    appendActivityToBatch(
      firstBatch,
      now,
      hide ? 'Hide Merchant Products' : 'Show Merchant Products',
      merchantId,
      `${docs.length} listings ${hide ? 'hidden' : 'published'}`
    );
    await firstBatch.commit();

    for (let i = 180; i < docs.length; i += 200) {
      const batch = writeBatch(db);
      docs.slice(i, i + 200).forEach((d) => {
        batch.update(doc(db, 'products', d.id), {
          published: !hide,
          updatedAt: now,
        });
      });
      await batch.commit();
    }
    return docs.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `merchants/${merchantId}`);
  }
}

export async function submitRfqRequest(
  rfq: Omit<RfqRequest, 'id' | 'status' | 'createdAt' | 'updatedAt'>
): Promise<RfqRequest> {
  const id = makeSafeId('rfq');
  const now = serverTimestamp();
  const payload: RfqRequest = {
    ...rfq,
    id,
    buyerName: rfq.buyerName.trim().slice(0, 140),
    buyerPhone: rfq.buyerPhone.trim().slice(0, 30),
    district: rfq.district.trim().slice(0, 80),
    productName: rfq.productName.trim().slice(0, 200),
    quantity: Math.max(1, Math.min(1000000, Number(rfq.quantity) || 10)),
    unit: (rfq.unit || 'kg').slice(0, 40),
    notes: rfq.notes?.slice(0, 1000),
    status: 'open',
    createdAt: now,
    updatedAt: now,
  };
  try {
    await setDoc(doc(db, 'rfq_requests', id), omitUndefined(payload as unknown as Record<string, unknown>));
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `rfq_requests/${id}`);
  }
}

export async function respondToRfqMerchant(
  rfq: RfqRequest,
  merchantQuote: string,
  quotedPrice: number,
  merchantId: string
) {
  try {
    await updateDoc(doc(db, 'rfq_requests', rfq.id), {
      status: 'quoted',
      merchantId,
      merchantQuote: merchantQuote.trim().slice(0, 600),
      quotedPrice: Math.max(0, Number(quotedPrice) || 0),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rfq_requests/${rfq.id}`);
  }
}

export async function requestMerchantPayout(input: {
  merchantId: string;
  merchantName: string;
  amount: number;
  method: MerchantPayout['method'];
  accountNumber: string;
}): Promise<MerchantPayout> {
  const id = makeSafeId('pay');
  const now = serverTimestamp();
  const payload: MerchantPayout = {
    id,
    merchantId: input.merchantId,
    merchantName: input.merchantName.slice(0, 140),
    amount: Math.max(100, Number(input.amount) || 100),
    method: input.method,
    accountNumber: input.accountNumber.trim().slice(0, 120),
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };
  try {
    await setDoc(doc(db, 'merchant_payouts', id), payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `merchant_payouts/${id}`);
  }
}

export async function resolveMerchantPayoutAdmin(
  payout: MerchantPayout,
  status: 'paid' | 'rejected',
  adminNote?: string
) {
  try {
    const now = serverTimestamp();
    const batch = writeBatch(db);
    batch.update(doc(db, 'merchant_payouts', payout.id), {
      status,
      ...(adminNote ? { adminNote: adminNote.slice(0, 400) } : {}),
      updatedAt: now,
    });
    if (status === 'paid' && payout.status === 'pending') {
      const mRef = doc(db, 'merchants', payout.merchantId);
      const mSnap = await getDoc(mRef);
      if (mSnap.exists()) {
        const curWallet = Number(mSnap.data().walletBalance) || 0;
        batch.update(mRef, {
          walletBalance: Math.max(0, curWallet - Number(payout.amount || 0)),
          updatedAt: now,
        });
      }
    }
    appendActivityToBatch(batch, now, 'Resolve Merchant Payout', payout.merchantName, `${status}: ৳${payout.amount}`);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `merchant_payouts/${payout.id}`);
  }
}

export async function updateOrderStatusMerchant(
  order: Order,
  newStatus: OrderStatus,
  note: string,
  extra?: { courierName?: string; consignmentId?: string }
) {
  const actor = auth.currentUser?.email || 'Merchant';
  const nextHistory = [
    ...order.statusHistory,
    {
      status: newStatus,
      note: note || `Merchant updated status to ${newStatus}`,
      timestamp: new Date().toISOString(),
      actor,
    },
  ];
  const now = serverTimestamp();
  const batch = writeBatch(db);
  batch.update(doc(db, 'orders', order.id), {
    status: newStatus,
    statusHistory: nextHistory,
    ...(extra?.courierName !== undefined ? { courierName: extra.courierName } : {}),
    ...(extra?.consignmentId !== undefined ? { consignmentId: extra.consignmentId } : {}),
    updatedAt: now,
  });
  batch.update(doc(db, 'orderTracking', order.orderCode), {
    status: newStatus,
    statusHistory: nextHistory,
    ...(extra?.courierName !== undefined ? { courierName: extra.courierName } : {}),
    ...(extra?.consignmentId !== undefined ? { consignmentId: extra.consignmentId } : {}),
    updatedAt: now,
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export type { ActivityLog, AbandonedCart, AdminNotification, ExpenseRecord, Merchant, MerchantPayout, RfqRequest, Warehouse };


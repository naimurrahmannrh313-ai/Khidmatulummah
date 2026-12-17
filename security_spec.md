# Security Specification — Khidmatul Ummah Shop

## 1. Data Invariants
1. **Default-Deny Catch-All**: Any collection not explicitly matched is denied for all reads and writes.
2. **PII Isolation**: Customer profiles (`users/{userId}`), full orders (`orders/{orderId}`), refund requests (`refund_requests/{requestId}`), subscriptions (`subscriptions/{subscriptionId}`), abandoned carts (`abandoned_carts/{cartId}`), and bulk RFQ inquiries (`rfq_requests/{rfqId}`) contain PII (phone, email, address) and are strictly readable only by the owning UID, assigned/approved merchant where applicable, or verified Admin.
3. **Zero-PII Public Order Tracking**: Guests and customers looking up an order by `orderCode` query `orderTracking/{orderCode}`, which stores no phone, email, or street address, and forbids blanket `list` scraping.
4. **No Self-Assigned Admin, Wallet, or Loyalty Manipulation**: Customers cannot create `admins/*` records, cannot modify `loyaltyPoints`, `walletBalance`, `group`, or `blocked` on their own `users/*` profile, cannot mark their own `orders/*` as `paid` without server verification or admin update, and cannot read or write `expenses/*`, `warehouses/*`, or `store_notifications/*`.
5. **Approved-Merchant & View-Only Product Isolation**: Merchants cannot self-approve (`status == 'pending'`, `verified == false`, `productsHidden == false`), suspended merchants cannot read multi-vendor orders or delete SKUs, and a merchant cannot overwrite another merchant's RFQ quote (`rfq_requests/{rfqId}`).
6. **Immutable Audit & Timestamps**: All `createdAt` and `updatedAt` fields must match `request.time` on creation/update; `createdAt`, `id`, and owner UIDs are immutable on update.
7. **Path & Field Size Limits**: All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every string and list enforces strict `.size()` bounds.

## 2. Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: Unverified user with `email == 'naimurrahmannrh313@gmail.com'` (`email_verified: false`) writes to `products/p1`.
2. **Privilege Escalation**: Regular user writes to `admins/{uid}` to grant themselves `Super Admin`.
3. **Self-Granted Loyalty Points**: Customer updates `users/{uid}` changing `loyaltyPoints` from `0` to `99999`.
4. **PII Order Scraping (`list`)**: Authenticated user runs blanket `list` on `orders` without filtering `userId == request.auth.uid`.
5. **Shadow Field Injection**: Customer creates `reviews/r1` with extra ghost field `isVerified: true` or `approved: true`.
6. **Timestamp Forgery**: User creates `orders/o1` with backdated `createdAt` not equal to `request.time`.
7. **ID Poisoning**: Attacker writes document with `id` > 128 chars or containing `../` characters.
8. **Cross-Owner Subscription Read**: User A attempts `get` on User B's `subscriptions/{id}`.
9. **Blanket OrderTracking List**: Attacker runs `list` on `orderTracking` to enumerate all store orders.
10. **Customer Price Tampering on Order Update**: User updates `orders/{id}` trying to alter `total` or `paymentStatus: 'paid'`.
11. **Supplier Data Leak**: Non-admin user attempts `get` or `list` on `suppliers` or `activity_logs`.
12. **Unbounded Array Bomb**: User submits an `orders` payload with `items.size() > 50` or oversized 10KB string fields.
13. **Anonymous Notification / Abandoned Cart Spoofing**: Unauthenticated client attempts to write to `store_notifications` or `abandoned_carts` under another user's `userId`.
14. **Suspended Merchant Cross-Tenant / RFQ Hijack**: Suspended merchant attempts to delete `products/{id}` or another merchant attempts to overwrite an already-quoted `rfq_requests/{id}`.

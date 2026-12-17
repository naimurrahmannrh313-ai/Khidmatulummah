import type { Order } from '../types.ts';

export function normalizeBDWhatsAppNumber(phone?: string): string {
  const digits = (phone || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('880')) return digits;
  if (digits.startsWith('01') && digits.length === 11) return `88${digits}`;
  if (digits.startsWith('1') && digits.length === 10) return `880${digits}`;
  return digits;
}

export function buildFullOrderWhatsAppText(
  order: Order,
  storeName = 'Khidmatul Ummah Shop',
  originUrl?: string
): string {
  const baseOrigin =
    originUrl ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://khidmatul-ummah.shop');

  const itemLines = order.items
    .map(
      (i, idx) =>
        `${idx + 1}. ${i.productName} (${i.weight}) × ${i.quantity} = ৳${(
          i.price * i.quantity
        ).toLocaleString()}`
    )
    .join('\n');

  const fullAddressParts = [
    order.address,
    order.village,
    order.union,
    order.upazila,
    order.district,
  ]
    .map((p) => (p || '').trim())
    .filter(Boolean);

  const lines = [
    `*${storeName} — Order Receipt*`,
    `Order ID: *#${order.orderCode}*`,
    `Status: *${order.status}*`,
    ``,
    `*Customer Details:*`,
    `Name: ${order.customerName}`,
    `Mobile: ${order.phone}${order.altPhone ? ` (Alt: ${order.altPhone})` : ''}`,
    order.email ? `Email: ${order.email}` : '',
    `Address: ${fullAddressParts.join(', ')}`,
    `Delivery Zone: ${order.deliveryZone}`,
    order.instructions ? `Note: ${order.instructions}` : '',
    ``,
    `*Items Ordered:*`,
    itemLines,
    ``,
    `*Billing Summary:*`,
    `Subtotal: ৳${order.subtotal.toLocaleString()}`,
    order.discount > 0
      ? `Discount${order.couponCode ? ` (${order.couponCode})` : ''}: -৳${order.discount.toLocaleString()}`
      : '',
    `Delivery Charge: ${order.deliveryCharge === 0 ? 'FREE' : `৳${order.deliveryCharge.toLocaleString()}`}`,
    `*Grand Total: ৳${order.total.toLocaleString()}*`,
    `Payment: ${order.paymentMethod.toUpperCase()} (${order.paymentStatus})${
      order.paymentTxId ? ` · TxID: ${order.paymentTxId}` : ''
    }`,
    order.consignmentId
      ? `Courier: ${order.courierName || 'Assigned'} · CN: ${order.consignmentId}`
      : '',
    ``,
    `Track Live Order: ${baseOrigin}/?track=${encodeURIComponent(order.orderCode)}`,
  ];

  return lines.filter((l) => l !== '').join('\n');
}

export function buildWhatsAppSendUrl(phone: string | undefined, message: string): string {
  const num = normalizeBDWhatsAppNumber(phone);
  if (!num) return '';
  return `https://wa.me/${num}?text=${encodeURIComponent(message)}`;
}

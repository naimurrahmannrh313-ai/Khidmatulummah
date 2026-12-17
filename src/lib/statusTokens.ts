import type { OrderStatus } from '../types.ts';

export type SemanticStatusTone = 'complete' | 'pending' | 'progress' | 'cancel' | 'neutral';

export function resolveOrderStatusTone(status?: string): SemanticStatusTone {
  const s = String(status || '').trim().toLowerCase();
  if (
    ['delivered', 'complete', 'completed', 'done', 'paid', 'approved', 'active', 'verified'].includes(
      s
    )
  ) {
    return 'complete';
  }
  if (
    ['cancelled', 'canceled', 'cancel', 'returned', 'refunded', 'payment failed', 'failed', 'rejected', 'out of stock', 'suspended'].includes(
      s
    )
  ) {
    return 'cancel';
  }
  if (
    ['order placed', 'pending confirmation', 'pending', 'queued', 'paused'].includes(s)
  ) {
    return 'pending';
  }
  if (
    ['confirmed', 'processing', 'packaging', 'ready for shipment', 'shipped', 'out for delivery', 'in progress', 'low stock'].includes(
      s
    )
  ) {
    return 'progress';
  }
  return 'neutral';
}

export function getStatusPillClasses(tone: SemanticStatusTone): string {
  switch (tone) {
    case 'complete':
      return 'ku-status-pill ku-status-complete';
    case 'pending':
      return 'ku-status-pill ku-status-pending';
    case 'progress':
      return 'ku-status-pill ku-status-progress';
    case 'cancel':
      return 'ku-status-pill ku-status-cancel';
    default:
      return 'ku-status-pill ku-status-neutral';
  }
}

export function getOrderStatusLabelBn(status: OrderStatus | string): string {
  const map: Record<string, string> = {
    'Order Placed': 'অর্ডার সম্পন্ন',
    'Pending Confirmation': 'অপেক্ষমান (Pending)',
    Confirmed: 'নিশ্চিত হয়েছে',
    Processing: 'প্রস্তুত হচ্ছে',
    Packaging: 'প্যাকেজিং চলছে',
    'Ready for Shipment': 'পাঠানোর জন্য প্রস্তুত',
    Shipped: 'কুরিয়ারে পাঠানো হয়েছে',
    'Out for Delivery': 'ডেলিভারির পথে',
    Delivered: 'ডেলিভারি সম্পন্ন',
    Cancelled: 'বাতিল হয়েছে',
    Returned: 'রিটার্ন হয়েছে',
    Refunded: 'রিফান্ড সম্পন্ন',
    'Payment Failed': 'পেমেন্ট ব্যর্থ',
  };
  return map[status] || status;
}

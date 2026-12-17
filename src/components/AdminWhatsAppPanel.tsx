import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BellOff,
  Bot,
  Camera,
  Check,
  CheckCheck,
  ChevronDown,
  Clock,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  ListChecks,
  Lock,
  LogOut,
  MessageCircle,
  MessageSquarePlus,
  Moon,
  MoreVertical,
  PackageCheck,
  Pin,
  Plus,
  QrCode,
  RefreshCw,
  Reply,
  Search,
  Send,
  Settings2,
  ShoppingBag,
  Smile,
  Sparkles,
  Star,
  Sun,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { BANGLADESH_DISTRICTS } from '../data/bangladeshLocations.ts';
import { DEFAULT_WHATSAPP_TEMPLATES, SEED_PRODUCTS } from '../data/seedCatalog.ts';
import { auth } from '../lib/firebase.ts';
import {
  logAdminActivity,
  placeCustomerOrder,
  saveSettingsAdmin,
  updateOrderStatusAdmin,
} from '../lib/firestoreStore.ts';
import {
  buildWhatsAppCatalogMessage,
  buildWhatsAppOrderFormTemplate,
  computeCouponDiscountForOrder,
  computeDeliveryChargeForDistrict,
  parseWhatsAppOrderMessage,
  type ParsedChatOrderItem,
} from '../lib/whatsappChatOrderParser.ts';
import {
  buildFullOrderWhatsAppText,
  buildWhatsAppSendUrl,
  normalizeBDWhatsAppNumber,
} from '../lib/whatsappOrderFormatter.ts';
import type {
  Coupon,
  CustomerProfile,
  Order,
  OrderStatus,
  Product,
  StoreSettings,
  WhatsAppMessageTemplates,
} from '../types.ts';

interface AdminWhatsAppPanelProps {
  orders: Order[];
  customers?: CustomerProfile[];
  products?: Product[];
  coupons?: Coupon[];
  settings: StoreSettings;
  initialOrderId?: string;
}

interface WhatsAppChatOrderDraft {
  id: string;
  chatId: string;
  jid: string;
  phone: string;
  senderName: string;
  rawMessage: string;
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
  intent: 'order_request' | 'catalog_inquiry';
  status: 'pending_review' | 'ready_for_website' | 'converted' | 'dismissed';
  convertedOrderCode?: string;
  createdAt: string;
}

interface DispatchLogItem {
  id: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  adminPhone: string;
  mode: 'baileys_live' | 'cloud_api' | 'wa_me_handoff';
  sentToCustomer: boolean;
  sentToAdmin: boolean;
  messagePreview: string;
  timestamp: string;
}

interface ChatBubbleReaction {
  emoji: string;
  sender: string;
  fromMe?: boolean;
}

interface ChatBubble {
  id: string;
  phone: string;
  jid?: string;
  direction: 'outbound' | 'inbound';
  senderName?: string;
  text: string;
  timestamp: string;
  mode: 'baileys_live' | 'cloud_api' | 'wa_me_handoff' | 'webhook' | 'manual_reply';
  waUrl?: string;
  webWaUrl?: string;
  orderCode?: string;
  waMessageId?: string;
  quotedMessageId?: string;
  quotedText?: string;
  quotedSender?: string;
  reactions?: ChatBubbleReaction[];
  isStarred?: boolean;
  mediaUrl?: string;
  mediaType?: 'image' | 'text';
  status?: 'sent' | 'delivered' | 'read';
}

interface LiveWaChat {
  id: string;
  jid: string;
  phone: string;
  name: string;
  isGroup: boolean;
  unreadCount: number;
  lastMessageText: string;
  lastTimestamp: number;
}

interface ChatThread {
  id: string;
  phone: string;
  jid?: string;
  isGroup?: boolean;
  displayName: string;
  district: string;
  address: string;
  orders: Order[];
  latestOrder?: Order;
  lastMessageText?: string;
  unreadCount?: number;
  hasLiveChat?: boolean;
  lastTimestamp: number;
}

function toMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'object' && val !== null && 'toMillis' in val) {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'string' || typeof val === 'number') {
    return new Date(val).getTime() || 0;
  }
  return 0;
}

const WA_AVATAR_PALETTES = [
  'bg-[#DFE5E7] text-[#54656F]',
  'bg-[#D9FDD3] text-[#075E54]',
  'bg-[#E7F3FF] text-[#0B5394]',
  'bg-[#FCE8E6] text-[#9E2A2B]',
  'bg-[#FEF3C7] text-[#92400E]',
  'bg-[#EDE9FE] text-[#5B21B6]',
];

function getWaAvatarClass(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return WA_AVATAR_PALETTES[Math.abs(hash) % WA_AVATAR_PALETTES.length];
}

function getWaDateKey(val: string | number): string {
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return 'Recent';
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function formatWaDayDivider(val: string | number): string {
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return 'Recent';
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yest = new Date(now.getTime() - 86_400_000);
  const yestKey = `${yest.getFullYear()}-${yest.getMonth()}-${yest.getDate()}`;
  const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  if (key === todayKey) return 'TODAY';
  if (key === yestKey) return 'YESTERDAY';
  return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase();
}

function highlightSearchToken(text: string, query?: string): React.ReactNode {
  const q = (query || '').trim();
  if (!q) return text;
  const lower = text.toLowerCase();
  const qLower = q.toLowerCase();
  const idx = lower.indexOf(qLower);
  if (idx === -1) return text;
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let matchIdx = idx;
  let key = 0;
  while (matchIdx !== -1) {
    if (matchIdx > cursor) parts.push(text.slice(cursor, matchIdx));
    parts.push(
      <mark key={`hl-${key++}`} className="bg-[#FEF08A] text-[#111B21] rounded-xs px-0.5">
        {text.slice(matchIdx, matchIdx + q.length)}
      </mark>
    );
    cursor = matchIdx + q.length;
    matchIdx = lower.indexOf(qLower, cursor);
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}

function renderWaInlineSegments(
  line: string,
  lineIdx: number,
  highlightQuery?: string
): React.ReactNode {
  const tokens = line.split(/(https?:\/\/[^\s]+|\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|`[^`\n]+`)/g);
  return tokens.map((tok, i) => {
    const key = `${lineIdx}-${i}`;
    if (!tok) return null;
    if (/^https?:\/\/[^\s]+$/.test(tok)) {
      return (
        <a
          key={key}
          href={tok}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#027EB5] underline break-all hover:text-[#015D87]"
        >
          {highlightSearchToken(tok, highlightQuery)}
        </a>
      );
    }
    if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
      return (
        <strong key={key} className="font-semibold">
          {highlightSearchToken(tok.slice(1, -1), highlightQuery)}
        </strong>
      );
    }
    if (tok.startsWith('_') && tok.endsWith('_') && tok.length > 2) {
      return (
        <em key={key} className="italic">
          {highlightSearchToken(tok.slice(1, -1), highlightQuery)}
        </em>
      );
    }
    if (tok.startsWith('~') && tok.endsWith('~') && tok.length > 2) {
      return (
        <del key={key} className="line-through opacity-80">
          {highlightSearchToken(tok.slice(1, -1), highlightQuery)}
        </del>
      );
    }
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return (
        <code key={key} className="px-1 py-0.5 rounded bg-black/5 font-mono text-[12px]">
          {highlightSearchToken(tok.slice(1, -1), highlightQuery)}
        </code>
      );
    }
    return <React.Fragment key={key}>{highlightSearchToken(tok, highlightQuery)}</React.Fragment>;
  });
}

function renderWaFormattedText(text: string, highlightQuery?: string): React.ReactNode {
  const lines = String(text || '').split('\n');
  return lines.map((line, idx) => (
    <React.Fragment key={idx}>
      {renderWaInlineSegments(line, idx, highlightQuery)}
      {idx < lines.length - 1 ? <br /> : null}
    </React.Fragment>
  ));
}

const WA_REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

const WA_EMOJI_GROUPS: Array<{ id: string; label: string; emojis: string[] }> = [
  {
    id: 'smileys',
    label: 'Smileys',
    emojis: ['😊', '😁', '😍', '🥰', '😂', '🤗', '😇', '🙂', '😉', '😎', '🤩', '🥳', '😌', '😋', '🥺', '🙏'],
  },
  {
    id: 'shop',
    label: 'Shop & Food',
    emojis: ['🍯', '🌴', '📦', '🚚', '🛒', '💰', '💵', '🧾', '🏷️', '🎁', '✅', '✨', '⭐', '🔥', '💯', '🇧🇩'],
  },
  {
    id: 'hands',
    label: 'Gestures',
    emojis: ['👍', '👌', '🤝', '👏', '🙌', '🫶', '💪', '☝️', '👉', '📞', '💬', '📍', '⏰', '🔔', '🎉', '❤️'],
  },
];

export const AdminWhatsAppPanel: React.FC<AdminWhatsAppPanelProps> = ({
  orders,
  customers = [],
  products = [],
  coupons = [],
  settings,
  initialOrderId,
}) => {
  const catalogProducts = useMemo(
    () => (products.length > 0 ? products : SEED_PRODUCTS).filter((p) => p.published !== false),
    [products]
  );

  const defaultBusinessNumber =
    settings.whatsappAutomation?.businessNumber ||
    settings.whatsappNumber ||
    '8801918335661';

  const initialWa = settings.whatsappAutomation || {
    connected: false,
    loginMethod: 'qr_pairing' as const,
    businessNumber: defaultBusinessNumber,
    phoneNumberId: '',
    wabaId: '',
    faceVerifiedAt: '',
    faceVerifiedBy: '',
    autoSendAdminOrder: true,
    autoSendCustomerReceipt: true,
    autoOpenOnCheckout: true,
  };

  // Top App Tab: 'login' (Scan QR) | 'messenger' (All Real-Time Chats) | 'automation' (Templates)
  const [activeTab, setActiveTab] = useState<'messenger' | 'login' | 'automation'>('login');

  // Settings & Pairing State
  const [waNumber, setWaNumber] = useState(defaultBusinessNumber);
  const [connected, setConnected] = useState(false);
  const [statusChecked, setStatusChecked] = useState(false);
  const [phoneNumberId] = useState(initialWa.phoneNumberId || '');
  const [wabaId] = useState(initialWa.wabaId || '');
  const [autoSendAdminOrder, setAutoSendAdminOrder] = useState(
    initialWa.autoSendAdminOrder ?? true
  );
  const [autoSendCustomerReceipt, setAutoSendCustomerReceipt] = useState(
    initialWa.autoSendCustomerReceipt ?? true
  );
  const [autoOpenOnCheckout, setAutoOpenOnCheckout] = useState(
    initialWa.autoOpenOnCheckout ?? true
  );
  const [templates, setTemplates] = useState<WhatsAppMessageTemplates>({
    ...DEFAULT_WHATSAPP_TEMPLATES,
    ...(initialWa.templates || {}),
  });
  const [selectedTemplateKey, setSelectedTemplateKey] =
    useState<keyof WhatsAppMessageTemplates>('shippedTracking');

  const [startingQr, setStartingQr] = useState(false);
  const autoSyncedScanRef = useRef(false);
  const autoStartedQrRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);
  const [cloudStatus, setCloudStatus] = useState<{
    cloudApiConfigured: boolean;
    accessTokenPresent: boolean;
    envPhoneIdPresent: boolean;
    hasCredentials?: boolean;
    webhookVerifyToken?: string;
    composingChatIds?: string[];
    session?: {
      loggedIn: boolean;
      businessNumber: string;
      loginMethod: 'qr_pairing' | 'phone_otp' | 'cloud_api';
      linkedDeviceName: string;
      loggedInBy: string;
      loggedInAt: string;
      sessionToken?: string;
    };
    liveSocket?: {
      status: 'idle' | 'connecting' | 'qr_ready' | 'open' | 'error';
      qr: string;
      qrGeneratedAt: string;
      pairingCode: string;
      connectedPhone: string;
      connectedName: string;
      lastError: string;
    };
    recentLogs: DispatchLogItem[];
  }>({
    cloudApiConfigured: false,
    accessTokenPresent: false,
    envPhoneIdPresent: false,
    hasCredentials: false,
    webhookVerifyToken: 'khidmatul-whatsapp-verify',
    composingChatIds: [],
    liveSocket: {
      status: 'idle',
      qr: '',
      qrGeneratedAt: '',
      pairingCode: '',
      connectedPhone: '',
      connectedName: '',
      lastError: '',
    },
    recentLogs: [],
  });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  // Embedded WhatsApp Messenger State
  const [chatSearch, setChatSearch] = useState('');
  const [chatFilter, setChatFilter] = useState<
    'all' | 'unread' | 'whatsapp' | 'requests' | 'orders' | 'groups' | 'starred'
  >('all');
  const [customChats, setCustomChats] = useState<Array<{ phone: string; name: string }>>([]);
  const [showNewChatForm, setShowNewChatForm] = useState(false);
  const [newChatPhone, setNewChatPhone] = useState('');
  const [newChatName, setNewChatName] = useState('');
  const [selectedChatId, setSelectedChatId] = useState('');
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [showOrderDrawer, setShowOrderDrawer] = useState(false);
  const [rightDrawer, setRightDrawer] = useState<'none' | 'search' | 'info'>('none');
  const [inChatSearch, setInChatSearch] = useState('');
  const [highlightedMsgId, setHighlightedMsgId] = useState('');
  const [showLeftMenu, setShowLeftMenu] = useState(false);
  const [showChatHeaderMenu, setShowChatHeaderMenu] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [emojiCategory, setEmojiCategory] = useState('smileys');
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showProductPhotoPicker, setShowProductPhotoPicker] = useState(false);
  const [queuedImageUrl, setQueuedImageUrl] = useState('');
  const [queuedImageLabel, setQueuedImageLabel] = useState('');
  const [replyingTo, setReplyingTo] = useState<ChatBubble | null>(null);
  const [activeReactionPickerMsgId, setActiveReactionPickerMsgId] = useState('');
  const [activeBubbleMenuMsgId, setActiveBubbleMenuMsgId] = useState('');
  const [activeRowMenuChatId, setActiveRowMenuChatId] = useState('');
  const [waDarkMode, setWaDarkMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('ku_wa_dark_mode') === '1';
    } catch {
      return false;
    }
  });
  const [pinnedChatIds, setPinnedChatIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('ku_wa_pinned_chats');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [mutedChatIds, setMutedChatIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('ku_wa_muted_chats');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [manualUnreadIds, setManualUnreadIds] = useState<string[]>([]);
  const [isScrolledUp, setIsScrolledUp] = useState(false);
  const [composerText, setComposerText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [persistedChats, setPersistedChats] = useState<ChatBubble[]>([]);
  const [liveWaChats, setLiveWaChats] = useState<LiveWaChat[]>([]);
  const [copiedId, setCopiedId] = useState('');
  const [dispatchingId, setDispatchingId] = useState('');
  const [pendingHandoffLink, setPendingHandoffLink] = useState<{
    waUrl: string;
    webWaUrl: string;
    label: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);
  const lastTypingSentAtRef = useRef<number>(0);

  // WhatsApp Chat Order System State
  const [chatOrderDrafts, setChatOrderDrafts] = useState<WhatsAppChatOrderDraft[]>([]);
  const [chatOrderBotEnabled, setChatOrderBotEnabled] = useState(true);
  const [autoConfirmCompleteChatOrders, setAutoConfirmCompleteChatOrders] = useState(true);
  const [togglingBot, setTogglingBot] = useState(false);
  const [showOrderBuilder, setShowOrderBuilder] = useState(false);
  const [resolvingDraftId, setResolvingDraftId] = useState('');
  const [orderDraftName, setOrderDraftName] = useState('');
  const [orderDraftPhone, setOrderDraftPhone] = useState('');
  const [orderDraftDistrict, setOrderDraftDistrict] = useState('Dhaka');
  const [orderDraftAddress, setOrderDraftAddress] = useState('');
  const [orderDraftNotes, setOrderDraftNotes] = useState('WhatsApp Chat Order');
  const [orderDraftPayment, setOrderDraftPayment] = useState<'cod' | 'bkash' | 'nagad' | 'rocket'>('cod');
  const [orderDraftPaid, setOrderDraftPaid] = useState(false);
  const [orderDraftStatus, setOrderDraftStatus] = useState<OrderStatus>('Confirmed');
  const [orderDraftCouponCode, setOrderDraftCouponCode] = useState('');
  const [orderDraftDiscount, setOrderDraftDiscount] = useState(0);
  const [orderDraftDeliveryOverride, setOrderDraftDeliveryOverride] = useState<number | null>(null);
  const [orderDraftItems, setOrderDraftItems] = useState<ParsedChatOrderItem[]>([]);
  const [orderDraftError, setOrderDraftError] = useState('');
  const [creatingOrder, setCreatingOrder] = useState(false);

  // Quick Inline Order Status Updater State
  const [quickStatusValue, setQuickStatusValue] = useState<OrderStatus>('Confirmed');
  const [quickCourier, setQuickCourier] = useState('');
  const [quickTrackingId, setQuickTrackingId] = useState('');
  const [updatingOrderStatus, setUpdatingOrderStatus] = useState(false);
  const [autoCheckingReply, setAutoCheckingReply] = useState(false);

  const isLiveLoggedIn = cloudStatus.liveSocket?.status === 'open';

  const syncConnectedFromLiveSocket = async (
    live: NonNullable<typeof cloudStatus.liveSocket>,
    sess?: typeof cloudStatus.session
  ) => {
    const realPhone =
      normalizeBDWhatsAppNumber(live.connectedPhone || sess?.businessNumber || waNumber) ||
      '8801918335661';
    setWaNumber(realPhone);
    setConnected(true);
    setActiveTab((prev) => (prev === 'automation' ? 'automation' : 'messenger'));
    if (autoSyncedScanRef.current) return;
    autoSyncedScanRef.current = true;
    try {
      await saveSettingsAdmin({
        ...settings,
        whatsappNumber: realPhone,
        whatsappAutomation: {
          connected: true,
          loginMethod: 'qr_pairing',
          businessNumber: realPhone,
          phoneNumberId: phoneNumberId.trim(),
          wabaId: wabaId.trim(),
          faceVerifiedAt: initialWa.faceVerifiedAt || '',
          faceVerifiedBy: initialWa.faceVerifiedBy || '',
          autoSendAdminOrder,
          autoSendCustomerReceipt,
          autoOpenOnCheckout,
          templates,
        },
      });
      await logAdminActivity(
        'WhatsApp QR Scan Connected',
        realPhone,
        `Linked live WhatsApp device (${live.connectedName || 'Phone'})`
      );
    } catch {
      // Ignore silent persistence error
    }
    setNotice(
      `WhatsApp connected (+${realPhone}${
        live.connectedName ? ` · ${live.connectedName}` : ''
      })! All real-time chats are now synced.`
    );
  };

  const loadWhatsAppStatus = async () => {
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const [statusResp, chatsResp, chatOrdersResp] = await Promise.all([
        fetch('/api/whatsapp/status', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/whatsapp/chats', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/whatsapp/chat-orders', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      if (statusResp.ok) {
        const data = (await statusResp.json()) as typeof cloudStatus;
        setCloudStatus(data);
        setStatusChecked(true);
        const liveStatus = data.liveSocket?.status;
        if (liveStatus === 'open' && data.liveSocket) {
          await syncConnectedFromLiveSocket(data.liveSocket, data.session);
        } else {
          setConnected(false);
          setActiveTab((prev) => (prev === 'messenger' ? 'login' : prev));
          if (
            !autoStartedQrRef.current &&
            !data.hasCredentials &&
            (liveStatus === 'idle' || liveStatus === 'error' || !liveStatus)
          ) {
            autoStartedQrRef.current = true;
            void startLiveWhatsAppQr({ forceNew: false });
          }
        }
      }
      if (chatsResp.ok) {
        const chatData = (await chatsResp.json()) as {
          messages?: ChatBubble[];
          chats?: LiveWaChat[];
        };
        if (Array.isArray(chatData.chats)) {
          setLiveWaChats(chatData.chats);
        }
        if (Array.isArray(chatData.messages)) {
          setPersistedChats(
            chatData.messages.map((m) => {
              const isNumericPhone = Boolean(m.phone) && !m.phone.includes('@');
              return {
                ...m,
                waUrl: isNumericPhone ? buildWhatsAppSendUrl(m.phone, m.text) : undefined,
                webWaUrl: isNumericPhone
                  ? `https://web.whatsapp.com/send?phone=${m.phone}&text=${encodeURIComponent(
                      m.text
                    )}`
                  : undefined,
              };
            })
          );
        }
      }
      if (chatOrdersResp.ok) {
        const orderQueueData = (await chatOrdersResp.json()) as {
          chatOrders?: WhatsAppChatOrderDraft[];
          chatOrderBotEnabled?: boolean;
          autoConfirmCompleteChatOrders?: boolean;
        };
        if (Array.isArray(orderQueueData.chatOrders)) {
          setChatOrderDrafts(orderQueueData.chatOrders);
        }
        if (typeof orderQueueData.chatOrderBotEnabled === 'boolean') {
          setChatOrderBotEnabled(orderQueueData.chatOrderBotEnabled);
        }
        if (typeof orderQueueData.autoConfirmCompleteChatOrders === 'boolean') {
          setAutoConfirmCompleteChatOrders(orderQueueData.autoConfirmCompleteChatOrders);
        }
      }
    } catch {
      // Ignore silent status error
    }
  };

  // Sync live website rates, combo boxes, coupons & delivery rates to server WhatsApp Chat Order Bot
  useEffect(() => {
    const syncCatalog = async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) return;
        await fetch('/api/whatsapp/catalog-sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            products: catalogProducts.map((p) => ({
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
    void syncCatalog();
  }, [catalogProducts, coupons, settings.deliveryZones, settings.freeDeliveryThreshold, settings.storeName]);

  const startLiveWhatsAppQr = async (options?: { forceNew?: boolean }) => {
    setStartingQr(true);
    autoSyncedScanRef.current = false;
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Admin login required.');
      const resp = await fetch('/api/whatsapp/qr/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          forceNew: Boolean(options?.forceNew),
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        liveSocket?: typeof cloudStatus.liveSocket;
        session?: typeof cloudStatus.session;
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(data.error || 'Could not start WhatsApp QR session.');
      }
      setCloudStatus((prev) => ({
        ...prev,
        liveSocket: data.liveSocket || prev.liveSocket,
        session: data.session || prev.session,
      }));
      if (data.liveSocket?.status === 'open') {
        await syncConnectedFromLiveSocket(data.liveSocket, data.session);
      } else if (data.liveSocket?.lastError) {
        setNotice(data.liveSocket.lastError);
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to start WhatsApp QR session.');
    } finally {
      setStartingQr(false);
    }
  };

  const handleLogoutWhatsApp = async () => {
    setSaving(true);
    setNotice('');
    autoSyncedScanRef.current = false;
    autoStartedQrRef.current = true;
    try {
      const token = await auth.currentUser?.getIdToken();
      if (token) {
        await fetch('/api/whatsapp/qr/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
      await saveSettingsAdmin({
        ...settings,
        whatsappAutomation: {
          connected: false,
          loginMethod: 'qr_pairing',
          businessNumber: normalizeBDWhatsAppNumber(waNumber) || waNumber,
          phoneNumberId: phoneNumberId.trim(),
          wabaId: wabaId.trim(),
          faceVerifiedAt: initialWa.faceVerifiedAt || '',
          faceVerifiedBy: initialWa.faceVerifiedBy || '',
          autoSendAdminOrder,
          autoSendCustomerReceipt,
          autoOpenOnCheckout,
          templates,
        },
      });
      setConnected(false);
      setLiveWaChats([]);
      setSelectedChatId('');
      setActiveTab('login');
      setNotice('WhatsApp logged out. Scan the QR code below to connect again.');
      await startLiveWhatsAppQr({ forceNew: true });
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not log out.');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    void loadWhatsAppStatus();
  }, []);

  useEffect(() => {
    const waitingForScan =
      !isLiveLoggedIn &&
      (cloudStatus.liveSocket?.status === 'qr_ready' ||
        cloudStatus.liveSocket?.status === 'connecting' ||
        cloudStatus.liveSocket?.status === 'idle');
    const pollMs = waitingForScan ? 2000 : isLiveLoggedIn && activeTab === 'messenger' ? 2500 : 10000;
    const timer = window.setInterval(() => {
      if (waitingForScan || activeTab === 'messenger') {
        void loadWhatsAppStatus();
      }
    }, pollMs);
    return () => window.clearInterval(timer);
  }, [activeTab, cloudStatus.liveSocket?.status, isLiveLoggedIn]);

  // Build unified real-time WhatsApp conversation list: All Live Phone Chats + Persisted Messages + Store Orders + Customers
  const chatThreads = useMemo<ChatThread[]>(() => {
    const map = new Map<string, ChatThread>();

    // 1. Real-time WhatsApp chats & groups synced from linked phone
    liveWaChats.forEach((wc) => {
      const id = wc.id || wc.phone || wc.jid;
      if (!id) return;
      map.set(id, {
        id,
        phone: wc.phone || '',
        jid: wc.jid,
        isGroup: wc.isGroup,
        displayName: wc.name || (wc.phone ? `+${wc.phone}` : wc.jid),
        district: wc.isGroup ? 'WhatsApp Group' : '',
        address: '',
        orders: [],
        lastMessageText: wc.lastMessageText || '',
        unreadCount: wc.unreadCount || 0,
        hasLiveChat: true,
        lastTimestamp: wc.lastTimestamp || 0,
      });
    });

    // 2. Ensure any persisted incoming/outbound message updates or creates a live thread immediately
    persistedChats.forEach((m) => {
      const id = m.phone || m.jid || '';
      if (!id) return;
      const ms = new Date(m.timestamp).getTime() || 0;
      const numericPhone = !id.includes('@') ? id : '';
      const existing = map.get(id);
      if (!existing) {
        map.set(id, {
          id,
          phone: numericPhone,
          jid: m.jid,
          isGroup: id.endsWith('@g.us'),
          displayName:
            (m.direction === 'inbound' && m.senderName) ||
            (numericPhone ? `+${numericPhone}` : id),
          district: '',
          address: '',
          orders: [],
          lastMessageText: m.text,
          unreadCount: 0,
          hasLiveChat: true,
          lastTimestamp: ms,
        });
      } else {
        if (m.jid && !existing.jid) existing.jid = m.jid;
        existing.hasLiveChat = true;
        if (ms >= existing.lastTimestamp) {
          existing.lastTimestamp = ms;
          if (m.text) existing.lastMessageText = m.text;
        }
        if (
          m.direction === 'inbound' &&
          m.senderName &&
          (existing.displayName.startsWith('+') || existing.displayName.includes('@'))
        ) {
          existing.displayName = m.senderName;
        }
      }
    });

    // 3. Attach Storefront Orders to matching phone numbers
    orders.forEach((ord) => {
      const phone = normalizeBDWhatsAppNumber(ord.phone);
      if (!phone) return;
      const ms = toMs(ord.createdAt);
      const existing = map.get(phone);
      if (!existing) {
        map.set(phone, {
          id: phone,
          phone,
          displayName: ord.customerName || `+${phone}`,
          district: ord.district || '',
          address: ord.address || '',
          orders: [ord],
          latestOrder: ord,
          lastTimestamp: ms,
        });
      } else {
        existing.orders.push(ord);
        if (!existing.latestOrder || ms >= toMs(existing.latestOrder.createdAt)) {
          existing.latestOrder = ord;
        }
        if (ms >= existing.lastTimestamp) {
          existing.lastTimestamp = ms;
        }
        if (existing.displayName.startsWith('+') && ord.customerName) {
          existing.displayName = ord.customerName;
        }
        existing.district = ord.district || existing.district;
        existing.address = ord.address || existing.address;
      }
    });

    // 4. Attach CRM Customers not yet in list
    customers.forEach((c) => {
      const phone = normalizeBDWhatsAppNumber(c.phone);
      if (!phone) return;
      const existing = map.get(phone);
      const primaryAddr = c.addresses?.[0];
      if (!existing) {
        map.set(phone, {
          id: phone,
          phone,
          displayName: c.name || c.email || `+${phone}`,
          district: primaryAddr?.district || '',
          address: primaryAddr?.address || '',
          orders: [],
          lastTimestamp: 0,
        });
      } else if (existing.displayName.startsWith('+') && c.name) {
        existing.displayName = c.name;
      }
    });

    // 5. Custom manually opened new chats
    customChats.forEach((cc) => {
      const phone = normalizeBDWhatsAppNumber(cc.phone);
      if (!phone || map.has(phone)) return;
      map.set(phone, {
        id: phone,
        phone,
        displayName: cc.name || `+${phone}`,
        district: 'New Chat',
        address: '',
        orders: [],
        hasLiveChat: true,
        lastTimestamp: Date.now(),
      });
    });

    return Array.from(map.values()).sort((a, b) => b.lastTimestamp - a.lastTimestamp);
  }, [liveWaChats, persistedChats, orders, customers, customChats]);

  // Select initial chat from initialOrderId or newest thread
  useEffect(() => {
    if (initialOrderId) {
      const matched = orders.find((o) => o.id === initialOrderId);
      const norm = normalizeBDWhatsAppNumber(matched?.phone);
      if (norm) {
        setSelectedChatId(norm);
        if (isLiveLoggedIn) setActiveTab('messenger');
        return;
      }
    }
    if (!selectedChatId && chatThreads.length > 0) {
      setSelectedChatId(chatThreads[0].id);
    }
  }, [initialOrderId, orders, chatThreads, selectedChatId, isLiveLoggedIn]);

  const pendingDraftsByThread = useMemo(() => {
    const map = new Map<string, WhatsAppChatOrderDraft[]>();
    chatOrderDrafts
      .filter((d) => d.status === 'pending_review' || d.status === 'ready_for_website')
      .forEach((d) => {
        const keys = [d.chatId, normalizeBDWhatsAppNumber(d.phone)].filter(Boolean);
        keys.forEach((k) => {
          const arr = map.get(k) || [];
          if (!arr.some((item) => item.id === d.id)) {
            arr.push(d);
            map.set(k, arr);
          }
        });
      });
    return map;
  }, [chatOrderDrafts]);

  useEffect(() => {
    try {
      window.localStorage.setItem('ku_wa_dark_mode', waDarkMode ? '1' : '0');
    } catch {
      // Ignore storage error
    }
  }, [waDarkMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem('ku_wa_pinned_chats', JSON.stringify(pinnedChatIds));
    } catch {
      // Ignore storage error
    }
  }, [pinnedChatIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem('ku_wa_muted_chats', JSON.stringify(mutedChatIds));
    } catch {
      // Ignore storage error
    }
  }, [mutedChatIds]);

  const togglePinChat = (chatId: string) => {
    setPinnedChatIds((prev) =>
      prev.includes(chatId) ? prev.filter((id) => id !== chatId) : [chatId, ...prev]
    );
  };

  const toggleMuteChat = (chatId: string) => {
    setMutedChatIds((prev) =>
      prev.includes(chatId) ? prev.filter((id) => id !== chatId) : [chatId, ...prev]
    );
  };

  const handleMarkChatReadState = async (thread: ChatThread, unread: boolean) => {
    setManualUnreadIds((prev) =>
      unread ? (prev.includes(thread.id) ? prev : [...prev, thread.id]) : prev.filter((id) => id !== thread.id)
    );
    setLiveWaChats((prev) =>
      prev.map((c) =>
        c.id === thread.id || c.phone === thread.phone || (thread.jid && c.jid === thread.jid)
          ? { ...c, unreadCount: unread ? Math.max(1, c.unreadCount || 1) : 0 }
          : c
      )
    );
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      await fetch('/api/whatsapp/mark-read', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ chatId: thread.id, jid: thread.jid, unread }),
      });
    } catch {
      // Ignore silent failure
    }
  };

  const filteredThreads = useMemo(() => {
    const list = chatThreads.filter((t) => {
      const effectiveUnread = (t.unreadCount || 0) > 0 || manualUnreadIds.includes(t.id);
      if (chatFilter === 'unread' && !effectiveUnread) {
        return false;
      }
      if (chatFilter === 'whatsapp' && !t.hasLiveChat) {
        return false;
      }
      if (chatFilter === 'orders' && t.orders.length === 0) {
        return false;
      }
      if (chatFilter === 'groups' && !t.isGroup) {
        return false;
      }
      if (
        chatFilter === 'requests' &&
        !pendingDraftsByThread.has(t.id) &&
        !(t.phone && pendingDraftsByThread.has(t.phone))
      ) {
        return false;
      }
      if (chatSearch.trim()) {
        const q = chatSearch.toLowerCase();
        const matchOrder = t.orders.some((o) => o.orderCode.toLowerCase().includes(q));
        return (
          t.displayName.toLowerCase().includes(q) ||
          t.phone.includes(q) ||
          t.id.toLowerCase().includes(q) ||
          (t.lastMessageText || '').toLowerCase().includes(q) ||
          matchOrder
        );
      }
      return true;
    });
    return [...list].sort((a, b) => {
      const aPin = pinnedChatIds.includes(a.id) ? 1 : 0;
      const bPin = pinnedChatIds.includes(b.id) ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;
      return b.lastTimestamp - a.lastTimestamp;
    });
  }, [chatThreads, chatFilter, chatSearch, pendingDraftsByThread, pinnedChatIds, manualUnreadIds]);

  const activeThread = useMemo(
    () => (selectedChatId ? chatThreads.find((t) => t.id === selectedChatId) || null : null),
    [chatThreads, selectedChatId]
  );

  const activeThreadPendingDrafts = useMemo(() => {
    if (!activeThread) return [];
    const list = [
      ...(pendingDraftsByThread.get(activeThread.id) || []),
      ...(activeThread.phone ? pendingDraftsByThread.get(activeThread.phone) || [] : []),
    ];
    const seen = new Set<string>();
    return list.filter((d) => {
      if (seen.has(d.id)) return false;
      seen.add(d.id);
      return true;
    });
  }, [activeThread, pendingDraftsByThread]);

  useEffect(() => {
    if (activeThread?.latestOrder) {
      setQuickStatusValue(activeThread.latestOrder.status);
      setQuickCourier(activeThread.latestOrder.courierName || '');
      setQuickTrackingId(activeThread.latestOrder.consignmentId || '');
    }
  }, [activeThread?.latestOrder?.id, activeThread?.latestOrder?.status]);

  // Merge persisted server chats + recent dispatch logs for the active conversation
  const activeChatBubbles = useMemo<ChatBubble[]>(() => {
    if (!activeThread) return [];
    const persistedForChat = persistedChats.filter(
      (b) =>
        b.phone === activeThread.id ||
        (activeThread.phone && b.phone === activeThread.phone) ||
        (activeThread.jid && b.jid === activeThread.jid)
    );
    const serverLogsAsBubbles: ChatBubble[] = activeThread.phone
      ? cloudStatus.recentLogs
          .filter((l) => normalizeBDWhatsAppNumber(l.customerPhone) === activeThread.phone)
          .map((l) => ({
            id: l.id,
            phone: activeThread.phone,
            direction: 'outbound' as const,
            senderName: settings.storeName,
            text: l.messagePreview,
            timestamp: l.timestamp,
            mode: l.mode,
            orderCode: l.orderCode,
            waUrl: buildWhatsAppSendUrl(activeThread.phone, l.messagePreview),
            webWaUrl: `https://web.whatsapp.com/send?phone=${activeThread.phone}&text=${encodeURIComponent(
              l.messagePreview
            )}`,
          }))
      : [];

    const merged = [...persistedForChat];
    for (const logBubble of serverLogsAsBubbles) {
      const alreadyExists = persistedForChat.some(
        (p) =>
          p.direction === 'outbound' &&
          p.orderCode === logBubble.orderCode &&
          Math.abs(new Date(p.timestamp).getTime() - new Date(logBubble.timestamp).getTime()) < 5000
      );
      if (!alreadyExists) {
        merged.push(logBubble);
      }
    }
    const seen = new Set<string>();
    return merged
      .filter((b) => {
        if (seen.has(b.id)) return false;
        seen.add(b.id);
        return true;
      })
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }, [activeThread, cloudStatus.recentLogs, persistedChats, settings.storeName]);

  useEffect(() => {
    if (activeTab === 'messenger' && isLiveLoggedIn) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeThread?.id, activeChatBubbles.length, activeTab, isLiveLoggedIn]);

  const handleSaveWhatsAppConfig = async (overrideConnected?: boolean) => {
    setSaving(true);
    setNotice('');
    try {
      const nextConnected = overrideConnected ?? isLiveLoggedIn;
      const cleanNum = normalizeBDWhatsAppNumber(waNumber) || waNumber.trim();
      await saveSettingsAdmin({
        ...settings,
        whatsappNumber: cleanNum,
        whatsappAutomation: {
          connected: nextConnected,
          loginMethod: 'qr_pairing',
          businessNumber: cleanNum,
          phoneNumberId: phoneNumberId.trim(),
          wabaId: wabaId.trim(),
          faceVerifiedAt: initialWa.faceVerifiedAt || '',
          faceVerifiedBy: initialWa.faceVerifiedBy || '',
          autoSendAdminOrder,
          autoSendCustomerReceipt,
          autoOpenOnCheckout,
          templates,
        },
      });
      setNotice('WhatsApp templates & automation rules saved!');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not save WhatsApp settings.');
    } finally {
      setSaving(false);
    }
  };

  const notifyTypingPresence = async (isTyping: boolean) => {
    if (!activeThread || !isLiveLoggedIn) return;
    const now = Date.now();
    if (isTyping && now - lastTypingSentAtRef.current < 2800) return;
    lastTypingSentAtRef.current = now;
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      await fetch('/api/whatsapp/typing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          jid: activeThread.jid,
          phone: activeThread.phone,
          isTyping,
        }),
      });
    } catch {
      // Ignore silent presence failure
    }
  };

  const handleReactToMessage = async (msg: ChatBubble, emoji: string) => {
    setActiveReactionPickerMsgId('');
    setActiveBubbleMenuMsgId('');
    setPersistedChats((prev) =>
      prev.map((m) => {
        if (m.id !== msg.id) return m;
        const list = Array.isArray(m.reactions) ? [...m.reactions] : [];
        const same = list.find((r) => r.fromMe && r.emoji === emoji);
        const filtered = list.filter((r) => !r.fromMe);
        if (!same && emoji) filtered.push({ emoji, sender: 'You', fromMe: true });
        return { ...m, reactions: filtered };
      })
    );
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      await fetch('/api/whatsapp/react', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          messageId: msg.id,
          waMessageId: msg.waMessageId,
          jid: msg.jid || activeThread?.jid,
          phone: msg.phone || activeThread?.phone,
          emoji,
          direction: msg.direction,
        }),
      });
    } catch {
      // Ignore reaction error
    }
  };

  const handleToggleStarMessage = async (msg: ChatBubble) => {
    setActiveBubbleMenuMsgId('');
    setPersistedChats((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, isStarred: !m.isStarred } : m))
    );
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      await fetch('/api/whatsapp/star', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ messageId: msg.id }),
      });
    } catch {
      // Ignore star error
    }
  };

  const handleDeleteMessage = async (msg: ChatBubble, forEveryone = false) => {
    setActiveBubbleMenuMsgId('');
    setPersistedChats((prev) => prev.filter((m) => m.id !== msg.id));
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      await fetch('/api/whatsapp/delete-message', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ messageId: msg.id, forEveryone }),
      });
    } catch {
      // Ignore delete error
    }
  };

  const scrollToMessageById = (targetId?: string) => {
    if (!targetId) return;
    const match = activeChatBubbles.find((b) => b.id === targetId || b.waMessageId === targetId);
    const domId = match ? `wa-msg-${match.id}` : `wa-msg-${targetId}`;
    const el = document.getElementById(domId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(match?.id || targetId);
      window.setTimeout(() => setHighlightedMsgId(''), 1500);
    }
  };

  const handleUploadImageFile = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (dataUrl) {
        setQueuedImageUrl(dataUrl);
        setQueuedImageLabel(file.name);
        setShowAttachMenu(false);
        setShowProductPhotoPicker(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSendWhatsAppMessage = async (
    targetPhoneOrId: string,
    customerName: string,
    text: string,
    orderCode = 'DIRECT',
    targetJid?: string,
    overrideImageUrl?: string
  ) => {
    const cleanText = text.trim();
    const imageToSend = overrideImageUrl || queuedImageUrl;
    const recipientKey = targetPhoneOrId || targetJid || '';
    if (!recipientKey || (!cleanText && !imageToSend)) return;
    const quoteSnapshot = replyingTo;
    const optimisticId = `optimistic-${Date.now()}`;
    setSendingMsg(true);
    setPendingHandoffLink(null);
    setShowEmojiPicker(false);
    setShowAttachMenu(false);
    setShowProductPhotoPicker(false);
    setComposerText('');
    setQueuedImageUrl('');
    setQueuedImageLabel('');
    setReplyingTo(null);
    void notifyTypingPresence(false);
    setPersistedChats((prev) => [
      ...prev,
      {
        id: optimisticId,
        phone: recipientKey,
        jid: targetJid,
        direction: 'outbound',
        senderName: 'Admin',
        text: cleanText || '[Photo]',
        timestamp: new Date().toISOString(),
        mode: 'baileys_live',
        orderCode,
        quotedMessageId: quoteSnapshot?.waMessageId || quoteSnapshot?.id,
        quotedText: quoteSnapshot?.text?.slice(0, 200),
        quotedSender: quoteSnapshot?.direction === 'outbound' ? 'You' : quoteSnapshot?.senderName || customerName,
        mediaUrl: imageToSend || undefined,
        mediaType: imageToSend ? 'image' : 'text',
        status: 'sent',
      },
    ]);
    try {
      const token = await auth.currentUser?.getIdToken();
      const resp = await fetch('/api/whatsapp/send-message', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          toPhone: targetPhoneOrId || undefined,
          toJid: targetJid || undefined,
          customerName,
          orderCode,
          message: cleanText,
          phoneNumberId,
          quotedMessageId: quoteSnapshot?.waMessageId,
          quotedFromMe: quoteSnapshot ? quoteSnapshot.direction === 'outbound' : undefined,
          quotedText: quoteSnapshot?.text?.slice(0, 200),
          quotedSender: quoteSnapshot
            ? quoteSnapshot.direction === 'outbound'
              ? 'You'
              : quoteSnapshot.senderName || customerName
            : undefined,
          imageUrl: imageToSend || undefined,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        mode?: 'baileys_live' | 'cloud_api' | 'wa_me_handoff';
        dispatchedViaLiveDevice?: boolean;
        dispatchedViaCloudApi?: boolean;
        waUrl?: string;
        webWaUrl?: string;
        chatItem?: ChatBubble;
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to send WhatsApp message.');
      }
      setPersistedChats((prev) =>
        prev.map((m) =>
          m.id === optimisticId
            ? {
                ...m,
                ...(data.chatItem || {}),
                id: data.chatItem?.id || `local-${Date.now()}`,
                mode: data.mode || 'baileys_live',
                waUrl: data.waUrl,
                webWaUrl: data.webWaUrl,
                status: 'delivered',
              }
            : m
        )
      );
      if (!data.dispatchedViaLiveDevice && !data.dispatchedViaCloudApi && data.waUrl && data.webWaUrl) {
        setPendingHandoffLink({
          waUrl: data.waUrl,
          webWaUrl: data.webWaUrl,
          label: `Message saved in chat for ${customerName}`,
        });
      }
      await loadWhatsAppStatus();
    } catch (err) {
      setPersistedChats((prev) => prev.filter((m) => m.id !== optimisticId));
      setComposerText(cleanText);
      if (imageToSend) setQueuedImageUrl(imageToSend);
      setNotice(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleAutoCheckReply = async (customText?: string) => {
    if (!activeThread || activeThread.isGroup) return;
    const latestUserMsg =
      customText ||
      [...activeChatBubbles]
        .reverse()
        .find((m) => m.direction === 'inbound' && m.text && !m.text.startsWith('['))?.text ||
      [...activeChatBubbles]
        .reverse()
        .find((m) => m.text && !m.text.startsWith('[') && !m.senderName?.includes('Auto-Reply'))
        ?.text;
    if (!latestUserMsg) {
      setNotice('No customer message found in this chat to auto-check.');
      return;
    }
    setAutoCheckingReply(true);
    setNotice('');
    try {
      const token = await auth.currentUser?.getIdToken();
      const resp = await fetch('/api/whatsapp/auto-check-reply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          chatId: activeThread.id,
          jid: activeThread.jid,
          phone: activeThread.phone,
          senderName: activeThread.displayName,
          messageText: latestUserMsg,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        replied?: boolean;
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(data.error || 'Auto-check failed.');
      }
      if (data.replied) {
        setNotice(`Auto-reply sent to ${activeThread.displayName} with live website rates!`);
      } else if (data.error) {
        setNotice(data.error);
      }
      await loadWhatsAppStatus();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not auto-check message.');
    } finally {
      setAutoCheckingReply(false);
    }
  };

  const handleManualDispatchOrder = async (order: Order, target: 'customer' | 'admin') => {
    setDispatchingId(`${order.id}-${target}`);
    setPendingHandoffLink(null);
    try {
      const resp = await fetch('/api/whatsapp/dispatch-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order,
          adminWhatsappNumber: waNumber,
          phoneNumberId,
          sendToAdmin: target === 'admin',
          sendToCustomer: target === 'customer',
          storeName: settings.storeName,
        }),
      });
      const data = (await resp.json()) as {
        dispatchedViaCloudApi?: boolean;
        customerWaUrl?: string;
        adminWaUrl?: string;
        formattedMessage?: string;
      };
      const targetUrl = target === 'customer' ? data.customerWaUrl : data.adminWaUrl;
      const phone =
        target === 'customer'
          ? normalizeBDWhatsAppNumber(order.phone)
          : normalizeBDWhatsAppNumber(waNumber);
      if (data.formattedMessage && phone) {
        setPersistedChats((prev) => [
          ...prev,
          {
            id: `disp-${Date.now()}`,
            phone,
            direction: 'outbound',
            senderName: settings.storeName,
            text: data.formattedMessage || '',
            timestamp: new Date().toISOString(),
            mode: data.dispatchedViaCloudApi ? 'cloud_api' : 'wa_me_handoff',
            waUrl: targetUrl,
            webWaUrl: `https://web.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(
              data.formattedMessage || ''
            )}`,
            orderCode: order.orderCode,
          },
        ]);
      }
      if (!data.dispatchedViaCloudApi && targetUrl && phone) {
        setPendingHandoffLink({
          waUrl: targetUrl,
          webWaUrl: `https://web.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(
            data.formattedMessage || ''
          )}`,
          label: `Full order receipt #${order.orderCode} ready for WhatsApp`,
        });
      }
      setNotice(
        data.dispatchedViaCloudApi
          ? `Full order details for #${order.orderCode} auto-sent via WhatsApp Cloud API!`
          : `Full order details for #${order.orderCode} added to chat — click Send in WhatsApp Web to open.`
      );
      await loadWhatsAppStatus();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to dispatch order.');
    } finally {
      setDispatchingId('');
    }
  };

  const applyTemplate = (
    templateType:
      | 'full_receipt'
      | 'confirmed'
      | 'shipped'
      | 'delivery'
      | 'payment'
      | 'catalog'
      | 'order_form'
  ) => {
    if (!activeThread) return;
    if (templateType === 'catalog') {
      setComposerText(
        buildWhatsAppCatalogMessage(
          catalogProducts,
          settings.storeName,
          settings.deliveryZones || [],
          settings.freeDeliveryThreshold ?? 2500,
          coupons
        )
      );
      return;
    }
    if (templateType === 'order_form') {
      setComposerText(buildWhatsAppOrderFormTemplate(settings.storeName));
      return;
    }
    const ord = activeThread.latestOrder;
    const name = activeThread.displayName;
    if (templateType === 'full_receipt' && ord) {
      setComposerText(buildFullOrderWhatsAppText(ord, settings.storeName));
      return;
    }
    if (!ord) {
      setComposerText(
        `Assalamu Alaikum ${name}, thank you for contacting ${settings.storeName}. How can we help you today?`
      );
      return;
    }
    if (templateType === 'confirmed') {
      setComposerText(
        `Assalamu Alaikum ${name},\nYour order *#${ord.orderCode}* (Total: ৳${ord.total.toLocaleString()}) at ${settings.storeName} is *Confirmed*! We are packing your pure organic items now.`
      );
    } else if (templateType === 'shipped') {
      setComposerText(
        `Assalamu Alaikum ${name},\nGreat news! Order *#${ord.orderCode}* has been handed to ${
          ord.courierName || 'our courier partner'
        }${ord.consignmentId ? ` (Tracking CN: *${ord.consignmentId}*)` : ''}.\nTrack live: ${
          window.location.origin
        }/?track=${encodeURIComponent(ord.orderCode)}`
      );
    } else if (templateType === 'delivery') {
      setComposerText(
        `Assalamu Alaikum ${name},\nYour ${settings.storeName} parcel (*#${ord.orderCode}*) is *Out for Delivery* today to ${ord.address}, ${ord.district}. Please keep ৳${
          ord.paymentStatus === 'paid' ? '0 (Paid)' : ord.total.toLocaleString()
        } ready.`
      );
    } else {
      setComposerText(
        `Assalamu Alaikum ${name},\nFriendly reminder for order *#${ord.orderCode}*: Total payable is *৳${ord.total.toLocaleString()}* (${ord.paymentMethod.toUpperCase()}). Let us know once completed!`
      );
    }
  };

  const openChatOrderBuilder = (opts?: {
    messageText?: string;
    draft?: WhatsAppChatOrderDraft;
  }) => {
    if (!activeThread) return;
    setOrderDraftError('');
    setOrderDraftDiscount(0);
    setOrderDraftDeliveryOverride(null);
    setOrderDraftPaid(false);
    setOrderDraftStatus('Confirmed');

    const defaultProd = catalogProducts[0];
    const defaultVar = defaultProd?.variants[0];
    const fallbackItem: ParsedChatOrderItem[] =
      defaultProd && defaultVar
        ? [
            {
              productId: defaultProd.id,
              productName: defaultProd.name,
              bengaliName: defaultProd.bengaliName || '',
              variantId: defaultVar.id,
              weight: defaultVar.weight,
              sku: defaultVar.sku || defaultProd.id,
              price: defaultVar.salePrice,
              quantity: 1,
              image: defaultProd.images?.[0] || '',
            },
          ]
        : [];

    if (opts?.draft) {
      const d = opts.draft;
      setResolvingDraftId(d.id);
      setOrderDraftName(d.parsedCustomerName || activeThread.displayName);
      setOrderDraftPhone(d.parsedPhone || activeThread.phone || '');
      setOrderDraftDistrict(d.parsedDistrict || activeThread.district || 'Dhaka');
      setOrderDraftAddress(d.parsedAddress || activeThread.address || '');
      setOrderDraftPayment(d.paymentMethod || 'cod');
      setOrderDraftCouponCode(d.parsedCouponCode || '');
      setOrderDraftDiscount(d.parsedDiscount || 0);
      setOrderDraftNotes('WhatsApp Chat Order');
      setOrderDraftItems(d.parsedItems.length > 0 ? d.parsedItems : fallbackItem);
      setShowOrderBuilder(true);
      return;
    }

    setResolvingDraftId('');
    const textToParse =
      opts?.messageText ||
      [...activeChatBubbles]
        .reverse()
        .find((b) => b.direction === 'inbound')?.text ||
      activeThread.lastMessageText ||
      '';

    const parsed = parseWhatsAppOrderMessage({
      message: textToParse,
      senderName: activeThread.displayName,
      senderPhone: activeThread.phone,
      products: catalogProducts,
      coupons,
    });

    setOrderDraftName(parsed.customerName || activeThread.displayName);
    setOrderDraftPhone(parsed.phone || activeThread.phone || '');
    setOrderDraftDistrict(parsed.district || activeThread.district || 'Dhaka');
    setOrderDraftAddress(parsed.address || activeThread.address || '');
    setOrderDraftPayment(parsed.paymentMethod || 'cod');
    setOrderDraftCouponCode(parsed.couponCode || '');
    setOrderDraftDiscount(parsed.discount || 0);
    setOrderDraftNotes(parsed.notes || 'WhatsApp Chat Order');
    setOrderDraftItems(parsed.items.length > 0 ? parsed.items : fallbackItem);
    setShowOrderBuilder(true);
  };

  const handleResolveChatOrderDraft = async (
    draftId: string,
    status: 'converted' | 'dismissed',
    convertedOrderCode?: string
  ) => {
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      await fetch(`/api/whatsapp/chat-orders/${encodeURIComponent(draftId)}/resolve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status, convertedOrderCode }),
      });
      setChatOrderDrafts((prev) =>
        prev.map((d) =>
          d.id === draftId ? { ...d, status, convertedOrderCode: convertedOrderCode || d.convertedOrderCode } : d
        )
      );
    } catch {
      // Ignore silent resolve failure
    }
  };

  const handleToggleChatOrderBot = async () => {
    setTogglingBot(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const nextVal = !chatOrderBotEnabled;
      const resp = await fetch('/api/whatsapp/chat-order-settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ chatOrderBotEnabled: nextVal }),
      });
      if (resp.ok) {
        setChatOrderBotEnabled(nextVal);
        setNotice(
          nextVal
            ? 'WhatsApp SMS Rate Bot enabled — customers asking prices or ordering via SMS get live website & box rates automatically.'
            : 'WhatsApp SMS Rate Bot paused — orders will still be captured in Order Requests.'
        );
      }
    } catch {
      // Ignore
    } finally {
      setTogglingBot(false);
    }
  };

  const handleToggleAutoConfirmChatOrders = async () => {
    setTogglingBot(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const nextVal = !autoConfirmCompleteChatOrders;
      const resp = await fetch('/api/whatsapp/chat-order-settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ autoConfirmCompleteChatOrders: nextVal }),
      });
      if (resp.ok) {
        setAutoConfirmCompleteChatOrders(nextVal);
        setNotice(
          nextVal
            ? 'Auto-Confirm ON — complete WhatsApp SMS orders (items + phone + address) automatically save to Website Orders.'
            : 'Auto-Confirm OFF — complete SMS orders stay in Order Requests for manual Admin confirmation.'
        );
      }
    } catch {
      // Ignore
    } finally {
      setTogglingBot(false);
    }
  };

  const orderBuilderSubtotal = useMemo(
    () => orderDraftItems.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0),
    [orderDraftItems]
  );

  const computedDeliveryInfo = useMemo(
    () =>
      computeDeliveryChargeForDistrict(
        orderDraftDistrict,
        Math.max(0, orderBuilderSubtotal - orderDraftDiscount),
        settings.deliveryZones || [],
        settings.freeDeliveryThreshold ?? 2500
      ),
    [orderDraftDistrict, orderBuilderSubtotal, orderDraftDiscount, settings.deliveryZones, settings.freeDeliveryThreshold]
  );

  const effectiveDeliveryCharge =
    orderDraftDeliveryOverride !== null ? orderDraftDeliveryOverride : computedDeliveryInfo.deliveryCharge;
  const orderBuilderTotal = Math.max(
    0,
    orderBuilderSubtotal - Math.max(0, orderDraftDiscount) + Math.max(0, effectiveDeliveryCharge)
  );

  const handleCreateWhatsAppChatOrder = async (sendReceiptOnWa: boolean) => {
    if (!activeThread) return;
    setOrderDraftError('');
    const cleanName = orderDraftName.trim();
    const cleanPhone = orderDraftPhone.trim();
    const cleanDistrict = orderDraftDistrict.trim() || 'Dhaka';
    const rawAddr = orderDraftAddress.trim();
    const cleanAddress = rawAddr.length >= 3 ? rawAddr : `${rawAddr ? `${rawAddr}, ` : ''}${cleanDistrict}`;

    if (cleanName.length < 1) {
      setOrderDraftError('Customer name is required.');
      return;
    }
    if (cleanPhone.length < 6) {
      setOrderDraftError('Valid customer phone number is required.');
      return;
    }
    if (orderDraftItems.length === 0) {
      setOrderDraftError('Add at least one product item.');
      return;
    }

    setCreatingOrder(true);
    try {
      const orderCode = `KU-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`;
      const paymentStatus: Order['paymentStatus'] = orderDraftPaid
        ? 'paid'
        : orderDraftPayment === 'cod'
          ? 'cod_pending'
          : 'pending';
      const actor = auth.currentUser?.email || 'Admin WhatsApp';

      const saved = await placeCustomerOrder({
        orderCode,
        userId: auth.currentUser?.uid || 'admin-whatsapp',
        customerName: cleanName.slice(0, 140),
        phone: cleanPhone.slice(0, 30),
        district: cleanDistrict.slice(0, 80),
        address: cleanAddress.slice(0, 400),
        instructions: orderDraftNotes.trim().slice(0, 400),
        deliveryZone: computedDeliveryInfo.deliveryZone.slice(0, 80),
        items: orderDraftItems.map((i) => ({
          productId: i.productId,
          productName: i.productName,
          bengaliName: i.bengaliName || '',
          variantId: i.variantId,
          weight: i.weight,
          sku: i.sku,
          price: Number(i.price || 0),
          quantity: Math.max(1, Number(i.quantity || 1)),
          image: i.image || '',
        })),
        subtotal: orderBuilderSubtotal,
        discount: Math.max(0, orderDraftDiscount),
        couponCode: orderDraftCouponCode.trim().slice(0, 40),
        deliveryCharge: Math.max(0, effectiveDeliveryCharge),
        total: orderBuilderTotal,
        paymentMethod: orderDraftPayment,
        paymentStatus,
        status: orderDraftStatus,
        statusHistory: [
          {
            status: orderDraftStatus,
            note: 'Order created directly inside WhatsApp Chat Order System',
            timestamp: new Date().toISOString(),
            actor,
          },
        ],
        internalNotes: 'WhatsApp Chat Order',
      });

      await logAdminActivity(
        'Create WhatsApp Chat Order',
        saved.orderCode,
        `${cleanName} (${cleanPhone}) · ৳${orderBuilderTotal}`
      );

      if (resolvingDraftId) {
        await handleResolveChatOrderDraft(resolvingDraftId, 'converted', saved.orderCode);
      }

      if (sendReceiptOnWa) {
        const receiptText = buildFullOrderWhatsAppText(saved, settings.storeName);
        await handleSendWhatsAppMessage(
          activeThread.phone || normalizeBDWhatsAppNumber(cleanPhone),
          cleanName,
          receiptText,
          saved.orderCode,
          activeThread.jid
        );
      }

      setShowOrderBuilder(false);
      setResolvingDraftId('');
      setNotice(
        sendReceiptOnWa
          ? `WhatsApp Chat Order #${saved.orderCode} created in Firestore & receipt sent to ${cleanName}!`
          : `WhatsApp Chat Order #${saved.orderCode} saved to Order Management!`
      );
    } catch (err) {
      setOrderDraftError(err instanceof Error ? err.message : 'Unable to create order.');
    } finally {
      setCreatingOrder(false);
    }
  };

  const handleQuickUpdateActiveOrder = async (notifyCustomer: boolean) => {
    const ord = activeThread?.latestOrder;
    if (!ord || !activeThread) return;
    setUpdatingOrderStatus(true);
    try {
      await updateOrderStatusAdmin(
        ord,
        quickStatusValue,
        `Updated from WhatsApp Chat (${quickStatusValue})`,
        {
          ...(quickCourier.trim() ? { courierName: quickCourier.trim() } : {}),
          ...(quickTrackingId.trim() ? { consignmentId: quickTrackingId.trim() } : {}),
        }
      );

      if (notifyCustomer) {
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        const statusMsg =
          quickStatusValue === 'Shipped'
            ? `Assalamu Alaikum ${ord.customerName},\nGreat news! Your order *#${ord.orderCode}* from ${settings.storeName} has been shipped via *${quickCourier.trim() || ord.courierName || 'Courier'}*${
                quickTrackingId.trim() || ord.consignmentId
                  ? ` (Tracking CN: *${quickTrackingId.trim() || ord.consignmentId}*)`
                  : ''
              }.\nTrack live: ${origin}/?track=${encodeURIComponent(ord.orderCode)}`
            : quickStatusValue === 'Delivered'
              ? `Assalamu Alaikum ${ord.customerName},\nYour ${settings.storeName} order *#${ord.orderCode}* has been *Delivered*! Thank you for choosing pure organic goodness.`
              : `Assalamu Alaikum ${ord.customerName},\nYour order *#${ord.orderCode}* (৳${ord.total.toLocaleString()}) at ${settings.storeName} is now *${quickStatusValue}*.`;

        await handleSendWhatsAppMessage(
          activeThread.phone || normalizeBDWhatsAppNumber(ord.phone),
          ord.customerName,
          statusMsg,
          ord.orderCode,
          activeThread.jid
        );
      }

      setNotice(
        notifyCustomer
          ? `Order #${ord.orderCode} updated to ${quickStatusValue} & customer notified on WhatsApp!`
          : `Order #${ord.orderCode} updated to ${quickStatusValue}.`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to update order status.');
    } finally {
      setUpdatingOrderStatus(false);
    }
  };

  const normalizedWa =
    normalizeBDWhatsAppNumber(cloudStatus.liveSocket?.connectedPhone || waNumber) ||
    '8801918335661';
  const activeCustomerWebWaUrl = activeThread?.phone
    ? `https://web.whatsapp.com/send?phone=${activeThread.phone}`
    : 'https://web.whatsapp.com';
  const orderThreadCount = chatThreads.filter((t) => t.orders.length > 0).length;
  const pendingRequestThreadCount = chatThreads.filter(
    (t) =>
      pendingDraftsByThread.has(t.id) || (t.phone && pendingDraftsByThread.has(t.phone))
  ).length;
  const unreadThreadCount = chatThreads.filter(
    (t) => (t.unreadCount || 0) > 0 || manualUnreadIds.includes(t.id)
  ).length;
  const groupThreadCount = chatThreads.filter((t) => t.isGroup).length;
  const starredMessagesAll = useMemo(
    () =>
      persistedChats
        .filter((m) => m.isStarred)
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
    [persistedChats]
  );

  // Authentic WhatsApp Color Tokens (Light vs Dark)
  const dk = waDarkMode;
  const surfaceMain = dk ? 'bg-[#111B21] text-[#E9EDEF]' : 'bg-white text-[#111B21]';
  const surfaceChrome = dk ? 'bg-[#202C33] text-[#E9EDEF]' : 'bg-[#F0F2F5] text-[#111B21]';
  const borderHairline = dk ? 'border-[#2A3942]' : 'border-[#E9EDEF]';
  const textMuted = dk ? 'text-[#8696A0]' : 'text-[#667781]';
  const iconMuted = dk ? 'text-[#AEBAC1] hover:bg-[#2A3942]' : 'text-[#54656F] hover:bg-[#E9EDEF]';
  const rowHover = dk ? 'hover:bg-[#202C33]' : 'hover:bg-[#F5F6F6]';
  const rowSelected = dk ? 'bg-[#2A3942]' : 'bg-[#F0F2F5]';
  const inputBg = dk ? 'bg-[#2A3942] text-[#E9EDEF] placeholder:text-[#8696A0]' : 'bg-white text-[#111B21] placeholder:text-[#667781]';

  return (
    <div className="space-y-3">
      {/* Compact Header Only When Not In Live WhatsApp Messenger View (QR Login or Order Templates) */}
      {(activeTab !== 'messenger' || !isLiveLoggedIn) && (
        <div className="bg-white border border-[#DCE4DF] rounded-xl px-5 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-full bg-[#00A884] text-white flex items-center justify-center shrink-0">
              <MessageCircle className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-[#111B21]">
                {activeTab === 'automation'
                  ? 'WhatsApp Order Templates & Automation'
                  : 'WhatsApp Web'}
              </h1>
              <p className="text-xs text-[#667781]">
                {isLiveLoggedIn
                  ? `Connected · +${normalizedWa}`
                  : 'Scan QR code with WhatsApp on your phone to open live chats'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isLiveLoggedIn && (
              <button
                type="button"
                onClick={() => setActiveTab('messenger')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#00A884] hover:bg-[#008F6F] text-white text-xs font-semibold whitespace-nowrap transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to WhatsApp Chats
              </button>
            )}
            {!isLiveLoggedIn && (
              <button
                type="button"
                onClick={() =>
                  setActiveTab((t) => (t === 'automation' ? 'login' : 'automation'))
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D1D7DB] text-xs font-semibold text-[#111B21] hover:bg-[#F0F2F5] whitespace-nowrap"
              >
                {activeTab === 'automation' ? (
                  <>
                    <QrCode className="h-3.5 w-3.5" />
                    QR Login
                  </>
                ) : (
                  <>
                    <Settings2 className="h-3.5 w-3.5" />
                    Order Templates
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {notice && (
        <div className="px-4 py-2.5 rounded-xl bg-[#E7FCE3] border border-[#00A884]/30 flex flex-wrap items-center justify-between gap-3 text-xs font-medium text-[#008069]">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice('')}
            className="text-[11px] font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {pendingHandoffLink && (
        <div className="px-4 py-2.5 rounded-xl bg-[#008069] text-white flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-medium">{pendingHandoffLink.label}</span>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={pendingHandoffLink.webWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#25D366] text-[#052E16] font-bold hover:opacity-95 whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Send in WhatsApp Web
            </a>
            <button
              type="button"
              onClick={() => setPendingHandoffLink(null)}
              className="p-1 rounded hover:bg-white/15"
              aria-label="Close handoff notice"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* SCAN QR LOGIN SCREEN (Shown exclusively whenever WhatsApp is not linked yet) */}
      {activeTab !== 'automation' && !isLiveLoggedIn && (
        <div className="bg-white border border-[#D1D7DB] rounded-2xl overflow-hidden shadow-xs grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#008069]">
                {!statusChecked || startingQr || cloudStatus.liveSocket?.status === 'connecting'
                  ? 'Connecting to WhatsApp Web...'
                  : cloudStatus.liveSocket?.qr
                    ? 'Live QR Ready · Scan Now'
                    : 'Preparing Scan QR...'}
              </p>

              <h2 className="text-2xl font-['Plus_Jakarta_Sans','Hind_Siliguri',sans-serif] font-bold text-[#111B21]">
                Use WhatsApp on {settings.storeName}
              </h2>
              <p className="text-xs sm:text-sm text-[#54656F] leading-relaxed">
                Scan the QR code with WhatsApp on your phone to load all real-time chats, live rate auto-replies, and chat order tools.
              </p>
            </div>

            <ol className="space-y-3 text-xs sm:text-sm text-[#111B21]">
              <li className="flex items-start gap-3">
                <span className="h-6 w-6 rounded-full bg-[#E7FCE3] text-[#008069] font-bold text-xs flex items-center justify-center shrink-0">
                  1
                </span>
                <span>
                  Open <strong>WhatsApp</strong> on your phone
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="h-6 w-6 rounded-full bg-[#E7FCE3] text-[#008069] font-bold text-xs flex items-center justify-center shrink-0">
                  2
                </span>
                <span>
                  Tap <strong>Menu (⋮)</strong> on Android or <strong>Settings</strong> on iPhone →{' '}
                  <strong>Linked Devices</strong>
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="h-6 w-6 rounded-full bg-[#E7FCE3] text-[#008069] font-bold text-xs flex items-center justify-center shrink-0">
                  3
                </span>
                <span>
                  Tap <strong>Link a Device</strong> and point your camera at this QR code
                </span>
              </li>
            </ol>

            {cloudStatus.liveSocket?.lastError && (
              <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                {cloudStatus.liveSocket.lastError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={startingQr}
                onClick={() => void startLiveWhatsAppQr({ forceNew: true })}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#00A884] hover:bg-[#008F6F] text-white text-xs font-bold transition-colors disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${startingQr ? 'animate-spin' : ''}`} />
                {startingQr ? 'Generating New QR...' : 'Refresh QR Code'}
              </button>
              <span className="text-[11px] text-[#667781]">
                End-to-end encrypted · Auto-detects login after scanning
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#008069] p-8 sm:p-10 flex flex-col items-center justify-center text-center gap-4">
            <div className="p-5 bg-white rounded-2xl shadow-lg">
              {cloudStatus.liveSocket?.qr ? (
                <QRCodeSVG
                  value={cloudStatus.liveSocket.qr}
                  size={236}
                  level="L"
                  fgColor="#111B21"
                />
              ) : (
                <div className="w-[236px] h-[236px] flex flex-col items-center justify-center text-center gap-3 text-[#008069] bg-[#F7FAF8] rounded-xl p-4">
                  <RefreshCw className="h-10 w-10 animate-spin text-[#00A884]" />
                  <p className="text-xs font-semibold leading-snug">
                    {cloudStatus.hasCredentials && cloudStatus.liveSocket?.status === 'connecting'
                      ? 'Reconnecting WhatsApp session...'
                      : 'Loading live WhatsApp Scan QR...'}
                  </p>
                </div>
              )}
            </div>
            <p className="text-xs font-medium text-[#D9FDD3]">
              WhatsApp → Linked Devices → Link a Device
            </p>
          </div>
        </div>
      )}

      {/* ORIGINAL WHATSAPP WEB FULL-APP CHROME */}
      {activeTab === 'messenger' && isLiveLoggedIn && (() => {
        const totalUnreadChats = unreadThreadCount;
        const composingIds = cloudStatus.composingChatIds || [];
        const isActiveComposing = Boolean(
          activeThread &&
            (sendingMsg ||
              composingIds.includes(activeThread.id) ||
              (activeThread.phone && composingIds.includes(activeThread.phone)))
        );
        const searchMatches = inChatSearch.trim()
          ? activeChatBubbles.filter((b) =>
              b.text.toLowerCase().includes(inChatSearch.trim().toLowerCase())
            )
          : [];
        const activeEmojiList =
          WA_EMOJI_GROUPS.find((g) => g.id === emojiCategory)?.emojis || WA_EMOJI_GROUPS[0].emojis;

        return (
          <div
            className={`border ${borderHairline} ${surfaceMain} rounded-xl overflow-hidden flex h-[720px] xl:h-[780px] shadow-sm select-none`}
            onClick={() => {
              if (activeBubbleMenuMsgId) setActiveBubbleMenuMsgId('');
              if (activeReactionPickerMsgId) setActiveReactionPickerMsgId('');
              if (activeRowMenuChatId) setActiveRowMenuChatId('');
            }}
          >
            {/* ZONE 1: Far-Left Native WhatsApp Navigation Rail */}
            <aside
              className={`hidden md:flex w-[62px] ${surfaceChrome} border-r ${borderHairline} flex-col items-center justify-between py-3 shrink-0`}
            >
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => setChatFilter('all')}
                  title="Chats"
                  className={`relative h-10 w-10 rounded-full flex items-center justify-center transition-colors ${
                    chatFilter === 'all' || chatFilter === 'unread' || chatFilter === 'groups'
                      ? dk
                        ? 'bg-[#2A3942] text-[#00A884]'
                        : 'bg-[#D9DBDF]/80 text-[#008069]'
                      : iconMuted
                  }`}
                >
                  <MessageCircle className="h-5 w-5" />
                  {totalUnreadChats > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#25D366] text-[#111B21] text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {totalUnreadChats > 99 ? '99+' : totalUnreadChats}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setChatFilter('requests')}
                  title="WhatsApp SMS Order Requests"
                  className={`relative h-10 w-10 rounded-full flex items-center justify-center transition-colors ${
                    chatFilter === 'requests'
                      ? dk
                        ? 'bg-[#2A3942] text-[#00A884]'
                        : 'bg-[#D9DBDF]/80 text-[#008069]'
                      : iconMuted
                  }`}
                >
                  <Sparkles className="h-5 w-5" />
                  {pendingRequestThreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {pendingRequestThreadCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setChatFilter('orders')}
                  title="Website Orders"
                  className={`h-10 w-10 rounded-full flex items-center justify-center transition-colors ${
                    chatFilter === 'orders'
                      ? dk
                        ? 'bg-[#2A3942] text-[#00A884]'
                        : 'bg-[#D9DBDF]/80 text-[#008069]'
                      : iconMuted
                  }`}
                >
                  <ShoppingBag className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={() => setChatFilter('starred')}
                  title="Starred Messages"
                  className={`relative h-10 w-10 rounded-full flex items-center justify-center transition-colors ${
                    chatFilter === 'starred'
                      ? dk
                        ? 'bg-[#2A3942] text-[#00A884]'
                        : 'bg-[#D9DBDF]/80 text-[#008069]'
                      : iconMuted
                  }`}
                >
                  <Star className="h-5 w-5" />
                  {starredMessagesAll.length > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#00A884] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                      {starredMessagesAll.length}
                    </span>
                  )}
                </button>
              </div>

              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => setWaDarkMode((v) => !v)}
                  title={dk ? 'Switch to WhatsApp Light Mode' : 'Switch to WhatsApp Dark Mode'}
                  className={`h-10 w-10 rounded-full flex items-center justify-center transition-colors ${iconMuted}`}
                >
                  {dk ? <Sun className="h-5 w-5 text-[#FBBF24]" /> : <Moon className="h-5 w-5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('automation')}
                  title="Order Templates & Auto-Reply Rules"
                  className={`h-10 w-10 rounded-full flex items-center justify-center transition-colors ${iconMuted}`}
                >
                  <Settings2 className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (activeThread) setRightDrawer('info');
                  }}
                  title={`${cloudStatus.liveSocket?.connectedName || settings.storeName} (+${normalizedWa})`}
                  className="h-9 w-9 rounded-full bg-[#00A884] text-white font-bold text-xs flex items-center justify-center cursor-pointer"
                >
                  {(cloudStatus.liveSocket?.connectedName || 'KU').slice(0, 2).toUpperCase()}
                </button>
              </div>
            </aside>

            {/* ZONE 2: Left Chats List / Starred List Pane */}
            <div
              className={`w-full lg:w-[375px] border-r ${borderHairline} flex-col shrink-0 ${surfaceMain} ${
                mobileShowChat ? 'hidden lg:flex' : 'flex'
              }`}
            >
              {/* Authentic WhatsApp Chats Header */}
              <div className={`h-[60px] ${surfaceChrome} px-4 flex items-center justify-between gap-2 shrink-0 relative`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <h2 className="text-[20px] font-bold tracking-tight truncate">
                    {chatFilter === 'starred' ? 'Starred' : 'Chats'}
                  </h2>
                  <span className={`text-[11px] font-mono ${textMuted} hidden sm:inline tabular-nums`}>
                    +{normalizedWa}
                  </span>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewChatForm((v) => !v);
                      setShowLeftMenu(false);
                    }}
                    className={`h-9 w-9 rounded-full flex items-center justify-center transition-colors ${iconMuted}`}
                    title="New chat"
                    aria-label="New chat"
                  >
                    <MessageSquarePlus className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void loadWhatsAppStatus()}
                    className={`h-9 w-9 rounded-full flex items-center justify-center transition-colors ${iconMuted}`}
                    title="Sync messages"
                    aria-label="Sync messages"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowLeftMenu((v) => !v);
                      }}
                      className={`h-9 w-9 rounded-full flex items-center justify-center transition-colors ${iconMuted}`}
                      title="Menu"
                      aria-label="Menu"
                    >
                      <MoreVertical className="h-5 w-5" />
                    </button>

                    {showLeftMenu && (
                      <div
                        className={`absolute right-0 top-11 z-40 w-60 rounded-lg shadow-xl border ${borderHairline} ${surfaceMain} py-1.5 text-[13px] animate-wa-pop`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setChatFilter('starred');
                            setShowLeftMenu(false);
                          }}
                          className={`w-full px-4 py-2.5 text-left flex items-center gap-3 ${rowHover}`}
                        >
                          <Star className="h-4 w-4 text-[#00A884]" />
                          Starred messages ({starredMessagesAll.length})
                        </button>
                        <button
                          type="button"
                          disabled={togglingBot}
                          onClick={() => {
                            void handleToggleChatOrderBot();
                            setShowLeftMenu(false);
                          }}
                          className={`w-full px-4 py-2.5 text-left flex items-center justify-between ${rowHover}`}
                        >
                          <span className="flex items-center gap-3">
                            <Bot className="h-4 w-4 text-[#00A884]" />
                            Auto-Reply Bot
                          </span>
                          <span className="text-[11px] font-bold text-[#00A884]">
                            {chatOrderBotEnabled ? 'ON' : 'OFF'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={togglingBot}
                          onClick={() => {
                            void handleToggleAutoConfirmChatOrders();
                            setShowLeftMenu(false);
                          }}
                          className={`w-full px-4 py-2.5 text-left flex items-center justify-between ${rowHover}`}
                        >
                          <span className="flex items-center gap-3">
                            <PackageCheck className="h-4 w-4 text-[#00A884]" />
                            Auto-Confirm SMS Order
                          </span>
                          <span className="text-[11px] font-bold text-[#00A884]">
                            {autoConfirmCompleteChatOrders ? 'ON' : 'OFF'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setWaDarkMode((v) => !v);
                            setShowLeftMenu(false);
                          }}
                          className={`w-full px-4 py-2.5 text-left flex items-center gap-3 ${rowHover}`}
                        >
                          {dk ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                          {dk ? 'Light appearance' : 'Dark appearance'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('automation');
                            setShowLeftMenu(false);
                          }}
                          className={`w-full px-4 py-2.5 text-left flex items-center gap-3 ${rowHover}`}
                        >
                          <Settings2 className="h-4 w-4" />
                          Order Templates &amp; Rules
                        </button>
                        <div className={`my-1 border-t ${borderHairline}`} />
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => {
                            setShowLeftMenu(false);
                            void handleLogoutWhatsApp();
                          }}
                          className={`w-full px-4 py-2.5 text-left flex items-center gap-3 text-rose-500 ${rowHover}`}
                        >
                          <LogOut className="h-4 w-4" />
                          Log out WhatsApp
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* New Chat Input Drawer */}
              {showNewChatForm && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const norm = normalizeBDWhatsAppNumber(newChatPhone);
                    if (!norm) return;
                    setCustomChats((prev) => [
                      { phone: norm, name: newChatName.trim() || `+${norm}` },
                      ...prev,
                    ]);
                    setSelectedChatId(norm);
                    setChatFilter('all');
                    setMobileShowChat(true);
                    setNewChatPhone('');
                    setNewChatName('');
                    setShowNewChatForm(false);
                  }}
                  className={`p-3 border-b ${borderHairline} ${dk ? 'bg-[#182229]' : 'bg-[#F7FAF8]'} space-y-2 text-xs animate-wa-pop`}
                >
                  <input
                    required
                    value={newChatPhone}
                    onChange={(e) => setNewChatPhone(e.target.value)}
                    placeholder="WhatsApp Number (017...)"
                    className={`w-full rounded-lg border ${borderHairline} ${inputBg} px-3 py-1.5 font-mono focus:outline-none focus:border-[#00A884]`}
                  />
                  <div className="flex gap-2">
                    <input
                      value={newChatName}
                      onChange={(e) => setNewChatName(e.target.value)}
                      placeholder="Contact Name (optional)"
                      className={`flex-1 rounded-lg border ${borderHairline} ${inputBg} px-3 py-1.5 focus:outline-none focus:border-[#00A884]`}
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded-lg bg-[#00A884] text-white font-semibold hover:bg-[#008F6F] whitespace-nowrap"
                    >
                      Chat
                    </button>
                  </div>
                </form>
              )}

              {/* Search Input & Authentic WhatsApp Filter Chips */}
              <div className={`px-3 py-2 border-b ${borderHairline} space-y-2 shrink-0`}>
                <div
                  className={`relative flex items-center ${dk ? 'bg-[#202C33]' : 'bg-[#F0F2F5]'} rounded-lg h-[36px] px-3`}
                >
                  {chatSearch ? (
                    <button
                      type="button"
                      onClick={() => setChatSearch('')}
                      className="text-[#00A884] mr-3 shrink-0"
                      aria-label="Clear search"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                  ) : (
                    <Search className={`h-4 w-4 ${textMuted} mr-3 shrink-0`} />
                  )}
                  <input
                    type="text"
                    value={chatSearch}
                    onChange={(e) => setChatSearch(e.target.value)}
                    placeholder="Search or start new chat"
                    className={`w-full bg-transparent text-[13px] ${dk ? 'text-[#E9EDEF] placeholder:text-[#8696A0]' : 'text-[#111B21] placeholder:text-[#667781]'} focus:outline-none`}
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {(
                    [
                      ['all', `All`],
                      ['unread', unreadThreadCount > 0 ? `Unread ${unreadThreadCount}` : 'Unread'],
                      ['requests', pendingRequestThreadCount > 0 ? `SMS Orders ${pendingRequestThreadCount}` : 'SMS Orders'],
                      ['orders', `Orders (${orderThreadCount})`],
                      ['groups', `Groups (${groupThreadCount})`],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setChatFilter(val)}
                      className={`px-3 py-1 rounded-full text-[12px] font-medium whitespace-nowrap transition-colors ${
                        chatFilter === val
                          ? dk
                            ? 'bg-[#0A332C] text-[#00A884]'
                            : 'bg-[#E7FCE3] text-[#008069]'
                          : dk
                            ? 'bg-[#202C33] text-[#8696A0] hover:bg-[#2A3942]'
                            : 'bg-[#F0F2F5] text-[#54656F] hover:bg-[#E9EDEF]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Left Pane Content: Either Starred Messages List or Chats List */}
              {chatFilter === 'starred' ? (
                <div className={`flex-1 overflow-y-auto divide-y ${borderHairline} wa-scrollbar`}>
                  <div className="px-4 py-2.5 flex items-center justify-between text-xs">
                    <span className={`font-semibold ${textMuted}`}>
                      Starred Messages ({starredMessagesAll.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setChatFilter('all')}
                      className="text-[#00A884] font-semibold hover:underline"
                    >
                      Back to Chats
                    </button>
                  </div>
                  {starredMessagesAll.map((sm) => {
                    const matchedThread = chatThreads.find(
                      (t) => t.id === sm.phone || (sm.jid && t.jid === sm.jid)
                    );
                    return (
                      <button
                        key={sm.id}
                        type="button"
                        onClick={() => {
                          if (matchedThread) {
                            setSelectedChatId(matchedThread.id);
                            setMobileShowChat(true);
                            window.setTimeout(() => scrollToMessageById(sm.id), 150);
                          }
                        }}
                        className={`w-full px-4 py-3 text-left space-y-1 transition-colors ${rowHover}`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#00A884] truncate">
                            {matchedThread?.displayName || sm.senderName || sm.phone}
                          </span>
                          <span className={`text-[11px] ${textMuted} tabular-nums`}>
                            {new Date(sm.timestamp).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="text-[13px] line-clamp-2 break-words">{sm.text}</p>
                      </button>
                    );
                  })}
                  {starredMessagesAll.length === 0 && (
                    <div className={`p-10 text-center text-xs ${textMuted} space-y-2`}>
                      <Star className="h-8 w-8 mx-auto opacity-40" />
                      <p>Hover any message bubble and click ⌄ → Star message to bookmark important orders or rates here.</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className={`flex-1 overflow-y-auto divide-y ${borderHairline} wa-scrollbar`}>
                  {filteredThreads.map((t) => {
                    const isSelected = activeThread?.id === t.id;
                    const ord = t.latestOrder;
                    const isPinned = pinnedChatIds.includes(t.id);
                    const isMuted = mutedChatIds.includes(t.id);
                    const isComposingRow =
                      composingIds.includes(t.id) ||
                      (t.phone ? composingIds.includes(t.phone) : false);
                    const hasPendingOrderReq =
                      pendingDraftsByThread.has(t.id) || (t.phone ? pendingDraftsByThread.has(t.phone) : false);
                    const previewText =
                      t.lastMessageText ||
                      (ord
                        ? `#${ord.orderCode} · ৳${ord.total.toLocaleString()} · ${ord.status}`
                        : t.phone
                          ? `+${t.phone}`
                          : 'WhatsApp Chat');
                    const timeLabel =
                      t.lastTimestamp > 0
                        ? new Date(t.lastTimestamp).toLocaleDateString() === new Date().toLocaleDateString()
                          ? new Date(t.lastTimestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : new Date(t.lastTimestamp).toLocaleDateString()
                        : '';
                    const unread = manualUnreadIds.includes(t.id)
                      ? Math.max(1, t.unreadCount || 1)
                      : t.unreadCount || 0;
                    const lastIsOutbound = persistedChats.some(
                      (m) =>
                        (m.phone === t.id || (t.jid && m.jid === t.jid)) &&
                        m.direction === 'outbound' &&
                        m.text === t.lastMessageText
                    );

                    return (
                      <div
                        key={t.id}
                        className={`group relative flex items-center transition-colors ${
                          isSelected ? rowSelected : rowHover
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedChatId(t.id);
                            setMobileShowChat(true);
                            setShowOrderDrawer(false);
                            setReplyingTo(null);
                            if (unread > 0) {
                              void handleMarkChatReadState(t, false);
                            }
                          }}
                          className="w-full h-[72px] px-3.5 flex items-center gap-3 text-left min-w-0"
                        >
                          <div
                            className={`h-12 w-12 rounded-full font-semibold text-sm flex items-center justify-center shrink-0 ${getWaAvatarClass(
                              t.displayName || t.id
                            )}`}
                          >
                            {t.isGroup ? (
                              <Users className="h-5 w-5" />
                            ) : (
                              t.displayName.slice(0, 2).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p
                                className={`text-[15px] truncate ${
                                  unread > 0 ? 'font-semibold' : 'font-normal'
                                }`}
                              >
                                {t.displayName}
                              </p>
                              {timeLabel && (
                                <span
                                  className={`text-[11px] shrink-0 tabular-nums ${
                                    unread > 0 ? 'text-[#25D366] font-semibold' : textMuted
                                  }`}
                                >
                                  {timeLabel}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center justify-between gap-2 mt-0.5">
                              <p
                                className={`text-[13px] truncate flex items-center gap-1 ${
                                  isComposingRow
                                    ? 'text-[#00A884] font-medium'
                                    : unread > 0
                                      ? dk
                                        ? 'text-[#E9EDEF] font-medium'
                                        : 'text-[#111B21] font-medium'
                                      : textMuted
                                }`}
                              >
                                {!isComposingRow && lastIsOutbound && (
                                  <CheckCheck className="h-3.5 w-3.5 text-[#53BDEB] shrink-0" />
                                )}
                                <span className="truncate">
                                  {isComposingRow ? 'typing...' : previewText}
                                </span>
                              </p>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {isMuted && <BellOff className={`h-3.5 w-3.5 ${textMuted}`} />}
                                {isPinned && <Pin className={`h-3.5 w-3.5 ${textMuted} rotate-45`} />}
                                {hasPendingOrderReq && (
                                  <span className="text-[11px] font-semibold text-amber-600">
                                    SMS
                                  </span>
                                )}
                                {unread > 0 && (
                                  <span className="h-5 min-w-[20px] px-1.5 rounded-full bg-[#25D366] text-[#111B21] text-[11px] font-bold flex items-center justify-center tabular-nums">
                                    {unread}
                                  </span>
                                )}
                              </div>
                            </div>
                            {ord && (
                              <p className="text-[11px] text-[#00A884] truncate">
                                #{ord.orderCode} · ৳{ord.total.toLocaleString()} · {ord.status}
                              </p>
                            )}
                          </div>
                        </button>

                        {/* Row Hover Quick Chevron Menu (Exact Original WhatsApp Web interaction) */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveRowMenuChatId((cur) => (cur === t.id ? '' : t.id));
                          }}
                          className={`opacity-0 group-hover:opacity-100 focus:opacity-100 absolute right-2 bottom-2 h-6 w-6 rounded-full flex items-center justify-center ${surfaceMain} shadow-xs ${textMuted} transition-opacity`}
                          aria-label="Chat options"
                        >
                          <ChevronDown className="h-4 w-4" />
                        </button>

                        {activeRowMenuChatId === t.id && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className={`absolute right-3 top-14 z-40 w-48 rounded-lg shadow-xl border ${borderHairline} ${surfaceMain} py-1 text-[13px] animate-wa-pop`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                togglePinChat(t.id);
                                setActiveRowMenuChatId('');
                              }}
                              className={`w-full px-4 py-2 text-left flex items-center gap-2.5 ${rowHover}`}
                            >
                              <Pin className="h-3.5 w-3.5" />
                              {isPinned ? 'Unpin chat' : 'Pin chat'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                toggleMuteChat(t.id);
                                setActiveRowMenuChatId('');
                              }}
                              className={`w-full px-4 py-2 text-left flex items-center gap-2.5 ${rowHover}`}
                            >
                              <BellOff className="h-3.5 w-3.5" />
                              {isMuted ? 'Unmute notifications' : 'Mute notifications'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void handleMarkChatReadState(t, unread === 0);
                                setActiveRowMenuChatId('');
                              }}
                              className={`w-full px-4 py-2 text-left flex items-center gap-2.5 ${rowHover}`}
                            >
                              <CheckCheck className="h-3.5 w-3.5" />
                              {unread > 0 ? 'Mark as read' : 'Mark as unread'}
                            </button>
                            {!t.isGroup && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedChatId(t.id);
                                  setActiveRowMenuChatId('');
                                  window.setTimeout(() => openChatOrderBuilder(), 50);
                                }}
                                className={`w-full px-4 py-2 text-left flex items-center gap-2.5 text-[#00A884] font-medium ${rowHover}`}
                              >
                                <ShoppingBag className="h-3.5 w-3.5" />
                                Create Order
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {filteredThreads.length === 0 && (
                    <div className={`p-8 text-center text-xs ${textMuted} space-y-2.5`}>
                      <p>No chats match your filter.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setChatFilter('all');
                          setChatSearch('');
                        }}
                        className="px-4 py-2 rounded-full bg-[#00A884] text-white font-semibold hover:bg-[#008F6F]"
                      >
                        Show All Chats
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* ZONE 3: Original WhatsApp Active Chat Area */}
            <div
              className={`flex-1 flex-col min-w-0 relative ${
                dk ? 'wa-chat-wallpaper-dark' : 'wa-chat-wallpaper'
              } ${mobileShowChat ? 'flex' : 'hidden lg:flex'}`}
            >
              {activeThread ? (
                <>
                  {/* Authentic WhatsApp Chat Header */}
                  <div
                    className={`h-[60px] ${surfaceChrome} border-b ${borderHairline} px-3 sm:px-4 flex items-center justify-between gap-2 shrink-0 relative`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => setMobileShowChat(false)}
                        className={`lg:hidden h-9 w-9 rounded-full flex items-center justify-center ${iconMuted}`}
                        aria-label="Back to chat list"
                      >
                        <ArrowLeft className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setRightDrawer((cur) => (cur === 'info' ? 'none' : 'info'))
                        }
                        className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-90 transition-opacity"
                        title="Click for Contact Info & Customer Orders"
                      >
                        <div
                          className={`h-10 w-10 rounded-full font-semibold text-xs flex items-center justify-center shrink-0 ${getWaAvatarClass(
                            activeThread.displayName || activeThread.id
                          )}`}
                        >
                          {activeThread.isGroup ? (
                            <Users className="h-4 w-4" />
                          ) : (
                            activeThread.displayName.slice(0, 2).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[15px] font-semibold truncate leading-tight">
                            {activeThread.displayName}
                          </p>
                          <p className="text-[12px] truncate leading-tight mt-0.5">
                            {isActiveComposing ? (
                              <span className="text-[#00A884] font-medium">typing...</span>
                            ) : (
                              <span className={textMuted}>
                                {activeThread.isGroup
                                  ? 'WhatsApp Group · tap for info'
                                  : activeThread.phone
                                    ? `+${activeThread.phone}`
                                    : activeThread.id}
                                {activeThread.district && !activeThread.isGroup
                                  ? ` · ${activeThread.district}`
                                  : ''}
                                {activeThread.orders.length > 0
                                  ? ` · ${activeThread.orders.length} order(s)`
                                  : ''}
                              </span>
                            )}
                          </p>
                        </div>
                      </button>
                    </div>

                    {/* Clean WhatsApp Web Header Actions + ⋮ More Menu */}
                    <div className="flex items-center gap-1 shrink-0">
                      {!activeThread.isGroup && (
                        <>
                          <button
                            type="button"
                            disabled={autoCheckingReply}
                            onClick={() => void handleAutoCheckReply()}
                            title="Check latest customer message and auto-reply with website rates"
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-60 ${
                              dk
                                ? 'bg-[#0A332C] text-[#00A884] hover:bg-[#0D4239]'
                                : 'bg-[#E7FCE3] text-[#008069] hover:bg-[#D5F7CE]'
                            }`}
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">
                              {autoCheckingReply ? 'Checking...' : 'Auto-Check'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openChatOrderBuilder()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00A884] hover:bg-[#008F6F] text-white text-xs font-semibold whitespace-nowrap transition-colors"
                          >
                            <ShoppingBag className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">+ Order</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setRightDrawer((cur) => (cur === 'search' ? 'none' : 'search'))
                        }
                        title="Search messages"
                        aria-label="Search messages"
                        className={`h-9 w-9 rounded-full flex items-center justify-center transition-colors ${
                          rightDrawer === 'search'
                            ? 'text-[#00A884] bg-black/5'
                            : iconMuted
                        }`}
                      >
                        <Search className="h-4.5 w-4.5" />
                      </button>

                      <div className="relative">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowChatHeaderMenu((v) => !v);
                          }}
                          title="More options"
                          aria-label="More options"
                          className={`h-9 w-9 rounded-full flex items-center justify-center transition-colors ${iconMuted}`}
                        >
                          <MoreVertical className="h-5 w-5" />
                        </button>

                        {showChatHeaderMenu && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className={`absolute right-0 top-11 z-40 w-56 rounded-lg shadow-xl border ${borderHairline} ${surfaceMain} py-1.5 text-[13px] animate-wa-pop`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setRightDrawer('info');
                                setShowChatHeaderMenu(false);
                              }}
                              className={`w-full px-4 py-2 text-left ${rowHover}`}
                            >
                              Contact info
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRightDrawer('search');
                                setShowChatHeaderMenu(false);
                              }}
                              className={`w-full px-4 py-2 text-left ${rowHover}`}
                            >
                              Search messages
                            </button>
                            {!activeThread.isGroup && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    applyTemplate('catalog');
                                    setShowChatHeaderMenu(false);
                                  }}
                                  className={`w-full px-4 py-2 text-left ${rowHover}`}
                                >
                                  Insert Website Rates
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    applyTemplate('order_form');
                                    setShowChatHeaderMenu(false);
                                  }}
                                  className={`w-full px-4 py-2 text-left ${rowHover}`}
                                >
                                  Insert SMS Order Format
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                toggleMuteChat(activeThread.id);
                                setShowChatHeaderMenu(false);
                              }}
                              className={`w-full px-4 py-2 text-left ${rowHover}`}
                            >
                              {mutedChatIds.includes(activeThread.id)
                                ? 'Unmute notifications'
                                : 'Mute notifications'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                togglePinChat(activeThread.id);
                                setShowChatHeaderMenu(false);
                              }}
                              className={`w-full px-4 py-2 text-left ${rowHover}`}
                            >
                              {pinnedChatIds.includes(activeThread.id) ? 'Unpin chat' : 'Pin chat'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void handleMarkChatReadState(activeThread, true);
                                setShowChatHeaderMenu(false);
                              }}
                              className={`w-full px-4 py-2 text-left ${rowHover}`}
                            >
                              Mark as unread
                            </button>
                            {activeThread.phone && (
                              <a
                                href={activeCustomerWebWaUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => setShowChatHeaderMenu(false)}
                                className={`block w-full px-4 py-2 text-left ${rowHover}`}
                              >
                                Open in WhatsApp Web
                              </a>
                            )}
                            <div className={`my-1 border-t ${borderHairline}`} />
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedChatId('');
                                setRightDrawer('none');
                                setShowChatHeaderMenu(false);
                              }}
                              className={`w-full px-4 py-2 text-left ${rowHover}`}
                            >
                              Close chat
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Compact Collapsible Order / SMS Request Context Bar */}
                  {(activeThreadPendingDrafts.length > 0 || activeThread.latestOrder) && (
                    <div
                      className={`${dk ? 'bg-[#182229]/95' : 'bg-white/95'} backdrop-blur-xs border-b ${borderHairline} px-4 py-2 shrink-0`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-[#00A884] truncate">
                            {activeThreadPendingDrafts.length > 0
                              ? activeThreadPendingDrafts[0].status === 'ready_for_website'
                                ? `Auto-Confirmed #${activeThreadPendingDrafts[0].convertedOrderCode || ''} · ৳${activeThreadPendingDrafts[0].parsedTotal.toLocaleString()}`
                                : `SMS Order Request · ৳${activeThreadPendingDrafts[0].parsedTotal.toLocaleString()}`
                              : activeThread.latestOrder
                                ? `Order #${activeThread.latestOrder.orderCode} · ${activeThread.latestOrder.status} · ৳${activeThread.latestOrder.total.toLocaleString()}`
                                : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {activeThreadPendingDrafts.length > 0 && (
                            <button
                              type="button"
                              onClick={() => openChatOrderBuilder({ draft: activeThreadPendingDrafts[0] })}
                              className="px-2.5 py-1 rounded-md bg-[#00A884] text-white text-[11px] font-semibold hover:bg-[#008F6F] whitespace-nowrap"
                            >
                              {activeThreadPendingDrafts[0].status === 'ready_for_website'
                                ? 'Edit Order'
                                : 'Confirm SMS Order'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setShowOrderDrawer((v) => !v)}
                            className={`px-2.5 py-1 rounded-md border ${borderHairline} ${surfaceChrome} text-[11px] font-medium whitespace-nowrap`}
                          >
                            {showOrderDrawer ? 'Hide Details' : 'Manage Order'}
                          </button>
                        </div>
                      </div>

                      {showOrderDrawer && (
                        <div className={`mt-2.5 pt-2.5 border-t ${borderHairline} space-y-2.5 animate-wa-pop`}>
                          {activeThreadPendingDrafts.map((draft) => (
                            <div
                              key={draft.id}
                              className="bg-amber-50/90 border border-amber-200 rounded-lg p-3 space-y-1.5 text-xs text-amber-950"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold">
                                  {draft.parsedCustomerName} · {draft.parsedPhone || activeThread.phone} ·{' '}
                                  {draft.parsedDistrict}
                                </span>
                                <span className="font-mono font-bold tabular-nums">
                                  ৳{draft.parsedTotal.toLocaleString()}
                                </span>
                              </div>
                              {draft.parsedItems.length > 0 && (
                                <p className="text-amber-900">
                                  {draft.parsedItems
                                    .map((i) => `${i.productName} (${i.weight} @ ৳${i.price}) × ${i.quantity}`)
                                    .join(', ')}
                                </p>
                              )}
                              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                <button
                                  type="button"
                                  onClick={() => openChatOrderBuilder({ draft })}
                                  className="px-3 py-1 rounded-md bg-[#008069] text-white font-semibold hover:bg-[#006B58]"
                                >
                                  Review &amp; Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleResolveChatOrderDraft(draft.id, 'dismissed')}
                                  className="px-3 py-1 rounded-md border border-amber-300 bg-white text-amber-900 font-medium hover:bg-amber-100"
                                >
                                  Dismiss
                                </button>
                              </div>
                            </div>
                          ))}

                          {activeThread.latestOrder && (
                            <div className={`${surfaceChrome} border ${borderHairline} rounded-lg p-3 space-y-2 text-xs`}>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-mono font-semibold">
                                  #{activeThread.latestOrder.orderCode} · {activeThread.latestOrder.address},{' '}
                                  {activeThread.latestOrder.district}
                                </span>
                                <span className={textMuted}>
                                  {activeThread.latestOrder.paymentMethod.toUpperCase()} ({activeThread.latestOrder.paymentStatus})
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <select
                                  value={quickStatusValue}
                                  onChange={(e) => setQuickStatusValue(e.target.value as OrderStatus)}
                                  className={`rounded-md border ${borderHairline} ${inputBg} px-2.5 py-1 text-xs font-medium`}
                                >
                                  {(
                                    [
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
                                    ] as OrderStatus[]
                                  ).map((st) => (
                                    <option key={st} value={st}>
                                      {st}
                                    </option>
                                  ))}
                                </select>
                                {(quickStatusValue === 'Shipped' || quickStatusValue === 'Out for Delivery') && (
                                  <>
                                    <input
                                      value={quickCourier}
                                      onChange={(e) => setQuickCourier(e.target.value)}
                                      placeholder="Courier (Pathao/Steadfast)"
                                      className={`w-36 rounded-md border ${borderHairline} ${inputBg} px-2.5 py-1 text-xs`}
                                    />
                                    <input
                                      value={quickTrackingId}
                                      onChange={(e) => setQuickTrackingId(e.target.value)}
                                      placeholder="Tracking CN"
                                      className={`w-28 rounded-md border ${borderHairline} ${inputBg} px-2.5 py-1 text-xs font-mono`}
                                    />
                                  </>
                                )}
                                <button
                                  type="button"
                                  disabled={updatingOrderStatus}
                                  onClick={() => void handleQuickUpdateActiveOrder(true)}
                                  className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-[#00A884] text-white font-semibold hover:bg-[#008F6F] disabled:opacity-50"
                                >
                                  <ListChecks className="h-3.5 w-3.5" />
                                  {updatingOrderStatus ? 'Updating...' : 'Update & Notify'}
                                </button>
                                <button
                                  type="button"
                                  disabled={dispatchingId === `${activeThread.latestOrder.id}-customer`}
                                  onClick={() =>
                                    void handleManualDispatchOrder(activeThread.latestOrder!, 'customer')
                                  }
                                  className="inline-flex items-center gap-1 px-3 py-1 rounded-md border border-[#00A884] text-[#00A884] font-semibold hover:bg-[#00A884]/10"
                                >
                                  <Send className="h-3 w-3" />
                                  Send Receipt
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Original WhatsApp Animated Message Timeline */}
                  <div
                    ref={timelineScrollRef}
                    onScroll={(e) => {
                      const el = e.currentTarget;
                      const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
                      setIsScrolledUp(distFromBottom > 140);
                    }}
                    className="flex-1 overflow-y-auto px-3 sm:px-8 py-4 wa-scrollbar relative select-text"
                  >
                    {activeChatBubbles.map((msg, idx) => {
                      const isInbound = msg.direction === 'inbound';
                      const prevMsg = idx > 0 ? activeChatBubbles[idx - 1] : null;
                      const curDateKey = getWaDateKey(msg.timestamp);
                      const prevDateKey = prevMsg ? getWaDateKey(prevMsg.timestamp) : '';
                      const showDateChip = idx === 0 || curDateKey !== prevDateKey;
                      const isFirstInGroup =
                        showDateChip || !prevMsg || prevMsg.direction !== msg.direction;
                      const isOptimistic = msg.id.startsWith('optimistic-');
                      const timeStr = new Date(msg.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      });
                      const reactions = msg.reactions || [];
                      const inboundBg = dk ? 'bg-[#202C33] text-[#E9EDEF]' : 'bg-white text-[#111B21]';
                      const outboundBg = dk ? 'bg-[#005C4B] text-[#E9EDEF]' : 'bg-[#D9FDD3] text-[#111B21]';
                      const inboundTailColor = dk ? 'text-[#202C33]' : 'text-white';
                      const outboundTailColor = dk ? 'text-[#005C4B]' : 'text-[#D9FDD3]';

                      return (
                        <React.Fragment key={msg.id}>
                          {showDateChip && (
                            <div className="flex justify-center my-3">
                              <span
                                className={`px-3 py-1 rounded-lg text-[11px] font-medium shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] ${
                                  dk ? 'bg-[#182229] text-[#8696A0]' : 'bg-white/95 text-[#54656F]'
                                }`}
                              >
                                {formatWaDayDivider(msg.timestamp)}
                              </span>
                            </div>
                          )}

                          <div
                            id={`wa-msg-${msg.id}`}
                            className={`flex ${isInbound ? 'justify-start' : 'justify-end'} ${
                              isFirstInGroup ? 'mt-2.5' : 'mt-[3px]'
                            } ${reactions.length > 0 ? 'mb-3.5' : ''} ${
                              isInbound ? 'animate-wa-in' : 'animate-wa-out'
                            }`}
                          >
                            <div
                              className={`group relative max-w-[85%] sm:max-w-[70%] rounded-lg px-3 py-1.5 text-[13.5px] leading-[19px] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] ${
                                isInbound
                                  ? `${inboundBg} ${isFirstInGroup ? 'rounded-tl-none' : ''}`
                                  : `${outboundBg} ${isFirstInGroup ? 'rounded-tr-none' : ''}`
                              } ${highlightedMsgId === msg.id ? 'wa-flash-highlight' : ''}`}
                            >
                              {/* Authentic WhatsApp Bubble SVG Tail */}
                              {isFirstInGroup && isInbound && (
                                <svg
                                  viewBox="0 0 8 13"
                                  width="8"
                                  height="13"
                                  className={`absolute -left-[7px] top-0 ${inboundTailColor} fill-current pointer-events-none`}
                                  aria-hidden="true"
                                >
                                  <path d="M1.533 3.568L8 12.193V1H2.812C1.042 1 .474 2.156 1.533 3.568z" />
                                </svg>
                              )}
                              {isFirstInGroup && !isInbound && (
                                <svg
                                  viewBox="0 0 8 13"
                                  width="8"
                                  height="13"
                                  className={`absolute -right-[7px] top-0 ${outboundTailColor} fill-current pointer-events-none`}
                                  aria-hidden="true"
                                >
                                  <path d="M5.188 1H0v11.193l6.467-8.625C7.526 2.156 6.958 1 5.188 1z" />
                                </svg>
                              )}

                              {/* Hover Floating Quick Action Controls: Quick React + Reply + Top-Right Chevron Menu */}
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className={`opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity absolute top-0 ${
                                  isInbound ? '-right-16' : '-left-16'
                                } flex items-center gap-1 z-10`}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveReactionPickerMsgId((cur) =>
                                      cur === msg.id ? '' : msg.id
                                    )
                                  }
                                  title="React"
                                  className={`h-7 w-7 rounded-full ${surfaceMain} shadow-sm border ${borderHairline} flex items-center justify-center ${textMuted} hover:text-[#00A884]`}
                                >
                                  <Smile className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReplyingTo(msg);
                                    composerInputRef.current?.focus();
                                  }}
                                  title="Reply"
                                  className={`h-7 w-7 rounded-full ${surfaceMain} shadow-sm border ${borderHairline} flex items-center justify-center ${textMuted} hover:text-[#00A884]`}
                                >
                                  <Reply className="h-3.5 w-3.5" />
                                </button>
                              </div>

                              {/* Top-Right WhatsApp Chevron Dropdown inside bubble */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveBubbleMenuMsgId((cur) =>
                                    cur === msg.id ? '' : msg.id
                                  );
                                  setActiveReactionPickerMsgId('');
                                }}
                                aria-label="Message menu"
                                className={`opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity absolute right-1 top-1 h-5 w-5 rounded-full flex items-center justify-center ${
                                  isInbound
                                    ? dk
                                      ? 'bg-[#202C33]/90 text-[#8696A0]'
                                      : 'bg-white/90 text-[#54656F]'
                                    : dk
                                      ? 'bg-[#005C4B]/90 text-[#8696A0]'
                                      : 'bg-[#D9FDD3]/90 text-[#54656F]'
                                }`}
                              >
                                <ChevronDown className="h-3.5 w-3.5" />
                              </button>

                              {/* WhatsApp Reaction Bar Popover */}
                              {activeReactionPickerMsgId === msg.id && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className={`absolute -top-11 ${
                                    isInbound ? 'left-0' : 'right-0'
                                  } z-30 flex items-center gap-1 px-2 py-1 rounded-full shadow-lg border ${borderHairline} ${surfaceMain} animate-wa-pop`}
                                >
                                  {WA_REACTION_EMOJIS.map((em) => (
                                    <button
                                      key={em}
                                      type="button"
                                      onClick={() => void handleReactToMessage(msg, em)}
                                      className="h-7 w-7 rounded-full hover:bg-black/10 text-base flex items-center justify-center transition-transform hover:scale-125"
                                    >
                                      {em}
                                    </button>
                                  ))}
                                </div>
                              )}

                              {/* Bubble Context Menu (Reply, React, Copy, Star, Auto-Check, +Order, Delete) */}
                              {activeBubbleMenuMsgId === msg.id && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className={`absolute top-6 ${
                                    isInbound ? 'left-2' : 'right-2'
                                  } z-40 w-44 rounded-lg shadow-xl border ${borderHairline} ${surfaceMain} py-1 text-[12.5px] animate-wa-pop`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReplyingTo(msg);
                                      setActiveBubbleMenuMsgId('');
                                      composerInputRef.current?.focus();
                                    }}
                                    className={`w-full px-3.5 py-1.5 text-left ${rowHover}`}
                                  >
                                    Reply
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveBubbleMenuMsgId('');
                                      setActiveReactionPickerMsgId(msg.id);
                                    }}
                                    className={`w-full px-3.5 py-1.5 text-left ${rowHover}`}
                                  >
                                    React
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void navigator.clipboard.writeText(msg.text);
                                      setActiveBubbleMenuMsgId('');
                                    }}
                                    className={`w-full px-3.5 py-1.5 text-left ${rowHover}`}
                                  >
                                    Copy
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleStarMessage(msg)}
                                    className={`w-full px-3.5 py-1.5 text-left ${rowHover}`}
                                  >
                                    {msg.isStarred ? 'Unstar message' : 'Star message'}
                                  </button>
                                  {isInbound && !activeThread.isGroup && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setActiveBubbleMenuMsgId('');
                                          void handleAutoCheckReply(msg.text);
                                        }}
                                        className={`w-full px-3.5 py-1.5 text-left text-[#00A884] font-medium ${rowHover}`}
                                      >
                                        Auto-Check &amp; Reply
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setActiveBubbleMenuMsgId('');
                                          openChatOrderBuilder({ messageText: msg.text });
                                        }}
                                        className={`w-full px-3.5 py-1.5 text-left text-[#00A884] font-medium ${rowHover}`}
                                      >
                                        + Create Order
                                      </button>
                                    </>
                                  )}
                                  <div className={`my-0.5 border-t ${borderHairline}`} />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleDeleteMessage(msg, !isInbound && Boolean(msg.waMessageId))
                                    }
                                    className={`w-full px-3.5 py-1.5 text-left text-rose-500 ${rowHover}`}
                                  >
                                    Delete
                                  </button>
                                </div>
                              )}

                              {isInbound && isFirstInGroup && activeThread.isGroup && (
                                <p className="text-[12px] font-semibold text-[#00A884] mb-0.5 pr-4">
                                  {msg.senderName || activeThread.displayName}
                                </p>
                              )}

                              {/* Quoted Reply Preview Inside Bubble */}
                              {msg.quotedText && (
                                <button
                                  type="button"
                                  onClick={() => scrollToMessageById(msg.quotedMessageId)}
                                  className={`w-full text-left rounded-md px-2.5 py-1.5 mb-1.5 flex items-stretch gap-2 ${
                                    dk ? 'bg-black/25' : 'bg-black/5'
                                  } hover:opacity-90`}
                                >
                                  <span className="w-[3px] rounded-full bg-[#00A884] shrink-0" />
                                  <div className="min-w-0 flex-1">
                                    <p className="text-[11px] font-semibold text-[#00A884] truncate">
                                      {msg.quotedSender || 'Message'}
                                    </p>
                                    <p className={`text-[12px] ${textMuted} line-clamp-2`}>
                                      {msg.quotedText}
                                    </p>
                                  </div>
                                </button>
                              )}

                              {/* Sent Image Attachment Inside Bubble */}
                              {msg.mediaUrl && (
                                <div className="mb-1.5 rounded-md overflow-hidden max-w-[260px] bg-black/5">
                                  <img
                                    src={msg.mediaUrl}
                                    alt={msg.text || 'WhatsApp photo'}
                                    referrerPolicy="no-referrer"
                                    className="w-full max-h-60 object-cover"
                                  />
                                </div>
                              )}

                              {msg.text !== '[Photo]' && (
                                <div className="break-words pr-3">
                                  {renderWaFormattedText(
                                    msg.text,
                                    rightDrawer === 'search' ? inChatSearch : ''
                                  )}
                                </div>
                              )}

                              <div
                                className={`flex items-center justify-end gap-1 mt-0.5 -mb-0.5 text-[10.5px] ${textMuted} tabular-nums`}
                              >
                                {msg.isStarred && <Star className="h-3 w-3 fill-current" />}
                                {msg.senderName?.includes('Auto-Reply') && (
                                  <span className="text-[10px] text-[#00A884] mr-0.5">Auto</span>
                                )}
                                <span>{timeStr}</span>
                                {!isInbound &&
                                  (isOptimistic ? (
                                    <Clock className="h-3 w-3" />
                                  ) : msg.status === 'read' ? (
                                    <CheckCheck className="h-3.5 w-3.5 text-[#53BDEB]" />
                                  ) : msg.mode === 'baileys_live' || msg.mode === 'cloud_api' ? (
                                    <CheckCheck className="h-3.5 w-3.5 text-[#53BDEB]" />
                                  ) : (
                                    <Check className="h-3.5 w-3.5" />
                                  ))}
                              </div>

                              {/* Authentic WhatsApp Reaction Pill Below Bubble */}
                              {reactions.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => void handleReactToMessage(msg, reactions[0]?.emoji || '')}
                                  className={`absolute -bottom-3 ${
                                    isInbound ? 'left-2' : 'right-2'
                                  } inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full ${surfaceMain} border ${borderHairline} shadow-xs text-[12px] leading-none`}
                                >
                                  {reactions.map((r, rIdx) => (
                                    <span key={`${r.emoji}-${rIdx}`}>{r.emoji}</span>
                                  ))}
                                  {reactions.length > 1 && (
                                    <span className={`text-[10px] ${textMuted} ml-0.5`}>
                                      {reactions.length}
                                    </span>
                                  )}
                                </button>
                              )}
                            </div>
                          </div>
                        </React.Fragment>
                      );
                    })}

                    {/* Authentic Animated WhatsApp Typing Bubble */}
                    {isActiveComposing && (
                      <div className="flex justify-start mt-2.5 animate-wa-pop">
                        <div
                          className={`${dk ? 'bg-[#202C33]' : 'bg-white'} rounded-lg px-3.5 py-2.5 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] flex items-center gap-1`}
                        >
                          <span className="h-2 w-2 rounded-full bg-[#00A884] wa-typing-dot" />
                          <span className="h-2 w-2 rounded-full bg-[#00A884] wa-typing-dot wa-typing-dot-2" />
                          <span className="h-2 w-2 rounded-full bg-[#00A884] wa-typing-dot wa-typing-dot-3" />
                        </div>
                      </div>
                    )}

                    {activeChatBubbles.length === 0 && (
                      <div className="flex justify-center py-8">
                        <span className="px-4 py-2 rounded-lg bg-[#FFF5C4] text-[12px] text-[#54656F] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] text-center max-w-md">
                          {activeThread.lastMessageText
                            ? `Latest snippet: "${activeThread.lastMessageText}" — reply below or click + to send Website Rates.`
                            : 'Messages sync live with WhatsApp. Type a message or click + to send Website Rates & Boxes.'}
                        </span>
                      </div>
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Floating Scroll-to-Bottom Button */}
                  {isScrolledUp && (
                    <button
                      type="button"
                      onClick={() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })}
                      className={`absolute right-5 bottom-[74px] z-20 h-10 w-10 rounded-full ${surfaceMain} ${textMuted} shadow-md border ${borderHairline} flex items-center justify-center animate-wa-pop`}
                      aria-label="Scroll to latest message"
                    >
                      <ChevronDown className="h-5 w-5" />
                    </button>
                  )}

                  {/* Quoted Reply Bar Above Composer */}
                  {replyingTo && (
                    <div
                      className={`${surfaceChrome} border-t ${borderHairline} px-4 py-2 flex items-center justify-between gap-3 animate-wa-pop shrink-0`}
                    >
                      <div
                        className={`flex-1 min-w-0 rounded-md px-3 py-1.5 flex items-stretch gap-2.5 ${
                          dk ? 'bg-[#111B21]' : 'bg-white'
                        }`}
                      >
                        <span className="w-[3px] rounded-full bg-[#00A884] shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[12px] font-semibold text-[#00A884] truncate">
                            {replyingTo.direction === 'outbound'
                              ? 'You'
                              : replyingTo.senderName || activeThread.displayName}
                          </p>
                          <p className={`text-[12px] ${textMuted} truncate`}>{replyingTo.text}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyingTo(null)}
                        className={`h-8 w-8 rounded-full flex items-center justify-center ${iconMuted}`}
                        aria-label="Cancel reply"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}

                  {/* Queued Photo Attachment Preview Bar */}
                  {queuedImageUrl && (
                    <div
                      className={`${surfaceChrome} border-t ${borderHairline} px-4 py-2 flex items-center justify-between gap-3 animate-wa-pop shrink-0`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={queuedImageUrl}
                          alt={queuedImageLabel || 'Queued photo'}
                          referrerPolicy="no-referrer"
                          className="h-12 w-12 rounded-lg object-cover border border-black/10 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">
                            {queuedImageLabel || 'Ready to send photo'}
                          </p>
                          <p className={`text-[11px] ${textMuted}`}>
                            Add an optional caption below and press Send
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setQueuedImageUrl('');
                          setQueuedImageLabel('');
                        }}
                        className={`h-8 w-8 rounded-full flex items-center justify-center ${iconMuted}`}
                        aria-label="Remove photo"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}

                  {/* Authentic WhatsApp Bottom Composer */}
                  <div className={`${surfaceChrome} border-t ${borderHairline} px-3 py-2.5 relative shrink-0`}>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadImageFile(f);
                        e.target.value = '';
                      }}
                    />

                    {/* Categorized Emoji Picker Popover */}
                    {showEmojiPicker && (
                      <div
                        className={`absolute left-3 bottom-16 z-30 w-72 ${surfaceMain} border ${borderHairline} rounded-2xl p-2.5 shadow-xl space-y-2 animate-wa-pop`}
                      >
                        <div className={`flex items-center gap-1 border-b ${borderHairline} pb-1.5`}>
                          {WA_EMOJI_GROUPS.map((g) => (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() => setEmojiCategory(g.id)}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                                emojiCategory === g.id
                                  ? 'bg-[#00A884] text-white'
                                  : `${textMuted} ${rowHover}`
                              }`}
                            >
                              {g.label}
                            </button>
                          ))}
                        </div>
                        <div className="grid grid-cols-8 gap-1">
                          {activeEmojiList.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => setComposerText((prev) => `${prev}${em}`)}
                              className={`h-8 w-8 rounded-lg ${rowHover} text-lg flex items-center justify-center transition-transform active:scale-90`}
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Floating WhatsApp '+' Attach & Quick Actions Popover */}
                    {showAttachMenu && (
                      <div
                        className={`absolute left-12 bottom-16 z-30 w-64 ${surfaceMain} border ${borderHairline} rounded-2xl p-2 shadow-xl space-y-1 animate-wa-pop`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setShowProductPhotoPicker((v) => !v);
                            setShowAttachMenu(false);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium ${rowHover} flex items-center gap-2.5`}
                        >
                          <Camera className="h-4 w-4 text-[#00A884]" />
                          <span>Send Product Photo + Price</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium ${rowHover} flex items-center gap-2.5`}
                        >
                          <ImageIcon className="h-4 w-4 text-[#0284C7]" />
                          <span>Upload Photo from Device</span>
                        </button>
                        <div className={`my-1 border-t ${borderHairline}`} />
                        {(
                          [
                            ['catalog', 'Send Website Rates & Boxes'],
                            ['order_form', 'Send SMS Order Format'],
                            ['full_receipt', 'Insert Full Order Details'],
                            ['confirmed', 'Order Confirmed Reply'],
                            ['shipped', 'Shipped + Tracking Reply'],
                            ['delivery', 'Out for Delivery Notice'],
                            ['payment', 'Payment Reminder'],
                          ] as const
                        ).map(([tplKey, tplLabel]) => (
                          <button
                            key={tplKey}
                            type="button"
                            onClick={() => {
                              applyTemplate(tplKey);
                              setShowAttachMenu(false);
                            }}
                            className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium ${rowHover} hover:text-[#00A884] transition-colors flex items-center justify-between`}
                          >
                            <span>{tplLabel}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Catalog Product Photo Picker */}
                    {showProductPhotoPicker && (
                      <div
                        className={`absolute left-12 bottom-16 z-30 w-72 max-h-72 overflow-y-auto ${surfaceMain} border ${borderHairline} rounded-2xl p-2.5 shadow-xl space-y-1.5 animate-wa-pop wa-scrollbar`}
                      >
                        <div className="flex items-center justify-between px-1 pb-1">
                          <span className="text-xs font-bold">Select Product Photo</span>
                          <button
                            type="button"
                            onClick={() => setShowProductPhotoPicker(false)}
                            className={textMuted}
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        {catalogProducts.slice(0, 12).map((prod) => {
                          const img = prod.images?.[0] || '';
                          const v0 = prod.variants[0];
                          return (
                            <button
                              key={prod.id}
                              type="button"
                              onClick={() => {
                                if (img) {
                                  setQueuedImageUrl(img);
                                  setQueuedImageLabel(prod.name);
                                }
                                const priceStr = prod.variants
                                  .map((v) => `${v.weight}: ৳${v.salePrice}`)
                                  .join(' | ');
                                setComposerText(`*${prod.name}*\n${priceStr}`);
                                setShowProductPhotoPicker(false);
                              }}
                              className={`w-full p-2 rounded-lg flex items-center gap-2.5 text-left ${rowHover}`}
                            >
                              {img ? (
                                <img
                                  src={img}
                                  alt={prod.name}
                                  referrerPolicy="no-referrer"
                                  className="h-9 w-9 rounded object-cover shrink-0"
                                />
                              ) : (
                                <div className="h-9 w-9 rounded bg-[#00A884]/15 flex items-center justify-center shrink-0">
                                  <ShoppingBag className="h-4 w-4 text-[#00A884]" />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold truncate">{prod.name}</p>
                                <p className={`text-[11px] ${textMuted} truncate`}>
                                  {v0 ? `${v0.weight} · ৳${v0.salePrice}` : ''}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSendWhatsAppMessage(
                          activeThread.phone,
                          activeThread.displayName,
                          composerText,
                          activeThread.latestOrder?.orderCode || 'DIRECT',
                          activeThread.jid
                        );
                      }}
                      className="flex items-end gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setShowEmojiPicker((v) => !v);
                          setShowAttachMenu(false);
                          setShowProductPhotoPicker(false);
                        }}
                        className={`h-10 w-10 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                          showEmojiPicker ? 'text-[#00A884]' : iconMuted
                        }`}
                        title="Emojis"
                        aria-label="Emojis"
                      >
                        <Smile className="h-5 w-5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowAttachMenu((v) => !v);
                          setShowEmojiPicker(false);
                          setShowProductPhotoPicker(false);
                        }}
                        className={`h-10 w-10 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                          showAttachMenu ? 'text-[#00A884]' : iconMuted
                        }`}
                        title="Attach & Templates"
                        aria-label="Attach"
                      >
                        <Plus
                          className={`h-5 w-5 transition-transform duration-200 ${
                            showAttachMenu ? 'rotate-45' : ''
                          }`}
                        />
                      </button>

                      <textarea
                        ref={composerInputRef}
                        rows={1}
                        value={composerText}
                        onChange={(e) => {
                          setComposerText(e.target.value);
                          if (e.target.value.trim()) {
                            void notifyTypingPresence(true);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            if (composerText.trim() || queuedImageUrl) {
                              void handleSendWhatsAppMessage(
                                activeThread.phone,
                                activeThread.displayName,
                                composerText,
                                activeThread.latestOrder?.orderCode || 'DIRECT',
                                activeThread.jid
                              );
                            }
                          }
                        }}
                        placeholder={queuedImageUrl ? 'Add a caption...' : 'Type a message'}
                        className={`flex-1 min-h-[40px] max-h-28 rounded-lg ${inputBg} px-3.5 py-2.5 text-[13.5px] leading-snug focus:outline-none resize-none wa-scrollbar`}
                      />

                      <button
                        type="submit"
                        disabled={sendingMsg || (!composerText.trim() && !queuedImageUrl)}
                        className="h-10 w-10 rounded-full bg-[#00A884] hover:bg-[#008F6F] active:scale-95 text-white flex items-center justify-center shrink-0 transition-all disabled:opacity-45"
                        aria-label="Send message"
                        title="Send"
                      >
                        <Send className="h-4 w-4 translate-x-[1px]" />
                      </button>
                    </form>
                  </div>
                </>
              ) : (
                /* Original WhatsApp Web Empty Splash Screen */
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
                  <div className="h-20 w-20 rounded-full bg-[#00A884]/15 text-[#00A884] flex items-center justify-center">
                    <MessageCircle className="h-10 w-10" />
                  </div>
                  <div className="space-y-1.5 max-w-md">
                    <h2 className="text-2xl font-normal tracking-tight">
                      {settings.storeName} WhatsApp Web
                    </h2>
                    <p className={`text-xs ${textMuted} leading-relaxed`}>
                      Send and receive WhatsApp messages, auto-reply with live website honey &amp; jaggery rates, and convert customer chats directly into website orders.
                    </p>
                  </div>
                  <div className={`flex items-center gap-1.5 text-[11px] ${textMuted} pt-4`}>
                    <Lock className="h-3.5 w-3.5" />
                    <span>Connected live to +{normalizedWa}</span>
                  </div>
                </div>
              )}
            </div>

            {/* ZONE 4: Authentic Slide-Over Right Drawers (Search Messages OR Contact Info) */}
            {rightDrawer !== 'none' && activeThread && (
              <aside
                className={`w-full sm:w-[340px] border-l ${borderHairline} ${surfaceMain} flex flex-col shrink-0 animate-wa-pop`}
              >
                <div className={`h-[60px] ${surfaceChrome} border-b ${borderHairline} px-4 flex items-center gap-3 shrink-0`}>
                  <button
                    type="button"
                    onClick={() => setRightDrawer('none')}
                    className={`h-8 w-8 rounded-full flex items-center justify-center ${iconMuted}`}
                    aria-label="Close drawer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                  <p className="text-[15px] font-semibold">
                    {rightDrawer === 'search' ? 'Search Messages' : 'Contact Info'}
                  </p>
                </div>

                {rightDrawer === 'search' ? (
                  <div className="flex-1 flex flex-col overflow-hidden">
                    <div className={`p-3 border-b ${borderHairline}`}>
                      <div className={`flex items-center ${surfaceChrome} rounded-lg h-9 px-3`}>
                        <Search className={`h-4 w-4 ${textMuted} mr-2.5 shrink-0`} />
                        <input
                          autoFocus
                          value={inChatSearch}
                          onChange={(e) => setInChatSearch(e.target.value)}
                          placeholder="Search in conversation..."
                          className="w-full bg-transparent text-xs focus:outline-none"
                        />
                        {inChatSearch && (
                          <button
                            type="button"
                            onClick={() => setInChatSearch('')}
                            className={textMuted}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className={`flex-1 overflow-y-auto divide-y ${borderHairline} wa-scrollbar`}>
                      {inChatSearch.trim() === '' ? (
                        <p className={`p-8 text-center text-xs ${textMuted}`}>
                          Search for messages in chat with {activeThread.displayName}.
                        </p>
                      ) : searchMatches.length === 0 ? (
                        <p className={`p-8 text-center text-xs ${textMuted}`}>
                          No matching messages found.
                        </p>
                      ) : (
                        searchMatches.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => scrollToMessageById(m.id)}
                            className={`w-full px-4 py-3 text-left space-y-1 ${rowHover}`}
                          >
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-[#00A884]">
                                {m.direction === 'outbound' ? 'You' : activeThread.displayName}
                              </span>
                              <span className={`${textMuted} tabular-nums`}>
                                {new Date(m.timestamp).toLocaleDateString()}
                              </span>
                            </div>
                            <p className="text-xs line-clamp-2 break-words">
                              {highlightSearchToken(m.text, inChatSearch)}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto wa-scrollbar divide-y divide-black/5">
                    <div className="p-6 flex flex-col items-center text-center gap-3">
                      <div
                        className={`h-24 w-24 rounded-full font-bold text-2xl flex items-center justify-center ${getWaAvatarClass(
                          activeThread.displayName || activeThread.id
                        )}`}
                      >
                        {activeThread.isGroup ? (
                          <Users className="h-10 w-10" />
                        ) : (
                          activeThread.displayName.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold">{activeThread.displayName}</h3>
                        <p className={`text-xs font-mono ${textMuted} mt-0.5`}>
                          {activeThread.phone ? `+${activeThread.phone}` : activeThread.id}
                        </p>
                        {activeThread.district && (
                          <p className={`text-xs ${textMuted} mt-0.5`}>{activeThread.district}</p>
                        )}
                      </div>

                      {!activeThread.isGroup && (
                        <div className="grid grid-cols-3 gap-2 w-full pt-2">
                          <button
                            type="button"
                            onClick={() => openChatOrderBuilder()}
                            className={`p-2 rounded-lg border ${borderHairline} ${rowHover} flex flex-col items-center gap-1 text-[11px] font-medium text-[#00A884]`}
                          >
                            <ShoppingBag className="h-4 w-4" />
                            <span>+ Order</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => applyTemplate('catalog')}
                            className={`p-2 rounded-lg border ${borderHairline} ${rowHover} flex flex-col items-center gap-1 text-[11px] font-medium text-[#00A884]`}
                          >
                            <ListChecks className="h-4 w-4" />
                            <span>Rates</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleAutoCheckReply()}
                            className={`p-2 rounded-lg border ${borderHairline} ${rowHover} flex flex-col items-center gap-1 text-[11px] font-medium text-[#00A884]`}
                          >
                            <Sparkles className="h-4 w-4" />
                            <span>Auto-Check</span>
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="p-4 space-y-2 text-xs">
                      <button
                        type="button"
                        onClick={() => togglePinChat(activeThread.id)}
                        className={`w-full px-3 py-2 rounded-lg flex items-center justify-between ${rowHover}`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Pin className="h-4 w-4 text-[#00A884]" />
                          Pin chat
                        </span>
                        <span className="font-semibold text-[#00A884]">
                          {pinnedChatIds.includes(activeThread.id) ? 'Pinned' : 'Off'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleMuteChat(activeThread.id)}
                        className={`w-full px-3 py-2 rounded-lg flex items-center justify-between ${rowHover}`}
                      >
                        <span className="flex items-center gap-2.5">
                          <BellOff className="h-4 w-4 text-[#00A884]" />
                          Mute notifications
                        </span>
                        <span className="font-semibold text-[#00A884]">
                          {mutedChatIds.includes(activeThread.id) ? 'Muted' : 'Off'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRightDrawer('search');
                        }}
                        className={`w-full px-3 py-2 rounded-lg flex items-center justify-between ${rowHover}`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Search className="h-4 w-4 text-[#00A884]" />
                          Search messages
                        </span>
                      </button>
                    </div>

                    <div className="p-4 space-y-2.5 text-xs">
                      <p className={`font-semibold ${textMuted}`}>
                        Orders ({activeThread.orders.length})
                      </p>
                      {activeThread.orders.slice(0, 5).map((ord) => (
                        <div
                          key={ord.id}
                          className={`p-3 rounded-lg border ${borderHairline} ${surfaceChrome} space-y-1.5`}
                        >
                          <div className="flex items-center justify-between font-mono font-bold">
                            <span>#{ord.orderCode}</span>
                            <span className="text-[#00A884] tabular-nums">
                              ৳{ord.total.toLocaleString()}
                            </span>
                          </div>
                          <p className={textMuted}>
                            {ord.status} · {ord.paymentMethod.toUpperCase()}
                          </p>
                          <button
                            type="button"
                            onClick={() => void handleManualDispatchOrder(ord, 'customer')}
                            className="text-[11px] font-semibold text-[#00A884] hover:underline"
                          >
                            Send Receipt on WhatsApp
                          </button>
                        </div>
                      ))}
                      {activeThread.orders.length === 0 && (
                        <p className={textMuted}>No storefront orders yet for this contact.</p>
                      )}
                    </div>
                  </div>
                )}
              </aside>
            )}
          </div>
        );
      })()}
      {/* Automation Tab follows */}

      {/* TAB 3: WHATSAPP ORDER AUTOMATION TEMPLATES, LIVE MOBILE PREVIEW & DISPATCH LOGS */}
      {activeTab === 'automation' && (() => {
        const templateMeta: Array<{
          key: keyof WhatsAppMessageTemplates;
          label: string;
          templateTitle: string;
        }> = [
          { key: 'orderPlaced', label: 'Order Placed', templateTitle: 'New Order Received Alert' },
          { key: 'orderConfirmed', label: 'Order Confirmed', templateTitle: 'Order Confirmation Alert' },
          { key: 'shippedTracking', label: 'Shipped with Tracking', templateTitle: 'Order Shipped Alert' },
          { key: 'deliveredReview', label: 'Delivered & Review', templateTitle: 'Delivery & Review Request' },
          { key: 'abandonedCart', label: 'Abandoned Cart Alert', templateTitle: 'Basket Recovery Reminder' },
        ];
        const activeMeta =
          templateMeta.find((m) => m.key === selectedTemplateKey) || templateMeta[2];
        const sampleOrder = orders[0];
        const previewMessage = (templates[selectedTemplateKey] || '')
          .replace(/\{customer_name\}/g, sampleOrder?.customerName || 'Rahima Akter')
          .replace(/\{order_id\}/g, sampleOrder?.orderCode || 'KU20261125')
          .replace(/\{amount\}/g, `৳${(sampleOrder?.total || 3340).toLocaleString()}`)
          .replace(/\{courier_name\}/g, sampleOrder?.courierName || 'Pathao')
          .replace(/\{tracking_no\}/g, sampleOrder?.consignmentId || 'PA123456789');

        const insertTag = (tag: string) => {
          setTemplates((prev) => ({
            ...prev,
            [selectedTemplateKey]: `${prev[selectedTemplateKey] || ''}${
              (prev[selectedTemplateKey] || '').endsWith(' ') ? '' : ' '
            }${tag}`,
          }));
        };

        return (
          <div className="space-y-5">
            {/* Blueprint Top Analytics Strip */}
            <div className="bg-white border border-[#DCE4DF] rounded-xl p-4 sm:p-5 grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <p className="text-[11px] font-medium text-[#64746B]">Messages Sent</p>
                <p className="text-xl font-mono font-bold text-[#142019] mt-0.5">
                  {(4820 + cloudStatus.recentLogs.length).toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#64746B]">Delivered Rate</p>
                <p className="text-xl font-mono font-bold text-[#16A34A] mt-0.5">99.4%</p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#64746B]">Read Rate</p>
                <p className="text-xl font-mono font-bold text-[#15803D] mt-0.5">84.6%</p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#64746B]">Cost per msg</p>
                <p className="text-xl font-mono font-bold text-[#142019] mt-0.5">৳0.12</p>
              </div>
            </div>

            {/* Blueprint Message Template Editor + Live WhatsApp Mobile Preview */}
            <div className="bg-white border border-[#DCE4DF] rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0F4F1] pb-3">
                <div>
                  <h2 className="text-base font-bold text-[#142019]">
                    WhatsApp Order Automation Templates
                  </h2>
                  <p className="text-xs text-[#64746B]">
                    Customize dynamic order status messages and preview live before sending to customers.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A34A]">
                  <span className={`h-2 w-2 rounded-full ${connected ? 'bg-[#16A34A]' : 'bg-amber-500'}`} />
                  {connected ? 'Active & Connected' : 'Ready to Pair'}
                </span>
              </div>

              {/* 5 Template Selector Tabs */}
              <div className="flex flex-wrap gap-2">
                {templateMeta.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setSelectedTemplateKey(item.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      selectedTemplateKey === item.key
                        ? 'bg-[#E9F5EE] border-[#16A34A] text-[#15803D]'
                        : 'bg-[#F8FAF9] border-[#E5ECE8] text-[#4B5B51] hover:border-[#16A34A]/50'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left Editor */}
                <div className="lg:col-span-7 space-y-3.5 text-xs">
                  <div>
                    <label className="block font-semibold text-[#142019] mb-1">Template Name</label>
                    <input
                      type="text"
                      readOnly
                      value={activeMeta.templateTitle}
                      className="w-full rounded-lg border border-[#DCE4DF] bg-[#F8FAF9] px-3 py-2 font-medium text-[#142019]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[#142019] mb-1">Message Body</label>
                    <textarea
                      rows={5}
                      value={templates[selectedTemplateKey] || ''}
                      onChange={(e) =>
                        setTemplates((prev) => ({
                          ...prev,
                          [selectedTemplateKey]: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-[#D8DBD3] bg-white px-3.5 py-2.5 text-xs leading-relaxed text-[#142019] focus:outline-none focus:border-[#075E54]"
                    />
                  </div>

                  <div>
                    <p className="font-semibold text-[#64746B] mb-1.5">Click Variable Tags to Insert:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        '{customer_name}',
                        '{order_id}',
                        '{amount}',
                        '{courier_name}',
                        '{tracking_no}',
                      ].map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => insertTag(tag)}
                          className="px-2.5 py-1 rounded-md border border-[#DCE4DF] bg-[#F8FAF9] hover:bg-[#E9F5EE] hover:border-[#16A34A] font-mono text-[11px] text-[#075E54] transition-colors"
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-1 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveWhatsAppConfig(connected)}
                      className="px-4 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-semibold transition-colors disabled:opacity-50"
                    >
                      {saving ? 'Saving Template...' : 'Save Template'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setTemplates((prev) => ({
                          ...prev,
                          [selectedTemplateKey]: DEFAULT_WHATSAPP_TEMPLATES[selectedTemplateKey],
                        }))
                      }
                      className="px-3 py-2 rounded-lg border border-[#DCE4DF] text-[#4B5B51] hover:bg-[#F8FAF9] font-medium"
                    >
                      Reset Default
                    </button>
                  </div>
                </div>

                {/* Right Live WhatsApp Mobile Preview Frame */}
                <div className="lg:col-span-5 flex justify-center">
                  <div className="w-full max-w-[310px] rounded-[26px] border-4 border-[#1E293B] bg-[#ECE5DD] overflow-hidden shadow-lg">
                    <div className="bg-[#075E54] text-white px-3.5 py-2.5 flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-full bg-[#25D366] text-[#052E16] font-bold text-[11px] flex items-center justify-center shrink-0">
                        KU
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{settings.storeName}</p>
                        <p className="text-[10px] text-[#BCEAD5] truncate">
                          Pure &amp; Healthy · Automated Notice
                        </p>
                      </div>
                    </div>

                    <div className="p-3.5 min-h-[210px] flex flex-col justify-end space-y-2">
                      <div className="bg-white rounded-xl rounded-tl-none p-3 shadow-xs border border-black/5 space-y-1.5">
                        <p className="text-[11px] text-[#111B21] whitespace-pre-wrap leading-relaxed">
                          {previewMessage}
                        </p>
                        <div className="flex items-center justify-end gap-1 text-[9px] text-[#667781]">
                          <span>Live Preview</span>
                          <CheckCheck className="h-3 w-3 text-[#53BDEB]" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Dispatch Rules + Server Logs */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-5 bg-white border border-[#DCE4DF] rounded-xl p-5 space-y-4 text-xs">
                <div className="border-b border-[#F0F4F1] pb-3">
                  <h2 className="text-base font-bold text-[#142019]">
                    Auto Order Details Dispatch Rules
                  </h2>
                  <p className="text-[#64746B] mt-0.5">
                    Control automatic WhatsApp order summary delivery on checkout and Admin manual orders.
                  </p>
                </div>

                <div className="space-y-3">
                  <label className="flex items-start gap-2.5 font-medium text-[#142019] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoSendAdminOrder}
                      onChange={(e) => setAutoSendAdminOrder(e.target.checked)}
                      className="h-4 w-4 accent-[#075E54] mt-0.5"
                    />
                    <span>Auto-dispatch complete order details to Shop WhatsApp on every new order</span>
                  </label>
                  <label className="flex items-start gap-2.5 font-medium text-[#142019] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoSendCustomerReceipt}
                      onChange={(e) => setAutoSendCustomerReceipt(e.target.checked)}
                      className="h-4 w-4 accent-[#075E54] mt-0.5"
                    />
                    <span>Auto-send full order receipt &amp; tracking link to Customer&apos;s WhatsApp number</span>
                  </label>
                  <label className="flex items-start gap-2.5 font-medium text-[#142019] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoOpenOnCheckout}
                      onChange={(e) => setAutoOpenOnCheckout(e.target.checked)}
                      className="h-4 w-4 accent-[#075E54] mt-0.5"
                    />
                    <span>Show instant WhatsApp Full Order Receipt button on Customer Checkout confirmation</span>
                  </label>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveWhatsAppConfig(connected)}
                    className="w-full py-2.5 rounded-lg bg-[#075E54] text-white font-semibold hover:opacity-95 disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save Automation Rules'}
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7 bg-white border border-[#DCE4DF] rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-[#F0F4F1] pb-3">
                  <div>
                    <h2 className="text-base font-bold text-[#142019]">
                      Recent WhatsApp Dispatch Logs ({cloudStatus.recentLogs.length})
                    </h2>
                    <p className="text-xs text-[#64746B]">
                      Live feed of auto-formatted customer receipts and WhatsApp messages sent from Admin.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadWhatsAppStatus()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#DCE4DF] text-xs font-semibold text-[#142019] hover:bg-[#F7FAF8]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Refresh
                  </button>
                </div>

                <div className="space-y-2 max-h-[340px] overflow-y-auto text-xs">
                  {cloudStatus.recentLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-3 rounded-xl bg-[#F8FAF9] border border-[#E5ECE8] space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold text-[#142019]">
                          #{log.orderCode} · {log.customerName} (+{log.customerPhone})
                        </span>
                        <span className="text-[11px] font-semibold text-[#075E54]">
                          {log.mode === 'cloud_api' ? 'Sent via Cloud API' : 'Auto Receipt Ready'} ·{' '}
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#4B5B51] line-clamp-2">{log.messagePreview}</p>
                    </div>
                  ))}
                  {cloudStatus.recentLogs.length === 0 && (
                    <p className="text-xs text-[#64746B] py-8 text-center">
                      Auto-dispatch events appear here automatically whenever a customer places an order or when you send a chat message.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* IN-CHAT WHATSAPP ORDER BUILDER MODAL */}
      {showOrderBuilder && activeThread && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-[#DCE4DF] rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="bg-[#075E54] text-white px-5 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <ShoppingBag className="h-5 w-5 text-[#25D366] shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-sm font-bold truncate">
                    Create WhatsApp Chat Order · {activeThread.displayName}
                  </h2>
                  <p className="text-[11px] text-[#BCEAD5] truncate">
                    Saves directly to Firestore Orders &amp; dispatches full receipt on WhatsApp
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowOrderBuilder(false)}
                className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25"
                aria-label="Close Order Builder"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {orderDraftError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                  {orderDraftError}
                </div>
              )}

              {/* Customer Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#142019] mb-1">Customer Name *</label>
                  <input
                    value={orderDraftName}
                    onChange={(e) => setOrderDraftName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full rounded-lg border border-[#D8DBD3] px-3 py-2 text-xs focus:outline-none focus:border-[#075E54]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#142019] mb-1">Mobile Number *</label>
                  <input
                    value={orderDraftPhone}
                    onChange={(e) => setOrderDraftPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full rounded-lg border border-[#D8DBD3] px-3 py-2 font-mono text-xs focus:outline-none focus:border-[#075E54]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#142019] mb-1">District *</label>
                  <select
                    value={orderDraftDistrict}
                    onChange={(e) => {
                      setOrderDraftDistrict(e.target.value);
                      setOrderDraftDeliveryOverride(null);
                    }}
                    className="w-full rounded-lg border border-[#D8DBD3] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#075E54]"
                  >
                    {BANGLADESH_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#142019] mb-1">Delivery Address *</label>
                  <input
                    value={orderDraftAddress}
                    onChange={(e) => setOrderDraftAddress(e.target.value)}
                    placeholder="House, Road, Area / Thana"
                    className="w-full rounded-lg border border-[#D8DBD3] px-3 py-2 text-xs focus:outline-none focus:border-[#075E54]"
                  />
                </div>
              </div>

              {/* Order Items Builder */}
              <div className="space-y-2 border-t border-[#EBEDE7] pt-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-[#142019]">Order Products ({orderDraftItems.length})</h3>
                  <button
                    type="button"
                    onClick={() => {
                      const p = catalogProducts[0];
                      const v = p?.variants[0];
                      if (!p || !v) return;
                      setOrderDraftItems((prev) => [
                        ...prev,
                        {
                          productId: p.id,
                          productName: p.name,
                          bengaliName: p.bengaliName || '',
                          variantId: v.id,
                          weight: v.weight,
                          sku: v.sku || p.id,
                          price: v.salePrice,
                          quantity: 1,
                          image: p.images?.[0] || '',
                        },
                      ]);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E9F5EE] text-[#075E54] font-semibold hover:bg-[#DCFCE7]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Product
                  </button>
                </div>

                <div className="space-y-2">
                  {orderDraftItems.map((item, idx) => {
                    const matchedProd =
                      catalogProducts.find((p) => p.id === item.productId) || catalogProducts[0];
                    const variants = matchedProd?.variants || [];
                    return (
                      <div
                        key={`${item.productId}-${idx}`}
                        className="p-2.5 rounded-xl bg-[#F8FAF9] border border-[#E5ECE8] grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                      >
                        <select
                          value={item.productId}
                          onChange={(e) => {
                            const nextProd = catalogProducts.find((p) => p.id === e.target.value);
                            const nextVar = nextProd?.variants[0];
                            if (!nextProd || !nextVar) return;
                            setOrderDraftItems((prev) =>
                              prev.map((row, rIdx) =>
                                rIdx === idx
                                  ? {
                                      ...row,
                                      productId: nextProd.id,
                                      productName: nextProd.name,
                                      bengaliName: nextProd.bengaliName || '',
                                      variantId: nextVar.id,
                                      weight: nextVar.weight,
                                      sku: nextVar.sku || nextProd.id,
                                      price: nextVar.salePrice,
                                      image: nextProd.images?.[0] || '',
                                    }
                                  : row
                              )
                            );
                          }}
                          className="sm:col-span-5 rounded-lg border border-[#D8DBD3] bg-white px-2.5 py-1.5 text-xs font-medium"
                        >
                          {catalogProducts.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>

                        <select
                          value={item.variantId}
                          onChange={(e) => {
                            const nextVar = variants.find((v) => v.id === e.target.value);
                            if (!nextVar) return;
                            setOrderDraftItems((prev) =>
                              prev.map((row, rIdx) =>
                                rIdx === idx
                                  ? {
                                      ...row,
                                      variantId: nextVar.id,
                                      weight: nextVar.weight,
                                      sku: nextVar.sku || matchedProd.id,
                                      price: nextVar.salePrice,
                                    }
                                  : row
                              )
                            );
                          }}
                          className="sm:col-span-3 rounded-lg border border-[#D8DBD3] bg-white px-2 py-1.5 text-xs"
                        >
                          {variants.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.weight} · ৳{v.salePrice}
                            </option>
                          ))}
                        </select>

                        <div className="sm:col-span-2 flex items-center gap-1">
                          <input
                            type="number"
                            min={1}
                            max={99}
                            value={item.quantity}
                            onChange={(e) => {
                              const q = Math.max(1, Number.parseInt(e.target.value || '1', 10) || 1);
                              setOrderDraftItems((prev) =>
                                prev.map((row, rIdx) => (rIdx === idx ? { ...row, quantity: q } : row))
                              );
                            }}
                            className="w-full rounded-lg border border-[#D8DBD3] bg-white px-2 py-1.5 font-mono text-center"
                          />
                        </div>

                        <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-2">
                          <span className="font-mono font-bold text-[#075E54]">
                            ৳{(item.price * item.quantity).toLocaleString()}
                          </span>
                          {orderDraftItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setOrderDraftItems((prev) => prev.filter((_, rIdx) => rIdx !== idx))
                              }
                              className="p-1 rounded text-rose-600 hover:bg-rose-50"
                              aria-label="Remove item"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Payment, Discount, Delivery & Status */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-[#EBEDE7] pt-3">
                <div>
                  <label className="block font-semibold text-[#142019] mb-1">Payment</label>
                  <select
                    value={orderDraftPayment}
                    onChange={(e) =>
                      setOrderDraftPayment(e.target.value as 'cod' | 'bkash' | 'nagad' | 'rocket')
                    }
                    className="w-full rounded-lg border border-[#D8DBD3] bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="cod">Cash on Delivery</option>
                    <option value="bkash">bKash</option>
                    <option value="nagad">Nagad</option>
                    <option value="rocket">Rocket</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#142019] mb-1">Order Status</label>
                  <select
                    value={orderDraftStatus}
                    onChange={(e) => setOrderDraftStatus(e.target.value as OrderStatus)}
                    className="w-full rounded-lg border border-[#D8DBD3] bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="Confirmed">Confirmed</option>
                    <option value="Order Placed">Order Placed</option>
                    <option value="Pending Confirmation">Pending Confirmation</option>
                    <option value="Processing">Processing</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#142019] mb-1">Discount (৳)</label>
                  <input
                    type="number"
                    min={0}
                    value={orderDraftDiscount}
                    onChange={(e) =>
                      setOrderDraftDiscount(Math.max(0, Number.parseInt(e.target.value || '0', 10) || 0))
                    }
                    className="w-full rounded-lg border border-[#D8DBD3] px-2.5 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#142019] mb-1">Delivery (৳)</label>
                  <input
                    type="number"
                    min={0}
                    value={effectiveDeliveryCharge}
                    onChange={(e) =>
                      setOrderDraftDeliveryOverride(
                        Math.max(0, Number.parseInt(e.target.value || '0', 10) || 0)
                      )
                    }
                    className="w-full rounded-lg border border-[#D8DBD3] px-2.5 py-2 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                <div className="flex items-center gap-1.5">
                  <input
                    value={orderDraftCouponCode}
                    onChange={(e) => setOrderDraftCouponCode(e.target.value.toUpperCase())}
                    placeholder="Coupon code (e.g. UMMAH15)"
                    className="flex-1 rounded-lg border border-[#D8DBD3] px-2.5 py-1.5 font-mono text-xs uppercase"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const res = computeCouponDiscountForOrder(
                        orderBuilderSubtotal,
                        orderDraftCouponCode,
                        coupons
                      );
                      setOrderDraftCouponCode(res.couponCode);
                      setOrderDraftDiscount(res.discount);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[#E9F5EE] text-[#075E54] font-semibold hover:bg-[#DCFCE7] whitespace-nowrap"
                  >
                    Apply
                  </button>
                </div>
                <label className="inline-flex items-center gap-2 font-medium text-[#142019] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={orderDraftPaid}
                    onChange={(e) => setOrderDraftPaid(e.target.checked)}
                    className="h-4 w-4 accent-[#075E54]"
                  />
                  Mark payment as Paid
                </label>
                <input
                  value={orderDraftNotes}
                  onChange={(e) => setOrderDraftNotes(e.target.value)}
                  placeholder="Order instruction / note..."
                  className="rounded-lg border border-[#D8DBD3] px-3 py-1.5 text-xs"
                />
              </div>

              {/* Totals Summary */}
              <div className="rounded-xl bg-[#F3F8F5] border border-[#CBE5D6] p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 text-[11px] text-[#4B5B51]">
                  <p>
                    Subtotal: <strong className="font-mono">৳{orderBuilderSubtotal.toLocaleString()}</strong> ·{' '}
                    Delivery ({computedDeliveryInfo.deliveryZone}):{' '}
                    <strong className="font-mono">
                      {effectiveDeliveryCharge === 0 ? 'FREE' : `৳${effectiveDeliveryCharge}`}
                    </strong>
                    {orderDraftDiscount > 0 && (
                      <>
                        {' '}
                        · Discount: <strong className="font-mono">-৳{orderDraftDiscount}</strong>
                      </>
                    )}
                  </p>
                </div>
                <p className="text-base font-mono font-bold text-[#075E54]">
                  Total: ৳{orderBuilderTotal.toLocaleString()}
                </p>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-[#EBEDE7] bg-[#F8FAF9] flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowOrderBuilder(false)}
                className="px-4 py-2 rounded-xl border border-[#D8DBD3] bg-white text-xs font-semibold text-[#4B5B51] hover:bg-[#F3F6F4]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creatingOrder}
                onClick={() => void handleCreateWhatsAppChatOrder(false)}
                className="px-4 py-2 rounded-xl border border-[#075E54] bg-white text-xs font-bold text-[#075E54] hover:bg-[#E9F5EE] disabled:opacity-50"
              >
                Save Order Only
              </button>
              <button
                type="button"
                disabled={creatingOrder}
                onClick={() => void handleCreateWhatsAppChatOrder(true)}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#075E54] hover:bg-[#054C44] text-white text-xs font-bold disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {creatingOrder ? 'Creating Order...' : 'Confirm & Send Receipt on WhatsApp'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

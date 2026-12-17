import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCheck,
  ExternalLink,
  Headphones,
  Moon,
  Send,
  ShoppingBag,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import {
  buildDeliveryAndHelpReplyMessage,
  buildHowToOrderGuideMessage,
  buildTargetedPriceReplyMessage,
  buildWelcomeAssistReplyMessage,
  buildWhatsAppCatalogMessage,
  buildWhatsAppOrderFormTemplate,
  computeCouponDiscountForOrder,
  computeDeliveryChargeForDistrict,
  parseWhatsAppOrderMessage,
  type CatalogProductLite,
  type ParsedChatOrderItem,
} from '../lib/whatsappChatOrderParser.ts';
import type { Coupon, DeliveryZoneRule, Product, ProductVariant } from '../types.ts';

interface AIChatWidgetProps {
  enabled: boolean;
  hideOnMobile?: boolean;
  whatsappNumber?: string;
  storeName?: string;
  products: Product[];
  coupons?: Coupon[];
  deliveryZones?: DeliveryZoneRule[];
  freeDeliveryThreshold?: number;
  onAddToCart?: (product: Product, variant: ProductVariant, qty: number) => void;
  onLoadCartForCheckout?: (items: Array<{ product: Product; variant: ProductVariant; quantity: number }>) => void;
}

interface WaWidgetMessage {
  id: string;
  role: 'user' | 'bot';
  text: string;
  timestamp: string;
  waSendUrl?: string;
  parsedOrderItems?: ParsedChatOrderItem[];
  matchedProducts?: CatalogProductLite[];
}

function formatWaTime(d = new Date()): string {
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function renderWaFormattedText(text: string): React.ReactNode {
  return text.split('\n').map((line, lIdx) => {
    const tokens = line.split(/(\*[^*\n]+\*|~[^~\n]+~)/g);
    return (
      <div key={lIdx} className={line.trim() === '' ? 'h-2' : 'leading-relaxed break-words'}>
        {tokens.map((tok, tIdx) => {
          if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
            return (
              <strong key={tIdx} className="font-semibold">
                {tok.slice(1, -1)}
              </strong>
            );
          }
          if (tok.startsWith('~') && tok.endsWith('~') && tok.length > 2) {
            return (
              <span key={tIdx} className="line-through opacity-65">
                {tok.slice(1, -1)}
              </span>
            );
          }
          return <React.Fragment key={tIdx}>{tok}</React.Fragment>;
        })}
      </div>
    );
  });
}

const WhatsAppGlyph: React.FC<{ className?: string }> = ({ className = 'h-6 w-6' }) => (
  <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M16.002 2.667C8.64 2.667 2.668 8.637 2.668 16c0 2.353.614 4.65 1.779 6.673L2.56 29.333l6.835-1.792A13.28 13.28 0 0 0 16.002 29.333c7.362 0 13.332-5.97 13.332-13.333 0-7.363-5.97-13.333-13.332-13.333zm7.772 18.895c-.325.915-1.903 1.751-2.633 1.855-.672.096-1.522.138-2.456-.16-.567-.18-1.294-.42-2.226-.823-3.914-1.69-6.471-5.635-6.666-5.894-.196-.259-1.594-2.121-1.594-4.046s1.008-2.872 1.366-3.264c.359-.391.782-.489 1.042-.489.261 0 .522.002.75.014.24.012.562-.091.879.671.326.783 1.106 2.702 1.203 2.898.098.195.163.423.033.682-.131.26-.196.423-.391.65-.195.228-.411.509-.587.684-.196.195-.4.407-.172.798.228.391 1.013 1.671 2.176 2.707 1.495 1.334 2.754 1.747 3.145 1.943.391.195.619.163.847-.098.228-.261.978-1.14 1.239-1.531.26-.391.521-.326.879-.195.358.13 2.279 1.075 2.67 1.27.391.196.652.293.749.456.098.163.098.945-.227 1.86z" />
  </svg>
);

export const AIChatWidget: React.FC<AIChatWidgetProps> = ({
  enabled,
  hideOnMobile = false,
  whatsappNumber = '8801918335661',
  storeName = 'Khidmatul Ummah Shop',
  products,
  coupons = [],
  deliveryZones = [],
  freeDeliveryThreshold = 2500,
  onAddToCart,
  onLoadCartForCheckout,
}) => {
  const [open, setOpen] = useState(false);
  const [waDark, setWaDark] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(1);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  const cleanPhone = useMemo(
    () => whatsappNumber.replace(/[^0-9]/g, '') || '8801918335661',
    [whatsappNumber]
  );

  const catalogLite = useMemo<CatalogProductLite[]>(
    () =>
      products
        .filter((p) => p.published)
        .map((p) => ({
          id: p.id,
          name: p.name,
          bengaliName: p.bengaliName,
          categoryName: p.categoryName,
          active: p.published,
          published: p.published,
          isCombo: p.isCombo,
          tags: p.tags,
          images: p.images,
          variants: p.variants || [],
        })),
    [products]
  );

  const [messages, setMessages] = useState<WaWidgetMessage[]>(() => [
    {
      id: 'wa-welcome-1',
      role: 'bot',
      timestamp: formatWaTime(),
      text: buildWelcomeAssistReplyMessage({
        storeName,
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
      }),
    },
  ]);

  useEffect(() => {
    const handleOpenEvent = () => {
      setOpen(true);
      setUnreadCount(0);
    };
    window.addEventListener('ku-open-whatsapp-app', handleOpenEvent);
    return () => window.removeEventListener('ku-open-whatsapp-app', handleOpenEvent);
  }, []);

  useEffect(() => {
    if (open) {
      setUnreadCount(0);
      setTimeout(() => listEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  }, [open, messages.length, loading]);

  const convertMatchedItems = (items: ParsedChatOrderItem[]) => {
    const mapped: Array<{ product: Product; variant: ProductVariant; quantity: number }> = [];
    for (const item of items) {
      const prod = products.find((p) => p.id === item.productId);
      if (!prod) continue;
      const variant =
        prod.variants.find((v) => v.id === item.variantId) ||
        prod.variants[0] || {
          id: `${prod.id}-std`,
          weight: item.weight || '500g',
          sku: prod.sku,
          regularPrice: prod.regularPrice,
          salePrice: item.price || prod.salePrice,
          stock: prod.stock,
        };
      mapped.push({ product: prod, variant, quantity: item.quantity });
    }
    return mapped;
  };

  const handleSendText = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || loading) return;

    const userMsg: WaWidgetMessage = {
      id: `wa-u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: formatWaTime(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    const parsed = parseWhatsAppOrderMessage({
      message: trimmed,
      products: catalogLite,
      coupons,
    });
    const directWaLink = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(trimmed)}`;

    // 1. Complete SMS Order parsed cleanly -> instant live itemized invoice + WhatsApp & Website checkout CTAs
    if (parsed.isCompleteOrder && parsed.items.length > 0) {
      const subtotal = parsed.subtotal;
      const { discount } = computeCouponDiscountForOrder(subtotal, parsed.couponCode, coupons);
      const { deliveryZone, deliveryCharge } = computeDeliveryChargeForDistrict(
        parsed.district || 'Dhaka',
        Math.max(0, subtotal - discount),
        deliveryZones,
        freeDeliveryThreshold
      );
      const grandTotal = Math.max(0, subtotal - discount) + deliveryCharge;
      const itemLines = parsed.items
        .map((it) => `• ${it.productName} (${it.weight}) × ${it.quantity} = *৳${(it.price * it.quantity).toLocaleString()}*`)
        .join('\n');

      const replyText = [
        `*${storeName} — Live Order Summary*`,
        ``,
        itemLines,
        ``,
        `Subtotal: *৳${subtotal.toLocaleString()}*`,
        discount > 0 ? `Coupon (${parsed.couponCode}): *-৳${discount.toLocaleString()}*` : '',
        `Delivery (${deliveryZone}): *${deliveryCharge === 0 ? 'FREE' : `৳${deliveryCharge}`}*`,
        `Grand Total: *৳${grandTotal.toLocaleString()}*`,
        `Payment: *${parsed.paymentMethod.toUpperCase()}*`,
        ``,
        `আপনি এক ক্লিকে নিচের *"Send to WhatsApp App"* বাটনে চাপ দিলে এই অর্ডারটি সরাসরি আমাদের অফিসিয়াল WhatsApp নাম্বারে (+${cleanPhone}) চলে যাবে, অথবা সরাসরি ওয়েবসাইট চেকআউট করতে পারেন।`,
      ]
        .filter(Boolean)
        .join('\n');

      window.setTimeout(() => {
        setMessages((prev) => [
          ...prev,
          {
            id: `wa-b-${Date.now()}`,
            role: 'bot',
            text: replyText,
            timestamp: formatWaTime(),
            waSendUrl: directWaLink,
            parsedOrderItems: parsed.items,
          },
        ]);
        setLoading(false);
      }, 260);
      return;
    }

    // 2. Targeted price / catalog / gur / honey / menu / how-to-order / delivery query -> instant exact website rate reply
    const lower = trimmed.toLowerCase();
    const isMenuRequest = /^(menu|catalog|list|price|prices|all|মেনু|দাম|তালিকা|সব)$/i.test(lower);
    const isOrderFormReq = /(form|ফরম|ফর্ম)/i.test(lower);

    if (
      isMenuRequest ||
      isOrderFormReq ||
      parsed.isHowToOrderInquiry ||
      parsed.isDeliveryInquiry ||
      parsed.matchedProducts.length > 0
    ) {
      let replyText = '';
      if (isOrderFormReq) {
        replyText = buildWhatsAppOrderFormTemplate(storeName);
      } else if (isMenuRequest) {
        replyText = buildWhatsAppCatalogMessage(
          catalogLite,
          storeName,
          deliveryZones,
          freeDeliveryThreshold,
          coupons
        );
      } else if (parsed.isHowToOrderInquiry) {
        replyText = buildHowToOrderGuideMessage({
          products: catalogLite,
          storeName,
          zones: deliveryZones,
          freeDeliveryThreshold,
          coupons,
        });
      } else if (parsed.isDeliveryInquiry && parsed.matchedProducts.length === 0) {
        replyText = buildDeliveryAndHelpReplyMessage({
          storeName,
          zones: deliveryZones,
          freeDeliveryThreshold,
          coupons,
        });
      } else {
        replyText = buildTargetedPriceReplyMessage({
          matchedProducts: parsed.matchedProducts,
          allProducts: catalogLite,
          storeName,
          zones: deliveryZones,
          freeDeliveryThreshold,
          coupons,
          isGreeting: parsed.isGreetingInquiry,
        });
      }

      window.setTimeout(() => {
        setMessages((prev) => [
          ...prev,
          {
            id: `wa-b-${Date.now()}`,
            role: 'bot',
            text: replyText,
            timestamp: formatWaTime(),
            waSendUrl: directWaLink,
            matchedProducts: parsed.matchedProducts.slice(0, 3),
          },
        ]);
        setLoading(false);
      }, 240);
      return;
    }

    // 3. Greeting without product match
    if (parsed.isGreetingInquiry) {
      window.setTimeout(() => {
        setMessages((prev) => [
          ...prev,
          {
            id: `wa-b-${Date.now()}`,
            role: 'bot',
            text: buildWelcomeAssistReplyMessage({ storeName, coupons }),
            timestamp: formatWaTime(),
          },
        ]);
        setLoading(false);
      }, 220);
      return;
    }

    // 4. Open-ended conversational question -> backend AI assistant fallback inside WhatsApp bubble
    try {
      const catalogSummary = products
        .filter((p) => p.published)
        .slice(0, 24)
        .map((p) => `${p.name} (${p.bengaliName || ''}) - ৳${p.salePrice} [${p.stock > 0 ? 'In stock' : 'Out'}]`)
        .join('; ');

      const resp = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          catalogSummary,
          history: messages.slice(-6).map((m) => ({
            role: m.role === 'user' ? 'user' : 'model',
            text: m.text,
          })),
        }),
      });
      const data = (await resp.json()) as { reply?: string; error?: string };
      setMessages((prev) => [
        ...prev,
        {
          id: `wa-b-${Date.now()}`,
          role: 'bot',
          timestamp: formatWaTime(),
          waSendUrl: directWaLink,
          text: resp.ok
            ? data.reply || 'Assalamu Alaikum! Reply "মেনু" to see all product prices.'
            : 'সরাসরি অফিসিয়াল WhatsApp-এ কথা বলতে নিচের "Open in WhatsApp" বাটনে ক্লিক করুন অথবা "মেনু" লিখে পাঠান।',
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `wa-b-${Date.now()}`,
          role: 'bot',
          timestamp: formatWaTime(),
          waSendUrl: directWaLink,
          text: `সরাসরি কথা বলতে ও অর্ডার করতে *"Open Official WhatsApp"* বাটনে ট্যাপ করুন (+${cleanPhone}), অথবা এখানে *"মধুর দাম"*, *"গুড়ের দাম"* বা *"মেনু"* লিখুন।`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void handleSendText(input);
  };

  if (!enabled) return null;

  return (
    <div
      className={`fixed bottom-20 md:bottom-6 right-4 sm:right-5 z-40 flex-col items-end gap-2.5 no-print ${
        hideOnMobile && !open ? 'hidden md:flex' : 'flex'
      }`}
    >
      {open && (
        <div
          className={`w-[345px] sm:w-[390px] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[540px] border animate-wa-pop ${
            waDark ? 'bg-[#111B21] border-[#222E35]' : 'bg-white border-slate-200'
          }`}
        >
          {/* Authentic WhatsApp Top App Bar */}
          <div className="px-3.5 py-2.5 bg-[#075E54] text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-full bg-[#25D366] text-white flex items-center justify-center shrink-0 shadow-xs">
                <WhatsAppGlyph className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <p className="text-xs sm:text-sm font-semibold truncate">{storeName}</p>
                  <Sparkles className="h-3 w-3 text-[#25D366] shrink-0" />
                </div>
                <p className="text-[10px] text-emerald-100 font-mono truncate">
                  +{cleanPhone} · WhatsApp App
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <a
                href={`https://wa.me/${cleanPhone}`}
                target="_blank"
                rel="noreferrer"
                title="Open Official WhatsApp App"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1FB858] text-[#052E16] text-[10px] font-bold transition-colors whitespace-nowrap"
              >
                <span>Open App</span>
                <ExternalLink className="h-3 w-3" />
              </a>
              <button
                type="button"
                onClick={() => setWaDark((v) => !v)}
                aria-label="Toggle WhatsApp theme"
                className="p-1.5 rounded-lg hover:bg-white/10 text-emerald-50"
              >
                {waDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close WhatsApp App"
                className="p-1.5 rounded-lg hover:bg-white/10 text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Authentic WhatsApp Chat Canvas */}
          <div
            className={`flex-1 overflow-y-auto px-3 py-3 space-y-2.5 wa-scrollbar ${
              waDark ? 'wa-chat-wallpaper-dark text-[#E9EDEF]' : 'wa-chat-wallpaper text-[#111B21]'
            }`}
          >
            <div className="flex justify-center pb-1">
              <span
                className={`px-2.5 py-0.5 rounded-md text-[10px] font-semibold tracking-wide shadow-2xs ${
                  waDark ? 'bg-[#182229] text-[#8696A0]' : 'bg-white/90 text-[#54656F]'
                }`}
              >
                TODAY · DIRECT WHATSAPP ORDER DESK
              </span>
            </div>

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end animate-wa-out' : 'items-start animate-wa-in'}`}
              >
                <div
                  className={`max-w-[88%] rounded-xl px-3 py-2 text-[12px] shadow-2xs ${
                    m.role === 'user'
                      ? waDark
                        ? 'bg-[#005C4B] text-[#E9EDEF] rounded-tr-none'
                        : 'bg-[#D9FDD3] text-[#111B21] rounded-tr-none'
                      : waDark
                        ? 'bg-[#202C33] text-[#E9EDEF] rounded-tl-none'
                        : 'bg-white text-[#111B21] rounded-tl-none'
                  }`}
                >
                  <div>{renderWaFormattedText(m.text)}</div>

                  {/* Quick Interactive Actions inside Bot Reply */}
                  {m.role === 'bot' && (m.matchedProducts?.length || m.parsedOrderItems?.length || m.waSendUrl) && (
                    <div className="mt-2 pt-2 border-t border-black/10 dark:border-white/10 flex flex-wrap gap-1.5">
                      {m.parsedOrderItems && m.parsedOrderItems.length > 0 && onLoadCartForCheckout && (
                        <button
                          type="button"
                          onClick={() => {
                            const items = convertMatchedItems(m.parsedOrderItems || []);
                            if (items.length > 0) {
                              onLoadCartForCheckout(items);
                              setOpen(false);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#008069] text-white text-[10px] font-bold hover:opacity-95"
                        >
                          <ShoppingBag className="h-3 w-3" />
                          Express Website Checkout
                        </button>
                      )}
                      {m.matchedProducts?.slice(0, 2).map((mp) => {
                        const fullProd = products.find((p) => p.id === mp.id);
                        const firstVar = fullProd?.variants?.[0];
                        if (!fullProd || !firstVar || !onAddToCart) return null;
                        return (
                          <button
                            key={mp.id}
                            type="button"
                            onClick={() => onAddToCart(fullProd, firstVar, 1)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-600/15 text-[#075E54] dark:text-emerald-300 text-[10px] font-semibold hover:bg-emerald-600/25"
                          >
                            + Add {fullProd.name.split(' ').slice(0, 2).join(' ')}
                          </button>
                        );
                      })}
                      {m.waSendUrl && (
                        <a
                          href={m.waSendUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#25D366] text-[#052E16] text-[10px] font-bold hover:opacity-95"
                        >
                          Send in WhatsApp App ↗
                        </a>
                      )}
                    </div>
                  )}

                  <div className="mt-1 flex items-center justify-end gap-1 text-[9.5px] opacity-65 tabular-nums">
                    <span>{m.timestamp}</span>
                    {m.role === 'user' && <CheckCheck className="h-3 w-3 text-[#53BDEB]" />}
                  </div>
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start animate-wa-in">
                <div
                  className={`rounded-xl rounded-tl-none px-3.5 py-2.5 shadow-2xs flex items-center gap-1 ${
                    waDark ? 'bg-[#202C33]' : 'bg-white'
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#667781] wa-typing-dot" />
                  <span className="h-1.5 w-1.5 rounded-full bg-[#667781] wa-typing-dot wa-typing-dot-2" />
                  <span className="h-1.5 w-1.5 rounded-full bg-[#667781] wa-typing-dot wa-typing-dot-3" />
                </div>
              </div>
            )}
            <div ref={listEndRef} />
          </div>

          {/* One-Tap Catalog & SMS Shortcuts */}
          <div
            className={`px-2.5 py-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar border-t ${
              waDark ? 'bg-[#182229] border-[#222E35]' : 'bg-[#F0F2F5] border-slate-200'
            }`}
          >
            {[
              { label: 'মেনু ও দাম', text: 'মেনু' },
              { label: 'গুড়ের দাম', text: 'গুড়ের দাম' },
              { label: 'মধুর দাম', text: 'মধুর দাম' },
              { label: 'অর্ডার ফরম', text: 'অর্ডার ফরম' },
              { label: 'ডেলিভারি চার্জ', text: 'ডেলিভারি চার্জ' },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => void handleSendText(chip.text)}
                className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                  waDark
                    ? 'bg-[#202C33] border-[#2A3942] text-[#E9EDEF] hover:bg-[#2A3942]'
                    : 'bg-white border-slate-200 text-[#075E54] hover:bg-emerald-50'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* Authentic WhatsApp Composer */}
          <form
            onSubmit={handleSubmit}
            className={`p-2 flex items-center gap-2 border-t ${
              waDark ? 'bg-[#202C33] border-[#2A3942]' : 'bg-[#F0F2F5] border-slate-200'
            }`}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="গুড়, মধু, বক্স বা অর্ডার SMS লিখুন..."
              className={`flex-1 min-w-0 px-3.5 py-2 text-xs rounded-full border focus:outline-none ${
                waDark
                  ? 'bg-[#2A3942] border-[#374853] text-[#E9EDEF] placeholder:text-[#8696A0]'
                  : 'bg-white border-slate-200 text-[#111B21] placeholder:text-[#667781]'
              }`}
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send WhatsApp message"
              className="h-9 w-9 rounded-full bg-[#00A884] hover:bg-[#008F70] text-white inline-flex items-center justify-center shrink-0 disabled:opacity-45 transition-colors"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* OfferTopUp Circular Headphones Support & WhatsApp Launcher with Radar Pulse Rings */}
      <div className="relative inline-flex items-center justify-center">
        {!open && (
          <>
            <span
              aria-hidden="true"
              className="ku-support-fab-ring absolute inset-0 rounded-full"
            />
            <span
              aria-hidden="true"
              className="ku-support-fab-ring-2 absolute inset-0 rounded-full"
            />
          </>
        )}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label="Open Direct WhatsApp Support"
          title="Live Support & WhatsApp"
          className={`group relative rounded-full text-white shadow-xl border-[3px] border-white dark:border-slate-900 inline-flex items-center justify-center transition-transform hover:scale-105 active:scale-95 ${
            open ? 'h-12 px-4 gap-2' : 'h-14 w-14'
          }`}
          style={{
            background: open ? '#075E54' : 'var(--ku-gradient-primary)',
          }}
        >
          {open ? (
            <>
              <X className="h-5 w-5" />
              <span className="text-xs font-bold whitespace-nowrap">Close</span>
            </>
          ) : (
            <>
              <Headphones className="h-6 w-6 shrink-0" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 h-5 min-w-5 px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-bold flex items-center justify-center border-2 border-white dark:border-slate-900 tabular-nums">
                  {unreadCount}
                </span>
              )}
            </>
          )}
        </button>
      </div>
    </div>
  );
};

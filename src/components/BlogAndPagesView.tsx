import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  HelpCircle,
  Mail,
  MapPin,
  Phone,
  Plus,
  Minus,
  RefreshCcw,
  ShieldCheck,
} from 'lucide-react';
import { IMG_CHUADANGA_CRAFT } from '../data/seedCatalog.ts';
import type { BlogPost, StoreSettings } from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface BlogAndPagesViewProps {
  mode: 'blog' | 'about' | 'contact' | 'policies';
  blogs: BlogPost[];
  settings: StoreSettings;
  initialBlogId?: string;
}

const DEFAULT_FAQ_ITEMS = [
  {
    q: 'How to place an order?',
    a: 'Select your desired honey, dates, or Chuadanga Patali Gur, click Add to Cart or Buy Now, enter your 64-district address, and choose Cash on Delivery or bKash/Nagad.',
  },
  {
    q: 'What is the delivery charge?',
    a: 'Inside Chuadanga ৳50 (within 24h), Dhaka Metro ৳70 (24–48h), and all other 64 districts ৳120 (2–4 days). Orders above ৳2,500 qualify for Free Delivery nationwide.',
  },
  {
    q: 'Can I return a product?',
    a: 'Yes! We offer an easy 7-day return and replacement policy if any product arrives damaged or does not match the described batch quality.',
  },
  {
    q: 'How to pay with bKash?',
    a: 'At checkout, select "bKash Payment" from Payment Method, enter your sender number and transaction reference, or choose Cash on Delivery to pay on arrival.',
  },
];

export const BlogAndPagesView: React.FC<BlogAndPagesViewProps> = ({
  mode,
  blogs,
  settings,
  initialBlogId,
}) => {
  const [selectedPost, setSelectedPost] = useState<BlogPost | null>(
    blogs.find((b) => b.id === initialBlogId) || null
  );
  const [contactSent, setContactSent] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  if (mode === 'blog') {
    const published = blogs.filter((b) => b.published);
    if (selectedPost) {
      return (
        <article className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
          <button
            type="button"
            onClick={() => setSelectedPost(null)}
            className="inline-flex items-center gap-2 text-sm font-medium text-[var(--ku-muted)] hover:text-[var(--ku-text)]"
          >
            <ArrowLeft className="h-4 w-4" />
            All Journal Articles
          </button>
          <div className="space-y-3">
            <p className="text-xs text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] font-semibold">
              {selectedPost.category} · {selectedPost.author || 'Khidmatul Editorial'}
            </p>
            <h1 className="text-3xl sm:text-4xl font-display font-bold text-[var(--ku-text)] text-balance">
              {selectedPost.title}
            </h1>
          </div>
          {selectedPost.image && (
            <div className="aspect-[16/9] rounded-2xl overflow-hidden ku-surface-alt border border-[var(--ku-border)]">
              <ResilientImage src={selectedPost.image} alt={selectedPost.title} className="w-full h-full object-cover" />
            </div>
          )}
          <div className="prose max-w-none text-[var(--ku-text)] leading-relaxed whitespace-pre-line text-base">
            {selectedPost.content}
          </div>
        </article>
      );
    }

    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        {/* Blueprint Panel 11: Our Blog */}
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">Harvest Journal</p>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-[var(--ku-text)]">
            Our Blog
          </h1>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {published.map((post) => (
            <article
              key={post.id}
              onClick={() => setSelectedPost(post)}
              className="cursor-pointer ku-surface-card border border-[var(--ku-border)] rounded-2xl overflow-hidden hover:-translate-y-0.5 hover:shadow-md transition-all flex flex-col"
            >
              <div className="aspect-[4/3] ku-surface-alt overflow-hidden">
                <ResilientImage src={post.image} alt={post.title} className="w-full h-full object-cover" />
              </div>
              <div className="p-5 flex-1 flex flex-col gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">{post.category}</p>
                <h2 className="text-lg font-display font-bold text-[var(--ku-text)] line-clamp-2">
                  {post.title}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--ku-muted)] line-clamp-2">{post.excerpt}</p>
                <span className="mt-auto pt-2 text-xs font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] inline-flex items-center gap-1">
                  Read More
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </article>
          ))}
        </div>
      </div>
    );
  }

  if (mode === 'contact') {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        {/* Blueprint Panel 13: Contact Us + Form + Location Map */}
        <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4 space-y-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">Get in Touch</p>
              <h1 className="text-2xl sm:text-3xl font-display font-bold text-[var(--ku-text)] mt-1">
                Contact Us
              </h1>
            </div>
            <div className="space-y-4 text-sm text-[var(--ku-text)] pt-1">
              <div className="flex items-start gap-3">
                <MapPin className="h-4 w-4 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] mt-1 shrink-0" />
                <span>{settings.address}</span>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="h-4 w-4 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] mt-1 shrink-0" />
                <span className="font-mono font-semibold">{settings.contactPhone}</span>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="h-4 w-4 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] mt-1 shrink-0" />
                <span>{settings.email}</span>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="h-4 w-4 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] mt-1 shrink-0" />
                <span>24/7 Support</span>
              </div>
              {settings.tradeLicense && (
                <p className="text-xs font-mono text-[var(--ku-muted)] pt-2 border-t border-[var(--ku-border)]">
                  Trade License: {settings.tradeLicense}
                </p>
              )}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setContactSent(true);
            }}
            className="lg:col-span-4 space-y-3.5"
          >
            <input
              type="text"
              required
              placeholder="Your Name"
              className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--ku-primary)]"
            />
            <input
              type="email"
              required
              placeholder="Your Email"
              className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--ku-primary)]"
            />
            <textarea
              rows={4}
              required
              placeholder="Your Message"
              className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--ku-primary)]"
            />
            {contactSent ? (
              <p className="text-sm font-medium text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                Message received. Our team will reach out shortly, or message us directly on WhatsApp.
              </p>
            ) : (
              <button
                type="submit"
                className="w-full py-2.5 ku-btn-radius text-white text-sm font-semibold transition-opacity hover:opacity-95 shadow-xs"
                style={{ background: 'var(--ku-gradient-primary)' }}
              >
                Send Message
              </button>
            )}
          </form>

          {/* Clean Chuadanga / Dhaka Hub Map Card matching Panel 13 */}
          <div className="lg:col-span-4 rounded-xl overflow-hidden border border-[var(--ku-primary-soft-border)] dark:border-slate-800 bg-[var(--ku-primary-soft)] dark:bg-[#111923] p-4 space-y-3">
            <svg viewBox="0 0 320 200" className="w-full h-44 rounded-lg bg-[var(--ku-card)] border border-[var(--ku-border)]">
              <path d="M0 40 H320 M0 100 H320 M0 160 H320 M70 0 V200 M160 0 V200 M250 0 V200" stroke="currentColor" strokeOpacity="0.08" className="text-[var(--ku-primary)]" strokeWidth="2" />
              <path d="M30 170 Q120 120 175 100 T290 45" fill="none" stroke="var(--ku-primary)" strokeWidth="4" strokeDasharray="6 4" />
              <circle cx="175" cy="100" r="18" fill="var(--ku-primary)" fillOpacity="0.16" />
              <circle cx="175" cy="100" r="7" fill="var(--ku-accent)" stroke="#FFFFFF" strokeWidth="2.5" />
              <text x="190" y="96" fontSize="11" fontWeight="bold" fill="var(--ku-primary)">Khidmatul Hub</text>
              <text x="190" y="112" fontSize="9" className="fill-[var(--ku-muted)]">Jibannagar, Chuadanga</text>
            </svg>
            <div className="flex items-center justify-between text-xs text-[var(--ku-muted)]">
              <span>Chuadanga &amp; Dhaka Dispatch</span>
              <span className="font-mono font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">Open 24/7</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const pages = settings.staticPages;

  if (mode === 'about') {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        {/* Blueprint Panel 12: About Us Hero Split Card */}
        <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 shadow-xs">
          <div className="md:col-span-5 min-h-[240px] ku-surface-alt overflow-hidden">
            <ResilientImage
              src={IMG_CHUADANGA_CRAFT}
              alt="Chuadanga Date Palm Groves"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="md:col-span-7 p-6 sm:p-10 flex flex-col justify-center space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">Pure Origins</p>
            <h1 className="text-2xl sm:text-3xl font-display font-bold text-[var(--ku-text)]">
              About Khidmatul Ummah Shop
            </h1>
            <p className="text-sm text-[var(--ku-muted)] leading-relaxed whitespace-pre-line">
              {pages?.aboutUs ||
                'We are committed to provide pure and natural food products like honey, dates, date palm jaggery, dry fruits and nuts for a healthy life.'}
            </p>
            <div className="pt-1">
              <span
                className="inline-flex items-center gap-2 px-5 py-2.5 ku-btn-radius text-white text-xs font-semibold shadow-xs"
                style={{ background: 'var(--ku-gradient-primary)' }}
              >
                Our Journey
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Blueprint Panels 15 & 16: Return & Refund Policy + FAQ Accordion
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      {/* Panel 15: Return & Refund Policy Banner */}
      <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row items-center gap-6">
        <div className="h-24 w-24 rounded-2xl bg-[#FEF3C7] dark:bg-amber-950/40 text-[#B45309] dark:text-amber-300 flex items-center justify-center shrink-0">
          <RefreshCcw className="h-11 w-11" />
        </div>
        <div className="flex-1 space-y-2">
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-[var(--ku-text)]">
            Return &amp; Refund Policy
          </h1>
          <p className="text-sm text-[var(--ku-muted)] leading-relaxed whitespace-pre-line">
            {pages?.returnPolicy ||
              'We offer easy return and refund within 7 days of delivery if the product is not as described.'}
          </p>
        </div>
      </div>

      {/* Panel 16: Interactive Frequently Asked Questions Accordion */}
      <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-2.5">
          <HelpCircle className="h-5 w-5 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]" />
          <h2 className="text-xl sm:text-2xl font-display font-bold text-[var(--ku-text)]">
            Frequently Asked Questions
          </h2>
        </div>

        <div className="space-y-2.5">
          {DEFAULT_FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div
                key={item.q}
                className="rounded-xl border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left text-sm font-semibold text-[var(--ku-text)] hover:text-[var(--ku-primary)]"
                >
                  <span className="flex items-center gap-2.5">
                    <span className="h-5 w-5 rounded-full bg-[var(--ku-primary-soft)] dark:bg-white/10 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] flex items-center justify-center text-xs font-bold shrink-0">
                      ?
                    </span>
                    {item.q}
                  </span>
                  {isOpen ? <Minus className="h-4 w-4 shrink-0" /> : <Plus className="h-4 w-4 shrink-0" />}
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 pt-1 text-xs sm:text-sm text-[var(--ku-muted)] leading-relaxed border-t border-[var(--ku-border)]/60">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {pages?.shippingPolicy && (
          <div className="pt-4 border-t border-[var(--ku-border)] space-y-1.5">
            <h3 className="text-sm font-semibold text-[var(--ku-text)] flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]" />
              Shipping &amp; Privacy Standards
            </h3>
            <p className="text-xs sm:text-sm text-[var(--ku-muted)] leading-relaxed">{pages.shippingPolicy}</p>
            {pages.privacyPolicy && (
              <p className="text-xs text-[var(--ku-muted)] leading-relaxed pt-1">{pages.privacyPolicy}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

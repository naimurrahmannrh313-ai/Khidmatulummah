import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center gap-2 rounded-lg border border-[var(--ku-primary-soft-border)] dark:border-white/15 bg-[var(--ku-card)] px-3.5 py-2 text-xs font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] hover:bg-[var(--ku-primary-soft)] dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-[var(--ku-primary-soft-border)] dark:border-white/15 bg-[var(--ku-card)] px-3.5 py-2 text-xs font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] hover:bg-[var(--ku-primary-soft)] dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          Install App
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-xl bg-[var(--ku-card)] text-[var(--ku-text)] p-6 shadow-xl border border-[var(--ku-border)]">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-[var(--ku-text)]">Install on iPhone / iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close installation guide"
                  className="p-1 text-[var(--ku-muted)] hover:text-[var(--ku-text)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-3 text-sm text-[var(--ku-muted)] leading-relaxed">
                1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.
                <br />
                2. Scroll down and select <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg py-2.5 text-sm font-medium text-white hover:opacity-95"
                style={{ background: 'var(--ku-gradient-primary)' }}
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-medium text-white shadow-lg">
      <WifiOff className="h-3.5 w-3.5" />
      <span>Offline mode — displaying cached storefront data</span>
    </div>
  );
};

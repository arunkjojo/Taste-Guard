import React, { useState } from 'react';
import {
  Compass,
  CreditCard,
  Download,
  Package,
  Share,
  ShieldCheck,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWA';
import { useTasteGuard } from '../store/TasteGuardContext';
import { ALLERGEN_LABELS, NavTab } from '../types/tasteguard';

interface AppShellProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'pantry', label: 'Pantry', icon: Package },
  { id: 'chef-card', label: 'Chef Card', icon: CreditCard },
  { id: 'profile', label: 'Profile', icon: User },
];

export const AppShell: React.FC<AppShellProps> = ({ activeTab, onTabChange, children }) => {
  const { state, toast, dismissToast } = useTasteGuard();
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const unreadCount = state.notifications.filter((n) => !n.read).length;
  const allergenCount = state.hardConstraints.allergens.length;
  const showInstallBanner = !isInstalled && !bannerDismissed;

  return (
    <>
      <div className="min-h-screen min-h-[100dvh] w-full bg-[#FAF9F6] text-[#1A1C1A] overflow-x-clip">
      {/* Desktop Left Navigation Rail */}
      <aside
        aria-label="Primary navigation"
        className="hidden lg:flex lg:fixed lg:inset-y-0 lg:left-0 lg:w-64 lg:flex-col lg:border-r lg:border-[#EAE6DF] lg:bg-[#FFFFFF] lg:z-30"
      >
        <div className="px-6 py-6 border-b border-[#EAE6DF]">
          <button
            type="button"
            onClick={() => onTabChange('discover')}
            className="flex items-center gap-3 text-left focus-visible:rounded-lg"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E05A2B] text-white shrink-0">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="text-xl font-bold tracking-tight text-[#1A1C1A] whitespace-nowrap">
              TasteGuard
            </span>
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTabChange(id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full min-h-[46px] flex items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#FFEDE8] text-[#AB3504]'
                    : 'text-[#5E5F5D] hover:bg-[#FAF9F6] hover:text-[#1A1C1A]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  {label}
                </span>
                {id === 'profile' && unreadCount > 0 && (
                  <span className="text-xs font-bold tabular-nums text-[#E05A2B]">
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Active Safety Snapshot in Sidebar */}
        <div className="p-4 border-t border-[#EAE6DF] space-y-3">
          <div className="rounded-2xl bg-[#FAF9F6] border border-[#EAE6DF] p-3.5">
            <p className="text-xs font-semibold text-[#5E5F5D]">Active Hard Locks</p>
            <p className="mt-1 text-sm font-bold text-[#1A1C1A] tabular-nums">
              BP ≤ {state.hardConstraints.sodiumCapMg} mg · Sugar ≤ {state.hardConstraints.sugarCapG} g
            </p>
            <p className="mt-1 text-xs text-[#BA1A1A] leading-snug">
              {allergenCount > 0
                ? state.hardConstraints.allergens.map((a) => ALLERGEN_LABELS[a]).join(', ')
                : 'No allergen locks set'}
            </p>
          </div>

          {!isInstalled && (
            <button
              type="button"
              onClick={() => {
                if (isInstallable) {
                  void install();
                } else {
                  setShowIOSGuide(true);
                }
              }}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-full border border-[#EAE6DF] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#1A1C1A] hover:bg-[#FAF9F6] transition-colors whitespace-nowrap"
            >
              <Download className="h-4 w-4 text-[#E05A2B]" aria-hidden="true" />
              {isIOS ? 'Add to Home Screen' : 'Install TasteGuard'}
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Compact Sticky Header (52px — keeps header+nav <15% of viewport) */}
      <header className="lg:hidden sticky top-0 z-30 h-[52px] flex items-center justify-between gap-4 border-b border-[#EAE6DF] bg-[#FAF9F6]/95 backdrop-blur-md px-4">
        <button
          type="button"
          onClick={() => onTabChange('discover')}
          className="flex items-center gap-2 min-h-[44px] whitespace-nowrap shrink-0"
          aria-label="TasteGuard Home"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E05A2B] text-white">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-base font-bold tracking-tight text-[#1A1C1A]">TasteGuard</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('chef-card')}
          className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-semibold text-[#006E2D] whitespace-nowrap shrink-0"
          aria-label="Open Chef Card"
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          {allergenCount} {allergenCount === 1 ? 'Lock' : 'Locks'}
        </button>
      </header>

      {/* Main Content Area */}
      <main className="lg:pl-64 pb-[calc(88px+env(safe-area-inset-bottom))] lg:pb-12">
        <div className="mx-auto w-full max-w-6xl px-4 lg:px-8 pt-4 lg:pt-8 space-y-5">
          {/* Offline Banner */}
          {!isOnline && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 rounded-2xl border border-[#D97706]/40 bg-[#FEF3C7] px-4 py-3 text-sm font-medium text-[#92400E]"
            >
              <span className="flex items-center gap-2">
                <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                Offline mode — Chef Card and Pantry remain available from your device cache.
              </span>
            </div>
          )}

          {/* Dismissible PWA Install Banner (scrollable inline so sticky height stays <15%) */}
          {showInstallBanner && (
            <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#1A1C1A]">
                  Install TasteGuard for offline Chef Card &amp; Pantry
                </p>
                <p className="text-xs text-[#5E5F5D]">
                  Fast home-screen access with zero signal needed at restaurants.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (isInstallable) {
                      void install();
                    } else {
                      setShowIOSGuide(true);
                    }
                  }}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-[#E05A2B] px-4 text-xs font-semibold text-white hover:bg-[#c84d22] transition-colors whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {isIOS ? 'iOS Guide' : 'Install App'}
                </button>
                <button
                  type="button"
                  onClick={() => setBannerDismissed(true)}
                  aria-label="Dismiss install banner"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#5E5F5D] hover:bg-[#FAF9F6]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {children}
        </div>
      </main>

      </div>

      {/* Persistent Mobile Footer Menu Bar — always visible on mobile above sheets/overlays */}
      <nav
        aria-label="Bottom navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-[70] border-t border-[#EAE6DF] bg-[#FFFFFF] shadow-[0_-4px_16px_rgba(26,28,26,0.06)] pb-safe"
      >
        <div className="grid grid-cols-4 h-[64px]">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setShowIOSGuide(false);
                  onTabChange(id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors ${
                  active ? 'text-[#E05A2B]' : 'text-[#5E5F5D] hover:text-[#1A1C1A]'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="text-[11px] font-semibold whitespace-nowrap">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] lg:bottom-6 right-4 left-4 sm:left-auto z-[80] sm:max-w-sm"
        >
          <div
            className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-medium shadow-lg tg-sheet-enter ${
              toast.tone === 'safe'
                ? 'border-[#16A34A]/30 bg-[#EAF9EE] text-[#006E2D]'
                : toast.tone === 'warn'
                ? 'border-[#D97706]/30 bg-[#FEF3C7] text-[#92400E]'
                : toast.tone === 'alert'
                ? 'border-[#DC2626]/30 bg-[#FFEDEA] text-[#BA1A1A]'
                : 'border-[#EAE6DF] bg-[#1A1C1A] text-white'
            }`}
          >
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={dismissToast}
              aria-label="Dismiss notification"
              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-full hover:bg-black/5 shrink-0"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* iOS Add to Home Screen Guide Modal */}
      {showIOSGuide && (
        <div
          className="fixed top-0 left-0 right-0 bottom-[calc(64px+env(safe-area-inset-bottom))] lg:bottom-0 z-[60] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-[24px] bg-[#FFFFFF] border border-[#EAE6DF] p-6 tg-sheet-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="ios-install-title" className="text-lg font-bold text-[#1A1C1A]">
                  Add TasteGuard to Home Screen
                </h2>
                <p className="mt-1 text-sm text-[#5E5F5D]">
                  Keep your Chef Card and Pantry cached offline on iPhone, iPad, or desktop browsers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close install guide"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-[#FAF9F6]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <ol className="mt-4 space-y-3 text-sm text-[#1A1C1A]">
              <li className="flex items-start gap-3">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FFEDE8] text-[#AB3504] text-xs font-bold shrink-0">
                  1
                </span>
                <span>
                  On Safari (iOS), tap the{' '}
                  <strong className="inline-flex items-center gap-1">
                    Share <Share className="h-3.5 w-3.5" aria-hidden="true" />
                  </strong>{' '}
                  button in the toolbar.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FFEDE8] text-[#AB3504] text-xs font-bold shrink-0">
                  2
                </span>
                <span>
                  Scroll down and select <strong>Add to Home Screen</strong>.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FFEDE8] text-[#AB3504] text-xs font-bold shrink-0">
                  3
                </span>
                <span>
                  On Chrome/Edge, use the browser address bar <strong>Install app</strong> icon when available.
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-6 w-full min-h-[48px] rounded-full bg-[#E05A2B] text-sm font-semibold text-white hover:bg-[#c84d22] transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

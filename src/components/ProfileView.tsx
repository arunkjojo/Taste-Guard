import React, { useState } from 'react';
import {
  Bell,
  Copy,
  Download,
  ExternalLink,
  FileText,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Share2,
  ShieldAlert,
  Star,
  Wallet,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWA';
import { useTasteGuard } from '../store/TasteGuardContext';
import { MultimodalModal } from './MultimodalModal';
import {
  ALLERGEN_LABELS,
  AllergenId,
  DietaryRule,
  FeedbackEntry,
  SoftPreferences,
} from '../types/tasteguard';

type ProfileSection = 'safety' | 'rewards' | 'alerts' | 'connectors';

const DIETARY_OPTIONS: DietaryRule[] = ['Vegetarian', 'Vegan', 'Pescatarian', 'Halal', 'Low-FODMAP'];
const FLAVOR_KEYS: { key: keyof SoftPreferences; label: string }[] = [
  { key: 'salty', label: 'Salty / Savory' },
  { key: 'cheesy', label: 'Cheesy / Creamy' },
  { key: 'spicy', label: 'Spicy / Peppery' },
  { key: 'crunch', label: 'Crunch / Crispy' },
  { key: 'umami', label: 'Umami / Smoky' },
  { key: 'sweet', label: 'Sweet' },
];

export const ProfileView: React.FC = () => {
  const {
    state,
    dishes,
    toggleAllergen,
    updateHardConstraints,
    updateSoftPreferences,
    submitFeedback,
    convertPointsToWallet,
    simulateReferralReward,
    updateNotificationSettings,
    markNotificationRead,
    markAllNotificationsRead,
    toggleConnector,
    syncConnector,
    resetAllData,
    showToast,
  } = useTasteGuard();

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [section, setSection] = useState<ProfileSection>('safety');
  const [showMedicalModal, setShowMedicalModal] = useState(false);

  // Feedback form state
  const [fbDishId, setFbDishId] = useState(dishes[0].id);
  const [fbRating, setFbRating] = useState(5);
  const [fbIssue, setFbIssue] = useState<FeedbackEntry['issueType']>('None');
  const [fbComment, setFbComment] = useState('');
  const [lastFeedback, setLastFeedback] = useState<FeedbackEntry | null>(null);

  // Rewards conversion state (idempotency demo key per intent)
  const [convertAmount, setConvertAmount] = useState(100);
  const [pendingIntentKey, setPendingIntentKey] = useState(() => `conv-${Date.now()}`);

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} copied`, 'safe');
    } catch {
      showToast(`Copy manually: ${text}`, 'neutral');
    }
  };

  const handleSubmitFeedback = (e: React.FormEvent) => {
    e.preventDefault();
    const dish = dishes.find((d) => d.id === fbDishId);
    const created = submitFeedback({
      dishId: dish?.id,
      dishName: dish?.name ?? 'Recent Meal',
      rating: fbRating,
      issueType: fbIssue,
      comment: fbComment.trim() || 'Logged post-meal safety check.',
    });
    setLastFeedback(created);
    setFbComment('');
  };

  const unreadAlerts = state.notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1A1C1A]">
            Profile &amp; Safety
          </h1>
          <p className="mt-1 text-sm text-[#5E5F5D]">
            {state.userName} · Hard locks always override soft cravings and voice requests.
          </p>
        </div>

        <button
          type="button"
          onClick={resetAllData}
          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#5E5F5D] hover:text-[#1A1C1A]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset Demo Data
        </button>
      </section>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Profile sections">
        {(
          [
            { id: 'safety', label: 'Safety & Taste' },
            { id: 'rewards', label: 'Feedback & Rewards' },
            { id: 'alerts', label: `Alerts${unreadAlerts > 0 ? ` (${unreadAlerts})` : ''}` },
            { id: 'connectors', label: 'Connectors & MCP' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={section === tab.id}
            onClick={() => setSection(tab.id)}
            className={`min-h-[44px] rounded-full px-4 text-xs font-semibold border transition-colors whitespace-nowrap ${
              section === tab.id
                ? 'border-[#1A1C1A] bg-[#1A1C1A] text-white'
                : 'border-[#EAE6DF] bg-[#FFFFFF] text-[#5E5F5D] hover:text-[#1A1C1A]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* SECTION 1: HARD SAFETY vs SOFT TASTE */}
      {section === 'safety' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Hard Locks */}
          <section className="rounded-[20px] border border-[#DC2626]/30 bg-[#FFFFFF] p-5 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#BA1A1A]">
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  Hard Locks (Non-Negotiable)
                </p>
                <h2 className="mt-1 text-lg font-bold text-[#1A1C1A]">Allergies &amp; Medical Limits</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowMedicalModal(true)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-[#E05A2B] px-3.5 text-xs font-semibold text-white hover:bg-[#c84d22] whitespace-nowrap"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                Upload Report
              </button>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#5E5F5D] mb-2">Tap to lock allergens</p>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(ALLERGEN_LABELS) as AllergenId[]).map((alg) => {
                  const locked = state.hardConstraints.allergens.includes(alg);
                  return (
                    <button
                      key={alg}
                      type="button"
                      onClick={() => toggleAllergen(alg)}
                      aria-pressed={locked}
                      className={`min-h-[44px] rounded-full px-4 text-xs font-semibold border transition-colors whitespace-nowrap ${
                        locked
                          ? 'border-[#DC2626] bg-[#FFEDEA] text-[#BA1A1A]'
                          : 'border-[#EAE6DF] bg-[#FAF9F6] text-[#5E5F5D]'
                      }`}
                    >
                      {locked ? `✕ ${ALLERGEN_LABELS[alg]}` : `+ ${ALLERGEN_LABELS[alg]}`}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4 pt-2 border-t border-[#EAE6DF]">
              <div>
                <div className="flex justify-between text-sm font-semibold mb-1.5">
                  <label htmlFor="bp-cap">BP Sodium Cap (per serving)</label>
                  <span className="tabular-nums text-[#BA1A1A]">
                    {state.hardConstraints.sodiumCapMg} mg
                  </span>
                </div>
                <input
                  id="bp-cap"
                  type="range"
                  min={250}
                  max={1200}
                  step={25}
                  value={state.hardConstraints.sodiumCapMg}
                  onChange={(e) => updateHardConstraints({ sodiumCapMg: Number(e.target.value) })}
                  className="tg-range tg-range-alert"
                />
              </div>

              <div>
                <div className="flex justify-between text-sm font-semibold mb-1.5">
                  <label htmlFor="sugar-cap">Sugar / HbA1c Cap (per serving)</label>
                  <span className="tabular-nums text-[#BA1A1A]">
                    {state.hardConstraints.sugarCapG} g
                  </span>
                </div>
                <input
                  id="sugar-cap"
                  type="range"
                  min={5}
                  max={40}
                  step={1}
                  value={state.hardConstraints.sugarCapG}
                  onChange={(e) => updateHardConstraints({ sugarCapG: Number(e.target.value) })}
                  className="tg-range tg-range-alert"
                />
              </div>

              <div>
                <div className="flex justify-between text-sm font-semibold mb-1.5">
                  <label htmlFor="satfat-cap">Saturated Fat Cap</label>
                  <span className="tabular-nums text-[#1A1C1A]">
                    {state.hardConstraints.saturatedFatCapG} g
                  </span>
                </div>
                <input
                  id="satfat-cap"
                  type="range"
                  min={4}
                  max={22}
                  step={1}
                  value={state.hardConstraints.saturatedFatCapG}
                  onChange={(e) =>
                    updateHardConstraints({ saturatedFatCapG: Number(e.target.value) })
                  }
                  className="tg-range"
                />
              </div>

              <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer min-h-[44px]">
                <span className="text-sm font-semibold text-[#1A1C1A]">
                  Potassium Watch Alerts (&gt;600 mg/serve)
                </span>
                <input
                  type="checkbox"
                  checked={state.hardConstraints.potassiumWatch}
                  onChange={(e) => updateHardConstraints({ potassiumWatch: e.target.checked })}
                  className="h-5 w-5 accent-[#DC2626]"
                />
              </label>
            </div>

            <div className="pt-2 border-t border-[#EAE6DF]">
              <p className="text-xs font-semibold text-[#5E5F5D] mb-2">Dietary Rules</p>
              <div className="flex flex-wrap gap-2">
                {DIETARY_OPTIONS.map((rule) => {
                  const active = state.hardConstraints.dietaryRules.includes(rule);
                  return (
                    <button
                      key={rule}
                      type="button"
                      onClick={() => {
                        const next = active
                          ? state.hardConstraints.dietaryRules.filter((r) => r !== rule)
                          : [...state.hardConstraints.dietaryRules, rule];
                        updateHardConstraints({ dietaryRules: next });
                      }}
                      className={`min-h-[40px] rounded-full px-3.5 text-xs font-semibold border ${
                        active
                          ? 'border-[#16A34A] bg-[#EAF9EE] text-[#006E2D]'
                          : 'border-[#EAE6DF] text-[#5E5F5D]'
                      }`}
                    >
                      {rule}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Soft Cravings */}
          <section className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-5 space-y-5">
            <div>
              <p className="text-xs font-bold text-[#AB3504]">Soft Preferences (Ranking Only)</p>
              <h2 className="mt-1 text-lg font-bold text-[#1A1C1A]">Taste &amp; Craving Profile</h2>
              <p className="mt-1 text-xs text-[#5E5F5D]">
                Tunes dish match percentages among safe choices. Cannot unlock any hard allergy or
                BP/HbA1c restriction.
              </p>
            </div>

            <div className="space-y-4">
              {FLAVOR_KEYS.map(({ key, label }) => (
                <div key={key}>
                  <div className="flex justify-between text-sm font-semibold mb-1.5">
                    <label htmlFor={`soft-${key}`}>{label}</label>
                    <span className="tabular-nums text-[#AB3504]">
                      {state.softPreferences[key]}%
                    </span>
                  </div>
                  <input
                    id={`soft-${key}`}
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={state.softPreferences[key]}
                    onChange={(e) =>
                      updateSoftPreferences({ [key]: Number(e.target.value) })
                    }
                    className="tg-range"
                  />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* SECTION 2: FEEDBACK, GOOGLE SCORE & REWARDS */}
      {section === 'rewards' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Post-Meal Feedback & Smart QA Routing */}
          <section className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-5 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-[#1A1C1A]">Post-Meal Safety Check &amp; Review</h2>
              <p className="mt-1 text-xs text-[#5E5F5D]">
                Allergy, BP, or sugar issues route privately to <strong>Internal QA</strong>. Safe
                positive visits unlock a <strong>Google Review</strong> prompt.
              </p>
            </div>

            <form onSubmit={handleSubmitFeedback} className="space-y-3">
              <div>
                <label htmlFor="fb-dish" className="block text-xs font-semibold text-[#5E5F5D] mb-1">
                  Dish
                </label>
                <select
                  id="fb-dish"
                  value={fbDishId}
                  onChange={(e) => setFbDishId(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-3 text-sm"
                >
                  {dishes.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="block text-xs font-semibold text-[#5E5F5D] mb-1">Rating</span>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setFbRating(star)}
                        aria-label={`Rate ${star} stars`}
                        className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#EAE6DF] bg-[#FAF9F6]"
                      >
                        <Star
                          className={`h-5 w-5 ${
                            star <= fbRating ? 'fill-[#D97706] text-[#D97706]' : 'text-[#A8A29E]'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="fb-issue" className="block text-xs font-semibold text-[#5E5F5D] mb-1">
                    Issue Category
                  </label>
                  <select
                    id="fb-issue"
                    value={fbIssue}
                    onChange={(e) => setFbIssue(e.target.value as FeedbackEntry['issueType'])}
                    className="w-full min-h-[44px] rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-3 text-sm"
                  >
                    <option value="None">None — Everything safe</option>
                    <option value="Allergy / Cross-Contact">Allergy / Cross-Contact</option>
                    <option value="BP / High Sodium">BP / High Sodium</option>
                    <option value="Sugar Spike">Sugar Spike</option>
                    <option value="Taste / Portion">Taste / Portion</option>
                  </select>
                </div>
              </div>

              <textarea
                value={fbComment}
                onChange={(e) => setFbComment(e.target.value)}
                rows={2}
                placeholder="Share notes for the kitchen or QA team..."
                className="w-full rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] p-3 text-sm"
              />

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-full bg-[#E05A2B] text-sm font-semibold text-white hover:bg-[#c84d22]"
              >
                Submit Check-In (+25 TastePoints)
              </button>
            </form>

            {lastFeedback && (
              <div
                className={`rounded-2xl border p-4 text-xs space-y-2 ${
                  lastFeedback.routing === 'Internal QA'
                    ? 'border-[#DC2626]/30 bg-[#FFEDEA] text-[#BA1A1A]'
                    : 'border-[#16A34A]/30 bg-[#EAF9EE] text-[#006E2D]'
                }`}
              >
                <p className="font-bold">
                  {lastFeedback.routing === 'Internal QA'
                    ? `Routed to Internal QA · Ticket ${lastFeedback.ticketId}`
                    : 'Thank you! Ready to share publicly'}
                </p>
                {lastFeedback.routing === 'Google Review' ? (
                  <a
                    href="https://maps.google.com/?q=Kochi+restaurants"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#16A34A] px-4 text-xs font-semibold text-white"
                  >
                    Post on Google Maps
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : (
                  <p>Our food-safety team reviews allergy/BP flags internally before public listing.</p>
                )}
              </div>
            )}
          </section>

          {/* Wallet, Referrals & Idempotent Ledger */}
          <section className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-5 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[#1A1C1A] flex items-center gap-2">
                <Wallet className="h-5 w-5 text-[#E05A2B]" aria-hidden="true" />
                Rewards &amp; Wallet Ledger
              </h2>
              <p className="mt-1 text-xs text-[#5E5F5D]">
                Promotional credits apply toward partner meal discounts (non-cash). Withdrawable
                balance reflects verified cash referral payouts (min ₹250 bank transfer).
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl border border-[#EAE6DF] bg-[#FAF9F6] p-3">
                <p className="text-xs text-[#5E5F5D]">Points</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-[#1A1C1A]">
                  {state.rewards.points}
                </p>
              </div>
              <div className="rounded-2xl border border-[#EAE6DF] bg-[#FAF9F6] p-3">
                <p className="text-xs text-[#5E5F5D]">Promo</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-[#AB3504]">
                  ₹{state.rewards.promoBalanceInr}
                </p>
              </div>
              <div className="rounded-2xl border border-[#EAE6DF] bg-[#FAF9F6] p-3">
                <p className="text-xs text-[#5E5F5D]">Withdrawable</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-[#006E2D]">
                  ₹{state.rewards.withdrawableBalanceInr}
                </p>
              </div>
            </div>

            {/* Idempotent Conversion */}
            <div className="rounded-2xl border border-[#EAE6DF] bg-[#FAF9F6] p-4 space-y-3">
              <p className="text-xs font-semibold text-[#1A1C1A]">
                Convert Points → Promo Credit (100 pts = ₹20 Promo)
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Points to convert"
                  value={convertAmount}
                  onChange={(e) => setConvertAmount(Number(e.target.value))}
                  className="min-h-[44px] rounded-xl border border-[#EAE6DF] bg-[#FFFFFF] px-3 text-sm tabular-nums"
                >
                  <option value={100}>100 pts → ₹20</option>
                  <option value={200}>200 pts → ₹40</option>
                  <option value={300}>300 pts → ₹60</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const res = convertPointsToWallet(convertAmount, pendingIntentKey);
                    if (res.ok) {
                      setPendingIntentKey(`conv-${Date.now()}`);
                    }
                  }}
                  className="min-h-[44px] rounded-full bg-[#1A1C1A] px-4 text-xs font-semibold text-white hover:bg-[#333633]"
                >
                  Convert Safely
                </button>
              </div>
            </div>

            {/* Referral Share */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#EAE6DF] p-3.5">
              <div>
                <p className="text-xs text-[#5E5F5D]">Your Referral Code</p>
                <p className="text-sm font-bold font-mono text-[#1A1C1A]">
                  {state.rewards.referralCode}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy(state.rewards.referralCode, 'Referral code')}
                  className="min-h-[40px] inline-flex items-center gap-1 rounded-full border border-[#EAE6DF] px-3 text-xs font-semibold"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy
                </button>
                <button
                  type="button"
                  onClick={simulateReferralReward}
                  className="min-h-[40px] inline-flex items-center gap-1 rounded-full bg-[#FFEDE8] px-3 text-xs font-semibold text-[#AB3504]"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Simulate Share
                </button>
              </div>
            </div>

            {/* Ledger */}
            <div>
              <p className="text-xs font-semibold text-[#5E5F5D] mb-2">Recent Ledger (Idempotent)</p>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {state.rewards.ledger.map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#EAE6DF] px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#1A1C1A] truncate">{l.description}</p>
                      <p className="text-[#70706E] font-mono truncate">{l.idempotencyKey}</p>
                    </div>
                    <div className="text-right shrink-0 tabular-nums font-semibold">
                      <p className={l.pointsDelta >= 0 ? 'text-[#006E2D]' : 'text-[#AB3504]'}>
                        {l.pointsDelta >= 0 ? '+' : ''}
                        {l.pointsDelta} pts
                      </p>
                      {l.promoBalanceDeltaInr > 0 && (
                        <p className="text-[#AB3504]">+₹{l.promoBalanceDeltaInr} promo</p>
                      )}
                      {l.withdrawableDeltaInr > 0 && (
                        <p className="text-[#006E2D]">+₹{l.withdrawableDeltaInr} cash</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* SECTION 3: ALERTS & QUIET HOURS */}
      {section === 'alerts' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#1A1C1A] flex items-center gap-2">
                <Bell className="h-5 w-5 text-[#E05A2B]" aria-hidden="true" />
                Alert Center
              </h2>
              {unreadAlerts > 0 && (
                <button
                  type="button"
                  onClick={markAllNotificationsRead}
                  className="text-xs font-semibold text-[#AB3504] hover:underline"
                >
                  Mark all read
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              {state.notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => markNotificationRead(n.id)}
                  className={`w-full text-left rounded-2xl border p-3.5 transition-colors ${
                    n.read
                      ? 'border-[#EAE6DF] bg-[#FAF9F6]'
                      : 'border-[#E05A2B]/35 bg-[#FFEDE8]/55'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-[#5E5F5D]">
                    <span className="font-semibold text-[#1A1C1A]">{n.category}</span>
                    <span className="tabular-nums">{n.timestamp}</span>
                  </div>
                  <p className="mt-1 text-sm font-bold text-[#1A1C1A]">{n.title}</p>
                  <p className="mt-0.5 text-xs text-[#5E5F5D]">{n.body}</p>
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-5 space-y-4">
            <h2 className="text-lg font-bold text-[#1A1C1A]">Categories &amp; Quiet Hours</h2>
            {(
              [
                ['allergyAlerts', 'Allergy & Cross-Contact Locks'],
                ['bpSodiumReminders', 'BP Sodium & Sugar Reminders'],
                ['mealWindowNudges', '6 PM & Meal Window Nudges'],
                ['pantryExpiry', 'Pantry Expiry Alerts'],
                ['rewardsUpdates', 'Rewards & QA Ticket Updates'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between gap-3 min-h-[44px] cursor-pointer">
                <span className="text-sm font-medium text-[#1A1C1A]">{label}</span>
                <input
                  type="checkbox"
                  checked={state.notificationSettings[key]}
                  onChange={(e) => updateNotificationSettings({ [key]: e.target.checked })}
                  className="h-5 w-5 accent-[#E05A2B]"
                />
              </label>
            ))}

            <div className="pt-3 border-t border-[#EAE6DF] space-y-3">
              <label className="flex items-center justify-between gap-3 min-h-[44px] cursor-pointer">
                <span className="text-sm font-bold text-[#1A1C1A]">Quiet Hours</span>
                <input
                  type="checkbox"
                  checked={state.notificationSettings.quietHoursEnabled}
                  onChange={(e) =>
                    updateNotificationSettings({ quietHoursEnabled: e.target.checked })
                  }
                  className="h-5 w-5 accent-[#E05A2B]"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="quiet-start" className="block text-xs font-semibold text-[#5E5F5D] mb-1">
                    Start
                  </label>
                  <input
                    id="quiet-start"
                    type="time"
                    value={state.notificationSettings.quietStart}
                    onChange={(e) => updateNotificationSettings({ quietStart: e.target.value })}
                    className="w-full min-h-[44px] rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-3 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="quiet-end" className="block text-xs font-semibold text-[#5E5F5D] mb-1">
                    End
                  </label>
                  <input
                    id="quiet-end"
                    type="time"
                    value={state.notificationSettings.quietEnd}
                    onChange={(e) => updateNotificationSettings({ quietEnd: e.target.value })}
                    className="w-full min-h-[44px] rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-3 text-sm tabular-nums"
                  />
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* SECTION 4: HEALTH CONNECTORS & READ-ONLY MCP PREVIEW */}
      {section === 'connectors' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-5 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-[#1A1C1A]">Wearable &amp; Health Sync</h2>
              <p className="mt-1 text-xs text-[#5E5F5D]">
                Simulated preview connectors — swap cleanly to real OAuth webhooks when connecting a
                backend.
              </p>
            </div>

            <div className="space-y-3">
              {state.connectors.map((c) => (
                <div
                  key={c.id}
                  className="rounded-2xl border border-[#EAE6DF] bg-[#FAF9F6] p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#1A1C1A]">{c.name}</p>
                      <p className="text-xs text-[#5E5F5D]">{c.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleConnector(c.id)}
                      className={`min-h-[38px] rounded-full px-3.5 text-xs font-semibold border shrink-0 ${
                        c.connected
                          ? 'border-[#16A34A] bg-[#EAF9EE] text-[#006E2D]'
                          : 'border-[#EAE6DF] bg-[#FFFFFF] text-[#5E5F5D]'
                      }`}
                    >
                      {c.connected ? 'Connected' : 'Connect'}
                    </button>
                  </div>
                  {c.connected && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EAE6DF] text-xs">
                      <span className="text-[#006E2D] font-medium tabular-nums">
                        {c.lastReading} · Synced {c.lastSyncedAt}
                      </span>
                      <button
                        type="button"
                        onClick={() => syncConnector(c.id)}
                        className="inline-flex items-center gap-1 font-semibold text-[#1A1C1A] hover:underline"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Sync Now
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <div className="space-y-5">
            {/* Read-Only MCP Token Preview Card */}
            <section className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-[#E05A2B]" aria-hidden="true" />
                <h2 className="text-lg font-bold text-[#1A1C1A]">Read-Only MCP Token Preview</h2>
              </div>
              <p className="text-xs text-[#5E5F5D]">
                Scoped strictly read-only for external culinary assistants to check your hard allergen
                &amp; BP rules without write access.
              </p>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-3.5 py-3">
                <code className="text-xs font-mono text-[#1A1C1A] truncate">
                  {state.mcpPreviewToken}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopy(state.mcpPreviewToken, 'MCP preview token')}
                  className="min-h-[36px] inline-flex items-center gap-1 rounded-full bg-[#FFFFFF] border border-[#EAE6DF] px-3 text-xs font-semibold shrink-0"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy
                </button>
              </div>
              <p className="text-xs text-[#70706E]">
                Allowed scopes: <span className="font-mono">profile:read</span> ·{' '}
                <span className="font-mono">safety_rules:read</span> ·{' '}
                <span className="font-mono">pantry:read</span>
              </p>
            </section>

            {/* PWA Install Card */}
            <section className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-5 space-y-3">
              <h2 className="text-base font-bold text-[#1A1C1A]">Device &amp; Offline Storage</h2>
              <p className="text-xs text-[#5E5F5D]">
                Client state is stored locally behind a typed repository boundary ready for future
                PostgreSQL / Prisma synchronization.
              </p>
              {!isInstalled && (
                <button
                  type="button"
                  onClick={() => {
                    if (isInstallable) {
                      void install();
                    } else {
                      showToast(
                        isIOS
                          ? 'In Safari, tap Share → Add to Home Screen.'
                          : 'Use your browser menu to install TasteGuard as an app.',
                        'neutral'
                      );
                    }
                  }}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-full bg-[#E05A2B] px-5 text-xs font-semibold text-white"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {isIOS ? 'iOS Install Steps' : 'Install TasteGuard App'}
                </button>
              )}
            </section>
          </div>
        </div>
      )}

      {showMedicalModal && (
        <MultimodalModal
          initialTab="ocr"
          onClose={() => setShowMedicalModal(false)}
        />
      )}
    </div>
  );
};

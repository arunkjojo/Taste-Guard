import React, { useMemo, useState } from 'react';
import {
  Car,
  CheckCircle2,
  Clock,
  MapPin,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { parseVoiceTranscript } from '../services/inputParser';
import { runTasteDiscovery, TASTE_TAG_LABELS } from '../services/tasteMatcher';
import { useTasteGuard } from '../store/TasteGuardContext';
import { ParkingType, SoftFlavorKey } from '../types/tasteguard';

interface RestaurantsHubProps {
  onClose: () => void;
  onOpenChefCard: () => void;
}

type SortMode = 'nearest' | 'popular' | 'budget';

const PARKING_FILTERS: ParkingType[] = ['Dedicated Car', 'Two-Wheeler', 'Street'];
const FEATURE_FILTERS = [
  'Allergy Protocol',
  'Low-Sodium Option',
  'Diabetic Friendly',
  'Outdoor Seating',
  'Late Open',
];
const QUICK_TASTES = ['more cheesy', 'spicy', 'salty', 'crunchy', 'umami', 'mild'];

export const RestaurantsHub: React.FC<RestaurantsHubProps> = ({ onClose, onOpenChefCard }) => {
  const { restaurants, rankedDishes, state, setVoiceFilter, logRestaurantVisit } = useTasteGuard();
  const [sortMode, setSortMode] = useState<SortMode>('nearest');
  const [budgetFilter, setBudgetFilter] = useState<'ALL' | '₹' | '₹₹' | '₹₹₹'>('ALL');
  const [parkingFilter, setParkingFilter] = useState<ParkingType | 'ALL'>('ALL');
  const [featureFilter, setFeatureFilter] = useState<string | 'ALL'>('ALL');
  const [tasteInput, setTasteInput] = useState(state.voiceFilter?.rawTranscript ?? '');
  const [showSafeFallback, setShowSafeFallback] = useState(false);

  const handleTasteInputChange = (val: string) => {
    setTasteInput(val);
    setShowSafeFallback(false);
    if (!val.trim()) {
      setVoiceFilter(null);
      return;
    }
    const parsed = parseVoiceTranscript(val, state.language, state.hardConstraints, 'text');
    setVoiceFilter(parsed);
  };

  const removeTag = (tag: SoftFlavorKey) => {
    if (!state.voiceFilter) return;
    const nextFlavors = state.voiceFilter.requestedFlavors.filter((f) => f !== tag);
    const nextWeights = { ...(state.voiceFilter.tagWeights ?? {}) };
    delete nextWeights[tag];
    if (nextFlavors.length === 0 && state.voiceFilter.queryKeywords.length === 0) {
      setTasteInput('');
      setVoiceFilter(null);
      return;
    }
    setVoiceFilter({ ...state.voiceFilter, requestedFlavors: nextFlavors, tagWeights: nextWeights });
    setShowSafeFallback(false);
  };

  const removeKeyword = (kw: string) => {
    if (!state.voiceFilter) return;
    const nextKeywords = state.voiceFilter.queryKeywords.filter((k) => k !== kw);
    if (nextKeywords.length === 0 && state.voiceFilter.requestedFlavors.length === 0) {
      setTasteInput('');
      setVoiceFilter(null);
      return;
    }
    setVoiceFilter({ ...state.voiceFilter, queryKeywords: nextKeywords });
    setShowSafeFallback(false);
  };

  const activeTags = state.voiceFilter?.requestedFlavors ?? [];
  const activeTagWeights = state.voiceFilter?.tagWeights ?? {};
  const activeKeywords = state.voiceFilter?.queryKeywords ?? [];
  const hasTasteQuery = activeTags.length > 0 || activeKeywords.length > 0;

  const discovery = useMemo(
    () =>
      runTasteDiscovery({
        rankedDishes,
        requestedTags: activeTags,
        tagWeights: activeTagWeights,
        keywords: activeKeywords,
        maxPrepMinutes: state.voiceFilter?.maxPrepMinutes,
        safetyFilter: 'ALL',
        savedDishIds: state.savedDishIds,
        allergens: state.hardConstraints.allergens,
        sodiumCapMg: state.hardConstraints.sodiumCapMg,
        sugarCapG: state.hardConstraints.sugarCapG,
      }),
    [
      rankedDishes,
      activeTags,
      activeTagWeights,
      activeKeywords,
      state.voiceFilter?.maxPrepMinutes,
      state.savedDishIds,
      state.hardConstraints.allergens,
      state.hardConstraints.sodiumCapMg,
      state.hardConstraints.sugarCapG,
    ]
  );

  const restaurantResults = useMemo(() => {
    const scored = restaurants.map((rest) => {
      const restText = `${rest.name} ${rest.cuisine} ${rest.neighborhood} ${rest.features.join(' ')}`.toLowerCase();
      const keywordHit = activeKeywords.some((kw) => restText.includes(kw.toLowerCase()));

      // Match dishes belonging to this restaurant from synonym-normalized taste scorer
      const matchedDishes = discovery.items.filter((d) =>
        d.ranked.dish.restaurantIds.includes(rest.id)
      );
      const safeMatches = matchedDishes.filter((d) => d.ranked.evaluation.status !== 'BLOCKED');
      const blockedMatches = matchedDishes.filter((d) => d.ranked.evaluation.status === 'BLOCKED');

      const bestSafePct = safeMatches.length
        ? Math.max(...safeMatches.map((m) => m.tasteMatchPct))
        : keywordHit
        ? 78
        : 0;

      const totalSafeAtRest = rankedDishes.filter(
        (rd) =>
          rd.dish.restaurantIds.includes(rest.id) && rd.evaluation.status !== 'BLOCKED'
      ).length;

      return {
        restaurant: rest,
        safeMatches,
        blockedMatches,
        keywordHit,
        bestSafePct,
        totalSafeAtRest,
        matchesTaste: !hasTasteQuery || safeMatches.length > 0 || keywordHit,
      };
    });

    let list = scored.filter((item) => {
      if (budgetFilter !== 'ALL' && item.restaurant.budgetTier !== budgetFilter) return false;
      if (parkingFilter !== 'ALL' && !item.restaurant.parking.includes(parkingFilter)) return false;
      if (featureFilter !== 'ALL' && !item.restaurant.features.includes(featureFilter)) return false;
      if (!showSafeFallback && !item.matchesTaste) return false;
      if (showSafeFallback && item.totalSafeAtRest === 0) return false;
      return true;
    });

    if (hasTasteQuery) {
      list.sort((a, b) => {
        const pctDiff = b.bestSafePct - a.bestSafePct;
        if (pctDiff !== 0) return pctDiff;
        const countDiff = b.safeMatches.length - a.safeMatches.length;
        if (countDiff !== 0) return countDiff;
        return a.restaurant.distanceKm - b.restaurant.distanceKm;
      });
    } else if (sortMode === 'nearest') {
      list.sort((a, b) => a.restaurant.distanceKm - b.restaurant.distanceKm);
    } else if (sortMode === 'popular') {
      list.sort((a, b) => b.restaurant.popularScore - a.restaurant.popularScore);
    } else {
      list.sort((a, b) => a.restaurant.avgForTwoInr - b.restaurant.avgForTwoInr);
    }
    return list;
  }, [
    restaurants,
    discovery.items,
    rankedDishes,
    activeKeywords,
    hasTasteQuery,
    budgetFilter,
    parkingFilter,
    featureFilter,
    sortMode,
    showSafeFallback,
  ]);

  const blockedOnlyRestaurants = useMemo(() => {
    if (!hasTasteQuery) return [];
    return restaurants
      .map((rest) => {
        const blocked = discovery.items.filter(
          (d) =>
            d.ranked.dish.restaurantIds.includes(rest.id) &&
            d.ranked.evaluation.status === 'BLOCKED'
        );
        return { rest, blocked };
      })
      .filter((x) => x.blocked.length > 0);
  }, [restaurants, discovery.items, hasTasteQuery]);

  return (
    <div
      className="fixed top-0 left-0 right-0 bottom-[calc(64px+env(safe-area-inset-bottom))] lg:bottom-0 z-50 flex flex-col bg-[#FAF9F6] text-[#1A1C1A] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="restaurants-hub-title"
    >
      <div className="sticky top-0 z-10 border-b border-[#EAE6DF] bg-[#FFFFFF] px-4 py-3">
        <div className="mx-auto max-w-5xl flex items-center justify-between gap-3">
          <div>
            <h2 id="restaurants-hub-title" className="text-lg font-bold">
              Restaurants Hub · {state.contextOverride.city}
            </h2>
            <p className="text-xs text-[#5E5F5D]">
              Search by taste, dish, or cuisine — filtered safely around your allergy &amp; BP caps.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Restaurants Hub"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full border border-[#EAE6DF] hover:bg-[#FAF9F6]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mx-auto w-full max-w-5xl px-4 py-6 space-y-6">
        {/* Taste / Food Search Bar inside Restaurants Hub */}
        <section className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-4 space-y-3.5">
          <div className="flex items-center gap-2 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-4 py-1.5">
            <Search className="h-4 w-4 text-[#5E5F5D] shrink-0" aria-hidden="true" />
            <input
              type="text"
              enterKeyHint="search"
              value={tasteInput}
              onChange={(e) => handleTasteInputChange(e.target.value)}
              placeholder='Type taste or food (e.g., "more cheesy", "spicy", "dosa", "mild")...'
              aria-label="Search restaurants by taste or food"
              className="flex-1 min-w-0 min-h-[40px] bg-transparent text-sm text-[#1A1C1A] placeholder:text-[#70706E] focus:outline-none"
            />
            {tasteInput && (
              <button
                type="button"
                onClick={() => handleTasteInputChange('')}
                aria-label="Clear taste search"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full hover:bg-[#EAE6DF]/60"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Removable Extracted Taste Chips */}
          {hasTasteQuery ? (
            <div className="flex flex-wrap items-center gap-1.5" aria-live="polite">
              <span className="text-[11px] font-semibold text-[#5E5F5D] mr-1">Understood:</span>
              {activeTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => removeTag(tag)}
                  className="min-h-[32px] inline-flex items-center gap-1 rounded-full border border-[#E05A2B]/40 bg-[#FFEDE8] px-3 text-xs font-semibold text-[#AB3504] whitespace-nowrap"
                >
                  {(activeTagWeights[tag] ?? 1) > 1
                    ? `${TASTE_TAG_LABELS[tag]} ↑`
                    : TASTE_TAG_LABELS[tag]}
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ))}
              {activeKeywords.map((kw) => (
                <button
                  key={kw}
                  type="button"
                  onClick={() => removeKeyword(kw)}
                  className="min-h-[32px] inline-flex items-center gap-1 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-3 text-xs font-semibold text-[#5E5F5D] whitespace-nowrap"
                >
                  “{kw}”
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_TASTES.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => handleTasteInputChange(phrase)}
                  className="min-h-[32px] rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-3 text-xs font-medium text-[#5E5F5D] hover:text-[#AB3504] hover:border-[#E05A2B]/40 whitespace-nowrap"
                >
                  {phrase.charAt(0).toUpperCase() + phrase.slice(1)}
                </button>
              ))}
            </div>
          )}

          {/* Sort + Budget */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EAE6DF]">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'nearest', label: 'Nearest' },
                  { id: 'popular', label: 'Popular' },
                  { id: 'budget', label: 'Lowest Cost' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSortMode(m.id)}
                  className={`min-h-[40px] rounded-full px-4 text-xs font-semibold border transition-colors ${
                    sortMode === m.id
                      ? 'border-[#1A1C1A] bg-[#1A1C1A] text-white'
                      : 'border-[#EAE6DF] bg-[#FAF9F6] text-[#5E5F5D]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(['ALL', '₹', '₹₹', '₹₹₹'] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setBudgetFilter(tier)}
                  className={`min-h-[40px] rounded-full px-3.5 text-xs font-semibold border transition-colors ${
                    budgetFilter === tier
                      ? 'border-[#E05A2B] bg-[#FFEDE8] text-[#AB3504]'
                      : 'border-[#EAE6DF] text-[#5E5F5D]'
                  }`}
                >
                  {tier === 'ALL' ? 'Any Budget' : tier}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#5E5F5D] flex items-center gap-1 mr-1">
              <Car className="h-3.5 w-3.5" aria-hidden="true" />
              Parking:
            </span>
            <button
              type="button"
              onClick={() => setParkingFilter('ALL')}
              className={`min-h-[36px] rounded-full px-3 text-xs font-semibold border ${
                parkingFilter === 'ALL'
                  ? 'border-[#E05A2B] bg-[#FFEDE8] text-[#AB3504]'
                  : 'border-[#EAE6DF] text-[#5E5F5D]'
              }`}
            >
              Any
            </button>
            {PARKING_FILTERS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setParkingFilter(p)}
                className={`min-h-[36px] rounded-full px-3 text-xs font-semibold border whitespace-nowrap ${
                  parkingFilter === p
                    ? 'border-[#E05A2B] bg-[#FFEDE8] text-[#AB3504]'
                    : 'border-[#EAE6DF] text-[#5E5F5D]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#5E5F5D] mr-1">Features:</span>
            <button
              type="button"
              onClick={() => setFeatureFilter('ALL')}
              className={`min-h-[36px] rounded-full px-3 text-xs font-semibold border ${
                featureFilter === 'ALL'
                  ? 'border-[#16A34A] bg-[#EAF9EE] text-[#006E2D]'
                  : 'border-[#EAE6DF] text-[#5E5F5D]'
              }`}
            >
              All
            </button>
            {FEATURE_FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFeatureFilter(f)}
                className={`min-h-[36px] rounded-full px-3 text-xs font-semibold border whitespace-nowrap ${
                  featureFilter === f
                    ? 'border-[#16A34A] bg-[#EAF9EE] text-[#006E2D]'
                    : 'border-[#EAE6DF] text-[#5E5F5D]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </section>

        {/* Recent Visits History */}
        {state.recentVisits.length > 0 && !hasTasteQuery && (
          <section aria-label="Recent Visits">
            <h3 className="text-sm font-bold text-[#1A1C1A] mb-3 flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-[#5E5F5D]" aria-hidden="true" />
              Recent Visits
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {state.recentVisits.slice(0, 3).map((visit) => {
                const rest = restaurants.find((r) => r.id === visit.restaurantId);
                if (!rest) return null;
                return (
                  <div
                    key={`${visit.restaurantId}-${visit.visitedAt}`}
                    className="rounded-2xl border border-[#EAE6DF] bg-[#FFFFFF] p-3.5"
                  >
                    <p className="text-xs text-[#5E5F5D]">
                      {visit.visitedAt} · {rest.neighborhood}
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-[#1A1C1A]">{rest.name}</p>
                    <p className="mt-1 text-xs text-[#006E2D] font-medium">
                      Ordered: {visit.dishName}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Results */}
        {restaurantResults.length === 0 ? (
          <div className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-6 sm:p-8 space-y-4 text-center">
            <p className="text-base font-bold text-[#1A1C1A]">
              No restaurants safely match all active filters.
            </p>
            <p className="text-xs text-[#5E5F5D] max-w-md mx-auto">
              Allergy and BP/sugar limits ({state.hardConstraints.sodiumCapMg} mg Na ·{' '}
              {state.hardConstraints.sugarCapG} g sugar) were not bypassed.
            </p>
            {discovery.blockers.length > 0 && (
              <ul className="mx-auto max-w-md space-y-1.5 text-left text-xs">
                {discovery.blockers.map((b) => (
                  <li
                    key={b.label}
                    className="flex items-center justify-between rounded-xl bg-[#FFEDEA] px-3.5 py-2 text-[#BA1A1A] font-medium"
                  >
                    <span>{b.label}</span>
                    <span className="font-bold tabular-nums">{b.count}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setBudgetFilter('ALL');
                  setParkingFilter('ALL');
                  setFeatureFilter('ALL');
                  setShowSafeFallback(true);
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-[#16A34A] px-5 text-xs font-semibold text-white"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Show Closest Safe Restaurants
              </button>
              <button
                type="button"
                onClick={() => {
                  setTasteInput('');
                  setVoiceFilter(null);
                  setBudgetFilter('ALL');
                  setParkingFilter('ALL');
                  setFeatureFilter('ALL');
                  setShowSafeFallback(false);
                }}
                className="min-h-[44px] rounded-full border border-[#EAE6DF] px-5 text-xs font-semibold text-[#1A1C1A]"
              >
                Reset Filters
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {restaurantResults.map(
              ({ restaurant: rest, safeMatches, blockedMatches, bestSafePct, totalSafeAtRest }) => (
                <article
                  key={rest.id}
                  className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-[#1A1C1A]">{rest.name}</h3>
                        <p className="text-xs text-[#5E5F5D] mt-0.5 flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {rest.neighborhood} · {rest.distanceKm.toFixed(1)} km
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-sm font-bold text-[#1A1C1A] tabular-nums shrink-0">
                        <Star
                          className="h-4 w-4 fill-[#D97706] text-[#D97706]"
                          aria-hidden="true"
                        />
                        {rest.rating.toFixed(1)}
                      </span>
                    </div>

                    <p className="mt-2.5 text-xs text-[#5E5F5D] tabular-nums">
                      {rest.cuisine} · {rest.budgetTier} (₹{rest.avgForTwoInr} for two) ·{' '}
                      {rest.openHours}
                    </p>

                    {hasTasteQuery && safeMatches.length > 0 && (
                      <div className="mt-2.5 rounded-xl bg-[#EAF9EE] px-3 py-2 text-xs text-[#006E2D]">
                        <p className="font-semibold tabular-nums">
                          {bestSafePct}% taste match · Safe dishes here:
                        </p>
                        <p className="mt-0.5 font-medium">
                          {safeMatches
                            .slice(0, 2)
                            .map((m) => m.ranked.dish.name)
                            .join(', ')}
                        </p>
                      </div>
                    )}

                    {hasTasteQuery && blockedMatches.length > 0 && (
                      <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-[#FFEDEA] px-3 py-2 text-xs text-[#BA1A1A] font-medium">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          Locked here: {blockedMatches[0].ranked.dish.name} (
                          {blockedMatches[0].ranked.evaluation.hardLocks[0]})
                        </span>
                      </p>
                    )}

                    <p className="mt-2 text-xs text-[#1A1C1A]">
                      <strong>Parking:</strong> {rest.parking.join(' · ')}
                    </p>
                    <p className="mt-1 text-xs text-[#5E5F5D]">{rest.features.join(' · ')}</p>
                  </div>

                  <div className="pt-3 border-t border-[#EAE6DF] flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#006E2D] tabular-nums">
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      {totalSafeAtRest} safe dish{totalSafeAtRest === 1 ? '' : 'es'}
                      {rest.chefCardFriendly ? ' · Chef Card Ready' : ''}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          logRestaurantVisit(
                            rest.id,
                            safeMatches[0]?.ranked.dish.name ?? 'Safe Chef-Verified Pick'
                          )
                        }
                        className="min-h-[40px] inline-flex items-center gap-1 rounded-full border border-[#EAE6DF] px-3 text-xs font-semibold text-[#1A1C1A] hover:bg-[#FAF9F6]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Log Visit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenChefCard();
                        }}
                        className="min-h-[40px] rounded-full bg-[#E05A2B] px-3.5 text-xs font-semibold text-white hover:bg-[#c84d22]"
                      >
                        Chef Card
                      </button>
                    </div>
                  </div>
                </article>
              )
            )}
          </div>
        )}

        {hasTasteQuery && blockedOnlyRestaurants.length > 0 && restaurantResults.length === 0 && (
          <p className="text-xs text-[#5E5F5D] text-center">
            {blockedOnlyRestaurants.length} restaurant(s) matched your taste tag only on locked dishes.
          </p>
        )}
      </div>
    </div>
  );
};

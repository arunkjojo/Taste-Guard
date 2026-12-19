import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Barcode,
  Bookmark,
  ChefHat,
  Clock,
  CloudSun,
  FileText,
  MapPin,
  Mic,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import { parseVoiceTranscript } from '../services/inputParser';
import {
  runTasteDiscovery,
  ScoredDiscoverDish,
  TASTE_TAG_LABELS,
} from '../services/tasteMatcher';
import { useTasteGuard } from '../store/TasteGuardContext';
import { Dish, MealWindow, SoftFlavorKey } from '../types/tasteguard';
import { ChefOrderFlow } from './ChefOrderFlow';
import { CorrectionLoopModal } from './CorrectionLoopModal';
import { DishDetailSheet } from './DishDetailSheet';
import { DishVisual } from './DishVisual';
import { LiveCookingCompanion } from './LiveCookingCompanion';
import { MultimodalModal, MultimodalTab } from './MultimodalModal';
import { RestaurantsHub } from './RestaurantsHub';
import { SafetyBadge } from './SafetyBadge';

interface DiscoverViewProps {
  onOpenChefCard: () => void;
}

type SafetyFilter = 'ALL' | 'SAFE_ONLY' | 'SAVED' | 'QUICK';

const QUICK_TASTE_CHIPS: { label: string; phrase: string }[] = [
  { label: 'More cheesy', phrase: 'more cheesy' },
  { label: 'Spicy', phrase: 'spicy' },
  { label: 'Salty', phrase: 'salty' },
  { label: 'Crunchy', phrase: 'crunchy' },
  { label: 'Umami', phrase: 'umami' },
  { label: 'Mild', phrase: 'mild' },
];

export const DiscoverView: React.FC<DiscoverViewProps> = ({ onOpenChefCard }) => {
  const {
    state,
    restaurants,
    rankedDishes,
    context,
    updateContextOverride,
    setVoiceFilter,
    toggleSaveDish,
    showToast,
  } = useTasteGuard();

  const [discoverMode, setDiscoverMode] = useState<'chef-order' | 'feed'>('chef-order');
  const [safetyFilter, setSafetyFilter] = useState<SafetyFilter>('ALL');
  const [selectedDishId, setSelectedDishId] = useState<string | null>(null);
  const [correctionDish, setCorrectionDish] = useState<Dish | null>(null);
  const [cookingDish, setCookingDish] = useState<Dish | null>(null);
  const [multimodalTab, setMultimodalTab] = useState<MultimodalTab | null>(null);
  const [showRestaurants, setShowRestaurants] = useState(false);
  const [searchQuery, setSearchQuery] = useState(state.voiceFilter?.rawTranscript ?? '');
  const [showAlternativesMode, setShowAlternativesMode] = useState(false);

  React.useEffect(() => {
    if (state.voiceFilter?.source === 'voice') {
      setSearchQuery(state.voiceFilter.rawTranscript);
      setShowAlternativesMode(false);
    }
  }, [state.voiceFilter?.parsedAt, state.voiceFilter?.source, state.voiceFilter?.rawTranscript]);

  // Sync live search bar typing through the same synonym-normalized taste parser as Voice
  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setShowAlternativesMode(false);
    if (!value.trim()) {
      setVoiceFilter(null);
      return;
    }
    const parsed = parseVoiceTranscript(value, state.language, state.hardConstraints, 'text');
    setVoiceFilter(parsed);
  };

  const applyQuickTaste = (phrase: string) => {
    const existing = searchQuery.trim();
    const nextText = existing ? `${existing} ${phrase}` : phrase;
    setSearchQuery(nextText);
    setShowAlternativesMode(false);
    const parsed = parseVoiceTranscript(nextText, state.language, state.hardConstraints, 'text');
    setVoiceFilter(parsed);
  };

  const removeTasteTag = (tag: SoftFlavorKey) => {
    if (!state.voiceFilter) return;
    const nextFlavors = state.voiceFilter.requestedFlavors.filter((f) => f !== tag);
    const nextWeights = { ...(state.voiceFilter.tagWeights ?? {}) };
    delete nextWeights[tag];

    if (
      nextFlavors.length === 0 &&
      state.voiceFilter.queryKeywords.length === 0 &&
      !state.voiceFilter.maxPrepMinutes
    ) {
      setVoiceFilter(null);
      setSearchQuery('');
      return;
    }
    setVoiceFilter({
      ...state.voiceFilter,
      requestedFlavors: nextFlavors,
      tagWeights: nextWeights,
    });
    setShowAlternativesMode(false);
  };

  const removeKeywordChip = (kw: string) => {
    if (!state.voiceFilter) return;
    const nextKeywords = state.voiceFilter.queryKeywords.filter((k) => k !== kw);
    if (
      nextKeywords.length === 0 &&
      state.voiceFilter.requestedFlavors.length === 0 &&
      !state.voiceFilter.maxPrepMinutes
    ) {
      setVoiceFilter(null);
      setSearchQuery('');
      return;
    }
    setVoiceFilter({
      ...state.voiceFilter,
      queryKeywords: nextKeywords,
    });
    setShowAlternativesMode(false);
  };

  const removePrepTimeChip = () => {
    if (!state.voiceFilter) return;
    if (
      state.voiceFilter.requestedFlavors.length === 0 &&
      state.voiceFilter.queryKeywords.length === 0
    ) {
      setVoiceFilter(null);
      setSearchQuery('');
      return;
    }
    setVoiceFilter({
      ...state.voiceFilter,
      maxPrepMinutes: undefined,
    });
    setShowAlternativesMode(false);
  };

  const clearAllSearchFilters = () => {
    setSearchQuery('');
    setVoiceFilter(null);
    setSafetyFilter('ALL');
    setShowAlternativesMode(false);
  };

  // Top safe instant decision pick for current meal window
  const instantPick = useMemo(() => {
    return (
      rankedDishes.find(
        (r) => r.evaluation.status === 'SAFE' && r.dish.mealWindows.includes(context.mealWindow)
      ) || rankedDishes.find((r) => r.evaluation.status === 'SAFE')
    );
  }, [rankedDishes, context.mealWindow]);

  const activeTags = state.voiceFilter?.requestedFlavors ?? [];
  const activeTagWeights = state.voiceFilter?.tagWeights ?? {};
  const activeKeywords = state.voiceFilter?.queryKeywords ?? [];
  const activeMaxPrep = state.voiceFilter?.maxPrepMinutes;
  const hasExtractedChips =
    activeTags.length > 0 || activeKeywords.length > 0 || Boolean(activeMaxPrep);

  const discovery = useMemo(
    () =>
      runTasteDiscovery({
        rankedDishes,
        requestedTags: activeTags,
        tagWeights: activeTagWeights,
        keywords: activeKeywords,
        maxPrepMinutes: activeMaxPrep,
        safetyFilter,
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
      activeMaxPrep,
      safetyFilter,
      state.savedDishIds,
      state.hardConstraints.allergens,
      state.hardConstraints.sodiumCapMg,
      state.hardConstraints.sugarCapG,
    ]
  );

  const displayedItems: ScoredDiscoverDish[] =
    showAlternativesMode && discovery.items.length === 0
      ? discovery.closestSafeAlternatives
      : discovery.items;

  // Restaurants serving the matching SAFE dishes (or matching typed keywords)
  const matchingRestaurants = useMemo(() => {
    const byId = new Map<
      string,
      {
        restaurant: (typeof restaurants)[number];
        safeDishes: { name: string; pct: number }[];
        blockedDishes: { name: string; reason: string }[];
        bestPct: number;
      }
    >();

    for (const entry of displayedItems) {
      const { dish, evaluation } = entry.ranked;
      for (const restId of dish.restaurantIds) {
        const rest = restaurants.find((r) => r.id === restId);
        if (!rest) continue;
        let bucket = byId.get(restId);
        if (!bucket) {
          bucket = { restaurant: rest, safeDishes: [], blockedDishes: [], bestPct: 0 };
          byId.set(restId, bucket);
        }
        if (evaluation.status === 'BLOCKED') {
          bucket.blockedDishes.push({ name: dish.name, reason: evaluation.hardLocks[0] ?? 'Locked' });
        } else {
          bucket.safeDishes.push({ name: dish.name, pct: entry.tasteMatchPct });
          bucket.bestPct = Math.max(bucket.bestPct, entry.tasteMatchPct);
        }
      }
    }

    // Also include direct restaurant name/cuisine/neighborhood hits for typed keywords
    if (activeKeywords.length > 0) {
      for (const rest of restaurants) {
        const text = `${rest.name} ${rest.cuisine} ${rest.neighborhood}`.toLowerCase();
        if (activeKeywords.some((kw) => text.includes(kw.toLowerCase())) && !byId.has(rest.id)) {
          byId.set(rest.id, {
            restaurant: rest,
            safeDishes: [],
            blockedDishes: [],
            bestPct: 75,
          });
        }
      }
    }

    return Array.from(byId.values())
      .filter((b) => b.safeDishes.length > 0 || b.blockedDishes.length === 0)
      .sort((a, b) => {
        const pctDiff = b.bestPct - a.bestPct;
        if (pctDiff !== 0) return pctDiff;
        return a.restaurant.distanceKm - b.restaurant.distanceKm;
      })
      .slice(0, 6);
  }, [displayedItems, restaurants, activeKeywords]);

  const selectedRanked = selectedDishId
    ? rankedDishes.find((r) => r.dish.id === selectedDishId) ?? null
    : null;

  const safeCount = rankedDishes.filter((r) => r.evaluation.status === 'SAFE').length;
  const blockedCount = rankedDishes.filter((r) => r.evaluation.status === 'BLOCKED').length;

  return (
    <div className="space-y-6">
      {/* Mode Switcher: Voice-First Order to Chef (Open Now) vs Smart Dish Feed */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex items-center gap-1 rounded-full bg-[#F1F1EE] p-1 border border-[#EAE6DF]"
          role="tablist"
          aria-label="Discovery mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={discoverMode === 'chef-order'}
            onClick={() => setDiscoverMode('chef-order')}
            className={`min-h-[40px] rounded-full px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
              discoverMode === 'chef-order'
                ? 'bg-[#FFFFFF] text-[#1A1C1A] shadow-xs'
                : 'text-[#5E5F5D] hover:text-[#1A1C1A]'
            }`}
          >
            Open Now · Order to Chef
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={discoverMode === 'feed'}
            onClick={() => setDiscoverMode('feed')}
            className={`min-h-[40px] rounded-full px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
              discoverMode === 'feed'
                ? 'bg-[#FFFFFF] text-[#1A1C1A] shadow-xs'
                : 'text-[#5E5F5D] hover:text-[#1A1C1A]'
            }`}
          >
            Smart Feed &amp; Recipes
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMultimodalTab('ocr')}
          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#1A1C1A] hover:bg-[#FAF9F6] whitespace-nowrap"
        >
          <FileText className="h-3.5 w-3.5 text-[#E05A2B]" aria-hidden="true" />
          Upload Medical Report
        </button>
      </div>

      {discoverMode === 'chef-order' ? (
        <>
          <ChefOrderFlow />
          {multimodalTab && (
            <MultimodalModal
              initialTab={multimodalTab}
              onClose={() => setMultimodalTab(null)}
              onSelectDish={(dish) => setSelectedDishId(dish.id)}
            />
          )}
          {selectedRanked && (
            <DishDetailSheet
              ranked={selectedRanked}
              onClose={() => setSelectedDishId(null)}
              onOpenCorrection={(d) => {
                setSelectedDishId(null);
                setCorrectionDish(d);
              }}
              onOpenCookCompanion={(d) => {
                setSelectedDishId(null);
                setCookingDish(d);
              }}
              onSwitchDish={(id) => setSelectedDishId(id)}
            />
          )}
          {correctionDish && (
            <CorrectionLoopModal
              dish={correctionDish}
              initialAdjustment={state.dishAdjustments[correctionDish.id] ?? correctionDish.defaultAdjustment}
              onClose={() => setCorrectionDish(null)}
            />
          )}
          {cookingDish && (
            <LiveCookingCompanion dish={cookingDish} onClose={() => setCookingDish(null)} />
          )}
        </>
      ) : (
      <>
      {/* Auto-Entry Context Header */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E5F5D]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="inline-flex items-center gap-1 font-semibold text-[#1A1C1A]">
              <MapPin className="h-3.5 w-3.5 text-[#E05A2B]" aria-hidden="true" />
              {context.city}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <CloudSun className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
              {context.tempC}°C {context.weatherLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{context.timeLabel}</span>
          </div>

          <label className="inline-flex items-center gap-1.5">
            <span className="sr-only">Select meal window</span>
            <select
              value={state.contextOverride.mealWindow}
              onChange={(e) =>
                updateContextOverride({ mealWindow: e.target.value as MealWindow | 'Auto' })
              }
              className="min-h-[36px] rounded-full border border-[#EAE6DF] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#1A1C1A]"
            >
              <option value="Auto">Auto ({context.mealWindow})</option>
              <option value="Breakfast">Breakfast</option>
              <option value="Lunch">Lunch</option>
              <option value="Snack">6 PM Snack</option>
              <option value="Dinner">Dinner</option>
              <option value="Late-Night">Late-Night</option>
            </select>
          </label>
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1A1C1A] [text-wrap:balance]">
          Good {context.mealWindow === 'Breakfast' ? 'morning' : context.mealWindow === 'Lunch' ? 'afternoon' : 'evening'}, {state.userName.split(' ')[0]}
        </h1>
        <p className="text-sm text-[#5E5F5D] tabular-nums">
          {safeCount} dishes cleared safe · {blockedCount} locked by your hard allergy or BP rules.
        </p>
      </section>

      {/* Hero Split: Voice-to-Taste Card + 6 PM / Instant Decision Card */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Voice & Multimodal Search Card */}
        <div className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <p className="text-xs font-semibold text-[#AB3504]">Voice &amp; Smart Search</p>
            <h2 className="text-lg font-bold text-[#1A1C1A]">
              What sounds good right now?
            </h2>

            <div className="flex items-center gap-2 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] p-1.5 pl-4">
              <input
                type="text"
                enterKeyHint="search"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder='Try "more cheesy", "spicy", "salty", "mild"...'
                aria-label="Search dishes or taste preferences"
                className="flex-1 min-w-0 bg-transparent text-sm text-[#1A1C1A] placeholder:text-[#70706E] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={clearAllSearchFilters}
                  aria-label="Clear search"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-[#5E5F5D] hover:bg-[#EAE6DF]/60 shrink-0"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setMultimodalTab('voice')}
                aria-label="Open Voice-to-Taste search"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-[#E05A2B] text-white hover:bg-[#c84d22] transition-colors shrink-0"
              >
                <Mic className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Visible Removable Extracted Taste Tag Chips directly under the search bar */}
            {hasExtractedChips ? (
              <div className="space-y-2" aria-live="polite" aria-label="Extracted taste filters">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-[#5E5F5D] mr-1">
                    Understood:
                  </span>
                  {activeTags.map((tag) => {
                    const boosted = (activeTagWeights[tag] ?? 1) > 1;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => removeTasteTag(tag)}
                        aria-label={`Remove ${TASTE_TAG_LABELS[tag]} taste filter`}
                        className="min-h-[34px] inline-flex items-center gap-1.5 rounded-full border border-[#E05A2B]/40 bg-[#FFEDE8] px-3 text-xs font-semibold text-[#AB3504] hover:bg-[#ffe1d7] transition-colors whitespace-nowrap"
                      >
                        {boosted ? `${TASTE_TAG_LABELS[tag]} ↑` : TASTE_TAG_LABELS[tag]}
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    );
                  })}

                  {activeMaxPrep && (
                    <button
                      type="button"
                      onClick={removePrepTimeChip}
                      aria-label={`Remove under ${activeMaxPrep} mins filter`}
                      className="min-h-[34px] inline-flex items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-3 text-xs font-semibold text-[#1A1C1A] hover:bg-[#F1F1EE] whitespace-nowrap tabular-nums"
                    >
                      ≤ {activeMaxPrep} mins
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}

                  {activeKeywords.map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => removeKeywordChip(kw)}
                      aria-label={`Remove keyword ${kw}`}
                      className="min-h-[34px] inline-flex items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-3 text-xs font-semibold text-[#5E5F5D] hover:text-[#1A1C1A] whitespace-nowrap"
                    >
                      “{kw}”
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={clearAllSearchFilters}
                    className="min-h-[34px] px-2 text-xs font-semibold text-[#5E5F5D] hover:text-[#1A1C1A] underline underline-offset-2"
                  >
                    Clear all
                  </button>
                </div>

                {state.voiceFilter?.blockedCravingNotes &&
                  state.voiceFilter.blockedCravingNotes.length > 0 && (
                    <div className="space-y-1">
                      {state.voiceFilter.blockedCravingNotes.map((note) => (
                        <p
                          key={note}
                          className="flex items-start gap-1.5 rounded-xl bg-[#FFEDEA] px-3 py-2 text-xs font-medium text-[#BA1A1A]"
                        >
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{note}</span>
                        </p>
                      ))}
                    </div>
                  )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_TASTE_CHIPS.map((chip) => (
                  <button
                    key={chip.phrase}
                    type="button"
                    onClick={() => applyQuickTaste(chip.phrase)}
                    className="min-h-[34px] rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-3 text-xs font-medium text-[#5E5F5D] hover:border-[#E05A2B]/40 hover:text-[#AB3504] transition-colors whitespace-nowrap"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setMultimodalTab('ocr')}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-3.5 text-xs font-semibold text-[#1A1C1A] hover:bg-[#F1F1EE] whitespace-nowrap"
            >
              <FileText className="h-4 w-4 text-[#E05A2B]" aria-hidden="true" />
              Upload Medical Report
            </button>
            <button
              type="button"
              onClick={() => setMultimodalTab('barcode')}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-3.5 text-xs font-semibold text-[#1A1C1A] hover:bg-[#F1F1EE] whitespace-nowrap"
            >
              <Barcode className="h-4 w-4 text-[#5E5F5D]" aria-hidden="true" />
              Barcode
            </button>
            <button
              type="button"
              onClick={() => setShowRestaurants(true)}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-3.5 text-xs font-semibold text-[#1A1C1A] hover:bg-[#F1F1EE] whitespace-nowrap"
            >
              <Store className="h-4 w-4 text-[#006E2D]" aria-hidden="true" />
              Restaurants Hub
            </button>
          </div>
        </div>

        {/* 6 PM / Instant Decision Card */}
        {instantPick && (
          <div className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] overflow-hidden flex flex-col sm:flex-row">
            <button
              type="button"
              onClick={() => setSelectedDishId(instantPick.dish.id)}
              className="sm:w-44 shrink-0 text-left group"
              aria-label={`Open ${instantPick.dish.name}`}
            >
              <DishVisual dish={instantPick.dish} className="h-44 sm:h-full w-full" />
            </button>
            <div className="p-5 flex-1 flex flex-col justify-between gap-3 min-w-0">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#006E2D]">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    {context.decisionTitle}
                  </span>
                  <SafetyBadge status={instantPick.evaluation.status} compact />
                </div>
                <h2 className="mt-1.5 text-lg font-bold text-[#1A1C1A] leading-snug">
                  {instantPick.dish.name}
                </h2>
                <p className="mt-1 text-xs text-[#5E5F5D] leading-relaxed">
                  {context.decisionReason}
                </p>
                <p className="mt-2 text-xs text-[#1A1C1A] tabular-nums">
                  {instantPick.dish.prepMinutes} mins · ₹{instantPick.dish.costInr} ·{' '}
                  {instantPick.evaluation.adjustedNutrition.sodiumMg} mg sodium ·{' '}
                  {instantPick.evaluation.softMatchPct}% match
                </p>
                {instantPick.dish.addOnPairings[0] && (
                  <p className="mt-1.5 text-xs text-[#5E5F5D]">
                    Smart pairing: <span className="font-semibold text-[#1A1C1A]">{instantPick.dish.addOnPairings[0]}</span>
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedDishId(instantPick.dish.id)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-[#E05A2B] px-4 text-xs font-semibold text-white hover:bg-[#c84d22] whitespace-nowrap"
                >
                  Open Pick
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setCookingDish(instantPick.dish)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-4 text-xs font-semibold text-[#1A1C1A] hover:bg-[#F1F1EE] whitespace-nowrap"
                >
                  <ChefHat className="h-3.5 w-3.5" aria-hidden="true" />
                  Cook Live
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Filter Bar */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Dish safety filters">
          {(
            [
              { id: 'ALL', label: `All (${rankedDishes.length})` },
              { id: 'SAFE_ONLY', label: `Safe Only (${safeCount})` },
              { id: 'QUICK', label: 'Under 18m' },
              { id: 'SAVED', label: `Saved (${state.savedDishIds.length})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={safetyFilter === f.id}
              onClick={() => {
                setSafetyFilter(f.id);
                setShowAlternativesMode(false);
              }}
              className={`min-h-[40px] rounded-full px-4 text-xs font-semibold border transition-colors whitespace-nowrap tabular-nums ${
                safetyFilter === f.id
                  ? 'border-[#1A1C1A] bg-[#1A1C1A] text-white'
                  : 'border-[#EAE6DF] bg-[#FFFFFF] text-[#5E5F5D] hover:text-[#1A1C1A]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {hasExtractedChips && (
          <p className="text-xs font-medium text-[#5E5F5D] tabular-nums">
            Showing {displayedItems.length} result{displayedItems.length === 1 ? '' : 's'} · Soft OR match, strict AND safety
          </p>
        )}
      </section>

      {/* Alternatives Mode Banner */}
      {showAlternativesMode && discovery.items.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#16A34A]/35 bg-[#EAF9EE] px-4 py-3 text-xs text-[#006E2D]">
          <p className="font-semibold">
            Showing closest safe alternatives — all allergy, BP sodium ({state.hardConstraints.sodiumCapMg} mg), and sugar ({state.hardConstraints.sugarCapG} g) locks remain strictly active.
          </p>
          <button
            type="button"
            onClick={clearAllSearchFilters}
            className="min-h-[36px] rounded-full bg-white px-3 font-semibold text-[#006E2D] border border-[#16A34A]/30"
          >
            Clear Filters
          </button>
        </div>
      )}

      {/* Matching Restaurants Section (surfaces immediately when user types or speaks a taste/food) */}
      {hasExtractedChips && matchingRestaurants.length > 0 && (
        <section
          aria-label="Matching restaurants"
          className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#1A1C1A] flex items-center gap-2">
                <Store className="h-4 w-4 text-[#006E2D]" aria-hidden="true" />
                Matching Restaurants ({matchingRestaurants.length})
              </h2>
              <p className="text-xs text-[#5E5F5D]">
                Places serving safe dishes matched to your taste filters.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRestaurants(true)}
              className="min-h-[38px] inline-flex items-center gap-1 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-3.5 text-xs font-semibold text-[#1A1C1A] hover:bg-[#F1F1EE] whitespace-nowrap"
            >
              Filter All
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {matchingRestaurants.map(({ restaurant, safeDishes, bestPct }) => (
              <div
                key={restaurant.id}
                className="rounded-2xl border border-[#EAE6DF] bg-[#FAF9F6] p-3.5 flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#1A1C1A]">{restaurant.name}</h3>
                    <span className="text-xs font-bold text-[#006E2D] tabular-nums shrink-0">
                      {bestPct}%
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#5E5F5D] tabular-nums">
                    {restaurant.neighborhood} · {restaurant.distanceKm.toFixed(1)} km · {restaurant.budgetTier}
                  </p>
                  {safeDishes.length > 0 && (
                    <p className="mt-1.5 text-xs font-medium text-[#1A1C1A]">
                      Safe match: {safeDishes.slice(0, 2).map((d) => d.name).join(', ')}
                    </p>
                  )}
                </div>
                <p className="text-[11px] text-[#5E5F5D]">
                  Parking: {restaurant.parking.join(' · ')}
                  {restaurant.chefCardFriendly ? ' · Chef Card Ready' : ''}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Ranked Feed — 2-column grid on desktop */}
      {displayedItems.length === 0 ? (
        <div className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-6 sm:p-8 space-y-4 text-center">
          <div className="mx-auto max-w-lg space-y-2">
            <p className="text-base font-bold text-[#1A1C1A]">
              No dishes matched all active filters.
            </p>
            <p className="text-sm text-[#5E5F5D]">
              Your safety locks were not bypassed. Here is what blocked matching dishes:
            </p>
          </div>

          {discovery.blockers.length > 0 ? (
            <ul className="mx-auto max-w-md space-y-1.5 text-left text-xs">
              {discovery.blockers.map((b) => (
                <li
                  key={b.label}
                  className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 font-medium ${
                    b.kind === 'allergy' || b.kind === 'bp' || b.kind === 'sugar' || b.kind === 'satfat'
                      ? 'bg-[#FFEDEA] text-[#BA1A1A]'
                      : 'bg-[#FAF9F6] text-[#5E5F5D]'
                  }`}
                >
                  <span>{b.label}</span>
                  <span className="font-bold tabular-nums shrink-0">
                    {b.count} dish{b.count === 1 ? '' : 'es'}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[#5E5F5D]">
              Try broader taste tags like <strong>cheesy</strong>, <strong>spicy</strong>, <strong>salty</strong>, <strong>crunchy</strong>, <strong>umami</strong>, or <strong>mild</strong>.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {discovery.closestSafeAlternatives.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setShowAlternativesMode(true);
                  showToast('Showing closest safe alternatives with all hard locks active.', 'safe');
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-[#16A34A] px-5 text-xs font-semibold text-white hover:bg-[#15803d]"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Show Closest Safe Alternatives ({discovery.closestSafeAlternatives.length})
              </button>
            )}
            <button
              type="button"
              onClick={clearAllSearchFilters}
              className="min-h-[44px] rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-5 text-xs font-semibold text-[#1A1C1A] hover:bg-[#F1F1EE]"
            >
              Reset Discovery Feed
            </button>
          </div>
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-label="Ranked dish feed">
          {displayedItems.map((entry: ScoredDiscoverDish) => {
            const { dish, evaluation, adjustment } = entry.ranked;
            const saved = state.savedDishIds.includes(dish.id);
            const isBlocked = evaluation.status === 'BLOCKED';
            return (
              <article
                key={dish.id}
                className={`group rounded-[20px] border bg-[#FFFFFF] overflow-hidden flex flex-col transition-colors ${
                  isBlocked ? 'border-[#DC2626]/35' : 'border-[#EAE6DF]'
                }`}
              >
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setSelectedDishId(dish.id)}
                    className="block w-full text-left"
                    aria-label={`View details for ${dish.name}`}
                  >
                    <DishVisual dish={dish} className="h-44 w-full" />
                  </button>
                  <div className="absolute top-3 left-3">
                    <SafetyBadge status={evaluation.status} />
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleSaveDish(dish.id)}
                    aria-label={saved ? `Unsave ${dish.name}` : `Save ${dish.name}`}
                    className="absolute top-2.5 right-2.5 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/92 text-[#1A1C1A] shadow-xs hover:bg-white"
                  >
                    <Bookmark className={`h-4 w-4 ${saved ? 'fill-[#E05A2B] text-[#E05A2B]' : ''}`} />
                  </button>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#5E5F5D] tabular-nums">
                      <span>
                        {dish.cuisine} · {dish.prepMinutes} mins · ₹{dish.costInr}
                      </span>
                      <span className="font-semibold text-[#1A1C1A]">
                        {entry.tasteMatchPct}% match
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedDishId(dish.id)}
                      className="mt-1 text-left"
                    >
                      <h3 className="text-base font-bold text-[#1A1C1A] group-hover:text-[#AB3504] transition-colors">
                        {dish.name}
                      </h3>
                    </button>

                    <p className="mt-1 text-xs text-[#5E5F5D] tabular-nums">
                      {evaluation.adjustedNutrition.sodiumMg} mg Na ·{' '}
                      {evaluation.adjustedNutrition.sugarG} g sugar ·{' '}
                      {evaluation.adjustedNutrition.calories} kcal
                    </p>

                    {(entry.matchedTags.length > 0 || entry.matchedKeywords.length > 0) && (
                      <p className="mt-1.5 text-xs font-medium text-[#AB3504]">
                        Matched:{' '}
                        {[
                          ...entry.matchedTags.map((t) => TASTE_TAG_LABELS[t]),
                          ...entry.matchedKeywords.map((k) => `"${k}"`),
                        ].join(', ')}
                      </p>
                    )}

                    {isBlocked && (
                      <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-[#FFEDEA] px-3 py-2 text-xs font-medium text-[#BA1A1A]">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{evaluation.hardLocks[0]}</span>
                      </p>
                    )}

                    {!isBlocked && evaluation.cautions.length > 0 && (
                      <p className="mt-2 rounded-xl bg-[#FEF3C7] px-3 py-2 text-xs font-medium text-[#92400E]">
                        {evaluation.cautions[0]}
                      </p>
                    )}

                    {!isBlocked && entry.ranked.pantryMatchCount > 0 && (
                      <p className="mt-2 text-xs text-[#006E2D] font-medium">
                        Pantry match: {entry.ranked.pantryMatchedItems.slice(0, 2).join(', ')}
                      </p>
                    )}

                    {dish.restaurantIds.length > 0 && (
                      <p className="mt-1.5 text-xs text-[#5E5F5D] truncate">
                        At:{' '}
                        {dish.restaurantIds
                          .slice(0, 2)
                          .map((rid) => restaurants.find((r) => r.id === rid)?.name)
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-[#EAE6DF] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setCorrectionDish(dish)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-semibold text-[#5E5F5D] hover:text-[#1A1C1A] whitespace-nowrap"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                      {adjustment.saltLevel === 'none' ? 'No-Salt Tuned' : '2-Tap Tune'}
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCookingDish(dish)}
                        aria-label={`Cook ${dish.name} with live voice companion`}
                        className="min-h-[40px] inline-flex items-center gap-1 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-3 text-xs font-semibold text-[#1A1C1A] hover:bg-[#F1F1EE] whitespace-nowrap"
                      >
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Cook
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedDishId(dish.id)}
                        className="min-h-[40px] rounded-full bg-[#FFEDE8] px-3.5 text-xs font-semibold text-[#AB3504] hover:bg-[#ffe1d7] whitespace-nowrap"
                      >
                        Details
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Overlays */}
      {selectedRanked && (
        <DishDetailSheet
          ranked={selectedRanked}
          onClose={() => setSelectedDishId(null)}
          onOpenCorrection={(d) => {
            setSelectedDishId(null);
            setCorrectionDish(d);
          }}
          onOpenCookCompanion={(d) => {
            setSelectedDishId(null);
            setCookingDish(d);
          }}
          onSwitchDish={(id) => setSelectedDishId(id)}
        />
      )}

      {correctionDish && (
        <CorrectionLoopModal
          dish={correctionDish}
          initialAdjustment={state.dishAdjustments[correctionDish.id] ?? correctionDish.defaultAdjustment}
          onClose={() => setCorrectionDish(null)}
        />
      )}

      {cookingDish && (
        <LiveCookingCompanion dish={cookingDish} onClose={() => setCookingDish(null)} />
      )}

      {multimodalTab && (
        <MultimodalModal
          initialTab={multimodalTab}
          onClose={() => setMultimodalTab(null)}
          onSelectDish={(d) => setSelectedDishId(d.id)}
        />
      )}

      {showRestaurants && (
        <RestaurantsHub
          onClose={() => setShowRestaurants(false)}
          onOpenChefCard={onOpenChefCard}
        />
      )}
      </>
      )}
    </div>
  );
};

import {
  ALLERGEN_LABELS,
  Dish,
  RankedDish,
  SoftFlavorKey,
} from '../types/tasteguard';
import { FLAVOR_KEYWORDS } from './inputParser';

export const TASTE_TAG_LABELS: Record<SoftFlavorKey, string> = {
  cheesy: 'Cheesy',
  salty: 'Salty',
  spicy: 'Spicy',
  crunch: 'Crunchy',
  umami: 'Umami',
  mild: 'Mild',
  sweet: 'Sweet',
};

export interface ScoredDiscoverDish {
  ranked: RankedDish;
  tasteMatchPct: number;
  matchedTags: SoftFlavorKey[];
  missedTags: SoftFlavorKey[];
  matchedKeywords: string[];
  matchesAnyTasteOrKeyword: boolean;
}

export interface BlockerSummary {
  label: string;
  count: number;
  kind: 'allergy' | 'bp' | 'sugar' | 'satfat' | 'dietary' | 'filter';
}

export interface TasteDiscoveryResult {
  items: ScoredDiscoverDish[];
  blockers: BlockerSummary[];
  closestSafeAlternatives: ScoredDiscoverDish[];
  excludedBySafetyCount: number;
}

/**
 * Returns 0-100 taste strength of a dish for any canonical taste tag,
 * combining its numeric flavor vector with synonym cues in description/gravy/ingredients.
 */
export function getDishTasteStrength(dish: Dish, tag: SoftFlavorKey): number {
  let base =
    tag === 'mild'
      ? Math.max(0, 100 - dish.flavorVector.spicy)
      : dish.flavorVector[tag];

  const searchable = [
    dish.name,
    dish.description,
    dish.regionalLabel,
    dish.cuisine,
    ...dish.keyIngredients,
    dish.defaultAdjustment.gravyStyle,
    dish.defaultAdjustment.cookingMethod,
  ]
    .join(' ')
    .toLowerCase();

  const synonymHit = FLAVOR_KEYWORDS[tag].some((kw) => {
    if (!/^[a-z\s]+$/.test(kw)) return false;
    return searchable.includes(kw);
  });

  if (synonymHit) {
    base = Math.min(100, Math.max(base + 14, 56));
  }

  // Soft creamy coconut/curd dishes offer mild comfort overlap for "cheesy / creamy" cravings
  if (tag === 'cheesy' && (dish.defaultAdjustment.gravyStyle === 'coconut' || dish.defaultAdjustment.gravyStyle === 'creamy')) {
    base = Math.max(base, 42);
  }

  return Math.round(base);
}

/**
 * Synonym-normalized taste scorer & safety-aware filter.
 * - HARD rules (allergens, dietary, BP sodium, HbA1c sugar, sat-fat) are STRICT AND exclusions.
 * - SOFT taste tags (cheesy, salty, spicy, crunch, umami, mild, sweet) use forgiving OR logic + match %
 *   so dishes still surface even if only 1 tag matches.
 */
export function runTasteDiscovery(params: {
  rankedDishes: RankedDish[];
  requestedTags: SoftFlavorKey[];
  tagWeights?: Partial<Record<SoftFlavorKey, number>>;
  keywords: string[];
  maxPrepMinutes?: number;
  safetyFilter: 'ALL' | 'SAFE_ONLY' | 'SAVED' | 'QUICK';
  savedDishIds: string[];
  allergens: string[];
  sodiumCapMg: number;
  sugarCapG: number;
}): TasteDiscoveryResult {
  const {
    rankedDishes,
    requestedTags,
    tagWeights = {},
    keywords,
    maxPrepMinutes,
    safetyFilter,
    savedDishIds,
    sodiumCapMg,
    sugarCapG,
  } = params;

  const hasSoftQuery = requestedTags.length > 0 || keywords.length > 0;

  // Score every dish once using soft OR logic + synonym normalization
  const allScored: ScoredDiscoverDish[] = rankedDishes.map((ranked) => {
    const { dish, evaluation } = ranked;
    const searchable = [
      dish.name,
      dish.regionalLabel,
      dish.cuisine,
      dish.description,
      ...dish.keyIngredients,
      dish.defaultAdjustment.gravyStyle,
      dish.defaultAdjustment.cookingMethod,
    ]
      .join(' ')
      .toLowerCase();

    const matchedTags: SoftFlavorKey[] = [];
    const missedTags: SoftFlavorKey[] = [];

    let weightedStrengthSum = 0;
    let totalWeight = 0;

    for (const tag of requestedTags) {
      const strength = getDishTasteStrength(dish, tag);
      const weight = tagWeights[tag] ?? 1;
      weightedStrengthSum += strength * weight;
      totalWeight += weight;

      // Forgiving per-tag match threshold so partial/creamy/savory profiles surface
      const threshold = tag === 'cheesy' ? 32 : tag === 'mild' ? 50 : 38;
      if (strength >= threshold) {
        matchedTags.push(tag);
      } else {
        missedTags.push(tag);
      }
    }

    const matchedKeywords = keywords.filter((kw) => searchable.includes(kw.toLowerCase()));

    // Calculate soft taste match percentage
    let tasteMatchPct = evaluation.softMatchPct;
    if (requestedTags.length > 0 && totalWeight > 0) {
      const tagCoverageBonus = (matchedTags.length / requestedTags.length) * 18;
      const kwBonus = matchedKeywords.length > 0 ? Math.min(10, matchedKeywords.length * 5) : 0;
      tasteMatchPct = Math.max(
        20,
        Math.min(99, Math.round(weightedStrengthSum / totalWeight * 0.85 + tagCoverageBonus + kwBonus))
      );
    } else if (matchedKeywords.length > 0) {
      tasteMatchPct = Math.min(99, Math.max(evaluation.softMatchPct, 78 + matchedKeywords.length * 6));
    }

    const matchesAnyTasteOrKeyword =
      !hasSoftQuery || matchedTags.length > 0 || matchedKeywords.length > 0;

    return {
      ranked,
      tasteMatchPct,
      matchedTags,
      missedTags,
      matchedKeywords,
      matchesAnyTasteOrKeyword,
    };
  });

  // Track exact blockers for transparent empty-state diagnosis
  const blockerCounts = new Map<string, BlockerSummary>();
  const addBlocker = (label: string, kind: BlockerSummary['kind']) => {
    const existing = blockerCounts.get(label);
    if (existing) existing.count += 1;
    else blockerCounts.set(label, { label, count: 1, kind });
  };

  let excludedBySafetyCount = 0;

  const filtered = allScored.filter((entry) => {
    const { dish, evaluation } = entry.ranked;

    // 1. Check UI safety tab (Safe Only strictly enforces AND across allergies + BP + sugar + sat-fat)
    if (safetyFilter === 'SAFE_ONLY' && evaluation.status !== 'SAFE') {
      if (entry.matchesAnyTasteOrKeyword) {
        excludedBySafetyCount += 1;
        recordHardBlockers(entry.ranked, sodiumCapMg, sugarCapG, addBlocker);
      }
      return false;
    }

    if (safetyFilter === 'SAVED' && !savedDishIds.includes(dish.id)) {
      if (entry.matchesAnyTasteOrKeyword) addBlocker('Not in Saved shortlist', 'filter');
      return false;
    }

    if (safetyFilter === 'QUICK' && dish.prepMinutes > 18) {
      if (entry.matchesAnyTasteOrKeyword) addBlocker('Prep time > 18 mins', 'filter');
      return false;
    }

    if (maxPrepMinutes && dish.prepMinutes > maxPrepMinutes) {
      if (entry.matchesAnyTasteOrKeyword) {
        addBlocker(`Prep time > ${maxPrepMinutes} mins`, 'filter');
      }
      return false;
    }

    // 2. Soft OR taste/keyword match
    if (hasSoftQuery && !entry.matchesAnyTasteOrKeyword) {
      return false;
    }

    return true;
  });

  // Sort: SAFE always above CAUTION, always above BLOCKED. Within tier, rank by tag hits + tasteMatchPct.
  const sortScored = (a: ScoredDiscoverDish, b: ScoredDiscoverDish) => {
    const tierScore = (s: ScoredDiscoverDish) =>
      s.ranked.evaluation.status === 'SAFE'
        ? 2
        : s.ranked.evaluation.status === 'CAUTION'
        ? 1
        : 0;

    const td = tierScore(b) - tierScore(a);
    if (td !== 0) return td;

    if (hasSoftQuery) {
      const kwDiff = b.matchedKeywords.length - a.matchedKeywords.length;
      if (kwDiff !== 0) return kwDiff;
      const tagDiff = b.matchedTags.length - a.matchedTags.length;
      if (tagDiff !== 0) return tagDiff;
      const pctDiff = b.tasteMatchPct - a.tasteMatchPct;
      if (pctDiff !== 0) return pctDiff;
    }

    return b.ranked.evaluation.rankingScore - a.ranked.evaluation.rankingScore;
  };

  filtered.sort(sortScored);

  // If 0 dishes remained, also inspect ALL matching safety locks so user sees every allergy/BP/sugar reason
  if (filtered.length === 0 && blockerCounts.size === 0) {
    for (const entry of allScored) {
      if (entry.ranked.evaluation.status !== 'SAFE' && entry.matchesAnyTasteOrKeyword) {
        recordHardBlockers(entry.ranked, sodiumCapMg, sugarCapG, addBlocker);
      }
    }
  }

  // Strictly SAFE alternatives only — NEVER bypasses any allergy or BP/sugar cap
  const closestSafeAlternatives = allScored
    .filter((entry) => entry.ranked.evaluation.status === 'SAFE')
    .sort((a, b) => {
      const pctDiff = b.tasteMatchPct - a.tasteMatchPct;
      if (pctDiff !== 0) return pctDiff;
      return b.ranked.evaluation.rankingScore - a.ranked.evaluation.rankingScore;
    })
    .slice(0, 4);

  return {
    items: filtered,
    blockers: Array.from(blockerCounts.values()).sort((a, b) => b.count - a.count),
    closestSafeAlternatives,
    excludedBySafetyCount,
  };
}

function recordHardBlockers(
  ranked: RankedDish,
  sodiumCapMg: number,
  sugarCapG: number,
  addBlocker: (label: string, kind: BlockerSummary['kind']) => void
) {
  const { evaluation, dish } = ranked;
  for (const lock of evaluation.hardLocks) {
    if (lock.startsWith('Contains restricted allergen:')) {
      const algNames = lock.replace('Contains restricted allergen:', '').trim();
      addBlocker(`Allergy Lock: ${algNames}`, 'allergy');
    } else if (lock.startsWith('Sodium lock:')) {
      addBlocker(`BP Sodium Cap (>${sodiumCapMg} mg)`, 'bp');
    } else if (lock.startsWith('Sugar lock:')) {
      addBlocker(`HbA1c Sugar Cap (>${sugarCapG} g)`, 'sugar');
    } else if (lock.startsWith('Sat-fat lock:')) {
      addBlocker('Saturated Fat Cap', 'satfat');
    } else if (lock.includes('Vegan') || lock.includes('Vegetarian') || lock.includes('Pescatarian')) {
      addBlocker('Dietary Rule Lock', 'dietary');
    }
  }
  if (evaluation.hardLocks.length === 0 && evaluation.cautions.length > 0) {
    addBlocker(`Near medical limit (${dish.name})`, 'bp');
  }
  void ALLERGEN_LABELS;
}

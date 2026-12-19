import {
  ALLERGEN_LABELS,
  Dish,
  DishAdjustment,
  HardConstraints,
  MealWindow,
  NutritionInfo,
  SafetyEvaluation,
  SafetyStatus,
  SoftFlavorKey,
  SoftPreferences,
} from '../types/tasteguard';

/**
 * Deterministic nutrition recalculation for the 2-tap Correction Loop.
 * Never delegates safety math to an LLM or soft craving weight.
 */
export function calculateAdjustedNutrition(
  base: NutritionInfo,
  baseAdj: DishAdjustment,
  targetAdj: DishAdjustment
): NutritionInfo {
  const oilMultiplier = { light: 0.72, standard: 1, rich: 1.38 };
  const oilCalDelta = { light: -55, standard: 0, rich: 110 };

  const saltMultiplier = { none: 0.36, light: 0.68, standard: 1, high: 1.38 };

  const gravySodiumDelta = { dry: -60, semi: 0, coconut: 35, creamy: 145 };
  const gravyFatDelta = { dry: -3, semi: 0, coconut: 6, creamy: 9 };
  const gravySugarDelta = { dry: -1, semi: 0, coconut: 2, creamy: 4 };

  const methodCalDelta: Record<DishAdjustment['cookingMethod'], number> = {
    steamed: -45,
    'dry-roasted': -25,
    'coconut-oil-tempered': 15,
    'pan-seared': 20,
    'deep-fried': 165,
  };
  const methodFatDelta: Record<DishAdjustment['cookingMethod'], number> = {
    steamed: -4,
    'dry-roasted': -2,
    'coconut-oil-tempered': 2,
    'pan-seared': 3,
    'deep-fried': 15,
  };
  const methodSodiumDelta: Record<DishAdjustment['cookingMethod'], number> = {
    steamed: -35,
    'dry-roasted': -10,
    'coconut-oil-tempered': 10,
    'pan-seared': 25,
    'deep-fried': 95,
  };

  const saltRatio = saltMultiplier[targetAdj.saltLevel] / saltMultiplier[baseAdj.saltLevel];
  const oilRatio = oilMultiplier[targetAdj.oilLevel] / oilMultiplier[baseAdj.oilLevel];

  const sodiumMg = Math.max(
    45,
    Math.round(
      base.sodiumMg * saltRatio +
        (gravySodiumDelta[targetAdj.gravyStyle] - gravySodiumDelta[baseAdj.gravyStyle]) +
        (methodSodiumDelta[targetAdj.cookingMethod] - methodSodiumDelta[baseAdj.cookingMethod])
    )
  );

  const fatG = Math.max(
    1,
    Math.round(
      base.fatG * oilRatio +
        (gravyFatDelta[targetAdj.gravyStyle] - gravyFatDelta[baseAdj.gravyStyle]) +
        (methodFatDelta[targetAdj.cookingMethod] - methodFatDelta[baseAdj.cookingMethod])
    )
  );

  const satFatDelta = Math.round((fatG - base.fatG) * 0.36);
  const saturatedFatG = Math.max(0.5, Number((base.saturatedFatG + satFatDelta).toFixed(1)));

  const sugarG = Math.max(
    0,
    Number(
      (
        base.sugarG +
        (gravySugarDelta[targetAdj.gravyStyle] - gravySugarDelta[baseAdj.gravyStyle])
      ).toFixed(1)
    )
  );

  const calories = Math.max(
    80,
    Math.round(
      base.calories +
        (oilCalDelta[targetAdj.oilLevel] - oilCalDelta[baseAdj.oilLevel]) +
        (methodCalDelta[targetAdj.cookingMethod] - methodCalDelta[baseAdj.cookingMethod]) +
        (gravyFatDelta[targetAdj.gravyStyle] - gravyFatDelta[baseAdj.gravyStyle]) * 8
    )
  );

  return {
    ...base,
    calories,
    sodiumMg,
    fatG,
    saturatedFatG,
    sugarG,
  };
}

export function computeSoftMatch(
  dishVector: SoftPreferences,
  userPrefs: SoftPreferences,
  boostedFlavors: SoftFlavorKey[] = []
): number {
  const keys: Exclude<SoftFlavorKey, 'mild'>[] = ['salty', 'cheesy', 'spicy', 'crunch', 'umami', 'sweet'];
  let weightedOverlap = 0;
  let totalWeight = 0;

  for (const key of keys) {
    const isMildRequested = key === 'spicy' && boostedFlavors.includes('mild');
    const boost = boostedFlavors.includes(key) ? 1.6 : isMildRequested ? 1.6 : 1;
    const pref = isMildRequested ? 20 : userPrefs[key];
    const dishVal = dishVector[key];
    const w = (pref / 100 + 0.15) * boost;
    const diff = Math.abs(pref - dishVal) / 100;
    const similarity = Math.max(0, 1 - diff * 1.05);
    weightedOverlap += similarity * w;
    totalWeight += w;
  }

  if (totalWeight === 0) return 75;
  return Math.max(48, Math.min(99, Math.round((weightedOverlap / totalWeight) * 100)));
}

/**
 * Core deterministic safety gate.
 * HARD rules (allergens, medical sodium/sugar/fat caps, dietary locks) strictly dominate
 * SOFT taste preferences and voice/LLM requests.
 */
export function evaluateDishSafety(params: {
  dish: Dish;
  hard: HardConstraints;
  soft: SoftPreferences;
  adjustment?: DishAdjustment;
  mealWindow?: MealWindow;
  requestedFlavors?: SoftFlavorKey[];
  tempC?: number;
}): SafetyEvaluation {
  const { dish, hard, soft, mealWindow, requestedFlavors = [], tempC = 27 } = params;
  const adj = params.adjustment ?? dish.defaultAdjustment;
  const adjustedNutrition = calculateAdjustedNutrition(dish.nutrition, dish.defaultAdjustment, adj);

  const hardLocks: string[] = [];
  const cautions: string[] = [];

  // 1. Non-negotiable Allergen Checks
  const matchedAllergens = dish.allergens.filter((a) => hard.allergens.includes(a));
  if (matchedAllergens.length > 0) {
    const names = matchedAllergens.map((a) => ALLERGEN_LABELS[a]).join(', ');
    hardLocks.push(`Contains restricted allergen: ${names}`);
  }

  // 2. Non-negotiable Dietary Rules
  if (hard.dietaryRules.includes('Vegan') && !dish.isVegan) {
    hardLocks.push('Locked: Not Vegan (contains animal-derived ingredients)');
  } else if (hard.dietaryRules.includes('Vegetarian') && !dish.isVegetarian) {
    hardLocks.push('Locked: Not Vegetarian');
  } else if (hard.dietaryRules.includes('Pescatarian') && dish.containsMeat) {
    hardLocks.push('Locked: Contains meat (outside Pescatarian rule)');
  }

  // 3. Hard Medical Limit: BP Sodium Cap
  const sodiumRatio = adjustedNutrition.sodiumMg / hard.sodiumCapMg;
  if (adjustedNutrition.sodiumMg > hard.sodiumCapMg) {
    hardLocks.push(
      `Sodium lock: ${adjustedNutrition.sodiumMg} mg exceeds your ${hard.sodiumCapMg} mg BP cap`
    );
  } else if (sodiumRatio >= 0.82) {
    cautions.push(
      `Close to BP cap: ${adjustedNutrition.sodiumMg} mg / ${hard.sodiumCapMg} mg (${Math.round(
        sodiumRatio * 100
      )}%)`
    );
  }

  // 4. Hard Medical Limit: Sugar / HbA1c Cap
  const sugarRatio = adjustedNutrition.sugarG / hard.sugarCapG;
  if (adjustedNutrition.sugarG > hard.sugarCapG) {
    hardLocks.push(
      `Sugar lock: ${adjustedNutrition.sugarG} g exceeds your ${hard.sugarCapG} g HbA1c cap`
    );
  } else if (sugarRatio >= 0.82) {
    cautions.push(
      `Near sugar limit: ${adjustedNutrition.sugarG} g / ${hard.sugarCapG} g`
    );
  }

  // 5. Saturated Fat limit
  if (adjustedNutrition.saturatedFatG > hard.saturatedFatCapG * 1.15) {
    hardLocks.push(
      `Sat-fat lock: ${adjustedNutrition.saturatedFatG} g exceeds ${hard.saturatedFatCapG} g limit`
    );
  } else if (adjustedNutrition.saturatedFatG > hard.saturatedFatCapG * 0.85) {
    cautions.push(`Moderate saturated fat (${adjustedNutrition.saturatedFatG} g)`);
  }

  // 6. Potassium Watch flag
  if (hard.potassiumWatch && adjustedNutrition.potassiumMg > 600) {
    cautions.push(`High potassium watch (${adjustedNutrition.potassiumMg} mg/serving)`);
  }

  // 7. Cooking method caution
  if (adj.cookingMethod === 'deep-fried') {
    cautions.push('Deep-fried method increases lipid load — consider Steamed or Dry-Roasted');
  }

  const status: SafetyStatus =
    hardLocks.length > 0 ? 'BLOCKED' : cautions.length > 0 ? 'CAUTION' : 'SAFE';

  const softMatchPct = computeSoftMatch(dish.flavorVector, soft, requestedFlavors);

  // Notice when soft craving conflicts with hard lock
  let softOverrideNotice: string | undefined;
  if (status === 'BLOCKED') {
    if (requestedFlavors.includes('salty') && adjustedNutrition.sodiumMg > hard.sodiumCapMg) {
      softOverrideNotice =
        'Your salty craving cannot override your BP sodium lock. Switch to No Added Salt or choose the safer swap.';
    } else if (requestedFlavors.includes('cheesy') && matchedAllergens.includes('dairy')) {
      softOverrideNotice =
        'Cheesy preference cannot override your hard Dairy allergy.';
    } else if (matchedAllergens.length > 0) {
      softOverrideNotice = 'Soft taste score is suspended while a hard allergen is present.';
    } else {
      softOverrideNotice =
        'Hard medical limits always override taste preferences until adjusted via the Correction Loop.';
    }
  }

  // Context bonus for auto-ranking
  let contextBonus = 0;
  if (mealWindow && dish.mealWindows.includes(mealWindow)) {
    contextBonus += 12;
  }
  if (tempC >= 30 && dish.flavorVector.spicy < 65 && adj.cookingMethod === 'steamed') {
    contextBonus += 5;
  }
  if (tempC <= 24 && adj.gravyStyle !== 'dry') {
    contextBonus += 5;
  }

  // Hard ranking separation: SAFE always ranks above CAUTION, which ranks above BLOCKED
  const statusBase = status === 'SAFE' ? 200 : status === 'CAUTION' ? 100 : 0;
  const rankingScore = statusBase + softMatchPct + contextBonus;

  const breakdown: SafetyEvaluation['breakdown'] = [
    {
      label: 'Allergens',
      value:
        matchedAllergens.length > 0
          ? matchedAllergens.map((a) => ALLERGEN_LABELS[a]).join(', ')
          : 'Clear',
      state: matchedAllergens.length > 0 ? 'BLOCKED' : 'SAFE',
    },
    {
      label: 'Sodium (BP)',
      value: `${adjustedNutrition.sodiumMg} / ${hard.sodiumCapMg} mg`,
      state:
        adjustedNutrition.sodiumMg > hard.sodiumCapMg
          ? 'BLOCKED'
          : sodiumRatio >= 0.82
          ? 'CAUTION'
          : 'SAFE',
    },
    {
      label: 'Sugar (HbA1c)',
      value: `${adjustedNutrition.sugarG} / ${hard.sugarCapG} g`,
      state:
        adjustedNutrition.sugarG > hard.sugarCapG
          ? 'BLOCKED'
          : sugarRatio >= 0.82
          ? 'CAUTION'
          : 'SAFE',
    },
    {
      label: 'Sat. Fat',
      value: `${adjustedNutrition.saturatedFatG} / ${hard.saturatedFatCapG} g`,
      state:
        adjustedNutrition.saturatedFatG > hard.saturatedFatCapG * 1.15
          ? 'BLOCKED'
          : adjustedNutrition.saturatedFatG > hard.saturatedFatCapG * 0.85
          ? 'CAUTION'
          : 'SAFE',
    },
  ];

  return {
    status,
    hardLocks,
    cautions,
    adjustedNutrition,
    softMatchPct,
    contextBonus,
    rankingScore,
    softOverrideNotice,
    breakdown,
  };
}

/**
 * Generates safer adjustment suggestion when a dish is blocked solely by sodium/oil/cooking method.
 */
export function suggestSaferAdjustment(current: DishAdjustment): DishAdjustment {
  return {
    oilLevel: 'light',
    saltLevel: 'none',
    gravyStyle: current.gravyStyle === 'creamy' ? 'semi' : current.gravyStyle,
    cookingMethod: current.cookingMethod === 'deep-fried' ? 'steamed' : 'dry-roasted',
  };
}

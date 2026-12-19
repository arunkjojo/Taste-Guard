import {
  AllergenId,
  HardConstraints,
  OCRDraftReport,
  SoftFlavorKey,
  SupportedLanguage,
  VoiceFilterState,
} from '../types/tasteguard';

export const FLAVOR_KEYWORDS: Record<SoftFlavorKey, string[]> = {
  salty: [
    'salty', 'salt', 'salted', 'savory', 'savoury', 'achaar', 'pickle', 'pickled',
    'namkeen', 'briny', 'soy', 'tangy', 'chatpata', 'chaat', 'saline',
    'ഉപ്പ്', 'ഉപ്പുള്ള', 'नमकीन', 'नमक', 'உப்பு',
  ],
  cheesy: [
    'cheesy', 'cheese', 'cheddar', 'mozzarella', 'parmesan', 'creamy', 'cream',
    'butter', 'buttery', 'paneer', 'malai', 'makhani', 'rich', 'velvety', 'melt',
    'melted', 'alfredo', 'white sauce', 'cheese burst', 'queso',
    'ചീസ്', 'ക്രീമി', 'പനീർ', 'चीज़', 'चीज', 'क्रीमी', 'पनीर', 'मलाई', 'பாலாடை', 'பனீர்',
  ],
  spicy: [
    'spicy', 'spice', 'spiced', 'hot', 'fiery', 'chilli', 'chili', 'chilies',
    'pepper', 'peppery', 'masala', 'pungent', 'zingy', 'zesty', 'bold', 'tikha',
    'mirchi', 'kadhai', 'peppercorn', 'byadgi', 'kanthari', 'erivu',
    'എരിവ്', 'എരിവുള്ള', 'तीखा', 'मसालेदार', 'मिर्च', 'காரம்', 'காரமான',
  ],
  crunch: [
    'crunch', 'crunchy', 'crispy', 'crisp', 'crackling', 'roasted', 'roast',
    'toasted', 'fries', 'fried', 'crackers', 'puffed', 'makhana', 'papad',
    'crusty', 'flaky', 'golden', 'nutty',
    'മൊരിഞ്ഞ', 'വറുത്ത', 'कुरकुरा', 'क्रिस्पी', 'भुना', 'மொறுமொறு', 'வறுத்த',
  ],
  umami: [
    'umami', 'broth', 'brothy', 'smoky', 'smoked', 'charred', 'grilled', 'grill',
    'tandoor', 'tandoori', 'meaty', 'hearty', 'deep', 'earthly', 'earthy',
    'mushroom', 'seaweed', 'fermented', 'fishy', 'coastal', 'slow cooked',
    'മീൻ', 'പുക', 'भुना', 'तंदूरी', 'स्मोकी', 'புகை', 'தந்தூரி',
  ],
  mild: [
    'mild', 'gentle', 'subtle', 'calm', 'soothing', 'bland', 'light spice',
    'no spice', 'not spicy', 'less spicy', 'low spice', 'non spicy', 'soft',
    'comfort', 'comforting', 'easy on stomach', 'plain', 'delicate', 'light',
    'എരിവ് കുറഞ്ഞ', 'ലഘു', 'कम तीखा', 'हल्का', 'सादा', 'காரம் குறைந்த', 'மென்மையான',
  ],
  sweet: [
    'sweet', 'honey', 'sugary', 'dessert', 'payasam', 'caramel', 'jaggery',
    'fruity', 'halwa', 'mithai', 'kheer',
    'മധുരം', 'मीठा', 'இனிப்பு',
  ],
};

const INTENSITY_MODIFIERS = ['more', 'extra', 'very', 'super', 'really', 'heavy', 'lots', 'double', 'max', 'strong', 'bold'];

const NEGATED_SPICY_PATTERNS = [
  /\b(?:not|no|less|low|without|non)[-\s]+spicy\b/i,
  /\b(?:not|no|less|low|without)[-\s]+hot\b/i,
  /\b(?:not|no|less|low|without)[-\s]+spice\b/i,
  /എരിവ്\s*കുറഞ്ഞ/i,
  /कम\s*तीखा/i,
  /காரம்\s*குறைந்த/i,
];

const QUICK_PHRASES: Record<SupportedLanguage, string[]> = {
  en: [
    'More cheesy and warm dinner under 25 mins',
    'Something spicy and crunchy under 20 mins',
    'Mild soothing dinner, low salt',
  ],
  ml: [
    'എരിവ് കുറഞ്ഞ, 20 മിനിറ്റിൽ തയ്യാറാകുന്ന അത്താഴം',
    'മൊരിഞ്ഞതും ഉപ്പ് കുറഞ്ഞതുമായ സ്നാക്ക്',
    'ചൂടുള്ള കറി, കുറഞ്ഞ എണ്ണ',
  ],
  hi: [
    '20 मिनट में हल्का और कम नमक वाला डिनर',
    'तीखा और कुरकुरा स्नैक चाहिए',
    'पनीर वाला क्रीमी बाउल, कम तेल',
  ],
  ta: [
    '20 நிமிடத்தில் குறைந்த உப்பு இரவு உணவு',
    'காரமான மற்றும் மொறுமொறு ஸ்நாக்ஸ்',
    'ஆவியில் வேகவைத்த ஆரோக்கிய உணவு',
  ],
};

export function getSampleVoicePrompts(lang: SupportedLanguage): string[] {
  return QUICK_PHRASES[lang];
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsTerm(text: string, term: string): boolean {
  const t = term.toLowerCase();
  // For ASCII single words, prefer word boundary start so "hot" doesn't match "shot" or "photo"
  if (/^[a-z]+$/.test(t)) {
    return new RegExp(`\\b${escapeRegex(t)}`, 'i').test(text);
  }
  return text.toLowerCase().includes(t);
}

/**
 * Deterministic multilingual voice & text taste parser.
 * Extracts synonym-normalized soft taste tags + intensity weights & prep-time caps
 * while strictly reporting when a craving conflicts with a hard allergen or medical limit.
 */
export function parseVoiceTranscript(
  transcript: string,
  language: SupportedLanguage,
  hard: HardConstraints,
  source: 'voice' | 'text' = 'voice'
): VoiceFilterState {
  const raw = transcript.trim();
  const lower = raw.toLowerCase();
  const requestedFlavors: SoftFlavorKey[] = [];
  const tagWeights: Partial<Record<SoftFlavorKey, number>> = {};

  // Strip negated spice expressions first so "not spicy" maps to `mild` instead of `spicy`
  const hasNegatedSpice = NEGATED_SPICY_PATTERNS.some((rx) => rx.test(lower));
  let cleanedForKeywords = lower;
  if (hasNegatedSpice) {
    requestedFlavors.push('mild');
    tagWeights.mild = 1.4;
    for (const rx of NEGATED_SPICY_PATTERNS) {
      cleanedForKeywords = cleanedForKeywords.replace(rx, ' ');
    }
  }

  // Handle "low salt" / "no salt" / "less salt" separately so it does NOT trigger a salty craving warning
  const hasLowSalt = /\b(?:low|less|no|without|minimal)[-\s]+(?:salt|sodium)\b/i.test(lower);
  const textForSaltyCheck = hasLowSalt
    ? cleanedForKeywords.replace(/\b(?:low|less|no|without|minimal)[-\s]+(?:salt|sodium)\b/gi, ' ')
    : cleanedForKeywords;

  const matchedSynonymTokens = new Set<string>();

  (Object.keys(FLAVOR_KEYWORDS) as SoftFlavorKey[]).forEach((flavor) => {
    const haystack = flavor === 'salty' ? textForSaltyCheck : cleanedForKeywords;
    const hitTerms = FLAVOR_KEYWORDS[flavor].filter((kw) => containsTerm(haystack, kw));
    if (hitTerms.length > 0) {
      if (!requestedFlavors.includes(flavor)) {
        requestedFlavors.push(flavor);
      }
      // Check intensity modifier right before any matched synonym (e.g. "more cheesy", "extra spicy")
      const boosted = hitTerms.some((kw) => {
        if (!/^[a-z\s]+$/.test(kw)) return false;
        const modRx = new RegExp(`\\b(?:${INTENSITY_MODIFIERS.join('|')})\\s+(?:of\\s+)?${escapeRegex(kw)}`, 'i');
        return modRx.test(haystack);
      });
      tagWeights[flavor] = Math.max(tagWeights[flavor] ?? 1, boosted ? 1.5 : 1);
      hitTerms.forEach((kw) => kw.split(/\s+/).forEach((part) => matchedSynonymTokens.add(part.toLowerCase())));
    }
  });

  // Extract prep-time cap (e.g. "under 20 mins", "15 minute", "20 मिनट", "20 മിനിറ്റ്")
  const timeMatch = lower.match(/(\d{1,2})\s*(?:min|mins|minute|minutes|m|മിനിറ്റ്|मिनट|நிமிடம்)\b/i);
  const maxPrepMinutes = timeMatch ? Math.max(5, Math.min(90, parseInt(timeMatch[1], 10))) : undefined;

  // Detect hard-rule conflicts triggered by the request
  const blockedCravingNotes: string[] = [];
  const allergenMentions: { id: AllergenId; terms: string[] }[] = [
    { id: 'peanuts', terms: ['peanut', 'groundnut', 'കടല', 'मूंगफली', 'வேர்க்கடலை'] },
    { id: 'shellfish', terms: ['shrimp', 'prawn', 'crab', 'lobster', 'shellfish', 'ചെമ്മീൻ', 'झींगा', 'இறால்'] },
    { id: 'dairy', terms: ['cheese', 'cheesy', 'cream', 'creamy', 'milk', 'butter', 'paneer', 'പാൽ', 'ചീസ്', 'चीज़', 'दूध', 'பால்'] },
    { id: 'gluten', terms: ['bread', 'wheat', 'pasta', 'maida', 'നാൻ', 'रोटी', 'मैदा', 'கோதுமை'] },
  ];

  for (const mention of allergenMentions) {
    if (hard.allergens.includes(mention.id) && mention.terms.some((t) => containsTerm(lower, t))) {
      blockedCravingNotes.push(
        `Your request mentioned ${mention.id.replace('_', ' ')}, which stays hard-locked in your safety profile.`
      );
    }
  }

  if (requestedFlavors.includes('salty') && hard.sodiumCapMg <= 600) {
    blockedCravingNotes.push(
      `Salty craving noted as a soft weight, but your ${hard.sodiumCapMg} mg BP sodium cap stays strictly enforced.`
    );
  }

  if (requestedFlavors.includes('sweet') && hard.sugarCapG <= 15) {
    blockedCravingNotes.push(
      `Sweet craving filtered softly — your ${hard.sugarCapG} g HbA1c sugar limit cannot be overridden.`
    );
  }

  // Meaningful non-taste keywords (dish/ingredient search terms like "dosa", "fish", "kerala", "oats")
  const stopWords = new Set([
    'something', 'under', 'less', 'than', 'with', 'want', 'need', 'give', 'show', 'find',
    'mins', 'min', 'minutes', 'minute', 'and', 'the', 'for', 'low', 'food', 'foods', 'dish',
    'dishes', 'item', 'items', 'meal', 'meals', 'taste', 'tasting', 'craving', 'crave',
    'feel', 'like', 'some', 'please', 'breakfast', 'lunch', 'dinner', 'snack', 'snacks',
    'warm', 'soup', 'cold', 'healthy', 'safe', 'quick', 'fast', 'without', 'not', 'non',
    'salt', 'sodium', 'spice', 'spicy', 'more', 'extra', 'very', 'super', 'really', 'heavy',
    'lots', 'double', 'max', 'strong', 'bold', 'eat', 'eating', 'today', 'tonight', 'now',
    'voice', 'clip', 'good', 'bit', 'little', 'much', 'any', 'have', 'that', 'this',
  ]);

  const rawTokens = cleanedForKeywords
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(
      (t) =>
        t.length >= 3 &&
        !stopWords.has(t) &&
        !matchedSynonymTokens.has(t) &&
        !/^\d+$/.test(t)
    );

  return {
    rawTranscript: raw,
    language,
    maxPrepMinutes,
    queryKeywords: Array.from(new Set(rawTokens)).slice(0, 6),
    requestedFlavors,
    tagWeights,
    source,
    blockedCravingNotes,
    parsedAt: new Date().toISOString(),
  };
}

export const OCR_SAMPLE_REPORTS: Record<
  'medical' | 'menu' | 'label',
  Omit<OCRDraftReport, 'id' | 'extractedAt' | 'applied'>
> = {
  medical: {
    sourceTitle: 'Kochi Clinical Lab Report — BP & HbA1c Panel',
    sourceType: 'Medical Report',
    confidencePct: 93,
    analysisSource: 'sample',
    rawSummary:
      'Detected elevated blood pressure guidance (sodium < 500 mg/meal), borderline HbA1c (6.4% — limit added sugar < 12 g/meal), and noted Tree Nut IgE reactivity.',
    biomarkers: [
      { name: 'Blood Pressure', value: '138 / 88 mmHg', status: 'high', note: 'Target low-sodium meals under 500 mg/serve' },
      { name: 'HbA1c', value: '6.4%', status: 'borderline', note: 'Prefer low-GI millets, oats, and legumes' },
      { name: 'Fasting Glucose', value: '112 mg/dL', status: 'borderline', note: 'Pair carbs with fiber and lean protein' },
      { name: 'LDL Cholesterol', value: '118 mg/dL', status: 'normal', note: 'Keep saturated fat moderate' },
      { name: 'Tree Nut IgE', value: 'Positive', status: 'high', note: 'Avoid cashew, almond, and pistachio gravies' },
    ],
    recommendedFoods: [
      {
        name: 'Warm Oats Pepper Kanji',
        reason: 'Soluble oat beta-glucan steadies blood sugar and keeps sodium low for BP control.',
        mealIdea: 'Light dinner with crushed black pepper and shallots',
        matchedDishId: 'oats-kanji-pepper',
      },
      {
        name: 'Crispy Ragi Millet Dosa',
        reason: 'Low-glycemic finger millet supports steadier post-meal glucose than refined white rice batter.',
        mealIdea: 'Breakfast paired with fresh mint chutney',
        matchedDishId: 'ragi-dosa-mint',
      },
      {
        name: 'Kudampuli Fish Curry & Matta Rice',
        reason: 'Omega-3 rich fish and tangy Malabar tamarind flavor without heavy cream or nut pastes.',
        mealIdea: 'Lunch with 1 small portion red matta rice',
        matchedDishId: 'kerala-fish-curry',
      },
      {
        name: 'Steamed Idli & Low-Sodium Ginger Sambar',
        reason: 'Steamed and oil-light, easy to digest with gentle ginger-lentil protein.',
        mealIdea: 'Morning or light evening meal',
        matchedDishId: 'idli-ginger-sambar',
      },
      {
        name: 'Lemon Herb Chickpea Salad',
        reason: 'Plant fiber and folate support heart health and slow carb absorption.',
        mealIdea: '6 PM snack bowl with cucumber and lemon zest',
        matchedDishId: 'med-lemon-chickpea',
      },
    ],
    recommendedIngredients: [
      { name: 'Ragi (Finger Millet)', benefit: 'Low-GI complex grain rich in calcium & fiber', howToUse: 'Use for dosas, puttu, or morning porridge' },
      { name: 'Rolled Oats', benefit: 'Helps lower LDL cholesterol and glucose spikes', howToUse: 'Simmer into savory pepper kanji' },
      { name: 'Kudampuli (Malabar Tamarind)', benefit: 'Adds punchy tang so you need much less salt', howToUse: 'Infuse 1–2 soaked pieces in fish or veg curries' },
      { name: 'Fresh Curry Leaves', benefit: 'Aromatic flavor booster with zero sodium', howToUse: 'Lightly temper in 1 tsp oil to finish dals and stews' },
      { name: 'Garlic & Shallots', benefit: 'Supports blood vessel health and natural savory depth', howToUse: 'Sauté gently as base instead of packaged masala pastes' },
      { name: 'Boiled Chickpeas', benefit: 'High soluble fiber and plant protein for HbA1c stability', howToUse: 'Toss with lemon, roasted cumin, and coriander' },
      { name: 'Cracked Black Pepper', benefit: 'Warm heat without excess salt or chili oil', howToUse: 'Crack fresh over steamed vegetables and kanji' },
    ],
    avoidIngredients: [
      { name: 'Cashew / Almond Gravy Pastes', reason: 'Flagged by positive Tree Nut IgE reactivity', saferSwap: 'Use pureed roasted chana dal or light steamed bottle gourd base' },
      { name: 'Pickles, Papad & Instant Masalas', reason: 'Very high hidden sodium spikes blood pressure', saferSwap: 'Flavor with lemon juice, kudampuli, curry leaves, and black pepper' },
      { name: 'Refined Sugar & Sweetened Tea', reason: 'Drives rapid blood glucose spikes (HbA1c 6.4%)', saferSwap: 'Unsweetened spiced black tea, cinnamon, or fresh herbs' },
      { name: 'Deep-Fried Refined Flour Snacks', reason: 'Combines high glycemic carbs with heavy saturated fat', saferSwap: 'Dry-roasted makhana (unsalted) or lemon chickpea salad' },
    ],
    disclaimer:
      'Sample preview report for educational guidance only — confirm medical restrictions and diet plans with your doctor or registered dietitian.',
    items: [
      {
        id: 'med-1',
        kind: 'sodium_cap',
        label: 'Tighten BP sodium cap to 500 mg/serving',
        detail: 'Extracted from cardiologist dietary note: "Low sodium diet, max 1,500 mg/day."',
        severity: 'hard',
        payload: { sodiumCapMg: 500 },
        confirmed: false,
      },
      {
        id: 'med-2',
        kind: 'sugar_cap',
        label: 'Set HbA1c sugar cap to 12 g/serving',
        detail: 'Extracted from HbA1c 6.4% panel summary.',
        severity: 'hard',
        payload: { sugarCapG: 12 },
        confirmed: false,
      },
      {
        id: 'med-3',
        kind: 'allergen',
        label: 'Add Tree Nuts to hard allergy locks',
        detail: 'Positive IgE screening flag: cashew/almond cross-reactivity.',
        severity: 'hard',
        payload: { allergen: 'tree_nuts' },
        confirmed: false,
      },
    ],
  },
  menu: {
    sourceTitle: 'Fort Kochi Harbour Bistro — Printed Dinner Menu',
    sourceType: 'Restaurant Menu',
    confidencePct: 84,
    rawSummary:
      'Scanned 14 menu lines. Flagged coconut-cashew paste base, prawn broth risk, and high-sodium masala items requiring confirmation.',
    items: [
      {
        id: 'menu-1',
        kind: 'dish_note',
        label: 'Verify cashew paste in Malabar Kurma',
        detail: 'Menu footnote mentions thick nut-based gravy.',
        severity: 'caution',
        payload: {},
        confirmed: false,
      },
      {
        id: 'menu-2',
        kind: 'allergen',
        label: 'Flag Sesame garnish on Asian bowls',
        detail: 'Toasted sesame oil & seeds listed under Allergens (S).',
        severity: 'caution',
        payload: { allergen: 'sesame' },
        confirmed: false,
      },
    ],
  },
  label: {
    sourceTitle: 'Packaged Masala Roasted Makhana (EAN 8901058852414)',
    sourceType: 'Packaged Label',
    confidencePct: 79,
    rawSummary:
      'Sodium listed at 620 mg per 100 g pack; contains milk solids and trace peanut facility notice.',
    items: [
      {
        id: 'lbl-1',
        kind: 'allergen',
        label: 'Flag Dairy (milk solids in seasoning)',
        detail: 'Ingredient line 3: Whey powder, milk solids.',
        severity: 'hard',
        payload: { allergen: 'dairy' },
        confirmed: false,
      },
      {
        id: 'lbl-2',
        kind: 'potassium_watch',
        label: 'Enable Potassium Watch alerts',
        detail: 'Optional renal-safe warning for high-potassium snacks.',
        severity: 'caution',
        payload: { potassiumWatch: true },
        confirmed: false,
      },
    ],
  },
};

export function extractDraftFromText(rawText: string, fileName: string): OCRDraftReport {
  const lower = rawText.toLowerCase();
  const items: OCRDraftReport['items'] = [];

  if (lower.includes('peanut') || lower.includes('groundnut')) {
    items.push({
      id: `txt-pn-${Date.now()}`,
      kind: 'allergen',
      label: 'Add Peanuts to hard allergy locks',
      detail: 'Found keyword "peanut/groundnut" in uploaded document.',
      severity: 'hard',
      payload: { allergen: 'peanuts' },
      confirmed: false,
    });
  }
  if (lower.includes('cashew') || lower.includes('almond') || lower.includes('tree nut')) {
    items.push({
      id: `txt-tn-${Date.now()}`,
      kind: 'allergen',
      label: 'Add Tree Nuts to hard allergy locks',
      detail: 'Found nut reference in uploaded document.',
      severity: 'hard',
      payload: { allergen: 'tree_nuts' },
      confirmed: false,
    });
  }
  if (lower.includes('dairy') || lower.includes('milk') || lower.includes('paneer') || lower.includes('lactose')) {
    items.push({
      id: `txt-dy-${Date.now()}`,
      kind: 'allergen',
      label: 'Add Dairy to hard allergy locks',
      detail: 'Found dairy/milk reference in uploaded text.',
      severity: 'hard',
      payload: { allergen: 'dairy' },
      confirmed: false,
    });
  }
  if (lower.includes('sodium') || lower.includes('bp') || lower.includes('hypertension')) {
    items.push({
      id: `txt-na-${Date.now()}`,
      kind: 'sodium_cap',
      label: 'Set BP sodium cap to 500 mg/serving',
      detail: 'Detected blood pressure / sodium guidance.',
      severity: 'hard',
      payload: { sodiumCapMg: 500 },
      confirmed: false,
    });
  }
  if (lower.includes('hba1c') || lower.includes('diabetes') || lower.includes('sugar') || lower.includes('glucose')) {
    items.push({
      id: `txt-sg-${Date.now()}`,
      kind: 'sugar_cap',
      label: 'Set HbA1c sugar cap to 12 g/serving',
      detail: 'Detected glycemic / HbA1c limit text.',
      severity: 'hard',
      payload: { sugarCapG: 12 },
      confirmed: false,
    });
  }

  if (items.length === 0) {
    items.push({
      id: `txt-info-${Date.now()}`,
      kind: 'dish_note',
      label: 'Manual review recommended',
      detail: 'No strict allergen keywords matched automatically. Confirm items before saving.',
      severity: 'info',
      payload: {},
      confirmed: false,
    });
  }

  return {
    id: `ocr-${Date.now()}`,
    sourceTitle: fileName || 'Uploaded Scan',
    sourceType: lower.includes('menu') ? 'Restaurant Menu' : 'Medical Report',
    extractedAt: new Date().toISOString(),
    confidencePct: items.some((i) => i.severity === 'hard') ? 82 : 64,
    rawSummary: rawText.slice(0, 220) || 'Draft parsed locally from uploaded file. Explicit confirmation required.',
    items,
    applied: false,
  };
}

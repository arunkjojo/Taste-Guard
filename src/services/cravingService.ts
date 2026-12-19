import {
  ALLERGEN_LABELS,
  AllergenId,
  ChefOrder,
  HardConstraints,
  OpenNowRestaurant,
  ParkingType,
  ParsedCraving,
  Restaurant,
} from '../types/tasteguard';

export const SAMPLE_CRAVINGS = [
  {
    lang: 'ml' as const,
    label: 'Malayalam · Juicy Cheese Pizza',
    text: 'എനിക്ക് നല്ല ജ്യൂസി ആയിട്ടുള്ള പിസ വേണം, ഉപ്പ് കുറച്ച് മതി, എക്സ്ട്രാ ചീസ്',
  },
  {
    lang: 'en' as const,
    label: 'English · Low-Salt Pizza',
    text: 'Juicy pizza with low salt, no peanuts, extra cheese',
  },
  {
    lang: 'en' as const,
    label: 'English · Mild Crispy Dosa',
    text: 'Crispy ragi dosa, less oil, mild spice, diabetic friendly',
  },
  {
    lang: 'ml' as const,
    label: 'Malayalam · Low-Salt Fish Curry',
    text: 'കുറഞ്ഞ ഉപ്പ്, എണ്ണ കുറച്ച് മീൻ കറി, കടല വേണ്ട',
  },
];

export const QUICK_CHEF_MODS = [
  { id: 'less_salt', label: 'Less Salt', en: 'low salt (BP-friendly)', ml: 'ഉപ്പ് കുറച്ച് (BP സുരക്ഷിതം)' },
  { id: 'no_sugar', label: 'No Sugar', en: 'no added sugar (HbA1c-friendly)', ml: 'പഞ്ചസാര വേണ്ട (ഷുഗർ സുരക്ഷിതം)' },
  { id: 'extra_spicy', label: 'Extra Spicy', en: 'extra spicy', ml: 'എരിവ് കൂടുതൽ' },
  { id: 'gluten_free', label: 'Gluten-Free', en: 'strictly gluten-free base/ingredients', ml: 'ഗ്ലൂട്ടൻ ഫ്രീ ചേരുവകൾ' },
  { id: 'light_oil', label: 'Light Oil', en: 'minimal cooking oil', ml: 'എണ്ണ വളരെ കുറച്ച്' },
  { id: 'clean_pan', label: 'Clean Pan', en: 'use clean pan & separate utensils', ml: 'വൃത്തിയുള്ള പാത്രവും തവിയും ഉപയോഗിക്കുക' },
];

const ORDERS_STORAGE_KEY = 'tasteguard_chef_orders_v1';

export function loadSavedChefOrders(): ChefOrder[] {
  try {
    const raw = window.localStorage.getItem(ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as ChefOrder[]).slice(0, 10) : [];
  } catch {
    return [];
  }
}

export function saveChefOrders(orders: ChefOrder[]): void {
  try {
    window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders.slice(0, 10)));
  } catch {
    // Ignore storage quota errors
  }
}

function parseClockMinutes(clock: string): number | null {
  const m = clock.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return null;
  let hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  const meridiem = m[3].toUpperCase();
  if (meridiem === 'PM' && hh !== 12) hh += 12;
  if (meridiem === 'AM' && hh === 12) hh = 0;
  return hh * 60 + mm;
}

/**
 * Evaluates whether a seed restaurant's hours string (e.g. "11:00 AM – 11:45 PM")
 * is open right now according to local time, plus returns a clear label.
 */
export function evaluateSeedOpenStatus(
  openHours: string,
  now = new Date()
): { openNow: boolean; closesAtLabel: string } {
  const parts = openHours.split(/[–-]/).map((s) => s.trim());
  if (parts.length !== 2) {
    return { openNow: true, closesAtLabel: `Open Now • ${openHours}` };
  }
  const openMin = parseClockMinutes(parts[0]);
  const closeMinRaw = parseClockMinutes(parts[1]);
  if (openMin === null || closeMinRaw === null) {
    return { openNow: true, closesAtLabel: `Open Now • ${openHours}` };
  }

  // Treat 12:00 AM closing as midnight end-of-day (1440 mins)
  const closeMin = closeMinRaw === 0 ? 1440 : closeMinRaw;
  const currentMin = now.getHours() * 60 + now.getMinutes();

  const isOpen =
    closeMin > openMin
      ? currentMin >= openMin && currentMin < closeMin
      : currentMin >= openMin || currentMin < closeMin;

  if (isOpen) {
    return { openNow: true, closesAtLabel: `Open Now • Closes ${parts[1]}` };
  }
  return { openNow: false, closesAtLabel: `Closed • Opens ${parts[0]}` };
}

export function mapSeedToOpenNow(
  seedRestaurants: Restaurant[],
  strictOpenOnly: boolean
): OpenNowRestaurant[] {
  const now = new Date();
  const mapped = seedRestaurants.map<OpenNowRestaurant>((r) => {
    const status = evaluateSeedOpenStatus(r.openHours, now);
    return {
      id: r.id,
      name: r.name,
      neighborhood: r.neighborhood,
      city: r.city,
      cuisine: r.cuisine,
      menuHighlights: r.menuHighlights ?? [],
      distanceKm: r.distanceKm,
      deliveryEtaMins: Math.max(15, Math.min(55, Math.round(14 + r.distanceKm * 6))),
      rating: r.rating,
      reviewCount: r.reviewCount,
      budgetTier: r.budgetTier,
      avgForTwoInr: r.avgForTwoInr,
      parking: r.parking,
      features: r.features,
      chefCardFriendly: r.chefCardFriendly,
      openNow: status.openNow,
      closesAtLabel: status.closesAtLabel,
      openHours: r.openHours,
      source: 'seed',
    };
  });

  const filtered = strictOpenOnly ? mapped.filter((r) => r.openNow) : mapped;
  return filtered.sort((a, b) => a.distanceKm - b.distanceKm);
}

/**
 * Calls server-side Google Places API (New) proxy.
 * Strictly avoids auto-retry on 429/403/400 and triggers the demo-key quota banner on 429/RESOURCE_EXHAUSTED.
 */
export async function fetchOpenNowRestaurants(params: {
  lat: number;
  lng: number;
  seedRestaurants: Restaurant[];
}): Promise<{
  restaurants: OpenNowRestaurant[];
  source: 'google_places' | 'seed';
  notice?: string;
  allClosedNow?: boolean;
}> {
  const seedOpen = mapSeedToOpenNow(params.seedRestaurants, true);
  const seedFallbackList = seedOpen.length > 0 ? seedOpen : mapSeedToOpenNow(params.seedRestaurants, false);

  try {
    const res = await fetch('/api/places-open-now', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lat: params.lat,
        lng: params.lng,
        radiusMeters: 5000,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      source?: 'google_places' | 'fallback';
      quotaExceeded?: boolean;
      reason?: string;
      error?: string;
      places?: Array<
        Omit<OpenNowRestaurant, 'parking'> & { parking: string[] }
      >;
    };

    if (res.status === 429 || data.quotaExceeded) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      return {
        restaurants: seedFallbackList,
        source: 'seed',
        notice: 'Live Google Maps quota reached — showing structured local restaurants.',
        allClosedNow: seedOpen.length === 0,
      };
    }

    if (res.ok && data.source === 'google_places' && Array.isArray(data.places) && data.places.length > 0) {
      const allowedParking: ParkingType[] = ['Dedicated Car', 'Two-Wheeler', 'Street'];
      const normalized: OpenNowRestaurant[] = data.places.map((p) => ({
        ...p,
        parking: (p.parking ?? []).filter((pk): pk is ParkingType =>
          allowedParking.includes(pk as ParkingType)
        ),
        source: 'google_places',
      }));
      return {
        restaurants: normalized,
        source: 'google_places',
      };
    }

    return {
      restaurants: seedFallbackList,
      source: 'seed',
      notice:
        data.source === 'google_places'
          ? 'No live Places returned Open Now nearby — showing structured local kitchens.'
          : 'Using structured local Kerala/global restaurants (live Places unavailable right now).',
      allClosedNow: seedOpen.length === 0,
    };
  } catch {
    return {
      restaurants: seedFallbackList,
      source: 'seed',
      notice: 'Offline preview — showing structured local restaurants.',
      allClosedNow: seedOpen.length === 0,
    };
  }
}

/**
 * Calls server-side Gemini Structured Output craving parser (/api/parse-craving).
 */
export async function parseCravingWithGemini(params: {
  text: string;
  language: 'en' | 'ml';
  hardConstraints: HardConstraints;
}): Promise<{ ok: true; parsed: ParsedCraving } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/parse-craving', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: params.text,
        language: params.language,
        savedAllergens: params.hardConstraints.allergens,
        sodiumCapMg: params.hardConstraints.sodiumCapMg,
        sugarCapG: params.hardConstraints.sugarCapG,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      parsed?: ParsedCraving;
      error?: string;
    };

    if (!res.ok || !data.parsed) {
      return {
        ok: false,
        error: data.error || 'Could not parse your request. Please try again.',
      };
    }

    // Deterministic safeguard: ALWAYS enforce saved hard allergens even if edited/returned differently
    const mergedAllergies = Array.from(
      new Set([
        ...params.hardConstraints.allergens,
        ...(data.parsed.allergies_excluded ?? []),
      ])
    );

    return {
      ok: true,
      parsed: {
        ...data.parsed,
        allergies_excluded: mergedAllergies,
      },
    };
  } catch {
    return {
      ok: false,
      error: 'Network error while parsing your craving. Please check your connection.',
    };
  }
}

export interface MatchedOpenRestaurant {
  restaurant: OpenNowRestaurant;
  matchScorePct: number;
  isClosestOpen: boolean;
  whyMatched: string[];
  conflicts: string[];
}

const DISH_SYNONYMS: Record<string, string[]> = {
  pizza: ['pizza', 'pizzeria', 'italian', 'oven', 'slice', 'flatbread', 'margherita', 'crust', 'cheese'],
  dosa: ['dosa', 'south indian', 'tiffin', 'ragi', 'idli', 'hopper', 'kerala'],
  idli: ['idli', 'south indian', 'tiffin', 'sambar', 'steamed'],
  biryani: ['biryani', 'malabar', 'kerala', 'rice', 'indian'],
  'fish curry': ['fish', 'seafood', 'coastal', 'kerala', 'karimeen', 'malabar'],
  salad: ['salad', 'bowl', 'healthy', 'grain', 'cafe', 'fusion'],
  pasta: ['pasta', 'italian', 'continental', 'pizzeria', 'cheese'],
  paneer: ['paneer', 'indian', 'tandoor', 'bowl', 'north indian'],
  curry: ['curry', 'kerala', 'indian', 'malabar', 'south indian'],
};

/**
 * Deterministic Open-Now Restaurant Matcher.
 * Scores distance + dish_type + included_ingredients + modifications
 * and explicitly flags any allergy or BP/sugar conflict (never bypassed).
 */
export function matchOpenRestaurants(
  restaurants: OpenNowRestaurant[],
  craving: ParsedCraving | null,
  hard: HardConstraints
): MatchedOpenRestaurant[] {
  const closestDist = restaurants.length
    ? Math.min(...restaurants.map((r) => r.distanceKm))
    : 0;

  const dairyLocked = hard.allergens.includes('dairy');
  const glutenLocked = hard.allergens.includes('gluten');
  const shellfishLocked = hard.allergens.includes('shellfish');
  const peanutLocked = hard.allergens.includes('peanuts');
  const wantsCheese =
    !!craving &&
    (craving.included_ingredients.some((i) => /cheese|paneer|cream|butter|mozzarella/.test(i)) ||
      craving.modifications.some((m) => /cheese|creamy/.test(m)));
  const wantsPizzaOrBread =
    !!craving && /pizza|pasta|naan|bread|noodle|wrap/.test(craving.dish_type);

  const results = restaurants.map<MatchedOpenRestaurant>((rest) => {
    const haystack = [
      rest.name,
      rest.cuisine,
      ...(rest.types ?? []),
      ...(rest.menuHighlights ?? []),
      ...rest.features,
    ]
      .join(' ')
      .toLowerCase();

    const whyMatched: string[] = [];
    const conflicts: string[] = [];
    let score = 52;

    // Proximity bonus (closer restaurants score meaningfully higher)
    const distScore = Math.max(0, 18 - rest.distanceKm * 2.6);
    score += distScore;
    if (rest.distanceKm === closestDist) {
      whyMatched.push(`Closest Open Now (${rest.distanceKm} km)`);
    }

    if (craving) {
      const dish = craving.dish_type.trim().toLowerCase();
      if (dish) {
        const terms = DISH_SYNONYMS[dish] ?? [dish];
        const hitDish = terms.some((t) => haystack.includes(t));
        if (hitDish) {
          score += 22;
          whyMatched.push(`Serves ${dish} / matching kitchen`);
        } else {
          score -= 14;
        }
      }

      const ingHits = craving.included_ingredients.filter((ing) =>
        haystack.includes(ing.toLowerCase().split(' ')[0])
      );
      if (ingHits.length > 0) {
        score += Math.min(12, ingHits.length * 4);
        whyMatched.push(`Matches ${ingHits.slice(0, 2).join(', ')}`);
      }

      const modHits = craving.modifications.filter((mod) => {
        if (/low salt|less salt|bp/.test(mod)) return haystack.includes('low-sodium') || haystack.includes('low salt') || rest.chefCardFriendly;
        if (/juicy|sauce|extra cheese/.test(mod)) return haystack.includes('juicy') || haystack.includes('sauce') || haystack.includes('custom');
        if (/spicy/.test(mod)) return haystack.includes('custom spice') || haystack.includes('spicy');
        if (/mild|light/.test(mod)) return haystack.includes('mild') || haystack.includes('steamed') || rest.chefCardFriendly;
        return rest.chefCardFriendly;
      });
      if (modHits.length > 0) {
        score += 6;
        whyMatched.push('Supports custom chef instructions');
      }
    }

    if (rest.features.includes('Allergy Protocol')) {
      score += 5;
      whyMatched.push('Allergy Protocol kitchen');
    }
    if (rest.features.includes('Low-Sodium Option') && hard.sodiumCapMg <= 600) {
      score += 4;
      whyMatched.push('Low-sodium friendly');
    }

    // Hard Safety Conflict Warnings (NEVER bypassed)
    if (dairyLocked && wantsCheese) {
      conflicts.push('Dairy Allergy Lock conflicts with cheese/cream request — ask for dairy-free swap.');
      score -= 18;
    }
    if (glutenLocked && wantsPizzaOrBread) {
      conflicts.push('Gluten Allergy Lock conflicts with standard crust/bread — request gluten-free base.');
      score -= 15;
    }
    if (shellfishLocked && /seafood|prawn|shrimp/.test(haystack)) {
      conflicts.push('Shellfish Allergy Lock: verify separate pan & oil before ordering.');
      score -= 10;
    }
    if (peanutLocked && /thai|asian|noodle|satay/.test(haystack)) {
      conflicts.push('Peanut Allergy Lock: confirm nut-free sauce & prep line.');
      score -= 10;
    }
    if (hard.sodiumCapMg <= 550 && wantsPizzaOrBread && !rest.features.includes('Low-Sodium Option')) {
      conflicts.push(`BP Cap (${hard.sodiumCapMg} mg Na): request light sauce & low-salt cheese.`);
    }

    return {
      restaurant: rest,
      matchScorePct: Math.max(38, Math.min(99, Math.round(score))),
      isClosestOpen: rest.distanceKm === closestDist,
      whyMatched: whyMatched.slice(0, 3),
      conflicts,
    };
  });

  return results.sort((a, b) => {
    if (craving) {
      const diff = b.matchScorePct - a.matchScorePct;
      if (diff !== 0) return diff;
    }
    return a.restaurant.distanceKm - b.restaurant.distanceKm;
  });
}

function titleCase(s: string): string {
  return s
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function buildChefMessage(params: {
  restaurantName: string;
  craving: ParsedCraving | null;
  hard: HardConstraints;
  quickModIds: string[];
}): { dishTitle: string; messageEn: string; messageMl: string } {
  const { craving, hard, quickModIds } = params;
  const mods = QUICK_CHEF_MODS.filter((m) => quickModIds.includes(m.id));

  const dishPart = craving?.dish_type
    ? titleCase(craving.dish_type)
    : 'Custom Chef Order';
  const ingList = craving?.included_ingredients ?? [];
  const modList = craving?.modifications ?? [];

  // Merge voice-excluded allergies + saved hard allergens deterministically
  const allergySet = new Set<string>([
    ...hard.allergens.map((a) => ALLERGEN_LABELS[a as AllergenId] ?? a),
    ...(craving?.allergies_excluded ?? []).map((a) =>
      ALLERGEN_LABELS[a as AllergenId] ?? titleCase(a)
    ),
  ]);
  const allergyList = Array.from(allergySet);

  const enDetails = [
    ...ingList.map((i) => `include ${i}`),
    ...modList,
    ...mods.map((m) => m.en),
  ];
  const uniqueEnDetails = Array.from(new Set(enDetails));

  const messageEnParts = [
    `Custom Order: ${dishPart}${ingList.length ? ` (${ingList.join(', ')})` : ''}`,
    uniqueEnDetails.length
      ? `Please prepare with ${uniqueEnDetails.join(', ')}.`
      : 'Please prepare light, fresh, and balanced.',
    `Medical caps: max ${hard.sodiumCapMg} mg sodium (BP-friendly) and max ${hard.sugarCapG} g sugar per serving.`,
    allergyList.length
      ? `STRICTLY NO ${allergyList.map((a) => a.toUpperCase()).join(', ')} (allergy safety).`
      : '',
    hard.emergencyNote ? `Kitchen note: ${hard.emergencyNote}` : '',
  ].filter(Boolean);

  const mlMods = mods.map((m) => m.ml);
  const messageMlParts = [
    `കസ്റ്റം ഓർഡർ: ${craving?.summary_ml || dishPart}`,
    mlMods.length ? `മാറ്റങ്ങൾ: ${mlMods.join(', ')}.` : '',
    `ആരോഗ്യ പരിധി: ഉപ്പ് പരമാവധി ${hard.sodiumCapMg} mg (BP സുരക്ഷിതം), പഞ്ചസാര പരമാവധി ${hard.sugarCapG} g.`,
    allergyList.length
      ? `കർശനമായി ഒഴിവാക്കുക (അലർജി): ${allergyList.join(', ')}.`
      : '',
    'വൃത്തിയുള്ള പാത്രവും വേറെ തവിയും ഉപയോഗിക്കാമോ. നന്ദി.',
  ].filter(Boolean);

  return {
    dishTitle: dishPart,
    messageEn: messageEnParts.join(' '),
    messageMl: messageMlParts.join(' '),
  };
}

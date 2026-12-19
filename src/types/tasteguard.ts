export type NavTab = 'discover' | 'pantry' | 'chef-card' | 'profile';

export type SupportedLanguage = 'en' | 'ml' | 'hi' | 'ta';

export type MealWindow = 'Breakfast' | 'Lunch' | 'Snack' | 'Dinner' | 'Late-Night';

export type AllergenId =
  | 'peanuts'
  | 'tree_nuts'
  | 'shellfish'
  | 'dairy'
  | 'gluten'
  | 'egg'
  | 'soy'
  | 'sesame';

export type DietaryRule = 'Vegetarian' | 'Vegan' | 'Pescatarian' | 'Halal' | 'Low-FODMAP';

export type SoftFlavorKey = 'salty' | 'cheesy' | 'spicy' | 'crunch' | 'umami' | 'mild' | 'sweet';

export type SafetyStatus = 'SAFE' | 'CAUTION' | 'BLOCKED';

export type OilLevel = 'light' | 'standard' | 'rich';
export type SaltLevel = 'none' | 'light' | 'standard' | 'high';
export type GravyStyle = 'dry' | 'semi' | 'coconut' | 'creamy';
export type CookingMethod =
  | 'steamed'
  | 'dry-roasted'
  | 'coconut-oil-tempered'
  | 'pan-seared'
  | 'deep-fried';

export interface DishAdjustment {
  oilLevel: OilLevel;
  saltLevel: SaltLevel;
  gravyStyle: GravyStyle;
  cookingMethod: CookingMethod;
}

export interface HardConstraints {
  allergens: AllergenId[];
  sodiumCapMg: number;
  sugarCapG: number;
  saturatedFatCapG: number;
  potassiumWatch: boolean;
  dietaryRules: DietaryRule[];
  emergencyNote: string;
}

export interface SoftPreferences {
  salty: number; // 0-100
  cheesy: number;
  spicy: number;
  crunch: number;
  umami: number;
  sweet: number;
}

export interface NutritionInfo {
  calories: number;
  proteinG: number;
  carbsG: number;
  sugarG: number;
  sodiumMg: number;
  fatG: number;
  saturatedFatG: number;
  fiberG: number;
  potassiumMg: number;
}

export interface CookStep {
  stepNumber: number;
  title: string;
  instruction: string;
  durationSec: number;
  healthAlert?: string;
  saferSwap?: string;
}

export interface DeepLinks {
  swiggy: string;
  zomato: string;
  grocery: string;
  groceryPartner: string;
}

export interface Dish {
  id: string;
  name: string;
  regionalLabel: string;
  cuisine: 'Kerala' | 'South Indian' | 'North Indian' | 'Global';
  mealWindows: MealWindow[];
  imageUrl?: string;
  visualTone: 'terracotta' | 'emerald' | 'amber' | 'stone' | 'sage' | 'plum';
  description: string;
  prepMinutes: number;
  costInr: number;
  servings: number;
  confidencePct: number;
  confidenceSource: 'Verified Lab Profile' | 'Chef Recipe Spec' | 'Estimated Scan';
  allergens: AllergenId[];
  dietaryTags: DietaryRule[];
  isVegetarian: boolean;
  isVegan: boolean;
  containsMeat: boolean;
  containsFish: boolean;
  keyIngredients: string[];
  pantryKeywords: string[];
  defaultAdjustment: DishAdjustment;
  nutrition: NutritionInfo;
  flavorVector: SoftPreferences;
  addOnPairings: string[];
  swapDishId?: string;
  swapReason?: string;
  cookSteps: CookStep[];
  restaurantIds: string[];
  barcode?: string;
  deepLinks: DeepLinks;
}

export interface SafetyEvaluation {
  status: SafetyStatus;
  hardLocks: string[];
  cautions: string[];
  adjustedNutrition: NutritionInfo;
  softMatchPct: number;
  contextBonus: number;
  rankingScore: number;
  softOverrideNotice?: string;
  breakdown: {
    label: string;
    value: string;
    state: SafetyStatus;
  }[];
}

export interface RankedDish {
  dish: Dish;
  adjustment: DishAdjustment;
  evaluation: SafetyEvaluation;
  pantryMatchCount: number;
  pantryMatchedItems: string[];
}

export type ParkingType = 'Dedicated Car' | 'Two-Wheeler' | 'Street';

export interface Restaurant {
  id: string;
  name: string;
  neighborhood: string;
  city: string;
  cuisine: string;
  distanceKm: number;
  rating: number;
  reviewCount: number;
  budgetTier: '₹' | '₹₹' | '₹₹₹';
  avgForTwoInr: number;
  parking: ParkingType[];
  features: string[];
  chefCardFriendly: boolean;
  safeDishCount: number;
  openHours: string;
  popularScore: number;
  lastVisitedAt?: string;
  lastOrderedDish?: string;
  menuHighlights?: string[];
  lat?: number;
  lng?: number;
}

export interface ParsedCraving {
  raw_text: string;
  dish_type: string;
  included_ingredients: string[];
  modifications: string[];
  allergies_excluded: string[];
  spice_level: 'mild' | 'medium' | 'spicy' | 'unspecified';
  summary_en: string;
  summary_ml: string;
  source: 'gemini' | 'local';
}

export interface OpenNowRestaurant {
  id: string;
  name: string;
  neighborhood: string;
  city: string;
  cuisine: string;
  types?: string[];
  menuHighlights?: string[];
  distanceKm: number;
  deliveryEtaMins: number;
  rating: number;
  reviewCount: number;
  budgetTier: '₹' | '₹₹' | '₹₹₹';
  avgForTwoInr: number;
  parking: ParkingType[];
  features: string[];
  chefCardFriendly: boolean;
  openNow: boolean;
  closesAtLabel: string;
  openHours: string;
  googleMapsUri?: string;
  source: 'google_places' | 'seed';
  lat?: number;
  lng?: number;
}

export interface ChefOrder {
  id: string;
  restaurantName: string;
  restaurantAddress: string;
  deliveryEtaMins: number;
  dishTitle: string;
  chefMessageEn: string;
  chefMessageMl: string;
  sentLanguage: 'en' | 'ml';
  quickMods: string[];
  allergiesExcluded: string[];
  sodiumCapMg: number;
  sugarCapG: number;
  statusStep: 0 | 1 | 2 | 3; // 0: Chef Accepted Note, 1: Preparing, 2: Out for Delivery, 3: Delivered
  createdAt: string;
  googleMapsUri?: string;
}

export interface PantryItem {
  id: string;
  name: string;
  category: 'Grains & Flours' | 'Spices & Oils' | 'Produce' | 'Proteins' | 'Dairy & Alt' | 'Packaged';
  quantity: string;
  stockLevel: 'Full' | 'Low' | 'Out';
  expiresInDays: number;
  allergens: AllergenId[];
  sodiumMgPerServe: number;
  saferSub?: string;
  addedAt: string;
}

export interface DraftExtractionItem {
  id: string;
  kind: 'allergen' | 'sodium_cap' | 'sugar_cap' | 'potassium_watch' | 'dish_note';
  label: string;
  detail: string;
  severity: 'hard' | 'caution' | 'info';
  payload: Partial<{
    allergen: AllergenId;
    sodiumCapMg: number;
    sugarCapG: number;
    potassiumWatch: boolean;
  }>;
  confirmed: boolean;
}

export interface ReportBiomarker {
  name: string;
  value: string;
  status: 'normal' | 'borderline' | 'high' | 'low';
  note?: string;
}

export interface RecommendedFoodItem {
  name: string;
  reason: string;
  mealIdea?: string;
  matchedDishId?: string;
}

export interface RecommendedIngredientItem {
  name: string;
  benefit: string;
  howToUse: string;
}

export interface AvoidIngredientItem {
  name: string;
  reason: string;
  saferSwap: string;
}

export interface OCRDraftReport {
  id: string;
  sourceTitle: string;
  sourceType: 'Medical Report' | 'Restaurant Menu' | 'Packaged Label';
  extractedAt: string;
  confidencePct: number;
  rawSummary: string;
  items: DraftExtractionItem[];
  applied: boolean;
  biomarkers?: ReportBiomarker[];
  recommendedFoods?: RecommendedFoodItem[];
  recommendedIngredients?: RecommendedIngredientItem[];
  avoidIngredients?: AvoidIngredientItem[];
  disclaimer?: string;
  analysisSource?: 'gemini' | 'sample' | 'local-text';
}

export interface VoiceFilterState {
  rawTranscript: string;
  language: SupportedLanguage;
  maxPrepMinutes?: number;
  queryKeywords: string[];
  requestedFlavors: SoftFlavorKey[];
  tagWeights?: Partial<Record<SoftFlavorKey, number>>;
  source?: 'voice' | 'text';
  blockedCravingNotes: string[];
  parsedAt: string;
}

export interface FeedbackEntry {
  id: string;
  dishId?: string;
  dishName: string;
  restaurantName?: string;
  rating: number;
  issueType: 'None' | 'Allergy / Cross-Contact' | 'BP / High Sodium' | 'Sugar Spike' | 'Taste / Portion';
  comment: string;
  routing: 'Internal QA' | 'Google Review';
  ticketId?: string;
  status: 'Logged' | 'QA Escalated' | 'Review Prompt Shown';
  createdAt: string;
}

export interface WalletLedgerEntry {
  id: string;
  idempotencyKey: string;
  type: 'earn' | 'convert' | 'referral' | 'promo_bonus';
  description: string;
  pointsDelta: number;
  promoBalanceDeltaInr: number;
  withdrawableDeltaInr: number;
  createdAt: string;
}

export interface RewardsState {
  points: number;
  promoBalanceInr: number;
  withdrawableBalanceInr: number;
  referralCode: string;
  referralsCompleted: number;
  ledger: WalletLedgerEntry[];
}

export interface NotificationSettings {
  allergyAlerts: boolean;
  bpSodiumReminders: boolean;
  mealWindowNudges: boolean;
  pantryExpiry: boolean;
  rewardsUpdates: boolean;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
}

export interface NotificationItem {
  id: string;
  category: 'Safety' | 'Meal Window' | 'Pantry' | 'QA' | 'Rewards';
  title: string;
  body: string;
  timestamp: string;
  read: boolean;
}

export interface HealthConnector {
  id: 'apple_health' | 'health_connect' | 'fitbit' | 'cgm_preview';
  name: string;
  description: string;
  connected: boolean;
  lastSyncedAt?: string;
  lastReading?: string;
}

export interface ContextOverride {
  city: string;
  tempC: number;
  weatherLabel: string;
  mealWindow: MealWindow | 'Auto';
}

export interface TasteGuardState {
  version: number;
  userName: string;
  language: SupportedLanguage;
  hardConstraints: HardConstraints;
  softPreferences: SoftPreferences;
  dishAdjustments: Record<string, DishAdjustment>;
  pantry: PantryItem[];
  savedDishIds: string[];
  recentVisits: { restaurantId: string; visitedAt: string; dishName: string }[];
  voiceFilter: VoiceFilterState | null;
  ocrDrafts: OCRDraftReport[];
  feedbackHistory: FeedbackEntry[];
  rewards: RewardsState;
  notificationSettings: NotificationSettings;
  notifications: NotificationItem[];
  connectors: HealthConnector[];
  contextOverride: ContextOverride;
  chefCardSavedAt: string | null;
  pantryCachedAt: string | null;
  mcpPreviewToken: string;
}

export const ALLERGEN_LABELS: Record<AllergenId, string> = {
  peanuts: 'Peanuts',
  tree_nuts: 'Tree Nuts',
  shellfish: 'Shellfish',
  dairy: 'Dairy',
  gluten: 'Gluten',
  egg: 'Egg',
  soy: 'Soy',
  sesame: 'Sesame',
};

export const LANGUAGE_META: Record<SupportedLanguage, { label: string; native: string; speechCode: string }> = {
  en: { label: 'English', native: 'English', speechCode: 'en-IN' },
  ml: { label: 'Malayalam', native: 'മലയാളം', speechCode: 'ml-IN' },
  hi: { label: 'Hindi', native: 'हिन्दी', speechCode: 'hi-IN' },
  ta: { label: 'Tamil', native: 'தமிழ்', speechCode: 'ta-IN' },
};

export const COOKING_METHOD_LABELS: Record<CookingMethod, string> = {
  steamed: 'Steamed',
  'dry-roasted': 'Dry-Roasted',
  'coconut-oil-tempered': 'Coconut-Oil Tempered',
  'pan-seared': 'Pan-Seared',
  'deep-fried': 'Deep-Fried',
};

export const OIL_LABELS: Record<OilLevel, string> = {
  light: 'Light oil',
  standard: 'Standard oil',
  rich: 'Rich oil / ghee',
};

export const SALT_LABELS: Record<SaltLevel, string> = {
  none: 'No added salt',
  light: 'Light salt',
  standard: 'Standard salt',
  high: 'Extra salt',
};

export const GRAVY_LABELS: Record<GravyStyle, string> = {
  dry: 'Dry / minimal',
  semi: 'Semi-gravy',
  coconut: 'Coconut milk',
  creamy: 'Rich creamy',
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bike,
  Car,
  CheckCircle2,
  ChefHat,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  Lock,
  MapPin,
  Mic,
  MicOff,
  Navigation,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  buildChefMessage,
  fetchOpenNowRestaurants,
  loadSavedChefOrders,
  MatchedOpenRestaurant,
  matchOpenRestaurants,
  parseCravingWithGemini,
  QUICK_CHEF_MODS,
  SAMPLE_CRAVINGS,
  saveChefOrders,
} from '../services/cravingService';
import { useTasteGuard } from '../store/TasteGuardContext';
import {
  ALLERGEN_LABELS,
  ChefOrder,
  OpenNowRestaurant,
  ParsedCraving,
} from '../types/tasteguard';

interface SpeechRecInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
}

const DEFAULT_COORDS = { lat: 9.9312, lng: 76.2673, label: 'Kochi (Default)' };

const DELIVERY_STEPS = [
  { label: 'Chef Accepted Note', detail: 'Kitchen confirmed your allergy & BP instructions.' },
  { label: 'Preparing', detail: 'Cooking fresh in a separate clean pan.' },
  { label: 'Out for Delivery', detail: 'Rider picked up your sealed custom order.' },
  { label: 'Delivered', detail: 'Enjoy your safe, personalized meal!' },
];

export const ChefOrderFlow: React.FC = () => {
  const { state, restaurants: seedRestaurants, context, showToast } = useTasteGuard();

  // Location & Open Now restaurants
  const [coords, setCoords] = useState(DEFAULT_COORDS);
  const [locLoading, setLocLoading] = useState(false);
  const [openRestaurants, setOpenRestaurants] = useState<OpenNowRestaurant[]>([]);
  const [placesSource, setPlacesSource] = useState<'google_places' | 'seed'>('seed');
  const [placesNotice, setPlacesNotice] = useState<string | null>(null);
  const [placesLoading, setPlacesLoading] = useState(true);
  const fetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: Promise<void> } | null>(null);

  // Voice & AI Craving Parser
  const [voiceLang, setVoiceLang] = useState<'en' | 'ml'>(
    state.language === 'ml' ? 'ml' : 'en'
  );
  const [queryText, setQueryText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [parseLoading, setParseLoading] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [craving, setCraving] = useState<ParsedCraving | null>(null);
  const recognitionRef = useRef<SpeechRecInstance | null>(null);

  // Editable chip adders
  const [newIng, setNewIng] = useState('');
  const [newMod, setNewMod] = useState('');
  const [newAllergy, setNewAllergy] = useState('');

  // Chef Message Builder modal state
  const [selectedMatch, setSelectedMatch] = useState<MatchedOpenRestaurant | null>(null);
  const [chefLang, setChefLang] = useState<'en' | 'ml'>('en');
  const [highContrast, setHighContrast] = useState(true);
  const [quickModIds, setQuickModIds] = useState<string[]>(['less_salt', 'clean_pan']);
  const [customNoteOverride, setCustomNoteOverride] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);

  // Order Confirmation & Live Delivery Tracker
  const [orders, setOrders] = useState<ChefOrder[]>(() => loadSavedChefOrders());
  const [activeOrderId, setActiveOrderId] = useState<string | null>(
    () => loadSavedChefOrders()[0]?.id ?? null
  );

  useEffect(() => {
    saveChefOrders(orders);
  }, [orders]);

  // Primitive key dependency prevents infinite loops across renders
  const coordsKey = `${coords.lat.toFixed(3)},${coords.lng.toFixed(3)}`;

  useEffect(() => {
    if (fetchedKeyRef.current === coordsKey) return;
    if (inFlightRef.current?.key === coordsKey) return;

    let cancelled = false;
    setPlacesLoading(true);

    const run = async () => {
      const result = await fetchOpenNowRestaurants({
        lat: coords.lat,
        lng: coords.lng,
        seedRestaurants,
      });
      if (cancelled) return;
      setOpenRestaurants(result.restaurants);
      setPlacesSource(result.source);
      setPlacesNotice(result.notice ?? null);
      setPlacesLoading(false);
      fetchedKeyRef.current = coordsKey;
      inFlightRef.current = null;
    };

    const p = run();
    inFlightRef.current = { key: coordsKey, promise: p };

    return () => {
      cancelled = true;
    };
  }, [coordsKey, coords.lat, coords.lng, seedRestaurants]);

  // Gently advance live tracker status once an order is active (simulated kitchen updates)
  const activeOrder = orders.find((o) => o.id === activeOrderId) ?? null;

  const handleDetectLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('Geolocation not available — using Kochi default location.', 'warn');
      return;
    }
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: 'Your Live Location',
        });
        fetchedKeyRef.current = null;
        setLocLoading(false);
        showToast('Location updated. Checking Open Now restaurants nearby.', 'safe');
      },
      () => {
        setLocLoading(false);
        showToast('Location permission denied — staying on Kochi default.', 'warn');
      },
      { timeout: 8000 }
    );
  };

  const handleParse = async (overrideText?: string, overrideLang?: 'en' | 'ml') => {
    const text = (overrideText ?? queryText).trim();
    const lang = overrideLang ?? voiceLang;
    if (!text) {
      setParseError('Speak or type what dish and modifications you want.');
      return;
    }
    setParseError(null);
    setParseLoading(true);
    const result = await parseCravingWithGemini({
      text,
      language: lang,
      hardConstraints: state.hardConstraints,
    });
    setParseLoading(false);
    if (!result.ok) {
      setParseError(result.error);
      return;
    }
    setCraving(result.parsed);
    if (lang === 'ml') setChefLang('ml');
    showToast('Parsed into editable ingredient & chef chips.', 'safe');
  };

  const startVoice = () => {
    setParseError(null);
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecInstance;
      webkitSpeechRecognition?: new () => SpeechRecInstance;
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      setParseError(
        'Live voice dictation is not supported in this browser. Type your craving or tap a Malayalam/English sample below.'
      );
      return;
    }
    try {
      const rec = new SR();
      rec.lang = voiceLang === 'ml' ? 'ml-IN' : 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const spoken = ev.results?.[0]?.[0]?.transcript ?? '';
        setQueryText(spoken);
        void handleParse(spoken, voiceLang);
      };
      rec.onerror = (ev) => {
        setParseError(`Microphone error (${ev.error}). Try typing or a sample chip below.`);
        setIsListening(false);
      };
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setParseError('Could not start microphone. Type your craving instead.');
      setIsListening(false);
    }
  };

  const stopVoice = () => {
    recognitionRef.current?.stop();
    setIsListening(false);
  };

  // Editable chips helpers (hard profile allergens can NEVER be removed here)
  const hardAllergenLabels = useMemo(
    () => state.hardConstraints.allergens.map((a) => a.toLowerCase()),
    [state.hardConstraints.allergens]
  );

  const removeIngredient = (val: string) =>
    setCraving((prev) =>
      prev ? { ...prev, included_ingredients: prev.included_ingredients.filter((i) => i !== val) } : prev
    );

  const addIngredient = () => {
    const val = newIng.trim().toLowerCase();
    if (!val || !craving) return;
    if (!craving.included_ingredients.includes(val)) {
      setCraving({ ...craving, included_ingredients: [...craving.included_ingredients, val] });
    }
    setNewIng('');
  };

  const removeMod = (val: string) =>
    setCraving((prev) =>
      prev ? { ...prev, modifications: prev.modifications.filter((m) => m !== val) } : prev
    );

  const addMod = () => {
    const val = newMod.trim().toLowerCase();
    if (!val || !craving) return;
    if (!craving.modifications.includes(val)) {
      setCraving({ ...craving, modifications: [...craving.modifications, val] });
    }
    setNewMod('');
  };

  const removeExtraAllergy = (val: string) => {
    if (hardAllergenLabels.includes(val.toLowerCase())) {
      showToast('Saved profile allergens are hard-locked. Change them in Profile if needed.', 'warn');
      return;
    }
    setCraving((prev) =>
      prev ? { ...prev, allergies_excluded: prev.allergies_excluded.filter((a) => a !== val) } : prev
    );
  };

  const addAllergy = () => {
    const val = newAllergy.trim().toLowerCase();
    if (!val || !craving) return;
    if (!craving.allergies_excluded.includes(val)) {
      setCraving({ ...craving, allergies_excluded: [...craving.allergies_excluded, val] });
    }
    setNewAllergy('');
  };

  // Match Open Now nearby restaurants against parsed craving + hard safety locks
  const matchedRestaurants = useMemo(
    () => matchOpenRestaurants(openRestaurants, craving, state.hardConstraints),
    [openRestaurants, craving, state.hardConstraints]
  );

  // Generated Chef Message
  const generatedChefMsg = useMemo(() => {
    if (!selectedMatch) return null;
    return buildChefMessage({
      restaurantName: selectedMatch.restaurant.name,
      craving,
      hard: state.hardConstraints,
      quickModIds,
    });
  }, [selectedMatch, craving, state.hardConstraints, quickModIds]);

  const activeMessageText =
    customNoteOverride !== null
      ? customNoteOverride
      : chefLang === 'ml'
      ? generatedChefMsg?.messageMl ?? ''
      : generatedChefMsg?.messageEn ?? '';

  const openChefBuilder = (match: MatchedOpenRestaurant) => {
    setSelectedMatch(match);
    setCustomNoteOverride(null);
    setChefLang(voiceLang);
    // Automatically enable Less Salt if BP sodium cap is strict
    const initialMods = ['clean_pan'];
    if (state.hardConstraints.sodiumCapMg <= 600) initialMods.push('less_salt');
    if (state.hardConstraints.sugarCapG <= 14) initialMods.push('no_sugar');
    setQuickModIds(initialMods);
  };

  const toggleQuickMod = (id: string) => {
    setCustomNoteOverride(null);
    setQuickModIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleReadAloud = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      showToast('Voice audio preview is not supported in this browser.', 'warn');
      return;
    }
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const utter = new SpeechSynthesisUtterance(activeMessageText);
    utter.lang = chefLang === 'ml' ? 'ml-IN' : 'en-IN';
    utter.rate = 0.94;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(activeMessageText);
      showToast('Chef instruction copied.', 'safe');
    } catch {
      showToast('Copy the instruction text manually.', 'neutral');
    }
  };

  const handleSendOrder = () => {
    if (!selectedMatch || !generatedChefMsg) return;
    const newOrder: ChefOrder = {
      id: `ORD-${Math.floor(10000 + Math.random() * 90000)}`,
      restaurantName: selectedMatch.restaurant.name,
      restaurantAddress: selectedMatch.restaurant.neighborhood,
      deliveryEtaMins: selectedMatch.restaurant.deliveryEtaMins,
      dishTitle: generatedChefMsg.dishTitle,
      chefMessageEn: chefLang === 'en' && customNoteOverride !== null ? customNoteOverride : generatedChefMsg.messageEn,
      chefMessageMl: chefLang === 'ml' && customNoteOverride !== null ? customNoteOverride : generatedChefMsg.messageMl,
      sentLanguage: chefLang,
      quickMods: quickModIds,
      allergiesExcluded: Array.from(
        new Set([
          ...state.hardConstraints.allergens.map((a) => ALLERGEN_LABELS[a]),
          ...(craving?.allergies_excluded ?? []),
        ])
      ),
      sodiumCapMg: state.hardConstraints.sodiumCapMg,
      sugarCapG: state.hardConstraints.sugarCapG,
      statusStep: 0,
      createdAt: new Date().toISOString(),
      googleMapsUri: selectedMatch.restaurant.googleMapsUri,
    };
    setOrders((prev) => [newOrder, ...prev].slice(0, 10));
    setActiveOrderId(newOrder.id);
    setSelectedMatch(null);
    window.speechSynthesis?.cancel();
    setSpeaking(false);
    showToast(`Order sent to ${newOrder.restaurantName} with your chef note!`, 'safe');
  };

  const advanceOrderStatus = (orderId: string) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId && o.statusStep < 3
          ? { ...o, statusStep: (o.statusStep + 1) as 0 | 1 | 2 | 3 }
          : o
      )
    );
  };

  return (
    <div className="space-y-6">
      {/* Header + Live Location / Time Bar */}
      <section className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#006E2D]">
              <span className="h-2 w-2 rounded-full bg-[#16A34A]" aria-hidden="true" />
              Live Open Now · {context.timeLabel}
            </p>
            <h1 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-[#1A1C1A]">
              Speak Your Craving, Message the Chef
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#5E5F5D]">
              Speak in Malayalam or English — we parse exact ingredients &amp; modifications, match
              nearest <strong>Open Now</strong> kitchens, and keep your allergies locked.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDetectLocation}
            disabled={locLoading}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-4 text-xs font-semibold text-[#1A1C1A] hover:bg-[#F1F1EE] whitespace-nowrap"
          >
            {locLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#E05A2B]" aria-hidden="true" />
            ) : (
              <Navigation className="h-4 w-4 text-[#E05A2B]" aria-hidden="true" />
            )}
            {coords.label}
          </button>
        </div>

        {/* Language Toggle + Prominent Voice Input */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 rounded-full bg-[#F1F1EE] p-1">
            <button
              type="button"
              onClick={() => setVoiceLang('en')}
              className={`min-h-[36px] rounded-full px-3.5 text-xs font-semibold transition-colors ${
                voiceLang === 'en' ? 'bg-[#FFFFFF] text-[#1A1C1A] shadow-xs' : 'text-[#5E5F5D]'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setVoiceLang('ml')}
              className={`min-h-[36px] rounded-full px-3.5 text-xs font-semibold transition-colors ${
                voiceLang === 'ml' ? 'bg-[#FFFFFF] text-[#1A1C1A] shadow-xs' : 'text-[#5E5F5D]'
              }`}
            >
              മലയാളം
            </button>
          </div>

          <span className="text-[11px] font-medium text-[#5E5F5D]">
            {placesSource === 'google_places'
              ? 'Live Google Places (Open Now)'
              : 'Local Structured Seed (Open Now)'}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={isListening ? stopVoice : startVoice}
            className={`min-h-[52px] shrink-0 inline-flex items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold text-white transition-colors ${
              isListening ? 'bg-[#DC2626]' : 'bg-[#E05A2B] hover:bg-[#c84d22]'
            }`}
          >
            {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            {isListening ? 'Stop' : voiceLang === 'ml' ? 'സംസാരിക്കൂ' : 'Speak'}
          </button>

          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleParse();
            }}
            aria-label="Describe your dish, ingredients, and modifications"
            placeholder={
              voiceLang === 'ml'
                ? 'ഉദാ: നല്ല ജ്യൂസി പിസ, ഉപ്പ് കുറച്ച്, എക്സ്ട്രാ ചീസ്'
                : 'e.g. Juicy pizza with low salt, no peanuts, extra cheese'
            }
            className="flex-1 min-w-0 min-h-[52px] rounded-2xl border border-[#EAE6DF] bg-[#FAF9F6] px-4 text-sm text-[#1A1C1A] focus:outline-none focus:ring-2 focus:ring-[#E05A2B]/30"
          />

          <button
            type="button"
            disabled={parseLoading || !queryText.trim()}
            onClick={() => void handleParse()}
            className="min-h-[52px] shrink-0 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1A1C1A] px-5 text-sm font-semibold text-white hover:bg-[#333633] disabled:opacity-45 whitespace-nowrap"
          >
            {parseLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
            Parse
          </button>
        </div>

        {/* One-tap Malayalam & English Samples */}
        <div className="flex flex-wrap gap-1.5">
          {SAMPLE_CRAVINGS.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => {
                setVoiceLang(s.lang);
                setQueryText(s.text);
                void handleParse(s.text, s.lang);
              }}
              className="min-h-[36px] rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-3 text-xs font-medium text-[#5E5F5D] hover:border-[#E05A2B]/40 hover:text-[#AB3504] transition-colors"
            >
              {s.label}
            </button>
          ))}
        </div>

        {parseError && (
          <div className="flex items-start gap-2 rounded-xl bg-[#FFEDEA] px-3.5 py-2.5 text-xs font-medium text-[#BA1A1A]">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{parseError}</span>
          </div>
        )}

        {/* Parsed Requirements — Editable Chips */}
        {craving && (
          <div className="rounded-2xl border border-[#EAE6DF] bg-[#FAF9F6] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#006E2D]">
                AI Understood (Edit or Confirm Chips)
              </p>
              <button
                type="button"
                onClick={() => {
                  setCraving(null);
                  setQueryText('');
                }}
                className="min-h-[32px] px-2 text-xs font-semibold text-[#5E5F5D] hover:text-[#1A1C1A] underline underline-offset-2"
              >
                Clear
              </button>
            </div>

            <p className="text-xs text-[#424341] leading-relaxed">
              {voiceLang === 'ml' ? craving.summary_ml : craving.summary_en}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Dish Type */}
              <div className="space-y-1.5">
                <label htmlFor="parsed-dish-type" className="text-[11px] font-bold uppercase tracking-wide text-[#5E5F5D]">
                  Dish Type
                </label>
                <input
                  id="parsed-dish-type"
                  type="text"
                  value={craving.dish_type}
                  onChange={(e) => setCraving({ ...craving, dish_type: e.target.value })}
                  placeholder="e.g. pizza"
                  className="w-full min-h-[38px] rounded-full border border-[#EAE6DF] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#1A1C1A]"
                />
              </div>

              {/* Allergies Excluded (Hard Lock) */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#BA1A1A]">
                  Allergies Excluded (Hard Lock)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {craving.allergies_excluded.map((alg) => {
                    const isProfileLock = hardAllergenLabels.includes(alg.toLowerCase());
                    return (
                      <button
                        key={alg}
                        type="button"
                        onClick={() => removeExtraAllergy(alg)}
                        className="min-h-[32px] inline-flex items-center gap-1 rounded-full bg-[#FFEDEA] border border-[#DC2626]/30 px-2.5 text-xs font-semibold text-[#BA1A1A]"
                      >
                        {isProfileLock && <Lock className="h-3 w-3" aria-hidden="true" />}
                        No {alg}
                        {!isProfileLock && <X className="h-3 w-3" aria-hidden="true" />}
                      </button>
                    );
                  })}
                  <div className="inline-flex items-center gap-1">
                    <input
                      type="text"
                      value={newAllergy}
                      onChange={(e) => setNewAllergy(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addAllergy();
                        }
                      }}
                      placeholder="+ allergy"
                      aria-label="Add allergy exclusion"
                      className="w-24 min-h-[32px] rounded-full border border-[#EAE6DF] bg-[#FFFFFF] px-2.5 text-xs"
                    />
                    {newAllergy.trim() && (
                      <button
                        type="button"
                        onClick={addAllergy}
                        aria-label="Confirm new allergy"
                        className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-full bg-[#DC2626] text-white"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Included Ingredients */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#5E5F5D]">
                  Included Ingredients
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {craving.included_ingredients.map((ing) => (
                    <button
                      key={ing}
                      type="button"
                      onClick={() => removeIngredient(ing)}
                      className="min-h-[32px] inline-flex items-center gap-1 rounded-full border border-[#16A34A]/30 bg-[#EAF9EE] px-2.5 text-xs font-semibold text-[#006E2D]"
                    >
                      {ing}
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  ))}
                  <div className="inline-flex items-center gap-1">
                    <input
                      type="text"
                      value={newIng}
                      onChange={(e) => setNewIng(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addIngredient();
                        }
                      }}
                      placeholder="+ ingredient"
                      aria-label="Add ingredient"
                      className="w-28 min-h-[32px] rounded-full border border-[#EAE6DF] bg-[#FFFFFF] px-2.5 text-xs"
                    />
                    {newIng.trim() && (
                      <button
                        type="button"
                        onClick={addIngredient}
                        aria-label="Confirm new ingredient"
                        className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-full bg-[#16A34A] text-white"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Modifications */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#5E5F5D]">
                  Modifications
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {craving.modifications.map((mod) => (
                    <button
                      key={mod}
                      type="button"
                      onClick={() => removeMod(mod)}
                      className="min-h-[32px] inline-flex items-center gap-1 rounded-full border border-[#E05A2B]/30 bg-[#FFEDE8] px-2.5 text-xs font-semibold text-[#AB3504]"
                    >
                      {mod}
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  ))}
                  <div className="inline-flex items-center gap-1">
                    <input
                      type="text"
                      value={newMod}
                      onChange={(e) => setNewMod(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addMod();
                        }
                      }}
                      placeholder="+ modification"
                      aria-label="Add modification"
                      className="w-28 min-h-[32px] rounded-full border border-[#EAE6DF] bg-[#FFFFFF] px-2.5 text-xs"
                    />
                    {newMod.trim() && (
                      <button
                        type="button"
                        onClick={addMod}
                        aria-label="Confirm new modification"
                        className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-full bg-[#E05A2B] text-white"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Active Order Confirmation & Live Delivery Tracker */}
      {activeOrder && (
        <section className="rounded-[20px] border-2 border-[#16A34A]/40 bg-[#FFFFFF] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#006E2D]">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Order Confirmed · {activeOrder.id}
              </p>
              <h2 className="mt-1 text-lg font-bold text-[#1A1C1A]">
                {activeOrder.dishTitle} · {activeOrder.restaurantName}
              </h2>
              <p className="text-xs text-[#5E5F5D] tabular-nums">
                {activeOrder.restaurantAddress} · ETA ~{activeOrder.deliveryEtaMins} mins
              </p>
            </div>
            <div className="flex items-center gap-2">
              {activeOrder.statusStep < 3 && (
                <button
                  type="button"
                  onClick={() => advanceOrderStatus(activeOrder.id)}
                  className="min-h-[40px] rounded-full bg-[#16A34A] px-4 text-xs font-semibold text-white hover:bg-[#15803d] whitespace-nowrap"
                >
                  Next Status Step
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveOrderId(null)}
                aria-label="Minimize order tracker"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full border border-[#EAE6DF] hover:bg-[#FAF9F6]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Live Status Steps */}
          <ol className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            {DELIVERY_STEPS.map((step, idx) => {
              const done = idx <= activeOrder.statusStep;
              const current = idx === activeOrder.statusStep;
              return (
                <li
                  key={step.label}
                  className={`rounded-2xl border p-3 ${
                    current
                      ? 'border-[#16A34A] bg-[#EAF9EE]'
                      : done
                      ? 'border-[#16A34A]/30 bg-[#FAF9F6]'
                      : 'border-[#EAE6DF] bg-[#FAF9F6] opacity-65'
                  }`}
                >
                  <p className={`text-xs font-bold ${done ? 'text-[#006E2D]' : 'text-[#5E5F5D]'}`}>
                    {idx + 1}. {step.label}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5E5F5D] leading-snug">{step.detail}</p>
                </li>
              );
            })}
          </ol>

          <div className="rounded-xl bg-[#FAF9F6] border border-[#EAE6DF] p-3.5 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#5E5F5D]">
              Exact Message Sent to Chef ({activeOrder.sentLanguage === 'ml' ? 'മലയാളം' : 'English'})
            </p>
            <p className="text-xs sm:text-sm text-[#1A1C1A] leading-relaxed">
              {activeOrder.sentLanguage === 'ml' ? activeOrder.chefMessageMl : activeOrder.chefMessageEn}
            </p>
          </div>
        </section>
      )}

      {/* Matched "Open Now" Nearby Restaurants */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#1A1C1A]">
              {craving ? 'Nearest Matching Open Now Kitchens' : 'Open Now Nearby Restaurants'}
            </h2>
            <p className="text-xs text-[#5E5F5D]">
              {matchedRestaurants.length} available · Tap any kitchen to build &amp; send your custom chef note
            </p>
          </div>
        </div>

        {placesNotice && (
          <p className="rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-3.5 py-2 text-xs text-[#5E5F5D]">
            {placesNotice}
          </p>
        )}

        {placesLoading ? (
          <div className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-8 flex items-center justify-center gap-2 text-sm text-[#5E5F5D]">
            <Loader2 className="h-4 w-4 animate-spin text-[#E05A2B]" aria-hidden="true" />
            Checking Open Now restaurants near you…
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {matchedRestaurants.map((match) => {
              const r = match.restaurant;
              return (
                <article
                  key={r.id}
                  className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF9EE] px-2.5 py-1 text-[11px] font-bold text-[#006E2D]">
                        {match.matchScorePct}% Match
                        {match.isClosestOpen ? ' • Closest Open' : ''}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#006E2D]">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        {r.closesAtLabel}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-base font-bold text-[#1A1C1A]">{r.name}</h3>
                      <p className="text-xs text-[#5E5F5D] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5">
                        <MapPin className="h-3.5 w-3.5 text-[#E05A2B] shrink-0" aria-hidden="true" />
                        <span>{r.neighborhood}</span>
                        <span aria-hidden="true">·</span>
                        <span>{r.cuisine}</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[#424341] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-3.5 w-3.5 text-[#D97706] fill-[#D97706]" aria-hidden="true" />
                        {r.rating} ({r.reviewCount})
                      </span>
                      <span>{r.distanceKm} km</span>
                      <span className="inline-flex items-center gap-1">
                        <Bike className="h-3.5 w-3.5 text-[#5E5F5D]" aria-hidden="true" />
                        ~{r.deliveryEtaMins} min
                      </span>
                      <span>{r.budgetTier}</span>
                      <span className="inline-flex items-center gap-1">
                        <Car className="h-3.5 w-3.5 text-[#5E5F5D]" aria-hidden="true" />
                        {r.parking.join(' · ')}
                      </span>
                    </div>

                    {match.whyMatched.length > 0 && (
                      <p className="text-xs text-[#006E2D] font-medium">
                        Matched: {match.whyMatched.join(' · ')}
                      </p>
                    )}

                    {match.conflicts.length > 0 && (
                      <div className="space-y-1">
                        {match.conflicts.map((c) => (
                          <p
                            key={c}
                            className="flex items-start gap-1.5 rounded-xl bg-[#FFEDEA] px-3 py-2 text-xs font-medium text-[#BA1A1A]"
                          >
                            <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                            <span>{c}</span>
                          </p>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5">
                      {r.features.slice(0, 4).map((feat) => (
                        <span
                          key={feat}
                          className="rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-2.5 py-0.5 text-[11px] font-medium text-[#5E5F5D]"
                        >
                          {feat}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-[#EAE6DF]">
                    <button
                      type="button"
                      onClick={() => openChefBuilder(match)}
                      className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-full bg-[#E05A2B] px-4 text-xs font-semibold text-white hover:bg-[#c84d22] whitespace-nowrap"
                    >
                      <ChefHat className="h-4 w-4" aria-hidden="true" />
                      Message Chef &amp; Order
                    </button>
                    {r.googleMapsUri && (
                      <a
                        href={r.googleMapsUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${r.name} in Google Maps`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full border border-[#EAE6DF] text-[#5E5F5D] hover:bg-[#FAF9F6]"
                      >
                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Direct "Message to Chef" Builder Modal */}
      {selectedMatch && generatedChefMsg && (
        <div
          className="fixed top-0 left-0 right-0 bottom-[calc(64px+env(safe-area-inset-bottom))] lg:bottom-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="chef-builder-title"
          onClick={() => {
            window.speechSynthesis?.cancel();
            setSpeaking(false);
            setSelectedMatch(null);
          }}
        >
          <div
            className="w-full max-w-xl max-h-full sm:max-h-[92vh] overflow-y-auto rounded-t-[24px] sm:rounded-[24px] bg-[#FFFFFF] border border-[#EAE6DF] p-5 sm:p-6 space-y-4 tg-sheet-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#006E2D]">
                  Direct Message to Chef · {selectedMatch.restaurant.closesAtLabel}
                </p>
                <h2 id="chef-builder-title" className="text-lg font-bold text-[#1A1C1A] mt-0.5">
                  {selectedMatch.restaurant.name}
                </h2>
                <p className="text-xs text-[#5E5F5D]">
                  {generatedChefMsg.dishTitle} · ETA ~{selectedMatch.restaurant.deliveryEtaMins} mins
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  window.speechSynthesis?.cancel();
                  setSpeaking(false);
                  setSelectedMatch(null);
                }}
                aria-label="Close chef message builder"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-[#FAF9F6]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Language + Contrast controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 rounded-full bg-[#F1F1EE] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setChefLang('en');
                    setCustomNoteOverride(null);
                  }}
                  className={`min-h-[36px] rounded-full px-3.5 text-xs font-semibold ${
                    chefLang === 'en' ? 'bg-[#FFFFFF] text-[#1A1C1A] shadow-xs' : 'text-[#5E5F5D]'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChefLang('ml');
                    setCustomNoteOverride(null);
                  }}
                  className={`min-h-[36px] rounded-full px-3.5 text-xs font-semibold ${
                    chefLang === 'ml' ? 'bg-[#FFFFFF] text-[#1A1C1A] shadow-xs' : 'text-[#5E5F5D]'
                  }`}
                >
                  മലയാളം
                </button>
              </div>

              <button
                type="button"
                onClick={() => setHighContrast((h) => !h)}
                className="min-h-[36px] rounded-full border border-[#EAE6DF] px-3 text-xs font-semibold text-[#1A1C1A]"
              >
                {highContrast ? 'Light Paper' : 'High Contrast'}
              </button>
            </div>

            {/* One-Tap Quick Modification Chips */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#5E5F5D]">
                Quick Edit Chips
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_CHEF_MODS.map((m) => {
                  const active = quickModIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => toggleQuickMod(m.id)}
                      className={`min-h-[36px] rounded-full px-3 text-xs font-semibold border transition-colors ${
                        active
                          ? 'border-[#E05A2B] bg-[#FFEDE8] text-[#AB3504]'
                          : 'border-[#EAE6DF] bg-[#FAF9F6] text-[#5E5F5D]'
                      }`}
                    >
                      {active ? `✓ ${m.label}` : `+ ${m.label}`}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* High-Contrast Editable Instruction Card */}
            <div
              className={`rounded-2xl border-2 p-4 space-y-2 ${
                highContrast
                  ? 'bg-[#1A1C1A] border-[#1A1C1A] text-white'
                  : 'bg-[#FAF9F6] border-[#DC2626] text-[#1A1C1A]'
              }`}
            >
              <label
                htmlFor="chef-instruction-textarea"
                className={`block text-[11px] font-bold uppercase tracking-wider ${
                  highContrast ? 'text-[#FCA5A5]' : 'text-[#BA1A1A]'
                }`}
              >
                Chef Instruction Card ({chefLang === 'ml' ? 'മലയാളം' : 'English'})
              </label>
              <textarea
                id="chef-instruction-textarea"
                rows={5}
                value={activeMessageText}
                onChange={(e) => setCustomNoteOverride(e.target.value)}
                className={`w-full rounded-xl p-3 text-sm font-medium leading-relaxed border ${
                  highContrast
                    ? 'bg-white/10 border-white/20 text-white'
                    : 'bg-[#FFFFFF] border-[#EAE6DF] text-[#1A1C1A]'
                }`}
              />
            </div>

            {/* Audio Preview + Copy */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleReadAloud}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-4 text-xs font-semibold text-[#1A1C1A] hover:bg-[#F1F1EE]"
              >
                {speaking ? <VolumeX className="h-4 w-4 text-[#DC2626]" /> : <Volume2 className="h-4 w-4 text-[#E05A2B]" />}
                {speaking ? 'Stop Voice Preview' : 'Voice Audio Preview'}
              </button>
              <button
                type="button"
                onClick={() => void handleCopyMessage()}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FAF9F6] px-4 text-xs font-semibold text-[#1A1C1A] hover:bg-[#F1F1EE]"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                Copy Note
              </button>
            </div>

            <button
              type="button"
              onClick={handleSendOrder}
              className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-full bg-[#E05A2B] px-5 text-sm font-bold text-white hover:bg-[#c84d22] transition-colors"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              Send Order &amp; Chef Note
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

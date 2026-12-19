import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Maximize2,
  Minimize2,
  ShieldAlert,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useTasteGuard } from '../store/TasteGuardContext';
import { ALLERGEN_LABELS, LANGUAGE_META, SupportedLanguage } from '../types/tasteguard';

const CARD_COPY: Record<
  SupportedLanguage,
  {
    badge: string;
    heading: string;
    intro: string;
    medicalHeading: string;
    closing: string;
    cleanPan: string;
  }
> = {
  en: {
    badge: 'FOR KITCHEN & CHEF STAFF',
    heading: 'Severe Food Allergy & Medical Notice',
    intro: 'Please prepare this guest’s meal strictly without the following ingredients:',
    medicalHeading: 'Strict Medical Limits (Per Serving)',
    closing: 'Please use a clean pan, fresh utensils, and separate cooking oil. Thank you for keeping this meal safe.',
    cleanPan: 'Zero cross-contact confirmed before serving.',
  },
  ml: {
    badge: 'അടുക്കള ജീവനക്കാർക്കും ഷെഫിനും',
    heading: 'ഗുരുതരമായ ഭക്ഷണ അലർജി & ആരോഗ്യ നിർദ്ദേശം',
    intro: 'ഈ അതിഥിയുടെ ഭക്ഷണത്തിൽ താഴെപ്പറയുന്ന ചേരുവകൾ പൂർണ്ണമായും ഒഴിവാക്കുക:',
    medicalHeading: 'നിർബന്ധിത ആരോഗ്യ പരിധികൾ (ഒരു സെർവിംഗിൽ)',
    closing: 'വൃത്തിയുള്ള പാത്രവും പുതിയ തവിയും വേറെ എണ്ണയും ഉപയോഗിക്കുക. സഹകരണത്തിന് നന്ദി.',
    cleanPan: 'വിളമ്പുന്നതിന് മുൻപ് സുരക്ഷ ഉറപ്പാക്കുക.',
  },
  hi: {
    badge: 'रसोई और शेफ स्टाफ के लिए',
    heading: 'गंभीर खाद्य एलर्जी एवं मेडिकल चेतावनी',
    intro: 'कृपया इस अतिथि का भोजन नीचे दिए गए तत्वों के बिना ही तैयार करें:',
    medicalHeading: 'सख्त स्वास्थ्य सीमाएँ (प्रति सर्विंग)',
    closing: 'कृपया साफ बर्तन, अलग चम्मच और नया तेल इस्तेमाल करें। सुरक्षित भोजन के लिए धन्यवाद।',
    cleanPan: 'परोसने से पहले क्रॉस-कॉन्टैक्ट न होने की पुष्टि करें।',
  },
  ta: {
    badge: 'சமையலறை மற்றும் சமையல்காரருக்கு',
    heading: 'கடுமையான உணவு ஒவ்வாமை மற்றும் மருத்துவ அறிவிப்பு',
    intro: 'கீழ்கண்ட பொருட்கள் எதுவும் இல்லாமல் இந்த விருந்தினரின் உணவைத் தயாரிக்கவும்:',
    medicalHeading: 'கண்டிப்பான மருத்துவ வரம்புகள் (ஒரு பரிமாறலுக்கு)',
    closing: 'சுத்தமான பாத்திரம், தனி கரண்டி மற்றும் புதிய எண்ணெய் பயன்படுத்தவும். நன்றி.',
    cleanPan: 'பரிமாறும் முன் பாதுகாப்பை உறுதி செய்யவும்.',
  },
};

export const ChefCardView: React.FC = () => {
  const { state, setLanguage, saveChefCardOffline, updateHardConstraints, showToast } =
    useTasteGuard();
  const [highContrast, setHighContrast] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const copy = CARD_COPY[state.language];
  const allergenList = state.hardConstraints.allergens.map((a) => ALLERGEN_LABELS[a]);

  const handleReadAloud = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      showToast('Audio playback is not supported in this browser.', 'warn');
      return;
    }
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const text = `${copy.heading}. ${copy.intro} ${
      allergenList.length > 0 ? allergenList.join(', ') : 'No listed allergens'
    }. Sodium cap ${state.hardConstraints.sodiumCapMg} milligrams. Sugar cap ${
      state.hardConstraints.sugarCapG
    } grams. ${copy.closing}`;

    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = LANGUAGE_META[state.language].speechCode;
    utter.rate = 0.92;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const cardSurface = highContrast
    ? 'bg-[#1A1C1A] text-white border-[#1A1C1A]'
    : 'bg-[#FFFFFF] text-[#1A1C1A] border-[#DC2626]';

  const cardElement = (
    <div
      className={`rounded-[24px] border-2 p-6 sm:p-8 space-y-6 ${cardSurface} ${
        fullscreen ? 'min-h-screen w-full rounded-none border-0 flex flex-col justify-between' : ''
      }`}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span
            className={`inline-flex items-center gap-2 text-xs font-bold tracking-wider ${
              highContrast ? 'text-[#FCA5A5]' : 'text-[#BA1A1A]'
            }`}
          >
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            {copy.badge}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReadAloud}
              className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
                highContrast
                  ? 'bg-white text-[#1A1C1A] hover:bg-[#FAF9F6]'
                  : 'bg-[#E05A2B] text-white hover:bg-[#c84d22]'
              }`}
            >
              {speaking ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              {speaking ? 'Stop Audio' : 'Read Aloud'}
            </button>
            <button
              type="button"
              onClick={() => setFullscreen((f) => !f)}
              aria-label={fullscreen ? 'Exit full screen' : 'Full screen staff view'}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full border ${
                highContrast ? 'border-white/25 text-white hover:bg-white/10' : 'border-[#EAE6DF]'
              }`}
            >
              {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div>
          <h2 className="text-2xl sm:text-3xl font-bold leading-tight [text-wrap:balance]">
            {copy.heading}
          </h2>
          <p className={`mt-2 text-base leading-relaxed ${highContrast ? 'text-[#E5E5E0]' : 'text-[#5E5F5D]'}`}>
            {copy.intro}
          </p>
        </div>

        {/* Allergen Grid */}
        {allergenList.length === 0 ? (
          <div className="rounded-2xl bg-[#EAF9EE] p-4 text-sm font-semibold text-[#006E2D]">
            No strict allergen exclusions currently selected. Add allergens in Profile.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {allergenList.map((name) => (
              <div
                key={name}
                className="flex items-center gap-3 rounded-2xl bg-[#DC2626] px-5 py-4 text-white"
              >
                <ShieldAlert className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span className="text-xl font-bold tracking-tight">NO {name.toUpperCase()}</span>
              </div>
            ))}
          </div>
        )}

        {/* Medical Caps */}
        <div
          className={`rounded-2xl border p-4 sm:p-5 space-y-2 ${
            highContrast ? 'border-white/20 bg-white/10' : 'border-[#EAE6DF] bg-[#FAF9F6]'
          }`}
        >
          <p className={`text-xs font-semibold ${highContrast ? 'text-[#FDE68A]' : 'text-[#92400E]'}`}>
            {copy.medicalHeading}
          </p>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-base font-bold tabular-nums">
            <span>Sodium (BP): Max {state.hardConstraints.sodiumCapMg} mg</span>
            <span>Sugar (HbA1c): Max {state.hardConstraints.sugarCapG} g</span>
            <span>Sat. Fat: Max {state.hardConstraints.saturatedFatCapG} g</span>
          </div>
          {state.hardConstraints.emergencyNote && (
            <p className={`pt-2 text-sm ${highContrast ? 'text-[#E5E5E0]' : 'text-[#1A1C1A]'}`}>
              {state.hardConstraints.emergencyNote}
            </p>
          )}
        </div>
      </div>

      <div className="pt-4 border-t border-current/15 flex flex-wrap items-center justify-between gap-3">
        <p className={`text-sm font-medium ${highContrast ? 'text-[#D6D6D0]' : 'text-[#5E5F5D]'}`}>
          {copy.closing}
        </p>
        <p className={`inline-flex items-center gap-1.5 text-xs font-semibold ${highContrast ? 'text-[#86EFAC]' : 'text-[#006E2D]'}`}>
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          Guest: {state.userName}
        </p>
      </div>
    </div>
  );

  if (fullscreen) {
    return (
      <div className="fixed top-0 left-0 right-0 bottom-[calc(64px+env(safe-area-inset-bottom))] lg:bottom-0 z-50 overflow-y-auto bg-[#1A1C1A]" role="dialog" aria-modal="true">
        {cardElement}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1A1C1A]">
            Chef Card
          </h1>
          <p className="mt-1 text-sm text-[#5E5F5D]">
            Show this high-contrast card to restaurant staff or play it aloud in their language.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setHighContrast((h) => !h)}
            className="min-h-[44px] rounded-full border border-[#EAE6DF] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#1A1C1A] hover:bg-[#FAF9F6] whitespace-nowrap"
          >
            {highContrast ? 'Light Paper View' : 'High-Contrast View'}
          </button>
          <button
            type="button"
            onClick={() => void saveChefCardOffline()}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-[#16A34A] px-5 text-xs font-semibold text-white hover:bg-[#15803d] whitespace-nowrap"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Save Offline
          </button>
        </div>
      </section>

      {/* Language Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {(['en', 'ml', 'hi', 'ta'] as SupportedLanguage[]).map((lang) => (
          <button
            key={lang}
            type="button"
            onClick={() => setLanguage(lang)}
            className={`min-h-[44px] rounded-full px-4 text-xs font-semibold border transition-colors whitespace-nowrap ${
              state.language === lang
                ? 'border-[#E05A2B] bg-[#FFEDE8] text-[#AB3504]'
                : 'border-[#EAE6DF] bg-[#FFFFFF] text-[#5E5F5D]'
            }`}
          >
            {LANGUAGE_META[lang].label} ({LANGUAGE_META[lang].native})
          </button>
        ))}
      </div>

      {cardElement}

      {/* Editable Kitchen Note + Offline Timestamp */}
      <section className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="chef-note" className="text-sm font-bold text-[#1A1C1A]">
            Custom Kitchen Note
          </label>
          {state.chefCardSavedAt && (
            <span className="text-xs font-medium text-[#006E2D] tabular-nums">
              Saved offline at{' '}
              {new Date(state.chefCardSavedAt).toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit',
              })}
            </span>
          )}
        </div>
        <textarea
          id="chef-note"
          rows={2}
          value={state.hardConstraints.emergencyNote}
          onChange={(e) => updateHardConstraints({ emergencyNote: e.target.value })}
          className="w-full rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] p-3 text-sm text-[#1A1C1A]"
        />
      </section>
    </div>
  );
};

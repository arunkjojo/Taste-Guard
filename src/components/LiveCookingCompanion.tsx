import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useTasteGuard } from '../store/TasteGuardContext';
import { Dish, LANGUAGE_META, SupportedLanguage } from '../types/tasteguard';

interface LiveCookingCompanionProps {
  dish: Dish;
  onClose: () => void;
}

const LOCALIZED_PROMPTS: Record<
  SupportedLanguage,
  { ready: string; remainingPrefix: string; started: string }
> = {
  en: {
    ready: 'Step complete — your dish step is ready.',
    remainingPrefix: 'Remaining time',
    started: 'Starting step',
  },
  ml: {
    ready: 'ഈ ഘട്ടം പൂർത്തിയായി — അടുത്ത ഘട്ടത്തിലേക്ക് പോകാം.',
    remainingPrefix: 'ബാക്കി സമയം',
    started: 'ഘട്ടം ആരംഭിക്കുന്നു',
  },
  hi: {
    ready: 'यह चरण पूरा हुआ — अगला कदम तैयार है।',
    remainingPrefix: 'बाकी समय',
    started: 'चरण शुरू हो रहा है',
  },
  ta: {
    ready: 'இந்த நிலை முடிந்தது — அடுத்த நிலைக்கு செல்லலாம்.',
    remainingPrefix: 'மீதமுள்ள நேரம்',
    started: 'நிலை தொடங்குகிறது',
  },
};

function formatClock(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const LiveCookingCompanion: React.FC<LiveCookingCompanionProps> = ({ dish, onClose }) => {
  const { state, setLanguage, showToast } = useTasteGuard();
  const [stepIndex, setStepIndex] = useState(0);
  const step = dish.cookSteps[stepIndex];
  const [secondsLeft, setSecondsLeft] = useState(step.durationSec);
  const [running, setRunning] = useState(false);
  const [muted, setMuted] = useState(false);
  const [swapApplied, setSwapApplied] = useState<Record<number, boolean>>({});
  const [caption, setCaption] = useState(
    `${LOCALIZED_PROMPTS[state.language].started} ${step.stepNumber}: ${step.title}`
  );

  const speak = useCallback(
    (text: string) => {
      setCaption(text);
      if (muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = LANGUAGE_META[state.language].speechCode;
        utter.rate = 0.96;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore TTS restrictions
      }
    },
    [muted, state.language]
  );

  useEffect(() => {
    setSecondsLeft(step.durationSec);
    setRunning(false);
    setCaption(`${LOCALIZED_PROMPTS[state.language].started} ${step.stepNumber}: ${step.title}`);
  }, [stepIndex, step.durationSec, step.stepNumber, step.title, state.language]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          speak(`${LOCALIZED_PROMPTS[state.language].ready} ${step.title}`);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, speak, state.language, step.title]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const progress = Math.max(0, Math.min(100, ((step.durationSec - secondsLeft) / step.durationSec) * 100));

  return (
    <div
      className="fixed top-0 left-0 right-0 bottom-[calc(64px+env(safe-area-inset-bottom))] lg:bottom-0 z-50 flex flex-col bg-[#FAF9F6] text-[#1A1C1A] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cook-companion-title"
    >
      {/* Top bar */}
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-[#EAE6DF] bg-[#FFFFFF] px-4 py-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#5E5F5D]">
            Live Voice Companion · Step {step.stepNumber} of {dish.cookSteps.length}
          </p>
          <h2 id="cook-companion-title" className="text-base font-bold truncate">
            {dish.name}
          </h2>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute voice guidance' : 'Mute voice guidance'}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full border border-[#EAE6DF] hover:bg-[#FAF9F6]"
          >
            {muted ? <VolumeX className="h-5 w-5 text-[#5E5F5D]" /> : <Volume2 className="h-5 w-5 text-[#E05A2B]" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit cooking companion"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full border border-[#EAE6DF] hover:bg-[#FAF9F6]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 space-y-5">
        {/* Language selector */}
        <div className="flex flex-wrap items-center gap-2">
          {(['en', 'ml', 'hi', 'ta'] as SupportedLanguage[]).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => setLanguage(lang)}
              className={`min-h-[40px] rounded-full px-3.5 text-xs font-semibold border transition-colors ${
                state.language === lang
                  ? 'border-[#E05A2B] bg-[#FFEDE8] text-[#AB3504]'
                  : 'border-[#EAE6DF] bg-[#FFFFFF] text-[#5E5F5D]'
              }`}
            >
              {LANGUAGE_META[lang].native}
            </button>
          ))}
        </div>

        {/* Synchronized Caption Card */}
        <div className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#AB3504]">Synchronized Caption</span>
            <button
              type="button"
              onClick={() =>
                speak(
                  `${LOCALIZED_PROMPTS[state.language].remainingPrefix}: ${formatClock(secondsLeft)}. ${step.instruction}`
                )
              }
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-full bg-[#FAF9F6] border border-[#EAE6DF] px-3 text-xs font-semibold text-[#1A1C1A]"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              Speak Status
            </button>
          </div>
          <p className="text-base font-medium leading-relaxed text-[#1A1C1A]">{caption}</p>
        </div>

        {/* Timer Card */}
        <div className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-6 text-center space-y-4">
          <h3 className="text-xl font-bold text-[#1A1C1A]">{step.title}</h3>
          <p className="text-sm text-[#5E5F5D] max-w-md mx-auto">{step.instruction}</p>

          <div className="pt-2">
            <p className="text-5xl font-bold tracking-tight text-[#1A1C1A] tabular-nums font-mono">
              {formatClock(secondsLeft)}
            </p>
            <div className="mt-4 h-2.5 w-full rounded-full bg-[#F1F1EE] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#E05A2B] transition-[width] duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setSecondsLeft(step.durationSec);
                setRunning(false);
              }}
              aria-label="Reset timer"
              className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full border border-[#EAE6DF] bg-[#FAF9F6]"
            >
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (running) {
                  setRunning(false);
                  speak(`Paused with ${formatClock(secondsLeft)} remaining.`);
                } else {
                  setRunning(true);
                  speak(`${step.title}. ${step.instruction}`);
                }
              }}
              className="min-h-[52px] inline-flex items-center gap-2 rounded-full bg-[#E05A2B] px-8 text-sm font-semibold text-white hover:bg-[#c84d22] transition-colors"
            >
              {running ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
              {running ? 'Pause Timer' : secondsLeft === 0 ? 'Done' : 'Start Step'}
            </button>
          </div>
        </div>

        {/* Ingredient Health-Impact Alert + Safer Swap */}
        {(step.healthAlert || step.saferSwap) && (
          <div className="rounded-[20px] border border-[#D97706]/35 bg-[#FEF3C7] p-4 space-y-2.5">
            {step.healthAlert && (
              <p className="flex items-start gap-2 text-sm font-semibold text-[#92400E]">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                {step.healthAlert}
              </p>
            )}
            {step.saferSwap && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p className="text-xs text-[#78350F] flex-1 min-w-[200px]">
                  <strong>Safer swap:</strong> {step.saferSwap}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSwapApplied((prev) => ({ ...prev, [step.stepNumber]: true }));
                    showToast('Safer ingredient swap applied to this step.', 'safe');
                    speak(`Safer swap noted: ${step.saferSwap}`);
                  }}
                  className={`min-h-[40px] rounded-full px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    swapApplied[step.stepNumber]
                      ? 'bg-[#16A34A] text-white'
                      : 'bg-[#FFFFFF] text-[#92400E] border border-[#D97706]/40'
                  }`}
                >
                  {swapApplied[step.stepNumber] ? 'Swap Active' : 'Use Safer Swap'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Step Navigation */}
        <div className="flex items-center justify-between gap-3 pt-2">
          <button
            type="button"
            disabled={stepIndex === 0}
            onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
            className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-1 rounded-full border border-[#EAE6DF] bg-[#FFFFFF] text-sm font-semibold disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            Previous
          </button>
          <button
            type="button"
            onClick={() => {
              if (stepIndex < dish.cookSteps.length - 1) {
                setStepIndex((i) => i + 1);
              } else {
                speak(`${LOCALIZED_PROMPTS[state.language].ready}`);
                showToast(`${dish.name} completed!`, 'safe');
                onClose();
              }
            }}
            className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-1 rounded-full bg-[#1A1C1A] text-sm font-semibold text-white hover:bg-[#333633]"
          >
            {stepIndex < dish.cookSteps.length - 1 ? 'Next Step' : 'Finish Cooking'}
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { Barcode, Check, RotateCcw, Sparkles, X } from 'lucide-react';
import { evaluateDishSafety, suggestSaferAdjustment } from '../services/safetyEngine';
import { useTasteGuard } from '../store/TasteGuardContext';
import {
  COOKING_METHOD_LABELS,
  CookingMethod,
  Dish,
  DishAdjustment,
  GRAVY_LABELS,
  GravyStyle,
  OIL_LABELS,
  OilLevel,
  SALT_LABELS,
  SaltLevel,
} from '../types/tasteguard';
import { SafetyBadge } from './SafetyBadge';

interface CorrectionLoopModalProps {
  dish: Dish;
  initialAdjustment: DishAdjustment;
  onClose: () => void;
}

const OIL_OPTIONS: OilLevel[] = ['light', 'standard', 'rich'];
const SALT_OPTIONS: SaltLevel[] = ['none', 'light', 'standard', 'high'];
const GRAVY_OPTIONS: GravyStyle[] = ['dry', 'semi', 'coconut', 'creamy'];
const METHOD_OPTIONS: CookingMethod[] = [
  'steamed',
  'dry-roasted',
  'coconut-oil-tempered',
  'pan-seared',
  'deep-fried',
];

export const CorrectionLoopModal: React.FC<CorrectionLoopModalProps> = ({
  dish,
  initialAdjustment,
  onClose,
}) => {
  const { state, setDishAdjustment, resetDishAdjustment } = useTasteGuard();
  const [draft, setDraft] = useState<DishAdjustment>(initialAdjustment);
  const [barcodeInput, setBarcodeInput] = useState(dish.barcode ?? '');
  const [barcodeNotice, setBarcodeNotice] = useState<string | null>(null);

  const liveEval = useMemo(
    () =>
      evaluateDishSafety({
        dish,
        hard: state.hardConstraints,
        soft: state.softPreferences,
        adjustment: draft,
        requestedFlavors: state.voiceFilter?.requestedFlavors ?? [],
      }),
    [dish, state.hardConstraints, state.softPreferences, state.voiceFilter, draft]
  );

  const handleApplySafer = () => {
    setDraft(suggestSaferAdjustment(draft));
  };

  const handleBarcodeVerify = () => {
    const clean = barcodeInput.trim();
    if (!clean) {
      setBarcodeNotice('Enter a barcode (e.g. 8901491101837) or continue with manual 2-tap tuning.');
      return;
    }
    if (clean === dish.barcode) {
      setBarcodeNotice(`EAN ${clean} matched ${dish.name} (${dish.confidencePct}% confidence).`);
    } else {
      setBarcodeNotice(
        `Barcode ${clean} not in local label index — manual fallback enabled. Adjust oil/salt/method below.`
      );
    }
  };

  return (
    <div
      className="fixed top-0 left-0 right-0 bottom-[calc(64px+env(safe-area-inset-bottom))] lg:bottom-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="correction-loop-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-full sm:max-h-[92vh] overflow-y-auto rounded-t-[24px] sm:rounded-[24px] bg-[#FFFFFF] border border-[#EAE6DF] p-5 sm:p-6 tg-sheet-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#5E5F5D]">
              Correction Loop · {dish.confidencePct}% {dish.confidenceSource}
            </p>
            <h2 id="correction-loop-title" className="mt-0.5 text-lg font-bold text-[#1A1C1A] truncate">
              {dish.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close correction loop"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-[#FAF9F6] shrink-0"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Live Safety Recalculation Strip */}
        <div className="mt-4 rounded-2xl border border-[#EAE6DF] bg-[#FAF9F6] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SafetyBadge status={liveEval.status} />
              <span className="text-sm font-semibold text-[#1A1C1A] tabular-nums">
                {liveEval.adjustedNutrition.sodiumMg} mg sodium
              </span>
            </div>
            <span className="text-xs font-medium text-[#5E5F5D] tabular-nums">
              {liveEval.adjustedNutrition.calories} kcal · {liveEval.adjustedNutrition.sugarG} g sugar ·{' '}
              {liveEval.adjustedNutrition.fatG} g fat
            </span>
          </div>

          {liveEval.hardLocks.length > 0 && (
            <ul className="mt-2.5 space-y-1 text-xs font-medium text-[#BA1A1A]">
              {liveEval.hardLocks.map((msg) => (
                <li key={msg}>• {msg}</li>
              ))}
            </ul>
          )}

          {liveEval.cautions.length > 0 && liveEval.hardLocks.length === 0 && (
            <ul className="mt-2.5 space-y-1 text-xs font-medium text-[#92400E]">
              {liveEval.cautions.map((msg) => (
                <li key={msg}>• {msg}</li>
              ))}
            </ul>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleApplySafer}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-[#EAF9EE] px-3.5 text-xs font-semibold text-[#006E2D] hover:bg-[#d8f2df] transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Auto-tune Safer Prep
            </button>
            <button
              type="button"
              onClick={() => {
                setDraft(dish.defaultAdjustment);
                resetDishAdjustment(dish.id);
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#5E5F5D] hover:text-[#1A1C1A]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Recipe Default
            </button>
          </div>
        </div>

        {/* 2-Tap Controls */}
        <div className="mt-5 space-y-4">
          <fieldset>
            <legend className="text-xs font-semibold text-[#5E5F5D] mb-2">1. Oil / Ghee Level</legend>
            <div className="grid grid-cols-3 gap-2">
              {OIL_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, oilLevel: opt }))}
                  className={`min-h-[44px] rounded-xl px-2 text-xs font-semibold border transition-colors ${
                    draft.oilLevel === opt
                      ? 'border-[#E05A2B] bg-[#FFEDE8] text-[#AB3504]'
                      : 'border-[#EAE6DF] bg-[#FFFFFF] text-[#1A1C1A] hover:bg-[#FAF9F6]'
                  }`}
                >
                  {OIL_LABELS[opt]}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-xs font-semibold text-[#5E5F5D] mb-2">2. Salt Level (BP Impact)</legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SALT_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, saltLevel: opt }))}
                  className={`min-h-[44px] rounded-xl px-2 text-xs font-semibold border transition-colors ${
                    draft.saltLevel === opt
                      ? 'border-[#E05A2B] bg-[#FFEDE8] text-[#AB3504]'
                      : 'border-[#EAE6DF] bg-[#FFFFFF] text-[#1A1C1A] hover:bg-[#FAF9F6]'
                  }`}
                >
                  {SALT_LABELS[opt]}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-xs font-semibold text-[#5E5F5D] mb-2">3. Gravy Consistency</legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {GRAVY_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, gravyStyle: opt }))}
                  className={`min-h-[44px] rounded-xl px-2 text-xs font-semibold border transition-colors ${
                    draft.gravyStyle === opt
                      ? 'border-[#E05A2B] bg-[#FFEDE8] text-[#AB3504]'
                      : 'border-[#EAE6DF] bg-[#FFFFFF] text-[#1A1C1A] hover:bg-[#FAF9F6]'
                  }`}
                >
                  {GRAVY_LABELS[opt]}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-xs font-semibold text-[#5E5F5D] mb-2">
              4. Regional Cooking Method
            </legend>
            <div className="flex flex-wrap gap-2">
              {METHOD_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, cookingMethod: opt }))}
                  className={`min-h-[44px] rounded-full px-3.5 text-xs font-semibold border transition-colors whitespace-nowrap ${
                    draft.cookingMethod === opt
                      ? 'border-[#E05A2B] bg-[#FFEDE8] text-[#AB3504]'
                      : 'border-[#EAE6DF] bg-[#FFFFFF] text-[#1A1C1A] hover:bg-[#FAF9F6]'
                  }`}
                >
                  {COOKING_METHOD_LABELS[opt]}
                </button>
              ))}
            </div>
          </fieldset>

          {/* Barcode Fallback Lookup */}
          <div className="pt-2 border-t border-[#EAE6DF]">
            <label htmlFor="correction-barcode" className="text-xs font-semibold text-[#5E5F5D] flex items-center gap-1.5 mb-2">
              <Barcode className="h-4 w-4" aria-hidden="true" />
              Barcode Fallback Check
            </label>
            <div className="flex gap-2">
              <input
                id="correction-barcode"
                type="text"
                inputMode="numeric"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Enter EAN barcode (e.g. 8901491101837)"
                className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-3 text-sm tabular-nums text-[#1A1C1A]"
              />
              <button
                type="button"
                onClick={handleBarcodeVerify}
                className="min-h-[44px] rounded-xl border border-[#EAE6DF] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#1A1C1A] hover:bg-[#FAF9F6] whitespace-nowrap"
              >
                Check
              </button>
            </div>
            {barcodeNotice && <p className="mt-1.5 text-xs text-[#5E5F5D]">{barcodeNotice}</p>}
          </div>
        </div>

        {/* Sticky Footer Action */}
        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[48px] rounded-full border border-[#EAE6DF] text-sm font-semibold text-[#1A1C1A] hover:bg-[#FAF9F6]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              setDishAdjustment(dish.id, draft);
              onClose();
            }}
            className="flex-[2] min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full bg-[#E05A2B] text-sm font-semibold text-white hover:bg-[#c84d22] transition-colors"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            Apply &amp; Recalculate
          </button>
        </div>
      </div>
    </div>
  );
};

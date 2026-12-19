import React from 'react';
import {
  AlertTriangle,
  Bookmark,
  ChefHat,
  ExternalLink,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useTasteGuard } from '../store/TasteGuardContext';
import {
  COOKING_METHOD_LABELS,
  Dish,
  OIL_LABELS,
  RankedDish,
  SALT_LABELS,
} from '../types/tasteguard';
import { DishVisual } from './DishVisual';
import { SafetyBadge } from './SafetyBadge';

interface DishDetailSheetProps {
  ranked: RankedDish;
  onClose: () => void;
  onOpenCorrection: (dish: Dish) => void;
  onOpenCookCompanion: (dish: Dish) => void;
  onSwitchDish: (dishId: string) => void;
}

export const DishDetailSheet: React.FC<DishDetailSheetProps> = ({
  ranked,
  onClose,
  onOpenCorrection,
  onOpenCookCompanion,
  onSwitchDish,
}) => {
  const { dish, evaluation, adjustment } = ranked;
  const { state, toggleSaveDish, dishes } = useTasteGuard();
  const isSaved = state.savedDishIds.includes(dish.id);
  const swapDish = dish.swapDishId ? dishes.find((d) => d.id === dish.swapDishId) : undefined;

  return (
    <div
      className="fixed top-0 left-0 right-0 bottom-[calc(64px+env(safe-area-inset-bottom))] lg:bottom-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dish-detail-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-full sm:max-h-[92vh] overflow-y-auto rounded-t-[24px] sm:rounded-[24px] bg-[#FFFFFF] border border-[#EAE6DF] tg-sheet-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Hero Photo */}
        <div className="relative">
          <DishVisual dish={dish} className="h-56 sm:h-64 w-full" />
          <div className="absolute top-3 left-3">
            <SafetyBadge status={evaluation.status} />
          </div>
          <div className="absolute top-3 right-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => toggleSaveDish(dish.id)}
              aria-label={isSaved ? 'Remove bookmark' : 'Save dish'}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/90 text-[#1A1C1A] shadow-sm hover:bg-white"
            >
              <Bookmark className={`h-5 w-5 ${isSaved ? 'fill-[#E05A2B] text-[#E05A2B]' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dish details"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/90 text-[#1A1C1A] shadow-sm hover:bg-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Header & Meta */}
          <div>
            <p className="text-xs font-medium text-[#5E5F5D] tabular-nums">
              {dish.cuisine} · {dish.prepMinutes} mins · ₹{dish.costInr} / serving ·{' '}
              {evaluation.softMatchPct}% Taste Match
            </p>
            <h2 id="dish-detail-title" className="mt-1 text-2xl font-bold text-[#1A1C1A]">
              {dish.name}
            </h2>
            <p className="mt-0.5 text-sm text-[#5E5F5D]">{dish.regionalLabel}</p>
            <p className="mt-2.5 text-sm leading-relaxed text-[#1A1C1A]">{dish.description}</p>
          </div>

          {/* Hard Lock / Caution Explanation */}
          {evaluation.hardLocks.length > 0 && (
            <div className="rounded-2xl border border-[#DC2626]/35 bg-[#FFEDEA] p-4 space-y-2">
              <p className="flex items-center gap-2 text-sm font-bold text-[#BA1A1A]">
                <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                Deterministic Safety Lock
              </p>
              <ul className="space-y-1 text-xs font-medium text-[#BA1A1A]">
                {evaluation.hardLocks.map((lock) => (
                  <li key={lock}>• {lock}</li>
                ))}
              </ul>
              {evaluation.softOverrideNotice && (
                <p className="text-xs text-[#7F1D1D] pt-1 border-t border-[#DC2626]/15">
                  {evaluation.softOverrideNotice}
                </p>
              )}
              {swapDish && (
                <button
                  type="button"
                  onClick={() => onSwitchDish(swapDish.id)}
                  className="mt-1 min-h-[42px] inline-flex items-center gap-1.5 rounded-full bg-[#FFFFFF] border border-[#DC2626]/30 px-4 text-xs font-semibold text-[#BA1A1A] hover:bg-[#FAF9F6]"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Show Safer Swap: {swapDish.name}
                </button>
              )}
            </div>
          )}

          {evaluation.cautions.length > 0 && evaluation.hardLocks.length === 0 && (
            <div className="rounded-2xl border border-[#D97706]/35 bg-[#FEF3C7] p-4 space-y-1">
              <p className="flex items-center gap-2 text-sm font-bold text-[#92400E]">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                Watchlist Notice
              </p>
              {evaluation.cautions.map((c) => (
                <p key={c} className="text-xs text-[#92400E]">
                  • {c}
                </p>
              ))}
            </div>
          )}

          {/* Deterministic Breakdown Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {evaluation.breakdown.map((b) => (
              <div
                key={b.label}
                className="rounded-2xl border border-[#EAE6DF] bg-[#FAF9F6] p-3"
              >
                <p className="text-xs text-[#5E5F5D]">{b.label}</p>
                <p
                  className={`mt-1 text-sm font-bold tabular-nums ${
                    b.state === 'BLOCKED'
                      ? 'text-[#BA1A1A]'
                      : b.state === 'CAUTION'
                      ? 'text-[#92400E]'
                      : 'text-[#006E2D]'
                  }`}
                >
                  {b.value}
                </p>
              </div>
            ))}
          </div>

          {/* Current Prep Settings + Correction Loop CTA */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EAE6DF] bg-[#FFFFFF] p-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#5E5F5D]">
                Prep Spec · {dish.confidencePct}% {dish.confidenceSource}
              </p>
              <p className="text-sm font-semibold text-[#1A1C1A] mt-0.5">
                {COOKING_METHOD_LABELS[adjustment.cookingMethod]} · {OIL_LABELS[adjustment.oilLevel]} ·{' '}
                {SALT_LABELS[adjustment.saltLevel]}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenCorrection(dish)}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full border border-[#E05A2B] bg-[#FFEDE8] px-4 text-xs font-semibold text-[#AB3504] hover:bg-[#ffe1d7]"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              Adjust (2-Tap)
            </button>
          </div>

          {/* Cook Steps */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-base font-bold text-[#1A1C1A]">Cook Steps</h3>
              <button
                type="button"
                onClick={() => onOpenCookCompanion(dish)}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-full bg-[#E05A2B] px-5 text-xs font-semibold text-white hover:bg-[#c84d22] transition-colors"
              >
                <ChefHat className="h-4 w-4" aria-hidden="true" />
                Start Voice Companion
              </button>
            </div>
            <ol className="space-y-2.5">
              {dish.cookSteps.map((step) => (
                <li
                  key={step.stepNumber}
                  className="rounded-2xl border border-[#EAE6DF] bg-[#FAF9F6] p-3.5"
                >
                  <p className="text-sm font-bold text-[#1A1C1A] tabular-nums">
                    {step.stepNumber}. {step.title} · {Math.round(step.durationSec / 60)} min
                  </p>
                  <p className="mt-1 text-xs text-[#5E5F5D] leading-relaxed">{step.instruction}</p>
                </li>
              ))}
            </ol>
          </div>

          {/* Delivery & Grocery Deep-Links */}
          <div className="pt-2 border-t border-[#EAE6DF]">
            <p className="text-xs font-semibold text-[#5E5F5D] mb-2.5">Order or Restock Ingredients</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <a
                href={dish.deepLinks.swiggy}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#1A1C1A] hover:bg-[#FAF9F6]"
              >
                Swiggy
                <ExternalLink className="h-3.5 w-3.5 text-[#5E5F5D]" aria-hidden="true" />
              </a>
              <a
                href={dish.deepLinks.zomato}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#1A1C1A] hover:bg-[#FAF9F6]"
              >
                Zomato
                <ExternalLink className="h-3.5 w-3.5 text-[#5E5F5D]" aria-hidden="true" />
              </a>
              <a
                href={dish.deepLinks.grocery}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-full bg-[#EAF9EE] px-4 text-xs font-semibold text-[#006E2D] hover:bg-[#d7f1de]"
              >
                {dish.deepLinks.groceryPartner}
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

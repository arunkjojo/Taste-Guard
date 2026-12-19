import React from 'react';
import {
  Activity,
  Ban,
  Check,
  ChefHat,
  Info,
  Leaf,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { Dish, OCRDraftReport, PantryItem, RankedDish } from '../types/tasteguard';
import { SafetyBadge } from './SafetyBadge';

interface MedicalReportCardProps {
  draft: OCRDraftReport;
  rankedDishes: RankedDish[];
  pantry: PantryItem[];
  onToggleItem: (draftId: string, itemId: string) => void;
  onApplyDraft: (draftId: string) => void;
  onAddIngredientToPantry: (name: string) => void;
  onSelectDish?: (dish: Dish) => void;
  onCloseModal: () => void;
}

const BIOMARKER_STYLES: Record<'normal' | 'borderline' | 'high' | 'low', { bg: string; text: string; label: string }> = {
  normal: { bg: 'bg-[#EAF9EE]', text: 'text-[#006E2D]', label: 'Normal' },
  borderline: { bg: 'bg-[#FEF3C7]', text: 'text-[#92400E]', label: 'Borderline' },
  high: { bg: 'bg-[#FFEDEA]', text: 'text-[#BA1A1A]', label: 'High' },
  low: { bg: 'bg-[#FEF3C7]', text: 'text-[#92400E]', label: 'Low' },
};

export const MedicalReportCard: React.FC<MedicalReportCardProps> = ({
  draft,
  rankedDishes,
  pantry,
  onToggleItem,
  onApplyDraft,
  onAddIngredientToPantry,
  onSelectDish,
  onCloseModal,
}) => {
  const confirmedCount = draft.items.filter((i) => i.confirmed).length;

  const isInPantry = (ingredientName: string) => {
    const target = ingredientName.toLowerCase();
    return pantry.some((p) => {
      const pName = p.name.toLowerCase();
      return pName.includes(target) || target.includes(pName.split(' ')[0]);
    });
  };

  return (
    <div className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#5E5F5D] tabular-nums">
            {draft.sourceType}
            {draft.analysisSource === 'sample' ? ' · Sample Preview' : draft.analysisSource === 'gemini' ? ' · Analyzed' : ''}
            {' · '}
            {draft.confidencePct}% confidence ·{' '}
            {draft.applied ? 'Confirmed & Active' : 'Pending Confirmation'}
          </p>
          <h3 className="text-base font-bold text-[#1A1C1A] mt-0.5 leading-snug">
            {draft.sourceTitle}
          </h3>
        </div>
        {draft.applied && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF9EE] px-2.5 py-1 text-xs font-semibold text-[#006E2D] shrink-0">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Applied
          </span>
        )}
      </div>

      <p className="text-xs sm:text-sm text-[#424341] leading-relaxed">{draft.rawSummary}</p>

      {/* Biomarkers */}
      {draft.biomarkers && draft.biomarkers.length > 0 && (
        <section className="space-y-2">
          <h4 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#5E5F5D]">
            <Activity className="h-3.5 w-3.5 text-[#E05A2B]" aria-hidden="true" />
            Detected Lab Markers
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {draft.biomarkers.map((marker) => {
              const st = BIOMARKER_STYLES[marker.status] ?? BIOMARKER_STYLES.normal;
              return (
                <div
                  key={`${marker.name}-${marker.value}`}
                  className="rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-3 py-2.5 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#1A1C1A]">{marker.name}</p>
                    <p className="text-sm font-bold text-[#1A1C1A] tabular-nums">{marker.value}</p>
                    {marker.note && (
                      <p className="text-[11px] text-[#5E5F5D] mt-0.5 leading-snug">{marker.note}</p>
                    )}
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold shrink-0 ${st.bg} ${st.text}`}
                  >
                    {st.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Recommended Foods */}
      {draft.recommendedFoods && draft.recommendedFoods.length > 0 && (
        <section className="space-y-2">
          <h4 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#006E2D]">
            <ChefHat className="h-3.5 w-3.5" aria-hidden="true" />
            Suggested Foods &amp; Meals
          </h4>
          <div className="space-y-2">
            {draft.recommendedFoods.map((food) => {
              const linked = food.matchedDishId
                ? rankedDishes.find((r) => r.dish.id === food.matchedDishId)
                : undefined;
              const isBlocked = linked?.evaluation.status === 'BLOCKED';
              return (
                <div
                  key={food.name}
                  className={`rounded-xl border p-3 space-y-1.5 ${
                    isBlocked
                      ? 'border-[#DC2626]/30 bg-[#FFEDEA]/40'
                      : 'border-[#EAE6DF] bg-[#FAF9F6]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-[#1A1C1A]">{food.name}</p>
                    {linked && <SafetyBadge status={linked.evaluation.status} />}
                  </div>
                  <p className="text-xs text-[#424341] leading-relaxed">{food.reason}</p>
                  {food.mealIdea && (
                    <p className="text-[11px] font-medium text-[#5E5F5D]">Idea: {food.mealIdea}</p>
                  )}
                  {isBlocked && linked && (
                    <p className="text-[11px] font-semibold text-[#BA1A1A]">
                      Blocked by your current safety locks: {linked.evaluation.hardLocks[0]}
                    </p>
                  )}
                  {linked && onSelectDish && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectDish(linked.dish);
                        onCloseModal();
                      }}
                      className="min-h-[36px] inline-flex items-center gap-1 rounded-full border border-[#EAE6DF] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#1A1C1A] hover:bg-[#F1F1EE]"
                    >
                      View Recipe &amp; Nutrition
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Recommended Ingredients */}
      {draft.recommendedIngredients && draft.recommendedIngredients.length > 0 && (
        <section className="space-y-2">
          <h4 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#006E2D]">
            <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
            Recommended Ingredients
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {draft.recommendedIngredients.map((ing) => {
              const alreadySaved = isInPantry(ing.name);
              return (
                <div
                  key={ing.name}
                  className="rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] p-3 flex flex-col justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-bold text-[#1A1C1A]">{ing.name}</p>
                    <p className="text-xs text-[#424341] mt-0.5 leading-snug">{ing.benefit}</p>
                    <p className="text-[11px] text-[#5E5F5D] mt-1 leading-snug">Use: {ing.howToUse}</p>
                  </div>
                  <button
                    type="button"
                    disabled={alreadySaved}
                    onClick={() => onAddIngredientToPantry(ing.name)}
                    className={`min-h-[36px] inline-flex items-center justify-center gap-1 rounded-full px-3 text-xs font-semibold border transition-colors ${
                      alreadySaved
                        ? 'border-[#16A34A]/30 bg-[#EAF9EE] text-[#006E2D] cursor-default'
                        : 'border-[#EAE6DF] bg-[#FFFFFF] text-[#1A1C1A] hover:border-[#E05A2B]/40 hover:text-[#AB3504]'
                    }`}
                  >
                    {alreadySaved ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        In Pantry
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Add to Pantry
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Limit / Avoid Ingredients */}
      {draft.avoidIngredients && draft.avoidIngredients.length > 0 && (
        <section className="space-y-2">
          <h4 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#BA1A1A]">
            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
            Limit or Avoid &amp; Safer Swaps
          </h4>
          <div className="space-y-2">
            {draft.avoidIngredients.map((item) => (
              <div
                key={item.name}
                className="rounded-xl border border-[#DC2626]/20 bg-[#FFEDEA]/45 p-3 space-y-1"
              >
                <p className="text-sm font-bold text-[#BA1A1A]">{item.name}</p>
                <p className="text-xs text-[#424341]">{item.reason}</p>
                <p className="text-xs font-semibold text-[#006E2D]">Safer swap: {item.saferSwap}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Draft Restriction Confirmation Items */}
      <section className="space-y-2 pt-2 border-t border-[#EAE6DF]">
        <h4 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#5E5F5D]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#E05A2B]" aria-hidden="true" />
          Confirm Safety Limit Updates
        </h4>
        <div className="space-y-2">
          {draft.items.map((item) => (
            <label
              key={item.id}
              className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer ${
                item.confirmed
                  ? 'border-[#16A34A] bg-[#EAF9EE]/50'
                  : 'border-[#EAE6DF] bg-[#FAF9F6]'
              }`}
            >
              <input
                type="checkbox"
                checked={item.confirmed}
                disabled={draft.applied}
                onChange={() => onToggleItem(draft.id, item.id)}
                className="mt-1 h-4 w-4 accent-[#E05A2B]"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#1A1C1A]">{item.label}</p>
                <p className="text-xs text-[#5E5F5D]">{item.detail}</p>
              </div>
            </label>
          ))}
        </div>
        {!draft.applied && (
          <button
            type="button"
            disabled={confirmedCount === 0}
            onClick={() => onApplyDraft(draft.id)}
            className="w-full min-h-[44px] rounded-full bg-[#E05A2B] text-xs font-semibold text-white disabled:opacity-45 hover:bg-[#c84d22] transition-colors"
          >
            Confirm &amp; Activate {confirmedCount} Selected Restriction
            {confirmedCount === 1 ? '' : 's'}
          </button>
        )}
      </section>

      {draft.disclaimer && (
        <p className="flex items-start gap-2 rounded-xl bg-[#FAF9F6] border border-[#EAE6DF] px-3 py-2 text-[11px] text-[#5E5F5D] leading-relaxed">
          <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#5E5F5D]" aria-hidden="true" />
          <span>{draft.disclaimer}</span>
        </p>
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  ExternalLink,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useTasteGuard } from '../store/TasteGuardContext';
import { ALLERGEN_LABELS, AllergenId, PantryItem } from '../types/tasteguard';
import { SafetyBadge } from './SafetyBadge';

const CATEGORIES: PantryItem['category'][] = [
  'Grains & Flours',
  'Spices & Oils',
  'Produce',
  'Proteins',
  'Dairy & Alt',
  'Packaged',
];

export const PantryView: React.FC = () => {
  const {
    state,
    rankedDishes,
    addPantryItem,
    updatePantryStock,
    removePantryItem,
    savePantryOffline,
  } = useTasteGuard();

  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<PantryItem['category']>('Produce');
  const [quantity, setQuantity] = useState('250 g');
  const [expiresInDays, setExpiresInDays] = useState(7);
  const [sodium, setSodium] = useState(10);
  const [selectedAllergens, setSelectedAllergens] = useState<AllergenId[]>([]);
  const [stockFilter, setStockFilter] = useState<'ALL' | 'LOW' | 'FLAGGED'>('ALL');
  const [formError, setFormError] = useState<string | null>(null);

  const flaggedItems = useMemo(
    () =>
      state.pantry.filter((item) =>
        item.allergens.some((a) => state.hardConstraints.allergens.includes(a))
      ),
    [state.pantry, state.hardConstraints.allergens]
  );

  const expiringSoonCount = useMemo(
    () => state.pantry.filter((p) => p.expiresInDays <= 4 && p.stockLevel !== 'Out').length,
    [state.pantry]
  );

  const filteredPantry = useMemo(() => {
    if (stockFilter === 'LOW') {
      return state.pantry.filter((p) => p.stockLevel === 'Low' || p.stockLevel === 'Out');
    }
    if (stockFilter === 'FLAGGED') {
      return flaggedItems;
    }
    return state.pantry;
  }, [state.pantry, stockFilter, flaggedItems]);

  const pantryRecipeMatches = useMemo(() => {
    return rankedDishes
      .filter((r) => r.evaluation.status === 'SAFE' && r.pantryMatchCount > 0)
      .sort((a, b) => b.pantryMatchCount - a.pantryMatchCount)
      .slice(0, 4);
  }, [rankedDishes]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Enter an ingredient or packaged item name.');
      return;
    }
    setFormError(null);
    addPantryItem({
      name: name.trim(),
      category,
      quantity: quantity.trim() || '1 unit',
      stockLevel: 'Full',
      expiresInDays: Math.max(1, Number(expiresInDays) || 7),
      allergens: selectedAllergens,
      sodiumMgPerServe: Math.max(0, Number(sodium) || 0),
    });
    setName('');
    setQuantity('250 g');
    setExpiresInDays(7);
    setSodium(10);
    setSelectedAllergens([]);
    setShowAddForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1A1C1A]">Pantry</h1>
          <p className="mt-1 text-sm text-[#5E5F5D] tabular-nums">
            {state.pantry.length} items tracked · {expiringSoonCount} expiring soon ·{' '}
            {flaggedItems.length} allergen conflict{flaggedItems.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void savePantryOffline()}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full border border-[#EAE6DF] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#1A1C1A] hover:bg-[#FAF9F6] whitespace-nowrap"
          >
            <Download className="h-4 w-4 text-[#006E2D]" aria-hidden="true" />
            {state.pantryCachedAt ? 'Refresh Offline Cache' : 'Save Offline'}
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((s) => !s)}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-[#E05A2B] px-5 text-xs font-semibold text-white hover:bg-[#c84d22] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Item
          </button>
        </div>
      </section>

      {state.pantryCachedAt && (
        <p className="text-xs font-medium text-[#006E2D]">
          Cached offline at {new Date(state.pantryCachedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} — ready for supermarket aisles without signal.
        </p>
      )}

      {/* Add Form */}
      {showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-5 space-y-4 tg-sheet-enter"
        >
          <h2 className="text-base font-bold text-[#1A1C1A]">Add Pantry Item</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label htmlFor="pantry-name" className="block text-xs font-semibold text-[#5E5F5D] mb-1">
                Item Name
              </label>
              <input
                id="pantry-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Fresh Coconut"
                className="w-full min-h-[44px] rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="pantry-cat" className="block text-xs font-semibold text-[#5E5F5D] mb-1">
                Category
              </label>
              <select
                id="pantry-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as PantryItem['category'])}
                className="w-full min-h-[44px] rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-3 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pantry-qty" className="block text-xs font-semibold text-[#5E5F5D] mb-1">
                Quantity
              </label>
              <input
                id="pantry-qty"
                type="text"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-3 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="pantry-exp" className="block text-xs font-semibold text-[#5E5F5D] mb-1">
                  Exp (days)
                </label>
                <input
                  id="pantry-exp"
                  type="number"
                  min={1}
                  value={expiresInDays}
                  onChange={(e) => setExpiresInDays(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-3 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="pantry-na" className="block text-xs font-semibold text-[#5E5F5D] mb-1">
                  Na (mg)
                </label>
                <input
                  id="pantry-na"
                  type="number"
                  min={0}
                  value={sodium}
                  onChange={(e) => setSodium(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl border border-[#EAE6DF] bg-[#FAF9F6] px-3 text-sm tabular-nums"
                />
              </div>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#5E5F5D] mb-2">Allergen Tags (optional)</p>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(ALLERGEN_LABELS) as AllergenId[]).map((alg) => {
                const active = selectedAllergens.includes(alg);
                return (
                  <button
                    key={alg}
                    type="button"
                    onClick={() =>
                      setSelectedAllergens((prev) =>
                        active ? prev.filter((x) => x !== alg) : [...prev, alg]
                      )
                    }
                    className={`min-h-[36px] rounded-full px-3 text-xs font-semibold border ${
                      active
                        ? 'border-[#DC2626] bg-[#FFEDEA] text-[#BA1A1A]'
                        : 'border-[#EAE6DF] text-[#5E5F5D]'
                    }`}
                  >
                    {ALLERGEN_LABELS[alg]}
                  </button>
                );
              })}
            </div>
          </div>

          {formError && <p className="text-xs font-medium text-[#BA1A1A]">{formError}</p>}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="min-h-[44px] rounded-full border border-[#EAE6DF] px-5 text-xs font-semibold text-[#1A1C1A]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-full bg-[#E05A2B] px-5 text-xs font-semibold text-white"
            >
              Save to Pantry
            </button>
          </div>
        </form>
      )}

      {/* Cook With What You Have (Safe Matches) */}
      <section className="rounded-[20px] border border-[#EAE6DF] bg-[#FFFFFF] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#1A1C1A] flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#E05A2B]" aria-hidden="true" />
            Safe Recipes from Your Pantry
          </h2>
          <a
            href="https://blinkit.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#006E2D] hover:underline whitespace-nowrap"
          >
            Restock Low Items
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {pantryRecipeMatches.map((r) => (
            <div
              key={r.dish.id}
              className="rounded-2xl border border-[#EAE6DF] bg-[#FAF9F6] p-3.5 flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#1A1C1A]">{r.dish.name}</p>
                <p className="mt-1 text-xs text-[#5E5F5D] tabular-nums">
                  {r.pantryMatchCount} on hand: {r.pantryMatchedItems.join(', ')}
                </p>
              </div>
              <SafetyBadge status={r.evaluation.status} compact />
            </div>
          ))}
        </div>
      </section>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'ALL', label: `All Items (${state.pantry.length})` },
            {
              id: 'LOW',
              label: `Low / Out (${state.pantry.filter((p) => p.stockLevel !== 'Full').length})`,
            },
            { id: 'FLAGGED', label: `Safety Flags (${flaggedItems.length})` },
          ] as const
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setStockFilter(f.id)}
            className={`min-h-[40px] rounded-full px-4 text-xs font-semibold border transition-colors whitespace-nowrap tabular-nums ${
              stockFilter === f.id
                ? 'border-[#1A1C1A] bg-[#1A1C1A] text-white'
                : 'border-[#EAE6DF] bg-[#FFFFFF] text-[#5E5F5D]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Inventory Grid */}
      {filteredPantry.length === 0 ? (
        <div className="rounded-[20px] border border-dashed border-[#EAE6DF] bg-[#FFFFFF] p-8 text-center text-sm text-[#5E5F5D]">
          No pantry items in this view.
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-3.5" aria-label="Pantry inventory">
          {filteredPantry.map((item) => {
            const conflictingAllergens = item.allergens.filter((a) =>
              state.hardConstraints.allergens.includes(a)
            );
            const hasConflict = conflictingAllergens.length > 0;
            const expiringSoon = item.expiresInDays <= 4 && item.stockLevel !== 'Out';

            return (
              <article
                key={item.id}
                className={`rounded-[20px] border bg-[#FFFFFF] p-4 flex flex-col justify-between gap-3 ${
                  hasConflict ? 'border-[#DC2626]/40' : 'border-[#EAE6DF]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-[#5E5F5D] tabular-nums">
                      {item.category} · {item.quantity} · {item.sodiumMgPerServe} mg Na
                    </p>
                    <h3 className="mt-0.5 text-base font-bold text-[#1A1C1A]">{item.name}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => removePantryItem(item.id)}
                    aria-label={`Remove ${item.name}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#70706E] hover:bg-[#FAF9F6] hover:text-[#BA1A1A]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {hasConflict && (
                  <div className="rounded-xl bg-[#FFEDEA] px-3 py-2 text-xs text-[#BA1A1A] font-medium space-y-1">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Hard lock: {conflictingAllergens.map((a) => ALLERGEN_LABELS[a]).join(', ')}
                    </p>
                    {item.saferSub && <p className="text-[#7F1D1D]">Swap: {item.saferSub}</p>}
                  </div>
                )}

                {expiringSoon && !hasConflict && (
                  <p className="flex items-center gap-1.5 rounded-xl bg-[#FEF3C7] px-3 py-2 text-xs font-medium text-[#92400E] tabular-nums">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Use within {item.expiresInDays} day{item.expiresInDays === 1 ? '' : 's'}
                  </p>
                )}

                <div className="pt-2 border-t border-[#EAE6DF] flex items-center justify-between gap-2">
                  <div className="flex gap-1">
                    {(['Full', 'Low', 'Out'] as const).map((level) => (
                      <button
                        key={level}
                        type="button"
                        onClick={() => updatePantryStock(item.id, level)}
                        className={`min-h-[36px] rounded-full px-3 text-xs font-semibold border transition-colors ${
                          item.stockLevel === level
                            ? level === 'Out'
                              ? 'border-[#DC2626] bg-[#FFEDEA] text-[#BA1A1A]'
                              : level === 'Low'
                              ? 'border-[#D97706] bg-[#FEF3C7] text-[#92400E]'
                              : 'border-[#16A34A] bg-[#EAF9EE] text-[#006E2D]'
                            : 'border-[#EAE6DF] text-[#5E5F5D]'
                        }`}
                      >
                        {level}
                      </button>
                    ))}
                  </div>
                  <span className="text-xs text-[#70706E] tabular-nums">
                    Exp {item.expiresInDays}d
                  </span>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
};

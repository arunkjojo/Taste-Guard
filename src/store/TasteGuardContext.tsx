import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { SEED_DISHES, SEED_RESTAURANTS } from '../data/seedData';
import { ActiveContext, getActiveContext } from '../services/contextEngine';
import { localRepository, matchPantryKeywords } from '../services/repository';
import { evaluateDishSafety } from '../services/safetyEngine';
import {
  AllergenId,
  ContextOverride,
  Dish,
  DishAdjustment,
  FeedbackEntry,
  HardConstraints,
  HealthConnector,
  NotificationSettings,
  OCRDraftReport,
  PantryItem,
  RankedDish,
  Restaurant,
  SoftPreferences,
  SupportedLanguage,
  TasteGuardState,
  VoiceFilterState,
} from '../types/tasteguard';

interface ToastMessage {
  id: string;
  message: string;
  tone: 'safe' | 'warn' | 'alert' | 'neutral';
}

interface TasteGuardContextValue {
  state: TasteGuardState;
  dishes: Dish[];
  restaurants: Restaurant[];
  rankedDishes: RankedDish[];
  context: ActiveContext;
  toast: ToastMessage | null;
  dismissToast: () => void;
  showToast: (message: string, tone?: ToastMessage['tone']) => void;
  setLanguage: (lang: SupportedLanguage) => void;
  updateHardConstraints: (patch: Partial<HardConstraints>) => void;
  toggleAllergen: (allergen: AllergenId) => void;
  updateSoftPreferences: (patch: Partial<SoftPreferences>) => void;
  setDishAdjustment: (dishId: string, adjustment: DishAdjustment) => void;
  resetDishAdjustment: (dishId: string) => void;
  toggleSaveDish: (dishId: string) => void;
  setVoiceFilter: (filter: VoiceFilterState | null) => void;
  addOcrDraft: (draft: OCRDraftReport) => void;
  toggleOcrDraftItem: (draftId: string, itemId: string) => void;
  applyOcrDraft: (draftId: string) => void;
  addPantryItem: (item: Omit<PantryItem, 'id' | 'addedAt'>) => void;
  updatePantryStock: (id: string, stockLevel: PantryItem['stockLevel']) => void;
  removePantryItem: (id: string) => void;
  saveChefCardOffline: () => Promise<void>;
  savePantryOffline: () => Promise<void>;
  submitFeedback: (entry: {
    dishId?: string;
    dishName: string;
    restaurantName?: string;
    rating: number;
    issueType: FeedbackEntry['issueType'];
    comment: string;
  }) => FeedbackEntry;
  convertPointsToWallet: (pointsToConvert: number, idempotencyKey: string) => { ok: boolean; reason?: string };
  simulateReferralReward: () => void;
  updateNotificationSettings: (patch: Partial<NotificationSettings>) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  toggleConnector: (id: HealthConnector['id']) => void;
  syncConnector: (id: HealthConnector['id']) => void;
  updateContextOverride: (patch: Partial<ContextOverride>) => void;
  logRestaurantVisit: (restaurantId: string, dishName: string) => void;
  resetAllData: () => void;
}

const TasteGuardContext = createContext<TasteGuardContextValue | null>(null);

export const TasteGuardProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<TasteGuardState>(() => localRepository.loadState());
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    localRepository.saveState(state);
  }, [state]);

  const showToast = useCallback((message: string, tone: ToastMessage['tone'] = 'neutral') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToast({ id, message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const activeContext = useMemo(
    () => getActiveContext(state.contextOverride),
    [state.contextOverride]
  );

  const rankedDishes = useMemo<RankedDish[]>(() => {
    const requestedFlavors = state.voiceFilter?.requestedFlavors ?? [];
    const list = SEED_DISHES.map((dish) => {
      const adjustment = state.dishAdjustments[dish.id] ?? dish.defaultAdjustment;
      const evaluation = evaluateDishSafety({
        dish,
        hard: state.hardConstraints,
        soft: state.softPreferences,
        adjustment,
        mealWindow: activeContext.mealWindow,
        requestedFlavors,
        tempC: activeContext.tempC,
      });
      const pantryMatchedItems = matchPantryKeywords(dish.pantryKeywords, state.pantry);
      return {
        dish,
        adjustment,
        evaluation,
        pantryMatchCount: pantryMatchedItems.length,
        pantryMatchedItems,
      };
    });
    return list.sort((a, b) => b.evaluation.rankingScore - a.evaluation.rankingScore);
  }, [
    state.dishAdjustments,
    state.hardConstraints,
    state.softPreferences,
    state.voiceFilter,
    state.pantry,
    activeContext.mealWindow,
    activeContext.tempC,
  ]);

  const setLanguage = useCallback((language: SupportedLanguage) => {
    setState((prev) => ({ ...prev, language }));
  }, []);

  const updateHardConstraints = useCallback(
    (patch: Partial<HardConstraints>) => {
      setState((prev) => ({
        ...prev,
        hardConstraints: { ...prev.hardConstraints, ...patch },
      }));
      showToast('Safety limits updated. Feed recalculated.', 'safe');
    },
    [showToast]
  );

  const toggleAllergen = useCallback((allergen: AllergenId) => {
    setState((prev) => {
      const exists = prev.hardConstraints.allergens.includes(allergen);
      const next = exists
        ? prev.hardConstraints.allergens.filter((a) => a !== allergen)
        : [...prev.hardConstraints.allergens, allergen];
      return {
        ...prev,
        hardConstraints: { ...prev.hardConstraints, allergens: next },
      };
    });
  }, []);

  const updateSoftPreferences = useCallback((patch: Partial<SoftPreferences>) => {
    setState((prev) => ({
      ...prev,
      softPreferences: { ...prev.softPreferences, ...patch },
    }));
  }, []);

  const setDishAdjustment = useCallback(
    (dishId: string, adjustment: DishAdjustment) => {
      setState((prev) => ({
        ...prev,
        dishAdjustments: { ...prev.dishAdjustments, [dishId]: adjustment },
      }));
      showToast('Preparation updated & safety recalculated live.', 'safe');
    },
    [showToast]
  );

  const resetDishAdjustment = useCallback((dishId: string) => {
    setState((prev) => {
      const copy = { ...prev.dishAdjustments };
      delete copy[dishId];
      return { ...prev, dishAdjustments: copy };
    });
  }, []);

  const toggleSaveDish = useCallback(
    (dishId: string) => {
      setState((prev) => {
        const exists = prev.savedDishIds.includes(dishId);
        showToast(exists ? 'Removed from saved dishes' : 'Saved to your shortlist', 'neutral');
        return {
          ...prev,
          savedDishIds: exists
            ? prev.savedDishIds.filter((id) => id !== dishId)
            : [...prev.savedDishIds, dishId],
        };
      });
    },
    [showToast]
  );

  const setVoiceFilter = useCallback((voiceFilter: VoiceFilterState | null) => {
    setState((prev) => ({ ...prev, voiceFilter }));
  }, []);

  const addOcrDraft = useCallback(
    (draft: OCRDraftReport) => {
      setState((prev) => ({ ...prev, ocrDrafts: [draft, ...prev.ocrDrafts].slice(0, 6) }));
      showToast('Draft extracted. Confirm items before activating rules.', 'warn');
    },
    [showToast]
  );

  const toggleOcrDraftItem = useCallback((draftId: string, itemId: string) => {
    setState((prev) => ({
      ...prev,
      ocrDrafts: prev.ocrDrafts.map((d) =>
        d.id !== draftId
          ? d
          : {
              ...d,
              items: d.items.map((it) =>
                it.id === itemId ? { ...it, confirmed: !it.confirmed } : it
              ),
            }
      ),
    }));
  }, []);

  const applyOcrDraft = useCallback(
    (draftId: string) => {
      setState((prev) => {
        const draft = prev.ocrDrafts.find((d) => d.id === draftId);
        if (!draft || draft.applied) return prev;
        const confirmed = draft.items.filter((i) => i.confirmed);
        if (confirmed.length === 0) return prev;

        const nextHard = { ...prev.hardConstraints, allergens: [...prev.hardConstraints.allergens] };
        let appliedCount = 0;

        for (const item of confirmed) {
          if (item.payload.allergen && !nextHard.allergens.includes(item.payload.allergen)) {
            nextHard.allergens.push(item.payload.allergen);
            appliedCount += 1;
          }
          if (typeof item.payload.sodiumCapMg === 'number') {
            nextHard.sodiumCapMg = Math.min(nextHard.sodiumCapMg, item.payload.sodiumCapMg);
            appliedCount += 1;
          }
          if (typeof item.payload.sugarCapG === 'number') {
            nextHard.sugarCapG = Math.min(nextHard.sugarCapG, item.payload.sugarCapG);
            appliedCount += 1;
          }
          if (item.payload.potassiumWatch) {
            nextHard.potassiumWatch = true;
            appliedCount += 1;
          }
        }

        const notif = {
          id: `n-ocr-${Date.now()}`,
          category: 'Safety' as const,
          title: `Confirmed ${confirmed.length} item(s) from scan`,
          body: `${draft.sourceTitle} activated ${appliedCount} safety update(s).`,
          timestamp: 'Just now',
          read: false,
        };

        return {
          ...prev,
          hardConstraints: nextHard,
          ocrDrafts: prev.ocrDrafts.map((d) => (d.id === draftId ? { ...d, applied: true } : d)),
          notifications: [notif, ...prev.notifications],
        };
      });
      showToast('Confirmed restrictions activated and feed updated.', 'safe');
    },
    [showToast]
  );

  const addPantryItem = useCallback(
    (item: Omit<PantryItem, 'id' | 'addedAt'>) => {
      const nextItem: PantryItem = {
        ...item,
        id: `p-${Date.now()}`,
        addedAt: new Date().toISOString().slice(0, 10),
      };
      setState((prev) => ({ ...prev, pantry: [nextItem, ...prev.pantry] }));
      showToast(`Added ${item.name} to Pantry`, 'safe');
    },
    [showToast]
  );

  const updatePantryStock = useCallback((id: string, stockLevel: PantryItem['stockLevel']) => {
    setState((prev) => ({
      ...prev,
      pantry: prev.pantry.map((p) => (p.id === id ? { ...p, stockLevel } : p)),
    }));
  }, []);

  const removePantryItem = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        pantry: prev.pantry.filter((p) => p.id !== id),
      }));
      showToast('Item removed from Pantry', 'neutral');
    },
    [showToast]
  );

  const saveChefCardOffline = useCallback(async () => {
    const savedAt = await localRepository.cacheOfflineSnapshot('chef-card', {
      userName: state.userName,
      language: state.language,
      hardConstraints: state.hardConstraints,
    });
    setState((prev) => ({ ...prev, chefCardSavedAt: savedAt }));
    showToast('Chef Card saved offline for instant staff access.', 'safe');
  }, [state.userName, state.language, state.hardConstraints, showToast]);

  const savePantryOffline = useCallback(async () => {
    const savedAt = await localRepository.cacheOfflineSnapshot('pantry', state.pantry);
    setState((prev) => ({ ...prev, pantryCachedAt: savedAt }));
    showToast('Pantry inventory cached for offline shopping.', 'safe');
  }, [state.pantry, showToast]);

  const submitFeedback = useCallback(
    (input: {
      dishId?: string;
      dishName: string;
      restaurantName?: string;
      rating: number;
      issueType: FeedbackEntry['issueType'];
      comment: string;
    }): FeedbackEntry => {
      const isSafetyIssue =
        input.issueType === 'Allergy / Cross-Contact' ||
        input.issueType === 'BP / High Sodium' ||
        input.issueType === 'Sugar Spike' ||
        input.rating <= 3;

      const ticketId = isSafetyIssue
        ? `QA-${Math.floor(1000 + Math.random() * 9000)}`
        : undefined;

      const entry: FeedbackEntry = {
        id: `fb-${Date.now()}`,
        ...input,
        routing: isSafetyIssue ? 'Internal QA' : 'Google Review',
        ticketId,
        status: isSafetyIssue ? 'QA Escalated' : 'Review Prompt Shown',
        createdAt: new Date().toISOString(),
      };

      setState((prev) => {
        const rewardPoints = 25;
        const ledgerItem = {
          id: `led-fb-${Date.now()}`,
          idempotencyKey: `feedback:${entry.id}`,
          type: 'earn' as const,
          description: isSafetyIssue
            ? `Safety QA report (${ticketId})`
            : `Meal check-in · ${input.dishName}`,
          pointsDelta: rewardPoints,
          promoBalanceDeltaInr: 0,
          withdrawableDeltaInr: 0,
          createdAt: new Date().toISOString(),
        };
        const notif = {
          id: `n-fb-${Date.now()}`,
          category: isSafetyIssue ? ('QA' as const) : ('Rewards' as const),
          title: isSafetyIssue
            ? `Internal QA ticket ${ticketId} created`
            : `+${rewardPoints} TastePoints earned`,
          body: isSafetyIssue
            ? `Your ${input.issueType} report for ${input.dishName} was routed internally — not pushed to public reviews.`
            : `Thank you for rating ${input.dishName}. Share your positive visit on Google below.`,
          timestamp: 'Just now',
          read: false,
        };
        return {
          ...prev,
          feedbackHistory: [entry, ...prev.feedbackHistory],
          rewards: {
            ...prev.rewards,
            points: prev.rewards.points + rewardPoints,
            ledger: [ledgerItem, ...prev.rewards.ledger],
          },
          notifications: [notif, ...prev.notifications],
        };
      });

      showToast(
        isSafetyIssue
          ? `Routed to Internal QA (${ticketId}). +25 pts logged.`
          : 'Positive review ready for Google! +25 pts earned.',
        isSafetyIssue ? 'warn' : 'safe'
      );

      return entry;
    },
    [showToast]
  );

  const convertPointsToWallet = useCallback(
    (pointsToConvert: number, idempotencyKey: string): { ok: boolean; reason?: string } => {
      if (pointsToConvert <= 0 || pointsToConvert % 100 !== 0) {
        return { ok: false, reason: 'Convert in multiples of 100 TastePoints.' };
      }
      if (state.rewards.ledger.some((l) => l.idempotencyKey === idempotencyKey)) {
        showToast('Duplicate conversion prevented by idempotent ledger.', 'warn');
        return { ok: false, reason: 'This transaction was already processed.' };
      }
      if (state.rewards.points < pointsToConvert) {
        return { ok: false, reason: 'Not enough TastePoints for this conversion.' };
      }

      const promoValue = Math.round((pointsToConvert / 100) * 20); // ₹20 per 100 pts (promotional)
      setState((prev) => {
        if (prev.rewards.ledger.some((l) => l.idempotencyKey === idempotencyKey)) {
          return prev;
        }
        if (prev.rewards.points < pointsToConvert) return prev;
        const entry = {
          id: `led-conv-${Date.now()}`,
          idempotencyKey,
          type: 'convert' as const,
          description: `Converted ${pointsToConvert} pts → Promotional credit`,
          pointsDelta: -pointsToConvert,
          promoBalanceDeltaInr: promoValue,
          withdrawableDeltaInr: 0,
          createdAt: new Date().toISOString(),
        };
        return {
          ...prev,
          rewards: {
            ...prev.rewards,
            points: prev.rewards.points - pointsToConvert,
            promoBalanceInr: prev.rewards.promoBalanceInr + promoValue,
            ledger: [entry, ...prev.rewards.ledger],
          },
        };
      });

      showToast(`Converted ${pointsToConvert} pts to ₹${promoValue} promo balance.`, 'safe');
      return { ok: true };
    },
    [state.rewards.ledger, state.rewards.points, showToast]
  );

  const simulateReferralReward = useCallback(() => {
    const key = `ref-sim-${Math.floor(Date.now() / 5000)}`;
    if (state.rewards.ledger.some((l) => l.idempotencyKey === key)) {
      showToast('Referral reward already recorded moments ago.', 'warn');
      return;
    }
    setState((prev) => {
      const entry = {
        id: `led-ref-${Date.now()}`,
        idempotencyKey: key,
        type: 'referral' as const,
        description: `Referral share bonus (${prev.rewards.referralCode})`,
        pointsDelta: 100,
        promoBalanceDeltaInr: 15,
        withdrawableDeltaInr: 25,
        createdAt: new Date().toISOString(),
      };
      return {
        ...prev,
        rewards: {
          ...prev.rewards,
          points: prev.rewards.points + 100,
          promoBalanceInr: prev.rewards.promoBalanceInr + 15,
          withdrawableBalanceInr: prev.rewards.withdrawableBalanceInr + 25,
          referralsCompleted: prev.rewards.referralsCompleted + 1,
          ledger: [entry, ...prev.rewards.ledger],
        },
      };
    });
    showToast('Referral tracked: +100 pts, ₹15 promo, ₹25 withdrawable.', 'safe');
  }, [state.rewards.ledger, showToast]);

  const updateNotificationSettings = useCallback((patch: Partial<NotificationSettings>) => {
    setState((prev) => ({
      ...prev,
      notificationSettings: { ...prev.notificationSettings, ...patch },
    }));
  }, []);

  const markNotificationRead = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
    showToast('All alerts marked read', 'neutral');
  }, [showToast]);

  const toggleConnector = useCallback(
    (id: HealthConnector['id']) => {
      setState((prev) => ({
        ...prev,
        connectors: prev.connectors.map((c) => {
          if (c.id !== id) return c;
          const nextConnected = !c.connected;
          return {
            ...c,
            connected: nextConnected,
            lastSyncedAt: nextConnected ? 'Just now (simulated)' : undefined,
            lastReading: nextConnected
              ? id === 'cgm_preview'
                ? '108 mg/dL fasting (preview)'
                : id === 'fitbit'
                ? '7,180 steps · 68 bpm'
                : 'BP 124/80 mmHg'
              : undefined,
          };
        }),
      }));
      showToast('Health connector status updated', 'safe');
    },
    [showToast]
  );

  const syncConnector = useCallback(
    (id: HealthConnector['id']) => {
      setState((prev) => ({
        ...prev,
        connectors: prev.connectors.map((c) =>
          c.id === id
            ? {
                ...c,
                lastSyncedAt: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + ' (simulated)',
              }
            : c
        ),
      }));
      showToast('Simulated wearable sync completed', 'neutral');
    },
    [showToast]
  );

  const updateContextOverride = useCallback((patch: Partial<ContextOverride>) => {
    setState((prev) => ({
      ...prev,
      contextOverride: { ...prev.contextOverride, ...patch },
    }));
  }, []);

  const logRestaurantVisit = useCallback(
    (restaurantId: string, dishName: string) => {
      setState((prev) => ({
        ...prev,
        recentVisits: [
          { restaurantId, visitedAt: 'Today', dishName },
          ...prev.recentVisits.filter((v) => v.restaurantId !== restaurantId),
        ].slice(0, 6),
      }));
      showToast(`Logged visit with ${dishName}`, 'safe');
    },
    [showToast]
  );

  const resetAllData = useCallback(() => {
    const fresh = localRepository.resetState();
    setState(fresh);
    showToast('Workspace reset to default Kochi demo profile.', 'neutral');
  }, [showToast]);

  const value: TasteGuardContextValue = {
    state,
    dishes: SEED_DISHES,
    restaurants: SEED_RESTAURANTS,
    rankedDishes,
    context: activeContext,
    toast,
    dismissToast: () => setToast(null),
    showToast,
    setLanguage,
    updateHardConstraints,
    toggleAllergen,
    updateSoftPreferences,
    setDishAdjustment,
    resetDishAdjustment,
    toggleSaveDish,
    setVoiceFilter,
    addOcrDraft,
    toggleOcrDraftItem,
    applyOcrDraft,
    addPantryItem,
    updatePantryStock,
    removePantryItem,
    saveChefCardOffline,
    savePantryOffline,
    submitFeedback,
    convertPointsToWallet,
    simulateReferralReward,
    updateNotificationSettings,
    markNotificationRead,
    markAllNotificationsRead,
    toggleConnector,
    syncConnector,
    updateContextOverride,
    logRestaurantVisit,
    resetAllData,
  };

  return <TasteGuardContext.Provider value={value}>{children}</TasteGuardContext.Provider>;
};

export function useTasteGuard() {
  const ctx = useContext(TasteGuardContext);
  if (!ctx) {
    throw new Error('useTasteGuard must be used inside TasteGuardProvider');
  }
  return ctx;
}

import { ContextOverride, MealWindow } from '../types/tasteguard';

export interface ActiveContext {
  timeLabel: string;
  hour24: number;
  mealWindow: MealWindow;
  isInstantDecisionWindow: boolean;
  city: string;
  tempC: number;
  weatherLabel: string;
  decisionTitle: string;
  decisionReason: string;
}

export function detectMealWindow(hour: number): MealWindow {
  if (hour >= 5 && hour < 11) return 'Breakfast';
  if (hour >= 11 && hour < 16) return 'Lunch';
  if (hour >= 16 && hour < 19) return 'Snack';
  if (hour >= 19 && hour < 22) return 'Dinner';
  return 'Late-Night';
}

export function getActiveContext(override: ContextOverride): ActiveContext {
  const now = new Date();
  const hour24 = now.getHours();
  const timeLabel = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const mealWindow: MealWindow =
    override.mealWindow === 'Auto' ? detectMealWindow(hour24) : override.mealWindow;

  const isInstantDecisionWindow =
    mealWindow === 'Snack' || mealWindow === 'Dinner' || (hour24 >= 17 && hour24 <= 20);

  const windowCopy: Record<MealWindow, { title: string; reason: string }> = {
    Breakfast: {
      title: 'Morning safe pick',
      reason: 'Low-glycemic, gentle on sodium, ready before your day starts.',
    },
    Lunch: {
      title: 'Midday balanced pick',
      reason: 'Keeps afternoon energy steady within your medical limits.',
    },
    Snack: {
      title: '6 PM instant decision',
      reason: 'Fast, light-sodium pairing before dinner cravings spike.',
    },
    Dinner: {
      title: 'Evening calm decision',
      reason: 'Comforting flavor tuned to your BP cap and soft cravings.',
    },
    'Late-Night': {
      title: 'Easy night recovery pick',
      reason: 'Light steamed option to avoid overnight sodium or sugar load.',
    },
  };

  return {
    timeLabel,
    hour24,
    mealWindow,
    isInstantDecisionWindow,
    city: override.city,
    tempC: override.tempC,
    weatherLabel: override.weatherLabel,
    decisionTitle: windowCopy[mealWindow].title,
    decisionReason: windowCopy[mealWindow].reason,
  };
}

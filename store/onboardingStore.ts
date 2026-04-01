import { create } from 'zustand';
import { GoalInput, LifestyleInput, OnboardingState } from '@/types';

interface OnboardingStore extends OnboardingState {
  setStep: (step: number) => void;
  addGoal: (goal: GoalInput) => void;
  updateGoal: (index: number, goal: Partial<GoalInput>) => void;
  removeGoal: (index: number) => void;
  setLifestyle: (lifestyle: Partial<LifestyleInput>) => void;
  reset: () => void;
}

const defaultLifestyle: Partial<LifestyleInput> = {
  wake_time: '06:00',
  sleep_time: '22:30',
  work_start: '09:00',
  work_end: '17:00',
  work_days: [1, 2, 3, 4, 5],
  has_commute: false,
  commute_minutes: 0,
  meal_prep: 'cook',
  rest_days: [0],
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
};

export const useOnboardingStore = create<OnboardingStore>((set) => ({
  step: 0,
  goals: [],
  lifestyle: defaultLifestyle,

  setStep: (step) => set({ step }),

  addGoal: (goal) =>
    set((state) => ({ goals: [...state.goals, goal] })),

  updateGoal: (index, goal) =>
    set((state) => {
      const updated = [...state.goals];
      updated[index] = { ...updated[index], ...goal };
      return { goals: updated };
    }),

  removeGoal: (index) =>
    set((state) => ({
      goals: state.goals.filter((_, i) => i !== index),
    })),

  setLifestyle: (lifestyle) =>
    set((state) => ({ lifestyle: { ...state.lifestyle, ...lifestyle } })),

  reset: () => set({ step: 0, goals: [], lifestyle: defaultLifestyle }),
}));

import { GoalCategory, GoalHorizon } from '@/types';

export const GOAL_CATEGORIES: { value: GoalCategory; label: string; icon: string; color: string }[] = [
  { value: 'health',   label: 'Health & Fitness', icon: '💪', color: '#10b981' },
  { value: 'skills',   label: 'Skills & Tech',    icon: '🚀', color: '#3b82f6' },
  { value: 'learning', label: 'Learning',          icon: '📚', color: '#f59e0b' },
  { value: 'career',   label: 'Career',            icon: '💼', color: '#6366f1' },
  { value: 'finance',  label: 'Finance',           icon: '💰', color: '#22c55e' },
  { value: 'creative', label: 'Creative',          icon: '🎨', color: '#ec4899' },
  { value: 'personal', label: 'Personal',          icon: '🌱', color: '#8b5cf6' },
];

export const GOAL_HORIZONS: { value: GoalHorizon; label: string; sublabel: string }[] = [
  { value: '1-3mo',  label: '1–3 Months',  sublabel: 'Quick wins' },
  { value: '3-6mo',  label: '3–6 Months',  sublabel: 'Medium effort' },
  { value: '6-12mo', label: '6–12 Months', sublabel: 'Big ambitions' },
];

export const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAYS_FULL    = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const COLORS = {
  primary:   '#7c3aed',
  primary100:'#ede9fe',
  surface:   '#0f0f13',
  card:      '#1a1a24',
  border:    '#2a2a3a',
  text:      '#f9fafb',
  subtext:   '#9ca3af',
  success:   '#10b981',
  warning:   '#f59e0b',
  error:     '#ef4444',
  category: {
    health:   '#10b981',
    skills:   '#3b82f6',
    learning: '#f59e0b',
    career:   '#6366f1',
    finance:  '#22c55e',
    creative: '#ec4899',
    personal: '#8b5cf6',
  },
} as const;

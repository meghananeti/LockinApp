// ─── Routine ─────────────────────────────────────────────────────────────────

export type RoutineFrequency = 'daily' | 'weekdays' | 'weekends' | 'weekly';

export interface Routine {
  id: string;                   // client-generated (Date.now string)
  title: string;
  duration_minutes: number;
  frequency: RoutineFrequency;
}

// ─── User ────────────────────────────────────────────────────────────────────

export interface User {
  id: string;
  email: string;
  name: string;
  avatar_url?: string;
  created_at: string;
  // Lifestyle
  wake_time: string;       // "06:00"
  sleep_time: string;      // "22:30"
  timezone: string;        // "America/New_York"
  work_start?: string;     // "09:00"
  work_end?: string;       // "17:00"
  work_days: number[];     // [1,2,3,4,5]
  has_commute: boolean;
  commute_minutes: number;
  meal_prep: 'cook' | 'order' | 'both';
  rest_days: number[];
  onboarding_complete: boolean;
  routines?: Routine[];    // daily chores / routines stored as JSONB
}

// ─── Goal ────────────────────────────────────────────────────────────────────

export type GoalHorizon = '1-3mo' | '3-6mo' | '6-12mo';
export type GoalCategory = 'health' | 'skills' | 'career' | 'finance' | 'personal' | 'learning' | 'creative';
export type GoalStatus = 'active' | 'paused' | 'completed' | 'archived';

export interface Goal {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: GoalCategory;
  horizon: GoalHorizon;
  target_date: string;        // ISO date
  success_criteria: string;
  baseline: string;           // "I don't exercise at all"
  weekly_hours: number;       // hours/week available for this goal
  status: GoalStatus;
  priority_rank: number;      // 1 = highest
  progress_percent: number;
  fixed_timing?: boolean;     // lock this goal to a consistent daily time slot
  fixed_start_time?: string;  // "07:00"
  fixed_end_time?: string;    // "08:00"
  plan_content?: string;      // AI-generated detailed goal plan (markdown)
  plan_approved?: boolean;    // user has reviewed and approved the plan
  created_at: string;
}

// ─── Schedule ─────────────────────────────────────────────────────────────────

export type TimeBlockType = 'sleep' | 'work' | 'meal' | 'goal_task' | 'habit' | 'free' | 'exercise' | 'commute';

export interface TimeBlock {
  id: string;
  template_id: string;
  day_of_week: number;         // 0=Sun, 6=Sat
  start_time: string;          // "07:00"
  end_time: string;            // "08:00"
  title: string;
  type: TimeBlockType;
  goal_id?: string;
  color?: string;
}

export interface ScheduleTemplate {
  id: string;
  user_id: string;
  generated_at: string;
  start_date: string;
  version: number;
  is_active: boolean;
  blocks: TimeBlock[];
  ai_rationale?: string;
}

// ─── Daily Tasks ──────────────────────────────────────────────────────────────

export type TaskStatus = 'pending' | 'done' | 'skipped' | 'partial';

export interface DailyTask {
  id: string;
  user_id: string;
  date: string;                // "2024-03-15"
  title: string;
  description?: string;
  goal_id?: string;
  goal_title?: string;
  goal_category?: GoalCategory;
  start_time?: string;
  end_time?: string;
  estimated_minutes: number;
  actual_minutes?: number;
  status: TaskStatus;
  skip_reason?: string;
  completed_at?: string;
  order: number;
}

// ─── Habits ───────────────────────────────────────────────────────────────────

export interface Habit {
  id: string;
  user_id: string;
  title: string;
  icon: string;
  target_frequency: 'daily' | 'weekly';
  target_days_per_week?: number;
  streak_current: number;
  streak_best: number;
  linked_goal_id?: string;
  is_active: boolean;
}

// ─── Check-In ─────────────────────────────────────────────────────────────────

export interface CheckIn {
  id: string;
  user_id: string;
  week_start: string;
  score: 1 | 2 | 3 | 4 | 5;
  reflection_text: string;
  ai_feedback?: string;
  created_at: string;
}

// ─── Milestone ────────────────────────────────────────────────────────────────

export type MilestonePhaseTag = 'rewiring' | 'myelin' | 'automaticity' | 'mastery';
export type MilestoneStatus = 'pending' | 'active' | 'assessed';

export interface Milestone {
  id: string;
  goal_id: string;
  user_id: string;
  milestone_number: number;
  phase_name: string;
  phase_tag: MilestonePhaseTag;
  neuroscience_note?: string;
  start_date: string;         // ISO date
  target_date: string;        // ISO date — when to assess
  status: MilestoneStatus;
  completion_rate?: number;   // 0.0–1.0, filled after assessment
  consistency_score?: number; // days_active / total_days
  ai_assessment?: string;
  brain_insight?: string;
  next_phase_guidance?: string[];
  next_milestone_context?: string; // fed to task generator
  assessed_at?: string;
  created_at: string;
}

// ─── Onboarding ───────────────────────────────────────────────────────────────

export interface GoalInput {
  title: string;
  description: string;
  category: GoalCategory;
  horizon: GoalHorizon;
  target_date: string;
  success_criteria: string;
  baseline: string;
  weekly_hours: number;
  fixed_timing?: boolean;
  fixed_start_time?: string;
  fixed_end_time?: string;
}

export interface LifestyleInput {
  wake_time: string;
  sleep_time: string;
  work_start: string;
  work_end: string;
  work_days: number[];
  has_commute: boolean;
  commute_minutes: number;
  meal_prep: 'cook' | 'order' | 'both';
  rest_days: number[];
  timezone: string;
  routines?: Routine[];
}

export interface OnboardingState {
  step: number;
  goals: GoalInput[];
  lifestyle: Partial<LifestyleInput>;
}

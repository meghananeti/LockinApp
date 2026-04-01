import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { GoalInput, LifestyleInput, Routine, TimeBlock, DailyTask } from '@/types';

function routinesToText(routines?: Routine[]): string | undefined {
  if (!routines?.length) return undefined;
  const FREQ: Record<string, string> = { daily: 'every day', weekdays: 'weekdays', weekends: 'weekends', weekly: 'weekly' };
  return routines
    .map(r => `${r.title} — ${r.duration_minutes}min ${FREQ[r.frequency] ?? r.frequency}`)
    .join('\n');
}

// Extract the real error message from a Supabase edge function error response
async function extractFunctionError(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    try {
      // Read as text first to avoid double-consume issues
      const text = await error.context.text();
      try {
        const body = JSON.parse(text);
        return body?.error ?? body?.message ?? error.message;
      } catch {
        return text || error.message;
      }
    } catch {
      return error.message;
    }
  }
  return error instanceof Error ? error.message : String(error);
}

// ─── Session helper ───────────────────────────────────────────────────────────
// Ensures the JWT is fresh before any edge function call.
async function ensureFreshSession(): Promise<void> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Not authenticated. Please log in again.');
  // If token expires within 60s, refresh proactively
  const expiresAt = session.expires_at ?? 0;
  if (expiresAt - Date.now() / 1000 < 60) {
    await supabase.auth.refreshSession();
  }
}

// ─── Schedule Generation ──────────────────────────────────────────────────────
// Calls the Supabase Edge Function which proxies Claude server-side.
// This avoids CORS issues and keeps the API key off the client.

export async function generateSchedule(
  goals: (GoalInput & { id: string })[],
  lifestyle: LifestyleInput,
  startDate: string,
  milestones?: { goal_id: string; phase_name: string; phase_tag: string; neuroscience_note?: string; target_date: string; status: string; ai_assessment?: string; brain_insight?: string }[],
): Promise<{
  weeklyBlocks: Omit<TimeBlock, 'id' | 'template_id'>[];
  first7Days: { date: string; tasks: Omit<DailyTask, 'id' | 'user_id'>[] }[];
  habits: { title: string; icon: string; target_frequency: 'daily' | 'weekly'; linked_goal_id?: string }[];
  rationale: string;
}> {
  const payload = {
    goals: goals.map(g => ({
      id: g.id,
      title: g.title,
      description: g.description,
      category: g.category,
      horizon: g.horizon,
      target_date: g.target_date,
      success_criteria: g.success_criteria,
      baseline: g.baseline,
      weekly_hours_available: g.weekly_hours,
      ...(g.fixed_timing && g.fixed_start_time && g.fixed_end_time ? {
        fixed_time_slot: `${g.fixed_start_time}–${g.fixed_end_time} every day`,
      } : {}),
      ...((g as any).plan_content && (g as any).plan_approved ? {
        approved_goal_plan: (g as any).plan_content,
      } : {}),
    })),
    lifestyle,
    startDate,
    ...(lifestyle.routines?.length ? { routines: routinesToText(lifestyle.routines) } : {}),
    ...(milestones?.length ? { milestones } : {}),
  };

  await ensureFreshSession();
  const { data, error } = await supabase.functions.invoke('generate-schedule', {
    body: payload,
  });

  if (error) throw new Error(await extractFunctionError(error));
  if (data?.error) throw new Error(data.error);

  const parsed = data;

  // Flatten weekly template into individual time blocks
  const weeklyBlocks: Omit<TimeBlock, 'id' | 'template_id'>[] = [];
  for (const day of parsed.weeklyTemplate) {
    for (const block of day.blocks) {
      weeklyBlocks.push({ ...block, day_of_week: day.day_of_week });
    }
  }

  const first7Days = parsed.first7Days.map((d: { date: string; tasks: Omit<DailyTask, 'id' | 'user_id'>[] }) => ({
    date: d.date,
    tasks: d.tasks.map((t: Omit<DailyTask, 'id' | 'user_id'>, i: number) => ({
      ...t,
      date: d.date,
      status: 'pending' as const,
      order: (t.order as number | undefined) ?? i + 1,
    })),
  }));

  return {
    weeklyBlocks,
    first7Days,
    habits: parsed.habits,
    rationale: parsed.rationale,
  };
}

// ─── Goal Plan Generation ─────────────────────────────────────────────────────

export type GoalPlanMilestone = {
  milestone_number: number;
  phase_name: string;
  phase_tag: 'rewiring' | 'myelin' | 'automaticity';
  neuroscience_note: string;
  target_day: number;
  focus: string;
  success_signal: string;
};

export async function generateGoalPlan(
  goal: { id: string; title: string; description: string; category: string; horizon: string; target_date: string; success_criteria: string; baseline: string; weekly_hours: number; fixed_timing?: boolean; fixed_start_time?: string; fixed_end_time?: string },
  user: { wake_time?: string; sleep_time?: string; work_start?: string; work_end?: string },
  feedback?: string,
): Promise<{ plan: string; milestones: GoalPlanMilestone[] }> {
  await ensureFreshSession();
  const { data, error } = await supabase.functions.invoke('generate-goal-plan', {
    body: { goal, user, feedback },
  });

  if (error) throw new Error(await extractFunctionError(error));
  if (data?.error) throw new Error(data.error);

  return { plan: data.plan as string, milestones: (data.milestones ?? []) as GoalPlanMilestone[] };
}

// ─── Weekly Task Generation ───────────────────────────────────────────────────

export async function generateWeeklyTasks(
  goals: { id: string; title: string; plan_content?: string; category: string; weekly_hours: number; horizon: string; target_date: string }[],
  lifestyle: Pick<LifestyleInput, 'wake_time' | 'sleep_time' | 'work_start' | 'work_end' | 'work_days'>,
  dates: string[],         // 7 ISO date strings
  weekNumber: number,
  previousWeekCompletion: { goal_id: string; goal_title: string; completed: number; total: number; completion_rate: number; done_task_titles: string[]; all_completed_titles: string[] }[],
  milestone_context?: string,
): Promise<{ date: string; tasks: Omit<DailyTask, 'id' | 'user_id'>[] }[]> {
  await ensureFreshSession();
  const { data, error } = await supabase.functions.invoke('generate-weekly-tasks', {
    body: {
      goals: goals.filter(g => g.plan_content), // only goals with approved plans
      lifestyle,
      dates,
      week_number: weekNumber,
      previous_week_completion: previousWeekCompletion,
      ...(milestone_context ? { milestone_context } : {}),
    },
  });

  if (error) throw new Error(await extractFunctionError(error));
  if (data?.error) throw new Error(data.error);

  return (data.days as { date: string; tasks: Omit<DailyTask, 'id' | 'user_id'>[] }[]).map(d => ({
    date: d.date,
    tasks: d.tasks.map((t, i) => ({
      ...t,
      date: d.date,
      status: 'pending' as const,
      order: (t as any).order ?? i + 1,
    })),
  }));
}

// ─── Milestone Assessment ──────────────────────────────────────────────────────

export async function assessMilestone(
  goal: { id: string; title: string; description: string; horizon: string; plan_content?: string },
  milestone: { milestone_number: number; phase_name: string; phase_tag: string; neuroscience_note?: string; start_date: string; target_date: string },
  performance: {
    completion_rate: number;
    consistency_score: number;
    total_tasks: number;
    completed_tasks: number;
    streak_best: number;
    done_task_titles: string[];
    skipped_task_titles: string[];
  },
): Promise<{
  phase_assessment: string;
  brain_insight: string;
  next_phase_guidance: string[];
  next_milestone_context: string;
}> {
  await ensureFreshSession();
  const { data, error } = await supabase.functions.invoke('assess-milestone', {
    body: { goal, milestone, ...performance },
  });

  if (error) throw new Error(await extractFunctionError(error));
  if (data?.error) throw new Error(data.error);

  return data as { phase_assessment: string; brain_insight: string; next_phase_guidance: string[]; next_milestone_context: string };
}

// ─── Weekly Check-In Coaching ─────────────────────────────────────────────────

export async function getCoachingFeedback(
  score: number,
  reflection: string,
  completionRate: number,
  goals: { title: string; progress: number }[],
): Promise<string> {
  await ensureFreshSession();
  const { data, error } = await supabase.functions.invoke('coaching-feedback', {
    body: { score, reflection, completionRate, goals },
  });

  if (error) throw new Error(await extractFunctionError(error));
  if (data?.error) throw new Error(data.error);

  return data.feedback as string;
}

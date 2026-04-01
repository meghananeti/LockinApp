import { create } from 'zustand';
import { DailyTask, Goal, Habit, LifestyleInput, Milestone, ScheduleTemplate } from '@/types';
import { supabase } from '@/lib/supabase';
import { assessMilestone, generateSchedule, generateWeeklyTasks } from '@/lib/ai';

interface ScheduleStore {
  template: ScheduleTemplate | null;
  todayTasks: DailyTask[];
  goals: Goal[];
  habits: Habit[];
  milestones: Milestone[];
  loading: boolean;
  todayDate: string;

  setTemplate: (t: ScheduleTemplate) => void;
  setGoals: (goals: Goal[]) => void;
  setHabits: (habits: Habit[]) => void;
  setMilestones: (m: Milestone[]) => void;
  loadToday: (userId: string) => Promise<void>;
  updateTaskStatus: (taskId: string, status: DailyTask['status'], actualMinutes?: number) => Promise<void>;
  getTodayCompletion: () => number;

  createGoal: (userId: string, data: Omit<Goal, 'id' | 'user_id' | 'created_at' | 'status' | 'priority_rank' | 'progress_percent'>) => Promise<string | null>;
  updateGoal: (goalId: string, data: Partial<Goal>) => Promise<void>;
  deleteGoal: (goalId: string) => Promise<void>;
  resetSchedule: (userId: string) => Promise<void>;
  regenerateSchedule: (userId: string, lifestyle: LifestyleInput) => Promise<void>;
  rollTasksIfNeeded: (userId: string, user: { wake_time: string; sleep_time: string; work_start?: string; work_end?: string; work_days: number[] }) => Promise<void>;
  initializeGoalMilestones: (userId: string, goalId: string, goalStartDate: string, horizon: string, targetDate: string) => Promise<void>;
  checkAndAssessMilestones: (userId: string, goals: Goal[]) => Promise<void>;
}

function todayString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const PHASE_DEFINITIONS = [
  {
    day: 21,
    tag: 'rewiring' as const,
    name: 'Rewiring Phase',
    note: 'Your prefrontal cortex is building new neural pathways under high metabolic cost. The brain is deciding whether this behavior is worth the energy investment. Focus on showing up — consistency matters more than intensity right now.',
  },
  {
    day: 66,
    tag: 'myelin' as const,
    name: 'Myelin Building Phase',
    note: 'Repetition is depositing myelin on your neural axons, making the signal faster and more automatic. Your basal ganglia is beginning to take over from your prefrontal cortex. Missing sessions degrades the myelin being built.',
  },
  {
    day: 120,
    tag: 'automaticity' as const,
    name: 'Automaticity Phase',
    note: 'The behavior is becoming unconscious habit. Dopamine is now tied to the cue, not just the reward. Your brain now expects this behavior — skipping it creates a genuine discomfort signal.',
  },
];

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

export const useScheduleStore = create<ScheduleStore>((set, get) => ({
  template: null,
  todayTasks: [],
  goals: [],
  habits: [],
  milestones: [],
  loading: false,
  todayDate: todayString(),

  setTemplate: (template) => set({ template }),
  setGoals: (goals) => set({ goals }),
  setHabits: (habits) => set({ habits }),
  setMilestones: (milestones) => set({ milestones }),

  loadToday: async (userId) => {
    set({ loading: true });
    const today = todayString();

    const [tasksRes, goalsRes, habitsRes] = await Promise.all([
      supabase
        .from('daily_tasks')
        .select('*')
        .eq('user_id', userId)
        .eq('date', today)
        .order('order'),
      supabase
        .from('goals')
        .select('*')
        .eq('user_id', userId)
        .eq('status', 'active'),
      supabase
        .from('habits')
        .select('*')
        .eq('user_id', userId)
        .eq('is_active', true),
    ]);

    set({
      todayTasks: (tasksRes.data ?? []) as DailyTask[],
      goals: (goalsRes.data ?? []) as Goal[],
      habits: (habitsRes.data ?? []) as Habit[],
      todayDate: today,
      loading: false,
    });

    const { data: milestonesRes } = await supabase
      .from('milestones')
      .select('*')
      .eq('user_id', userId)
      .order('target_date', { ascending: true });
    set({ milestones: (milestonesRes ?? []) as Milestone[] });
  },

  updateTaskStatus: async (taskId, status, actualMinutes) => {
    const updates: Partial<DailyTask> = {
      status,
      actual_minutes: actualMinutes,
      completed_at: status === 'done' ? new Date().toISOString() : undefined,
    };

    await supabase.from('daily_tasks').update(updates).eq('id', taskId);

    set((state) => ({
      todayTasks: state.todayTasks.map((t) =>
        t.id === taskId ? { ...t, ...updates } : t,
      ),
    }));
  },

  getTodayCompletion: () => {
    const { todayTasks } = get();
    if (todayTasks.length === 0) return 0;
    const done = todayTasks.filter((t) => t.status === 'done' || t.status === 'partial').length;
    return done / todayTasks.length;
  },

  createGoal: async (userId, data) => {
    const { data: inserted, error } = await supabase
      .from('goals')
      .insert({
        ...data,
        user_id: userId,
        status: 'active',
        priority_rank: 1,
        progress_percent: 0,
      })
      .select()
      .single();
    if (error || !inserted) return null;
    set((state) => ({ goals: [inserted as Goal, ...state.goals] }));
    return inserted.id;
  },

  updateGoal: async (goalId, data) => {
    await supabase.from('goals').update(data).eq('id', goalId);
    set((state) => ({
      goals: state.goals.map((g) => (g.id === goalId ? { ...g, ...data } : g)),
    }));
  },

  deleteGoal: async (goalId) => {
    await supabase.from('goals').delete().eq('id', goalId);
    set((state) => ({ goals: state.goals.filter((g) => g.id !== goalId) }));
  },

  resetSchedule: async (userId) => {
    console.log('[resetSchedule] called, userId:', userId);
    // Step 1: fetch template IDs so we can delete time_blocks explicitly
    // (cascade delete can fail silently due to RLS on time_blocks checking the parent row)
    const { data: templates, error: tmplFetchErr } = await supabase
      .from('schedule_templates')
      .select('id')
      .eq('user_id', userId);
    console.log('[resetSchedule] templates fetched:', templates?.length, 'err:', tmplFetchErr?.message);
    if (tmplFetchErr) console.error('[resetSchedule] fetch templates:', tmplFetchErr.message);

    // Step 2: delete time_blocks for those templates first
    const templateIds = templates?.map(t => t.id) ?? [];
    console.log('[resetSchedule] templateIds to delete:', templateIds);
    if (templateIds.length > 0) {
      const { error: tbErr } = await supabase
        .from('time_blocks')
        .delete()
        .in('template_id', templateIds);
      if (tbErr) console.error('[resetSchedule] delete time_blocks:', tbErr.message);
    }

    // Step 3: delete everything else
    const [tasksRes, tmplRes, milestonesRes, habitsRes] = await Promise.all([
      supabase.from('daily_tasks').delete().eq('user_id', userId),
      supabase.from('schedule_templates').delete().eq('user_id', userId),
      supabase.from('milestones').delete().eq('user_id', userId),
      supabase.from('habits').update({ is_active: false }).eq('user_id', userId),
    ]);
    if (tasksRes.error)      console.error('[resetSchedule] delete daily_tasks:', tasksRes.error.message);
    if (tmplRes.error)       console.error('[resetSchedule] delete schedule_templates:', tmplRes.error.message);
    if (milestonesRes.error) console.error('[resetSchedule] delete milestones:', milestonesRes.error.message);
    if (habitsRes.error)     console.error('[resetSchedule] update habits:', habitsRes.error.message);

    console.log('[resetSchedule] all deletes done, updating store');
    set({ template: null, todayTasks: [], milestones: [] });
    console.log('[resetSchedule] store updated');
  },

  rollTasksIfNeeded: async (userId, user) => {
    const today = todayString();

    // 0. Guard: no active template means schedule was reset — don't auto-generate
    const { data: activeTmpl } = await supabase
      .from('schedule_templates')
      .select('id')
      .eq('user_id', userId)
      .eq('is_active', true)
      .limit(1)
      .single();
    if (!activeTmpl) return;

    // 1. Query the latest task date for this user
    const { data: latestRow } = await supabase
      .from('daily_tasks')
      .select('date')
      .eq('user_id', userId)
      .order('date', { ascending: false })
      .limit(1)
      .single();

    const latestDateStr: string = latestRow?.date ?? today;
    const latestDate = new Date(latestDateStr);
    const todayDate = new Date(today);

    // 2. If latestDate > today + 3 days, we have enough tasks — return early
    const threeDaysAhead = new Date(todayDate);
    threeDaysAhead.setDate(threeDaysAhead.getDate() + 3);
    if (latestDate > threeDaysAhead) return;

    // 3. Calculate the next 7 dates to generate (latestDate+1 through latestDate+7)
    const dates: string[] = [];
    for (let i = 1; i <= 7; i++) {
      const d = new Date(latestDate);
      d.setDate(d.getDate() + i);
      dates.push(d.toISOString().split('T')[0]);
    }

    // 4. Fetch the active schedule template to get start_date
    const { data: tmpl } = await supabase
      .from('schedule_templates')
      .select('start_date')
      .eq('user_id', userId)
      .eq('is_active', true)
      .order('generated_at', { ascending: false })
      .limit(1)
      .single();

    // 5. Calculate weekNumber based on how far the first new date is from start_date
    const startDate = new Date(tmpl?.start_date ?? today);
    const nextMonday = new Date(dates[0]);
    const msPerDay = 1000 * 60 * 60 * 24;
    const weekNumber = Math.floor((nextMonday.getTime() - startDate.getTime()) / (7 * msPerDay)) + 1;

    // 6a. Query ALL historical tasks per goal — titles only, for deduplication
    const { data: allHistorical } = await supabase
      .from('daily_tasks')
      .select('goal_id, goal_title, status, title, date')
      .eq('user_id', userId)
      .lte('date', today)
      .not('goal_id', 'is', null);

    // 6b. Query last 7 days separately — for completion rate / difficulty adjustment
    const sevenDaysAgo = new Date(todayDate);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const sevenDaysAgoStr = sevenDaysAgo.toISOString().split('T')[0];

    const recentTasks = (allHistorical ?? []).filter(t => t.date >= sevenDaysAgoStr);

    // Build per-goal completion summary (last 7 days for difficulty) + full history (for dedup)
    const completionMap: Record<string, {
      goal_id: string; goal_title: string;
      completed: number; total: number;
      done_task_titles: string[];       // last 7 days — for difficulty context
      all_completed_titles: string[];   // all time — for deduplication
    }> = {};

    // Populate all-time completed titles first
    for (const t of allHistorical ?? []) {
      if (!t.goal_id) continue;
      if (!completionMap[t.goal_id]) {
        completionMap[t.goal_id] = { goal_id: t.goal_id, goal_title: t.goal_title ?? '', completed: 0, total: 0, done_task_titles: [], all_completed_titles: [] };
      }
      if (t.status === 'done' || t.status === 'partial') {
        completionMap[t.goal_id].all_completed_titles.push(t.title);
      }
    }

    // Overlay last-7-days stats
    for (const t of recentTasks) {
      if (!t.goal_id || !completionMap[t.goal_id]) continue;
      completionMap[t.goal_id].total += 1;
      if (t.status === 'done' || t.status === 'partial') {
        completionMap[t.goal_id].completed += 1;
        completionMap[t.goal_id].done_task_titles.push(t.title);
      }
    }

    const previousWeekCompletion = Object.values(completionMap).map(entry => ({
      ...entry,
      completion_rate: entry.total > 0 ? entry.completed / entry.total : 0,
    }));

    // 7. Get goals from store state — filter those with plan_content
    const { goals } = get();
    const eligibleGoals = goals.filter(g => g.plan_content && g.plan_approved);
    if (eligibleGoals.length === 0) return;

    // 8. Build goal map for enriching tasks
    const goalMap = Object.fromEntries(goals.map(g => [g.id, g]));

    // 9. Call generateWeeklyTasks
    const lifestyle: Pick<LifestyleInput, 'wake_time' | 'sleep_time' | 'work_start' | 'work_end' | 'work_days'> = {
      wake_time: user.wake_time,
      sleep_time: user.sleep_time,
      work_start: user.work_start ?? '',
      work_end: user.work_end ?? '',
      work_days: user.work_days,
    };

    // Find the most recently assessed milestone context to calibrate task difficulty
    const { milestones } = get();
    const assessedMilestones = milestones
      .filter(m => m.status === 'assessed' && m.next_milestone_context)
      .sort((a, b) => (a.assessed_at ?? '').localeCompare(b.assessed_at ?? ''));
    const latestMilestoneContext = assessedMilestones[assessedMilestones.length - 1]?.next_milestone_context;

    const newDays = await generateWeeklyTasks(
      eligibleGoals.map(g => ({
        id: g.id,
        title: g.title,
        plan_content: g.plan_content,
        category: g.category,
        weekly_hours: g.weekly_hours,
        horizon: g.horizon,
        target_date: g.target_date,
      })),
      lifestyle,
      dates,
      weekNumber,
      previousWeekCompletion,
      latestMilestoneContext,
    );

    // 10. Insert tasks enriched with goal_title and goal_category
    const taskInserts = newDays.flatMap(day =>
      day.tasks.map(t => {
        const goal = t.goal_id ? goalMap[t.goal_id] : null;
        return {
          ...t,
          user_id: userId,
          goal_title:    goal?.title    ?? null,
          goal_category: goal?.category ?? null,
        };
      }),
    );
    if (taskInserts.length > 0) {
      await supabase.from('daily_tasks').insert(taskInserts);
    }

    // 11. If today falls in the new range, refresh todayTasks
    if (dates.includes(today)) {
      const { data: refreshed } = await supabase
        .from('daily_tasks')
        .select('*')
        .eq('user_id', userId)
        .eq('date', today)
        .order('order');
      set({ todayTasks: (refreshed ?? []) as DailyTask[] });
    }
  },

  regenerateSchedule: async (userId, lifestyle) => {
    // Guard against concurrent calls
    if (get().loading) return;
    set({ loading: true });

    const { goals, milestones } = get();
    const startDate = new Date().toISOString().split('T')[0];

    try {
      const schedule = await generateSchedule(goals.map(g => ({ ...g })), lifestyle, startDate, milestones);

      // Build goal lookup for enriching tasks with goal metadata
      const goalMap = Object.fromEntries(goals.map(g => [g.id, g]));

      // 1. Delete future daily tasks
      await supabase.from('daily_tasks').delete().eq('user_id', userId).gte('date', startDate);

      // 2. Deactivate old schedule templates (time_blocks are keyed by template_id so they stay queryable)
      await supabase.from('schedule_templates').update({ is_active: false }).eq('user_id', userId);

      // 3. Create new template
      const { data: tmpl } = await supabase
        .from('schedule_templates')
        .insert({ user_id: userId, version: 1, is_active: true, ai_rationale: schedule.rationale, start_date: startDate })
        .select()
        .single();

      // 4. Insert time blocks for new template
      if (tmpl) {
        await supabase.from('time_blocks').insert(
          schedule.weeklyBlocks.map(b => ({ ...b, template_id: tmpl.id })),
        );
      }

      // 5. Insert tasks enriched with goal metadata
      const taskInserts = schedule.first7Days.flatMap(day =>
        day.tasks.map(t => {
          const goal = t.goal_id ? goalMap[t.goal_id] : null;
          return {
            ...t,
            user_id: userId,
            goal_title:    goal?.title    ?? null,
            goal_category: goal?.category ?? null,
          };
        }),
      );
      await supabase.from('daily_tasks').insert(taskInserts);

      // 6. Replace habits — deactivate old, insert new
      await supabase.from('habits').update({ is_active: false }).eq('user_id', userId);
      if (schedule.habits.length > 0) {
        await supabase.from('habits').insert(
          schedule.habits.map(h => ({
            ...h,
            user_id:        userId,
            linked_goal_id: h.linked_goal_id ? goalMap[h.linked_goal_id]?.id ?? null : null,
            streak_current: 0,
            streak_best:    0,
            is_active:      true,
          })),
        );
      }

      // 7. Initialize milestones for each approved goal
      for (const g of goals.filter(g => g.plan_approved && g.plan_content)) {
        await get().initializeGoalMilestones(userId, g.id, startDate, g.horizon, g.target_date);
      }
    } finally {
      set({ loading: false });
      await get().loadToday(userId);
    }
  },

  initializeGoalMilestones: async (userId, goalId, goalStartDate, horizon, _targetDate) => {
    // Determine which phases apply for this horizon
    let phaseDays: number[];
    if (horizon === '1-3mo') {
      phaseDays = [21];
    } else if (horizon === '3-6mo') {
      phaseDays = [21, 66];
    } else {
      phaseDays = [21, 66, 120];
    }

    const phases = PHASE_DEFINITIONS.filter(p => phaseDays.includes(p.day));

    // Delete any existing milestones for this goal before re-inserting (safe on regenerate)
    await supabase.from('milestones').delete().eq('goal_id', goalId);

    const inserts = phases.map((phase, idx) => {
      const prevDay = idx === 0 ? 0 : phases[idx - 1].day;
      const start_date = idx === 0 ? goalStartDate : addDays(goalStartDate, prevDay);
      const target_date = addDays(goalStartDate, phase.day);
      return {
        goal_id: goalId,
        user_id: userId,
        milestone_number: idx + 1,
        phase_name: phase.name,
        phase_tag: phase.tag,
        neuroscience_note: phase.note,
        start_date,
        target_date,
        status: 'pending' as const,
      };
    });

    if (inserts.length > 0) {
      const { data: inserted } = await supabase.from('milestones').insert(inserts).select();
      if (inserted) {
        set(state => ({
          milestones: [
            ...state.milestones.filter(m => m.goal_id !== goalId),
            ...(inserted as Milestone[]),
          ].sort((a, b) => a.target_date.localeCompare(b.target_date)),
        }));
      }
    }
  },

  checkAndAssessMilestones: async (userId, goals) => {
    const today = todayString();

    // 1. Load all pending/active milestones past their target_date
    const { data: overdue } = await supabase
      .from('milestones')
      .select('*')
      .eq('user_id', userId)
      .in('status', ['pending', 'active'])
      .lte('target_date', today);

    if (!overdue || overdue.length === 0) return;

    for (const milestone of overdue as Milestone[]) {
      try {
        // Find the goal
        const goal = goals.find(g => g.id === milestone.goal_id);
        if (!goal || !goal.plan_content) continue;

        // Query daily_tasks for this goal in the milestone period
        const { data: tasks } = await supabase
          .from('daily_tasks')
          .select('date, title, status')
          .eq('user_id', userId)
          .eq('goal_id', milestone.goal_id)
          .gte('date', milestone.start_date)
          .lte('date', milestone.target_date);

        const allTasks = tasks ?? [];
        const total_tasks = allTasks.length;
        const completed_tasks = allTasks.filter(t => t.status === 'done' || t.status === 'partial').length;
        const completion_rate = total_tasks > 0 ? completed_tasks / total_tasks : 0;

        // Consistency score: unique dates with at least one done task / total days in range
        const start = new Date(milestone.start_date);
        const end = new Date(milestone.target_date);
        const totalDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
        const doneDates = new Set(
          allTasks.filter(t => t.status === 'done' || t.status === 'partial').map(t => t.date),
        );
        const consistency_score = doneDates.size / totalDays;

        // Best streak of consecutive done-days
        const sortedDoneDates = Array.from(doneDates).sort();
        let streak_best = 0;
        let streak_current = 0;
        let prevDate: Date | null = null;
        for (const dateStr of sortedDoneDates) {
          const d = new Date(dateStr);
          if (prevDate) {
            const diff = Math.round((d.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24));
            streak_current = diff === 1 ? streak_current + 1 : 1;
          } else {
            streak_current = 1;
          }
          if (streak_current > streak_best) streak_best = streak_current;
          prevDate = d;
        }

        const done_task_titles = allTasks.filter(t => t.status === 'done' || t.status === 'partial').map(t => t.title);
        const skipped_task_titles = allTasks.filter(t => t.status === 'skipped').map(t => t.title);

        // Call AI assessment
        const assessment = await assessMilestone(
          { id: goal.id, title: goal.title, description: goal.description, horizon: goal.horizon, plan_content: goal.plan_content },
          {
            milestone_number: milestone.milestone_number,
            phase_name: milestone.phase_name,
            phase_tag: milestone.phase_tag,
            neuroscience_note: milestone.neuroscience_note,
            start_date: milestone.start_date,
            target_date: milestone.target_date,
          },
          { completion_rate, consistency_score, total_tasks, completed_tasks, streak_best, done_task_titles, skipped_task_titles },
        );

        // Update milestone row in DB
        const updates = {
          status: 'assessed' as const,
          completion_rate,
          consistency_score,
          ai_assessment: assessment.phase_assessment,
          brain_insight: assessment.brain_insight,
          next_phase_guidance: assessment.next_phase_guidance,
          next_milestone_context: assessment.next_milestone_context,
          assessed_at: new Date().toISOString(),
        };

        await supabase.from('milestones').update(updates).eq('id', milestone.id);

        // Update local state
        set(state => ({
          milestones: state.milestones.map(m =>
            m.id === milestone.id ? { ...m, ...updates } : m,
          ),
        }));
      } catch {
        // Silently swallow errors — milestone system must never crash the app
      }
    }
  },
}));

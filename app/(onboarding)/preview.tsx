import { useEffect, useState } from 'react';
import { View, Text, ScrollView, Alert, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { useOnboardingStore } from '@/store/onboardingStore';
import { useAuthStore } from '@/store/authStore';
import { generateSchedule } from '@/lib/ai';
import { supabase } from '@/lib/supabase';
import { COLORS, GOAL_CATEGORIES } from '@/constants';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StepHeader } from '@/components/onboarding/StepHeader';
import { GoalInput, LifestyleInput } from '@/types';

type ScheduleResult = Awaited<ReturnType<typeof generateSchedule>>;

export default function PreviewScreen() {
  const router = useRouter();
  const { goals, lifestyle, reset } = useOnboardingStore();
  const { user, fetchUser } = useAuthStore();

  const [loading, setLoading]           = useState(true);
  const [saving,  setSaving]            = useState(false);
  const [schedule, setSchedule]         = useState<ScheduleResult | null>(null);
  const [error, setError]               = useState<string | null>(null);

  useEffect(() => {
    runGeneration();
  }, []);

  const runGeneration = async () => {
    setLoading(true);
    setError(null);
    try {
      const goalsWithIds = goals.map((g, i) => ({ ...g, id: `goal_${i}` }));
      const startDate = new Date().toISOString().split('T')[0];
      const result = await generateSchedule(goalsWithIds, lifestyle as LifestyleInput, startDate);
      setSchedule(result);
    } catch (e: unknown) {
      setError((e as Error).message ?? 'Failed to generate schedule. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const saveAndContinue = async () => {
    if (!schedule || !user) return;
    setSaving(true);

    try {
      // 1. Save goals (skip if user has none)
      const goalIdMap: Record<string, string> = {};
      if (goals.length > 0) {
        const goalInserts = goals.map((g: GoalInput, i: number) => ({
          user_id:          user.id,
          title:            g.title,
          description:      g.description,
          category:         g.category,
          horizon:          g.horizon,
          target_date:      g.target_date,
          success_criteria: g.success_criteria,
          baseline:         g.baseline,
          weekly_hours:     g.weekly_hours,
          status:           'active',
          priority_rank:    i + 1,
          progress_percent: 0,
        }));
        const { data: savedGoals, error: goalsError } = await supabase
          .from('goals').insert(goalInserts).select();
        if (goalsError) throw goalsError;
        goals.forEach((_, i) => {
          if (savedGoals?.[i]) goalIdMap[`goal_${i}`] = savedGoals[i].id;
        });
      }

      // 2. Save schedule template
      const { data: tmpl, error: tmplError } = await supabase
        .from('schedule_templates')
        .insert({ user_id: user.id, version: 1, is_active: true, ai_rationale: schedule.rationale })
        .select().single();
      if (tmplError) throw tmplError;

      // 3. Save time blocks
      const blockInserts = schedule.weeklyBlocks.map(b => ({
        ...b,
        template_id: tmpl.id,
        goal_id: b.goal_id ? goalIdMap[b.goal_id] ?? null : null,
      }));
      await supabase.from('time_blocks').insert(blockInserts);

      // 4. Save first 14 days of tasks
      const taskInserts = schedule.first7Days.flatMap(day =>
        day.tasks.map(t => ({
          ...t,
          user_id: user.id,
          goal_id: t.goal_id ? goalIdMap[t.goal_id] ?? null : null,
        })),
      );
      await supabase.from('daily_tasks').insert(taskInserts);

      // 5. Save habits
      const habitInserts = schedule.habits.map(h => ({
        ...h,
        user_id: user.id,
        linked_goal_id: h.linked_goal_id ? goalIdMap[h.linked_goal_id] ?? null : null,
        streak_current: 0,
        streak_best: 0,
        is_active: true,
      }));
      await supabase.from('habits').insert(habitInserts);

      // 6. Save user lifestyle + mark onboarding complete
      const l = lifestyle as LifestyleInput;
      await supabase.from('users').update({
        wake_time:           l.wake_time,
        sleep_time:          l.sleep_time,
        work_start:          l.work_start,
        work_end:            l.work_end,
        work_days:           l.work_days,
        has_commute:         l.has_commute,
        commute_minutes:     l.commute_minutes,
        meal_prep:           l.meal_prep,
        rest_days:           l.rest_days ?? [],
        timezone:            l.timezone,
        routines:            l.routines ?? [],
        onboarding_complete: true,
      }).eq('id', user.id);

      await fetchUser(user.id);
      reset();
      router.replace('/(tabs)/today');
    } catch (e: unknown) {
      Alert.alert('Error', (e as Error).message ?? 'Failed to save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 bg-surface items-center justify-center gap-6 px-6">
        <ActivityIndicator color={COLORS.primary} size="large" />
        <View className="items-center gap-2">
          <Text className="text-white text-xl font-bold text-center">Crafting your schedule...</Text>
          <Text className="text-gray-400 text-center">
            Analyzing your goals and lifestyle to build the perfect plan for you.
          </Text>
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View className="flex-1 bg-surface items-center justify-center gap-6 px-6">
        <Text className="text-4xl">⚠️</Text>
        <Text className="text-white text-xl font-bold text-center">Generation Failed</Text>
        <Text className="text-gray-400 text-center">{error}</Text>
        <Button title="Try Again" onPress={runGeneration} />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-surface">
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 56, gap: 24 }}>
        <StepHeader
          step={3}
          total={3}
          title="Your schedule is ready"
          subtitle="Here's what we built for you. Review it and lock in."
        />

        {/* AI Rationale */}
        {schedule?.rationale && (
          <Card padding="md">
            <View className="flex-row gap-3 items-start">
              <Text style={{ fontSize: 20 }}>🤖</Text>
              <Text className="text-gray-300 text-sm flex-1 leading-5">{schedule.rationale}</Text>
            </View>
          </Card>
        )}

        {/* Goals summary */}
        {goals.length > 0 && (
          <View className="gap-3">
            <Text className="text-white font-bold text-lg">Your Goals</Text>
            {goals.map((goal, i) => {
              const cat = GOAL_CATEGORIES.find(c => c.value === goal.category);
              return (
                <Card key={i} padding="md">
                  <View className="flex-row items-center gap-3">
                    <Text style={{ fontSize: 24 }}>{cat?.icon}</Text>
                    <View className="flex-1">
                      <Text className="text-white font-bold">{goal.title}</Text>
                      <Text className="text-gray-400 text-sm">{goal.horizon} · {goal.weekly_hours}h/week</Text>
                    </View>
                  </View>
                </Card>
              );
            })}
          </View>
        )}

        {/* Sample weekly blocks */}
        {schedule && schedule.weeklyBlocks.length > 0 && (
          <View className="gap-3">
            <Text className="text-white font-bold text-lg">Sample Week Preview</Text>
            {['Mon', 'Tue', 'Wed'].map((day, dayIdx) => {
              const dayIndex = dayIdx + 1;
              const dayBlocks = schedule.weeklyBlocks
                .filter(b => b.day_of_week === dayIndex)
                .slice(0, 4);
              return (
                <Card key={day} padding="md">
                  <Text className="text-white font-bold mb-3">{day}</Text>
                  <View className="gap-2">
                    {dayBlocks.map((block, bi) => (
                      <View key={bi} className="flex-row items-center gap-3">
                        <Text className="text-gray-500 text-xs w-20">{block.start_time}–{block.end_time}</Text>
                        <View
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: block.type === 'goal_task' ? COLORS.primary : block.type === 'exercise' ? COLORS.success : COLORS.subtext }}
                        />
                        <Text className="text-gray-300 text-sm flex-1" numberOfLines={1}>{block.title}</Text>
                      </View>
                    ))}
                  </View>
                </Card>
              );
            })}
          </View>
        )}

        {/* Habits */}
        {schedule && schedule.habits.length > 0 && (
          <View className="gap-3">
            <Text className="text-white font-bold text-lg">Daily Habits</Text>
            <Card padding="md">
              <View className="gap-3">
                {schedule.habits.map((h, i) => (
                  <View key={i} className="flex-row items-center gap-3">
                    <Text style={{ fontSize: 20 }}>{h.icon}</Text>
                    <Text className="text-gray-300">{h.title}</Text>
                    <View className="ml-auto bg-border px-2 py-0.5 rounded-full">
                      <Text className="text-gray-400 text-xs">{h.target_frequency}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </Card>
          </View>
        )}

        <View className="h-4" />
      </ScrollView>

      <View className="px-6 pb-10 pt-4 border-t border-border gap-3">
        <Button title="Lock In & Start" onPress={saveAndContinue} loading={saving} size="lg" />
        <Button title="Regenerate" variant="ghost" onPress={runGeneration} size="md" />
      </View>
    </View>
  );
}

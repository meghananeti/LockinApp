import { useEffect, useState } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthStore } from '@/store/authStore';
import { supabase } from '@/lib/supabase';
import { Card } from '@/components/ui/Card';
import { COLORS, GOAL_CATEGORIES } from '@/constants';
import { DailyTask, Goal } from '@/types';

interface WeekStats {
  date: string;
  total: number;
  done: number;
}

export default function AnalyticsScreen() {
  const { user } = useAuthStore();
  const [weekStats, setWeekStats]   = useState<WeekStats[]>([]);
  const [goals, setGoals]           = useState<Goal[]>([]);
  const [totalDone, setTotalDone]   = useState(0);
  const [streak, setStreak]         = useState(0);
  const [loading, setLoading]       = useState(true);

  useEffect(() => {
    if (user?.id) loadAnalytics(user.id);
  }, [user?.id]);

  const loadAnalytics = async (userId: string) => {
    setLoading(true);

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const [tasksRes, goalsRes] = await Promise.all([
      supabase
        .from('daily_tasks')
        .select('date, status')
        .eq('user_id', userId)
        .gte('date', thirtyDaysAgo.toISOString().split('T')[0])
        .order('date'),
      supabase
        .from('goals')
        .select('*')
        .eq('user_id', userId)
        .eq('status', 'active'),
    ]);

    const tasks = (tasksRes.data ?? []) as Pick<DailyTask, 'date' | 'status'>[];
    const fetchedGoals = (goalsRes.data ?? []) as Goal[];

    // Build last 7 days stats
    const stats: WeekStats[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayTasks = tasks.filter(t => t.date === dateStr);
      stats.push({
        date: dateStr,
        total: dayTasks.length,
        done: dayTasks.filter(t => t.status === 'done').length,
      });
    }

    const done = tasks.filter(t => t.status === 'done').length;

    // Streak: consecutive days with ≥50% completion
    let s = 0;
    for (let i = 0; i < stats.length; i++) {
      const day = stats[stats.length - 1 - i];
      if (day.total > 0 && day.done / day.total >= 0.5) s++;
      else break;
    }

    setWeekStats(stats);
    setGoals(fetchedGoals);
    setTotalDone(done);
    setStreak(s);
    setLoading(false);
  };

  const maxBar = Math.max(...weekStats.map(s => s.total), 1);

  return (
    <SafeAreaView className="flex-1 bg-surface">
      <ScrollView contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 40 }}>
        <Text className="text-white text-3xl font-black">Analytics</Text>

        {/* Summary cards */}
        <View className="flex-row gap-3">
          <Card padding="md" className="flex-1 items-center gap-1">
            <Text className="text-white text-2xl font-black">{streak}</Text>
            <Text className="text-gray-400 text-xs text-center">Day Streak 🔥</Text>
          </Card>
          <Card padding="md" className="flex-1 items-center gap-1">
            <Text className="text-white text-2xl font-black">{totalDone}</Text>
            <Text className="text-gray-400 text-xs text-center">Tasks Done ✅</Text>
          </Card>
          <Card padding="md" className="flex-1 items-center gap-1">
            <Text className="text-white text-2xl font-black">{goals.length}</Text>
            <Text className="text-gray-400 text-xs text-center">Goals Active 🚀</Text>
          </Card>
        </View>

        {/* Weekly bar chart */}
        <Card padding="md">
          <Text className="text-white font-bold text-base mb-4">Last 7 Days</Text>
          <View className="flex-row items-end gap-2 h-32">
            {weekStats.map((day, i) => {
              const pct    = day.total > 0 ? day.done / day.total : 0;
              const height = day.total > 0 ? Math.max((day.total / maxBar) * 112, 8) : 4;
              const color  = pct >= 0.8 ? COLORS.success : pct >= 0.5 ? COLORS.primary : COLORS.border;
              const label  = new Date(day.date + 'T12:00').toLocaleDateString('en-US', { weekday: 'short' });

              return (
                <View key={i} className="flex-1 items-center gap-1">
                  <Text className="text-gray-500 text-xs">{day.done > 0 ? day.done : ''}</Text>
                  <View className="w-full rounded-t-lg" style={{ height, backgroundColor: color }} />
                  <Text className="text-gray-500 text-xs">{label}</Text>
                </View>
              );
            })}
          </View>
          <View className="flex-row gap-3 mt-3">
            {[['✅', 'Great (≥80%)', COLORS.success], ['🎯', 'OK (≥50%)', COLORS.primary], ['⬜', 'Low (<50%)', COLORS.border]].map(([icon, label, color]) => (
              <View key={label as string} className="flex-row items-center gap-1">
                <View className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: color as string }} />
                <Text className="text-gray-500 text-xs">{label as string}</Text>
              </View>
            ))}
          </View>
        </Card>

        {/* Goal progress */}
        <View className="gap-3">
          <Text className="text-white font-bold text-base">Goal Progress</Text>
          {goals.map((goal) => {
            const cat   = GOAL_CATEGORIES.find(c => c.value === goal.category);
            const color = cat?.color ?? COLORS.primary;
            const daysLeft = Math.max(0, Math.ceil(
              (new Date(goal.target_date).getTime() - Date.now()) / 86400000,
            ));
            return (
              <Card key={goal.id} padding="md">
                <View className="flex-row items-center gap-3 mb-3">
                  <Text style={{ fontSize: 18 }}>{cat?.icon}</Text>
                  <Text className="text-white font-medium flex-1" numberOfLines={1}>{goal.title}</Text>
                  <Text className="font-bold" style={{ color }}>{goal.progress_percent}%</Text>
                </View>
                <View className="h-2 bg-border rounded-full overflow-hidden mb-1.5">
                  <View className="h-full rounded-full" style={{ width: `${goal.progress_percent}%`, backgroundColor: color }} />
                </View>
                <Text className="text-gray-500 text-xs">{daysLeft} days remaining · {goal.horizon}</Text>
              </Card>
            );
          })}

          {goals.length === 0 && !loading && (
            <Card padding="lg">
              <View className="items-center py-4">
                <Text className="text-gray-400 text-center">Complete onboarding to track goal progress.</Text>
              </View>
            </Card>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

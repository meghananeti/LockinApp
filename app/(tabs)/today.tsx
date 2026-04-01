import { useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, RefreshControl, TouchableOpacity, StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/store/authStore';
import { useScheduleStore } from '@/store/scheduleStore';
import { TaskCard } from '@/components/schedule/TaskCard';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { Card } from '@/components/ui/Card';
import { DailyTask } from '@/types';
import { COLORS, DAYS_FULL } from '@/constants';
import { loadNotifPrefs, scheduleTaskNotifications, scheduleMorningBriefing } from '@/lib/notifications';

const MOTIVATIONAL = [
  'Every rep counts. Every page counts. Show up.',
  'Discipline is choosing what you want most over what you want now.',
  'The only bad workout is the one that didn\'t happen.',
  'Small steps every day build the life you want.',
  'Your future self is watching. Don\'t let them down.',
];

const COMPLETION_QUOTES = [
  { quote: 'You showed up. You followed through. That\'s what separates the doers from the dreamers.', author: 'LockIn' },
  { quote: 'Another day conquered. Your future self just got a little closer.', author: 'LockIn' },
  { quote: 'Consistency is the bridge between goals and accomplishment. You built another plank today.', author: 'LockIn' },
  { quote: 'The hardest part was starting. You did more than that — you finished.', author: 'LockIn' },
  { quote: 'Champions aren\'t made in the big moments. They\'re made on days like today.', author: 'LockIn' },
  { quote: 'Every task you checked off was a vote for the person you\'re becoming.', author: 'LockIn' },
  { quote: 'Locked in. Dialed in. Done. Rest well — tomorrow you go again.', author: 'LockIn' },
];

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function TodayScreen() {
  const { user } = useAuthStore();
  const router = useRouter();
  const { todayTasks, loading, loadToday, updateTaskStatus, getTodayCompletion, goals } = useScheduleStore();

  useEffect(() => {
    if (user?.id) loadToday(user.id);
  }, [user?.id]);

  // Reschedule notifications whenever today's tasks change
  useEffect(() => {
    if (todayTasks.length === 0) return;
    loadNotifPrefs().then(prefs => {
      scheduleTaskNotifications(todayTasks, prefs);
      scheduleMorningBriefing(todayTasks, prefs, user?.wake_time ?? '07:00');
    });
  }, [todayTasks]);

  const onRefresh = useCallback(() => {
    if (user?.id) loadToday(user.id);
  }, [user?.id]);

  const onToggleTask = async (task: DailyTask) => {
    const next = task.status === 'done' ? 'pending' : 'done';
    await updateTaskStatus(task.id, next);
  };

  const today    = new Date();
  const dayName  = DAYS_FULL[today.getDay()];

  const completion   = getTodayCompletion();
  const doneTasks    = todayTasks.filter(t => t.status === 'done').length;
  const totalTasks   = todayTasks.length;
  const allDone      = totalTasks > 0 && doneTasks === totalTasks;
  const completionQ  = COMPLETION_QUOTES[today.getDay() % COMPLETION_QUOTES.length];
  const dateStr  = today.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  const quote    = MOTIVATIONAL[today.getDay() % MOTIVATIONAL.length];
  const greeting = getGreeting();
  const firstName = user?.name?.split(' ')[0] ?? 'there';

  const pendingTasks   = todayTasks.filter(t => t.status === 'pending');
  const completedTasks = todayTasks.filter(t => t.status === 'done' || t.status === 'partial');

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={COLORS.primary} />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerDate}>{dayName.toUpperCase()}, {dateStr.toUpperCase()}</Text>
          <Text style={styles.headerGreeting}>{greeting}, {firstName}.</Text>
        </View>

        {/* Setup prompt — shown until schedule is generated */}
        {!user?.onboarding_complete && (
          <TouchableOpacity
            onPress={() => router.push('/(onboarding)/goals' as any)}
            activeOpacity={0.85}
            style={styles.setupCard}
          >
            <View style={styles.setupAccentBar} />
            <View style={styles.setupContent}>
              <View style={styles.setupTitleRow}>
                <Text style={{ fontSize: 26 }}>🚀</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.setupTitle}>Set up your AI schedule</Text>
                  <Text style={styles.setupSubtitle}>
                    Tell us your goals and lifestyle — we'll build your perfect daily plan.
                  </Text>
                </View>
              </View>
              <View style={styles.setupSteps}>
                {['🎯 Goals', '🗓 Lifestyle', '✨ AI Plan'].map((step, i) => (
                  <View key={i} style={styles.setupStepItem}>
                    <Text style={styles.setupStepText}>{step}</Text>
                    {i < 2 && <Text style={styles.setupStepArrow}>→</Text>}
                  </View>
                ))}
              </View>
              <View style={styles.setupCta}>
                <Text style={styles.setupCtaText}>Get Started →</Text>
              </View>
            </View>
          </TouchableOpacity>
        )}

        {/* Progress summary */}
        <View style={styles.progressCard}>
          <View style={styles.progressLeft}>
            <Text style={styles.progressCount}>
              {doneTasks} / {totalTasks}
            </Text>
            <Text style={styles.progressLabel}>missions complete</Text>
            <Text style={styles.progressQuote} numberOfLines={2}>
              {quote}
            </Text>
          </View>
          <ProgressRing progress={completion} size={100} />
        </View>

        {/* Active goals quick look */}
        {goals.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>ACTIVE TARGETS</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.goalsRow}>
                {goals.map((goal) => (
                  <View key={goal.id} style={styles.goalChip}>
                    <Text style={styles.goalChipTitle} numberOfLines={1}>{goal.title}</Text>
                    <View style={styles.goalChipBar}>
                      <View
                        style={[styles.goalChipFill, { width: `${goal.progress_percent}%` as any }]}
                      />
                    </View>
                    <Text style={styles.goalChipPct}>{goal.progress_percent}%</Text>
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>
        )}

        {/* All-done celebration */}
        {allDone && (
          <View style={styles.completionCard}>
            <View style={styles.completionGlow} />
            <Text style={styles.completionIcon}>✦</Text>
            <Text style={styles.completionTitle}>Day Complete.</Text>
            <Text style={styles.completionQuote}>"{completionQ.quote}"</Text>
            <View style={styles.completionDivider} />
            <Text style={styles.completionStats}>
              {totalTasks} missions · 100% locked in
            </Text>
          </View>
        )}

        {/* Pending tasks */}
        {!allDone && pendingTasks.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>YOUR MISSIONS TODAY</Text>
            {pendingTasks.map((task) => (
              <TaskCard key={task.id} task={task} onToggle={onToggleTask} />
            ))}
          </View>
        )}

        {/* Completed tasks */}
        {completedTasks.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionLabelMuted}>DONE ({completedTasks.length})</Text>
            {completedTasks.map((task) => (
              <TaskCard key={task.id} task={task} onToggle={onToggleTask} />
            ))}
          </View>
        )}

        {/* Empty state */}
        {totalTasks === 0 && !loading && (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyIcon}>✦</Text>
            <Text style={styles.emptyTitle}>All clear for today.</Text>
            <Text style={styles.emptySubtitle}>Rest. Recover. Show up tomorrow.</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#08080d',
  },
  scrollContent: {
    padding: 20,
    gap: 20,
    paddingBottom: 48,
  },

  // Header
  header: {
    gap: 4,
    marginBottom: 4,
  },
  headerDate: {
    fontSize: 11,
    fontWeight: '700',
    color: '#3a3a5a',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  headerGreeting: {
    fontSize: 32,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: -1,
  },

  // Setup card
  setupCard: {
    flexDirection: 'row',
    backgroundColor: '#0e0e16',
    borderWidth: 1,
    borderColor: '#1c1828',
    borderRadius: 18,
    overflow: 'hidden',
  },
  setupAccentBar: {
    width: 4,
    backgroundColor: '#7c3aed',
  },
  setupContent: {
    flex: 1,
    padding: 20,
    gap: 12,
  },
  setupTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  setupTitle: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 16,
    letterSpacing: -0.3,
  },
  setupSubtitle: {
    color: '#b0b0cc',
    fontSize: 13,
    marginTop: 2,
    lineHeight: 18,
  },
  setupSteps: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  setupStepItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  setupStepText: {
    color: '#b0b0cc',
    fontSize: 12,
  },
  setupStepArrow: {
    color: '#3a3a5a',
    fontSize: 12,
  },
  setupCta: {
    backgroundColor: '#7c3aed',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  setupCtaText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },

  // Progress card
  progressCard: {
    backgroundColor: '#0e0e16',
    borderWidth: 1,
    borderColor: '#1c1828',
    borderRadius: 18,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressLeft: {
    gap: 4,
    flex: 1,
  },
  progressCount: {
    color: '#ffffff',
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  progressLabel: {
    color: '#b0b0cc',
    fontSize: 13,
    fontWeight: '500',
  },
  progressQuote: {
    color: '#3a3a5a',
    fontSize: 11,
    marginTop: 8,
    maxWidth: 180,
    lineHeight: 16,
  },

  // Section
  section: {
    gap: 12,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#3a3a5a',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  sectionLabelMuted: {
    fontSize: 11,
    fontWeight: '600',
    color: '#3a3a5a',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },

  // Goals row
  goalsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  goalChip: {
    backgroundColor: '#0e0e16',
    borderWidth: 1,
    borderColor: '#1c1828',
    borderRadius: 14,
    padding: 14,
    minWidth: 140,
    gap: 6,
  },
  goalChipTitle: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  goalChipBar: {
    height: 4,
    backgroundColor: '#1c1828',
    borderRadius: 2,
    overflow: 'hidden',
  },
  goalChipFill: {
    height: '100%',
    backgroundColor: '#7c3aed',
    borderRadius: 2,
  },
  goalChipPct: {
    color: '#3a3a5a',
    fontSize: 11,
  },

  // Completion banner
  completionCard: {
    backgroundColor: '#0e0e16',
    borderWidth: 1,
    borderColor: '#4c1d95',
    borderRadius: 22,
    padding: 28,
    alignItems: 'center',
    gap: 12,
    overflow: 'hidden',
  },
  completionGlow: {
    position: 'absolute',
    top: -40,
    width: 200,
    height: 120,
    backgroundColor: '#7c3aed',
    opacity: 0.12,
    borderRadius: 100,
  },
  completionIcon: {
    fontSize: 40,
    color: '#7c3aed',
  },
  completionTitle: {
    color: '#ffffff',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -1,
  },
  completionQuote: {
    color: '#b0b0cc',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 22,
    fontStyle: 'italic',
    maxWidth: 280,
  },
  completionDivider: {
    width: 40,
    height: 1,
    backgroundColor: '#4c1d95',
  },
  completionStats: {
    color: '#7c3aed',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },

  // Empty state
  emptyCard: {
    backgroundColor: '#0e0e16',
    borderWidth: 1,
    borderColor: '#1c1828',
    borderRadius: 18,
    padding: 40,
    alignItems: 'center',
    gap: 10,
  },
  emptyIcon: {
    fontSize: 36,
    color: '#7c3aed',
    marginBottom: 4,
  },
  emptyTitle: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  emptySubtitle: {
    color: '#b0b0cc',
    fontSize: 14,
    textAlign: 'center',
  },
});

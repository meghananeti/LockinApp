import { useState, useEffect } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/store/authStore';
import { useScheduleStore } from '@/store/scheduleStore';
import { COLORS, GOAL_CATEGORIES, DAYS_OF_WEEK } from '@/constants';
import { LifestyleInput, Routine } from '@/types';

const FREQ_LABEL: Record<string, string> = {
  daily: 'Every day', weekdays: 'Weekdays', weekends: 'Weekends', weekly: 'Weekly',
};

// ─── Time helpers ─────────────────────────────────────────────────────────────

function parseHour(t: string): number {
  const [h, m] = (t ?? '00:00').split(':').map(Number);
  return (h ?? 0) + (m ?? 0) / 60;
}

function calcSleepHours(wake: string, sleep: string): number {
  const w = parseHour(wake);
  const s = parseHour(sleep);
  return s > w ? 24 - s + w : Math.max(0, w - s);
}

function calcWorkHours(start: string, end: string): number {
  return Math.max(0, parseHour(end) - parseHour(start));
}

function fmt(h: number): string {
  const hrs = Math.floor(h);
  const mins = Math.round((h - hrs) * 60);
  return mins === 0 ? `${hrs}h` : `${hrs}h ${mins}m`;
}

function workDaysLabel(days: number[]): string {
  if (!days.length) return 'None';
  const sorted = [...days].sort((a, b) => a - b);
  // Check for common patterns
  if (JSON.stringify(sorted) === JSON.stringify([1,2,3,4,5])) return 'Mon – Fri';
  if (JSON.stringify(sorted) === JSON.stringify([0,6])) return 'Weekends';
  if (JSON.stringify(sorted) === JSON.stringify([0,1,2,3,4,5,6])) return 'Every day';
  return sorted.map(d => DAYS_OF_WEEK[d]).join(', ');
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function RebuildScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { goals, loadToday, regenerateSchedule } = useScheduleStore();

  const [step,       setStep]       = useState<0 | 1 | 2>(0);
  const [generating, setGenerating] = useState(false);
  const [done,       setDone]       = useState(false);
  const [genError,   setGenError]   = useState<string | null>(null);

  // Pull from user profile — these are the sources of truth
  const wakeTime  = user?.wake_time  ?? '06:00';
  const sleepTime = user?.sleep_time ?? '22:30';
  const workStart = user?.work_start ?? '09:00';
  const workEnd   = user?.work_end   ?? '17:00';
  const workDays  = user?.work_days  ?? [1, 2, 3, 4, 5];
  const userRoutines: Routine[] = user?.routines ?? [];

  // Load goals if not already in store
  useEffect(() => {
    if (user?.id && goals.length === 0) loadToday(user.id);
  }, [user?.id]);

  // ── Computed plan values (derived from profile) ──
  const sleepH      = calcSleepHours(wakeTime, sleepTime);
  const workH       = calcWorkHours(workStart, workEnd);
  const workDaysCnt = workDays.length;
  const weekendDays = 7 - workDaysCnt;
  const freeWeekday = Math.max(0, 24 - sleepH - workH);
  const freeWeekend = Math.max(0, 24 - sleepH);
  const totalFreeWk = freeWeekday * workDaysCnt + freeWeekend * weekendDays;
  const activeGoals = goals.filter(g => g.status === 'active');
  const totalGoalH  = activeGoals.reduce((s, g) => s + g.weekly_hours, 0);
  const utilizePct  = totalFreeWk > 0 ? Math.round((totalGoalH / totalFreeWk) * 100) : 0;

  const statusColor = utilizePct > 85 ? '#ef4444' : utilizePct > 60 ? '#f59e0b' : '#10b981';
  const statusLabel = utilizePct > 85
    ? 'Tight — consider reducing weekly hours'
    : utilizePct > 60 ? 'Balanced — good challenge'
    : 'Comfortable — room to grow';

  // ── Generate ──

  const generate = async () => {
    if (!user?.id) return;
    setStep(2);
    setGenerating(true);

    // Build LifestyleInput from user profile.
    // Routines come ONLY through lifestyle.routines — never passed separately.
    const lifestyle: LifestyleInput = {
      wake_time:       wakeTime,
      sleep_time:      sleepTime,
      work_start:      workStart,
      work_end:        workEnd,
      work_days:       workDays,
      timezone:        user.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
      has_commute:     false,
      commute_minutes: 0,
      meal_prep:       'both',
      rest_days:       [],
      routines:        userRoutines.length > 0 ? userRoutines : undefined,
    };

    try {
      await regenerateSchedule(user.id, lifestyle);
      setDone(true);
    } catch (e: unknown) {
      const msg = (e as Error).message ?? 'Failed to generate schedule.';
      console.error('[rebuild] regenerateSchedule failed:', msg);
      setGenError(msg);
      setStep(1);
    } finally {
      setGenerating(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // STEP 0: Review
  // ─────────────────────────────────────────────────────────────────────────
  if (step === 0) {
    return (
      <SafeAreaView style={s.safeArea}>
        <ScrollView contentContainerStyle={s.scroll}>

          <View style={s.topBar}>
            <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7}>
              <Text style={s.backText}>← Back</Text>
            </TouchableOpacity>
            <View style={s.stepPill}><Text style={s.stepPillText}>1 of 2</Text></View>
          </View>

          <Text style={s.screenTitle}>Review Setup</Text>
          <Text style={s.screenSub}>The AI will use this data to build your schedule.</Text>

          {/* Goals */}
          <View style={s.card}>
            <View style={s.cardTitleRow}>
              <Text style={s.cardLabel}>YOUR GOALS</Text>
              <TouchableOpacity onPress={() => router.push('/(tabs)/goals' as any)} activeOpacity={0.7}>
                <Text style={s.editLink}>Edit →</Text>
              </TouchableOpacity>
            </View>
            {activeGoals.length === 0 ? (
              <Text style={s.mutedText}>No active goals. Add some in the Goals tab first.</Text>
            ) : (
              activeGoals.map(goal => {
                const cat = GOAL_CATEGORIES.find(c => c.value === goal.category);
                return (
                  <View key={goal.id} style={s.goalRow}>
                    <View style={[s.goalIcon, { backgroundColor: `${cat?.color ?? COLORS.primary}22` }]}>
                      <Text style={{ fontSize: 18 }}>{cat?.icon}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.goalTitle} numberOfLines={1}>{goal.title}</Text>
                      <Text style={s.goalMeta}>{goal.horizon} · {goal.weekly_hours}h/week</Text>
                    </View>
                    <View style={[s.categoryDot, { backgroundColor: cat?.color ?? COLORS.primary }]} />
                  </View>
                );
              })
            )}
          </View>

          {/* Lifestyle — read-only, editable via /lifestyle-settings */}
          <View style={s.card}>
            <View style={s.cardTitleRow}>
              <Text style={s.cardLabel}>LIFESTYLE</Text>
              <TouchableOpacity onPress={() => router.push('/lifestyle-settings' as any)} activeOpacity={0.7}>
                <Text style={s.editLink}>Edit →</Text>
              </TouchableOpacity>
            </View>
            <View style={s.lifestyleRow}>
              <Text style={s.lifestyleKey}>Sleep</Text>
              <Text style={s.lifestyleVal}>{wakeTime} → {sleepTime}  ({fmt(sleepH)})</Text>
            </View>
            <View style={s.lifestyleDivider} />
            <View style={s.lifestyleRow}>
              <Text style={s.lifestyleKey}>Work</Text>
              <Text style={s.lifestyleVal}>{workStart} – {workEnd}  ·  {workDaysLabel(workDays)}</Text>
            </View>
            <View style={s.lifestyleDivider} />
            <View style={s.lifestyleRow}>
              <Text style={s.lifestyleKey}>Free time</Text>
              <Text style={s.lifestyleVal}>{fmt(freeWeekday)}/weekday · {fmt(freeWeekend)}/weekend</Text>
            </View>
          </View>

          {/* Routines — read-only, editable via /routines */}
          <View style={s.card}>
            <View style={s.cardTitleRow}>
              <Text style={s.cardLabel}>DAILY ROUTINES & CHORES</Text>
              <TouchableOpacity onPress={() => router.push('/routines' as any)} activeOpacity={0.7}>
                <Text style={s.editLink}>Edit →</Text>
              </TouchableOpacity>
            </View>
            {userRoutines.length === 0 ? (
              <TouchableOpacity onPress={() => router.push('/routines' as any)} activeOpacity={0.75} style={s.addRoutineBtn}>
                <Text style={s.addRoutineBtnText}>+ Add routines (cooking, gym, commute…)</Text>
              </TouchableOpacity>
            ) : (
              userRoutines.map(r => (
                <View key={r.id} style={s.routineRow}>
                  <Text style={s.routineTitle}>{r.title}</Text>
                  <Text style={s.routineMeta}>{r.duration_minutes}min · {FREQ_LABEL[r.frequency]}</Text>
                </View>
              ))
            )}
          </View>

          <TouchableOpacity
            onPress={() => setStep(1)}
            disabled={activeGoals.length === 0}
            style={[s.primaryBtn, activeGoals.length === 0 && s.primaryBtnDisabled]}
            activeOpacity={0.85}
          >
            <Text style={s.primaryBtnText}>Preview My Plan →</Text>
          </TouchableOpacity>

          {activeGoals.length === 0 && (
            <Text style={s.warningText}>Add at least one goal to generate a schedule.</Text>
          )}

          <View style={{ height: 32 }} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // STEP 1: Plan Preview
  // ─────────────────────────────────────────────────────────────────────────
  if (step === 1) {
    return (
      <SafeAreaView style={s.safeArea}>
        <ScrollView contentContainerStyle={s.scroll}>

          <View style={s.topBar}>
            <TouchableOpacity onPress={() => setStep(0)} activeOpacity={0.7}>
              <Text style={s.backText}>← Adjust</Text>
            </TouchableOpacity>
            <View style={s.stepPill}><Text style={s.stepPillText}>2 of 2</Text></View>
          </View>

          <Text style={s.screenTitle}>Your Plan</Text>
          <Text style={s.screenSub}>Here's how your week will be structured. Confirm to generate.</Text>

          {/* Time breakdown */}
          <View style={s.card}>
            <Text style={s.cardLabel}>WEEKLY TIME BUDGET</Text>
            <View style={s.statsRow}>
              <View style={s.stat}>
                <Text style={s.statVal}>{fmt(sleepH)}</Text>
                <Text style={s.statLbl}>Sleep/night</Text>
              </View>
              <View style={s.statDivider} />
              <View style={s.stat}>
                <Text style={s.statVal}>{fmt(freeWeekday)}</Text>
                <Text style={s.statLbl}>Free/weekday</Text>
              </View>
              <View style={s.statDivider} />
              <View style={s.stat}>
                <Text style={s.statVal}>{fmt(freeWeekend)}</Text>
                <Text style={s.statLbl}>Free/weekend</Text>
              </View>
            </View>
            <View style={s.totalFreeRow}>
              <Text style={s.totalFreeLabel}>Total free per week</Text>
              <Text style={s.totalFreeVal}>{fmt(totalFreeWk)}</Text>
            </View>
          </View>

          {/* Goal allocations */}
          <View style={s.card}>
            <Text style={s.cardLabel}>GOAL ALLOCATION</Text>
            {activeGoals.map((goal, i) => {
              const cat   = GOAL_CATEGORIES.find(c => c.value === goal.category);
              const color = cat?.color ?? COLORS.primary;
              const pct   = totalFreeWk > 0 ? (goal.weekly_hours / totalFreeWk) * 100 : 0;
              const slot  = goal.weekly_hours <= 3
                ? 'Short daily sessions'
                : i % 2 === 0 ? 'Morning sessions' : 'Evening sessions';
              return (
                <View key={goal.id} style={s.allocationItem}>
                  <View style={s.allocationHeader}>
                    <Text style={{ fontSize: 16 }}>{cat?.icon}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={s.goalTitle} numberOfLines={1}>{goal.title}</Text>
                      <Text style={s.goalMeta}>{goal.weekly_hours}h/week · {slot}</Text>
                    </View>
                    <Text style={[s.allocationPct, { color }]}>{Math.round(pct)}%</Text>
                  </View>
                  <View style={s.allocationBar}>
                    <View style={[s.allocationFill, { width: `${Math.min(pct, 100)}%` as any, backgroundColor: color }]} />
                  </View>
                </View>
              );
            })}
            <View style={s.allocationSummary}>
              <Text style={s.mutedText}>
                {fmt(totalGoalH)} committed out of {fmt(totalFreeWk)} available
              </Text>
              <View style={[s.statusBadge, { backgroundColor: `${statusColor}15` }]}>
                <Text style={[s.statusText, { color: statusColor }]}>{statusLabel}</Text>
              </View>
            </View>
          </View>

          {/* Routines the AI will respect */}
          {userRoutines.length > 0 && (
            <View style={s.card}>
              <Text style={s.cardLabel}>ROUTINES AI WILL RESPECT</Text>
              {userRoutines.map(r => (
                <View key={r.id} style={s.routineRow}>
                  <Text style={s.routineTitle}>{r.title}</Text>
                  <Text style={s.routineMeta}>{r.duration_minutes}min · {FREQ_LABEL[r.frequency]}</Text>
                </View>
              ))}
            </View>
          )}

          {/* Overcommit warning */}
          {utilizePct > 85 && (
            <View style={s.warningCard}>
              <Text style={s.warningIcon}>⚠️</Text>
              <Text style={s.warningCardText}>
                Your goals request {fmt(totalGoalH)}/week but you only have {fmt(totalFreeWk)} free.
                Consider reducing weekly hours on some goals, or the AI will trim them automatically.
              </Text>
            </View>
          )}

          {genError && (
            <View style={s.errorCard}>
              <Text style={s.errorTitle}>Generation Failed</Text>
              <Text style={s.errorMsg}>{genError}</Text>
            </View>
          )}

          <TouchableOpacity
            onPress={() => { setGenError(null); generate(); }}
            disabled={generating}
            style={[s.primaryBtn, generating && { opacity: 0.5 }]}
            activeOpacity={0.85}
          >
            {generating
              ? <ActivityIndicator color="#fff" size="small" />
              : <Text style={s.primaryBtnText}>Build My Schedule →</Text>}
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setStep(0)} style={s.secondaryBtn} activeOpacity={0.8}>
            <Text style={s.secondaryBtnText}>← Go Back & Adjust</Text>
          </TouchableOpacity>

          <View style={{ height: 32 }} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // STEP 2: Generating / Done
  // ─────────────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={s.safeArea}>
      <View style={s.centered}>
        {done ? (
          <>
            <Text style={s.doneIcon}>✦</Text>
            <Text style={s.doneTitle}>Schedule Ready.</Text>
            <Text style={s.doneSub}>Your new daily plan is live. Time to lock in.</Text>
            <TouchableOpacity
              onPress={() => router.replace('/(tabs)/today' as any)}
              style={[s.primaryBtn, { marginTop: 32, paddingHorizontal: 32 }]}
              activeOpacity={0.85}
            >
              <Text style={s.primaryBtnText}>View Today →</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <ActivityIndicator color={COLORS.primary} size="large" />
            <Text style={s.generatingTitle}>Building Your Schedule</Text>
            <Text style={s.generatingSub}>
              AI is analysing your goals, routines, and constraints…
            </Text>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#08080d' },
  scroll: { padding: 20, gap: 20 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 },

  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  backText: { color: '#8b5cf6', fontSize: 15, fontWeight: '600' },
  stepPill: {
    backgroundColor: '#7c3aed22', borderWidth: 1, borderColor: '#7c3aed44',
    paddingHorizontal: 12, paddingVertical: 4, borderRadius: 20,
  },
  stepPillText: { color: '#8b5cf6', fontSize: 12, fontWeight: '700' },

  screenTitle: { fontSize: 32, fontWeight: '900', color: '#ffffff', letterSpacing: -1.2, marginTop: 4 },
  screenSub: { color: '#b0b0cc', fontSize: 14, lineHeight: 20, marginTop: -4 },

  card: {
    backgroundColor: '#0e0e16', borderWidth: 1, borderColor: '#1c1828',
    borderRadius: 18, padding: 18, gap: 12,
  },
  cardLabel: { color: '#6060a0', fontSize: 10, fontWeight: '700', letterSpacing: 1.5 },
  cardTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  editLink: { color: '#8b5cf6', fontSize: 13, fontWeight: '600' },
  mutedText: { color: '#3a3a5a', fontSize: 13 },

  // Goal rows
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  goalIcon: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  goalTitle: { color: '#ffffff', fontSize: 14, fontWeight: '700', letterSpacing: -0.2 },
  goalMeta: { color: '#6060a0', fontSize: 12 },
  categoryDot: { width: 8, height: 8, borderRadius: 4 },

  // Lifestyle summary
  lifestyleRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  lifestyleKey: { color: '#6060a0', fontSize: 12, fontWeight: '700', width: 70 },
  lifestyleVal: { color: '#ffffff', fontSize: 13, flex: 1 },
  lifestyleDivider: { height: 1, backgroundColor: '#1c1828' },

  // Routine rows
  routineRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 2 },
  routineTitle: { color: '#ffffff', fontSize: 14, fontWeight: '500', flex: 1 },
  routineMeta: { color: '#6060a0', fontSize: 12 },
  addRoutineBtn: {
    borderWidth: 1, borderColor: '#1c1828', borderStyle: 'dashed', borderRadius: 12,
    paddingVertical: 14, alignItems: 'center',
  },
  addRoutineBtnText: { color: '#6060a0', fontSize: 13, fontWeight: '600' },

  // Stats row
  statsRow: { flexDirection: 'row', alignItems: 'center' },
  stat: { flex: 1, alignItems: 'center', gap: 4 },
  statDivider: { width: 1, height: 36, backgroundColor: '#1c1828' },
  statVal: { color: '#ffffff', fontSize: 18, fontWeight: '800', letterSpacing: -0.5 },
  statLbl: { color: '#3a3a5a', fontSize: 11, textAlign: 'center' },
  totalFreeRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: '#08080d', borderRadius: 10, padding: 12, marginTop: 4,
  },
  totalFreeLabel: { color: '#6060a0', fontSize: 13, fontWeight: '600' },
  totalFreeVal: { color: '#8b5cf6', fontSize: 16, fontWeight: '800' },

  // Allocation
  allocationItem: { gap: 8 },
  allocationHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  allocationPct: { fontSize: 14, fontWeight: '800' },
  allocationBar: { height: 4, backgroundColor: '#1c1828', borderRadius: 2, overflow: 'hidden' },
  allocationFill: { height: '100%', borderRadius: 2 },
  allocationSummary: { gap: 8, marginTop: 4 },
  statusBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, alignSelf: 'flex-start' },
  statusText: { fontSize: 12, fontWeight: '700' },

  // Warning card
  warningCard: {
    flexDirection: 'row', gap: 12, alignItems: 'flex-start',
    backgroundColor: '#1f0a0a', borderWidth: 1, borderColor: '#7f1d1d',
    borderRadius: 14, padding: 14,
  },
  warningIcon: { fontSize: 18 },
  warningCardText: { flex: 1, color: '#fca5a5', fontSize: 13, lineHeight: 19 },

  // Error card
  errorCard: {
    backgroundColor: '#1f0a0a', borderWidth: 1, borderColor: '#7f1d1d',
    borderRadius: 14, padding: 14, gap: 6,
  },
  errorTitle: { color: '#f87171', fontSize: 13, fontWeight: '700' },
  errorMsg: { color: '#fca5a5', fontSize: 12, lineHeight: 18 },

  // Buttons
  primaryBtn: {
    backgroundColor: '#7c3aed', borderRadius: 14, paddingVertical: 16, alignItems: 'center',
  },
  primaryBtnDisabled: { opacity: 0.4 },
  primaryBtnText: { color: '#ffffff', fontSize: 16, fontWeight: '800', letterSpacing: -0.3 },
  secondaryBtn: {
    borderRadius: 14, paddingVertical: 14, alignItems: 'center',
    borderWidth: 1, borderColor: '#1c1828',
  },
  secondaryBtnText: { color: '#6060a0', fontSize: 15, fontWeight: '600' },
  warningText: { color: '#f87171', fontSize: 12, textAlign: 'center' },

  // Done / generating
  doneIcon: { fontSize: 48, color: '#7c3aed', marginBottom: 8 },
  doneTitle: { color: '#ffffff', fontSize: 28, fontWeight: '900', letterSpacing: -1 },
  doneSub: { color: '#b0b0cc', fontSize: 14, textAlign: 'center', lineHeight: 20 },
  generatingTitle: { color: '#ffffff', fontSize: 20, fontWeight: '800', letterSpacing: -0.5, marginTop: 8 },
  generatingSub: { color: '#b0b0cc', fontSize: 14, textAlign: 'center', lineHeight: 20 },
});

import { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthStore } from '@/store/authStore';
import { useScheduleStore } from '@/store/scheduleStore';
import { supabase } from '@/lib/supabase';
import { DailyTask, TimeBlock } from '@/types';
import { DAYS_OF_WEEK, COLORS } from '@/constants';

// ─── Calendar constants ────────────────────────────────────────────────────────

const HOUR_H  = 64;           // px per hour
const TIME_W  = 48;           // width of hour label column
const PMIN    = HOUR_H / 60;  // px per minute
const DAY_H   = 24 * HOUR_H;  // total canvas height (1536px)

// ─── Block display config ──────────────────────────────────────────────────────

const BLOCK_CFG: Record<string, { icon: string; color: string; label: string }> = {
  sleep:    { icon: '🌙', color: '#3730a3', label: 'Sleep'     },
  work:     { icon: '💼', color: '#1d4ed8', label: 'Work'      },
  meal:     { icon: '🍽️', color: '#065f46', label: 'Meal'      },
  exercise: { icon: '🏃', color: '#15803d', label: 'Exercise'  },
  commute:  { icon: '🚗', color: '#92400e', label: 'Commute'   },
  habit:    { icon: '⚡', color: '#b45309', label: 'Habit'     },
  free:     { icon: '☕', color: '#374151', label: 'Free time'  },
  goal_task:{ icon: '🎯', color: '#6d28d9', label: 'Goal work' },
};

const CAT_COLOR: Record<string, string> = {
  health: '#10b981', skills: '#3b82f6', learning: '#8b5cf6',
  career: '#f59e0b', finance: '#22c55e', creative: '#ec4899', personal: '#6366f1',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function toMins(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m ?? 0);
}

function formatDuration(mins: number): string {
  if (mins <= 0) return '';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

// ─── Profile-derived blocks ───────────────────────────────────────────────────

function getProfileBlocks(
  user: { work_start?: string; work_end?: string; work_days?: number[]; wake_time?: string; sleep_time?: string } | null,
  dow: number,
): Omit<TimeBlock, 'id' | 'template_id'>[] {
  if (!user) return [];
  const out: Omit<TimeBlock, 'id' | 'template_id'>[] = [];

  if (user.work_start && user.work_end && user.work_days?.includes(dow)) {
    out.push({ day_of_week: dow, start_time: user.work_start, end_time: user.work_end, title: 'Work', type: 'work' });
  }

  if (user.wake_time && user.sleep_time) {
    const sM = toMins(user.sleep_time);
    const wM = toMins(user.wake_time);
    if (sM > wM) {
      // spans midnight — two segments
      out.push({ day_of_week: dow, start_time: user.sleep_time, end_time: '24:00', title: 'Sleep', type: 'sleep' });
      out.push({ day_of_week: dow, start_time: '00:00', end_time: user.wake_time, title: 'Sleep', type: 'sleep' });
    } else {
      out.push({ day_of_week: dow, start_time: user.sleep_time, end_time: user.wake_time, title: 'Sleep', type: 'sleep' });
    }
  }

  return out;
}

// ─── Calendar block (non-interactive) ─────────────────────────────────────────

type AnyBlock = Omit<TimeBlock, 'id' | 'template_id'> & { id?: string };

function CalBlock({ block }: { block: AnyBlock }) {
  const cfg    = BLOCK_CFG[block.type] ?? BLOCK_CFG.free;
  const startM = toMins(block.start_time);
  const endM   = toMins(block.end_time); // '24:00' → 1440 = bottom of canvas
  const top    = startM * PMIN;
  const height = Math.max((endM - startM) * PMIN, 20);
  const displayEnd = block.end_time === '24:00' ? '00:00' : block.end_time;

  return (
    <View style={[s.calBlock, { top, height, backgroundColor: cfg.color + '28', borderLeftColor: cfg.color }]}>
      {height >= 26 && (
        <Text style={s.calBlockTitle} numberOfLines={1}>{cfg.icon} {block.title}</Text>
      )}
      {height >= 44 && (
        <Text style={[s.calBlockSub, { color: cfg.color }]}>
          {block.start_time} – {displayEnd}
        </Text>
      )}
    </View>
  );
}

// ─── Calendar task (interactive) ──────────────────────────────────────────────

function CalTask({ task, onToggle }: { task: DailyTask; onToggle: (t: DailyTask) => void }) {
  const startM = toMins(task.start_time ?? '00:00');
  const endM   = task.end_time ? toMins(task.end_time) : startM + task.estimated_minutes;
  const top    = startM * PMIN;
  const height = Math.max((endM - startM) * PMIN, 44);
  const isDone = task.status === 'done';
  const accent = task.goal_category ? (CAT_COLOR[task.goal_category] ?? COLORS.primary) : COLORS.primary;

  return (
    <TouchableOpacity
      onPress={() => onToggle(task)}
      activeOpacity={0.85}
      style={[s.calTask, { top, height, borderLeftColor: accent, backgroundColor: accent + '22' }]}
    >
      <View style={[s.calCheck, isDone && { backgroundColor: accent, borderColor: accent }]}>
        {isDone && <Text style={s.calCheckMark}>✓</Text>}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[s.calTaskTitle, isDone && s.calTaskDone]} numberOfLines={height > 54 ? 2 : 1}>
          {task.title}
        </Text>
        {task.goal_title && height > 52 && (
          <Text style={[s.calTaskGoal, { color: accent }]} numberOfLines={1}>{task.goal_title}</Text>
        )}
      </View>
    </TouchableOpacity>
  );
}

// ─── Agenda item (compact slot view) ──────────────────────────────────────────

type AgendaItem =
  | { kind: 'block'; data: AnyBlock }
  | { kind: 'task';  data: DailyTask };

function AgendaRow({ item, onToggle }: { item: AgendaItem; onToggle: (t: DailyTask) => void }) {
  if (item.kind === 'block') {
    const b   = item.data;
    const cfg = BLOCK_CFG[b.type] ?? BLOCK_CFG.free;
    const startM = toMins(b.start_time);
    const endM   = toMins(b.end_time);
    const mins   = endM > startM ? endM - startM : 0;
    const displayEnd = b.end_time === '24:00' ? '00:00' : b.end_time;
    return (
      <View style={[ag.row, { borderLeftColor: cfg.color }]}>
        <View style={ag.timeCol}>
          <Text style={ag.timeText}>{b.start_time}</Text>
          <Text style={ag.timeSep}>↓</Text>
          <Text style={ag.timeText}>{displayEnd}</Text>
        </View>
        <View style={[ag.pill, { backgroundColor: cfg.color + '22' }]}>
          <Text style={{ fontSize: 13 }}>{cfg.icon}</Text>
          <View style={{ flex: 1 }}>
            <Text style={ag.pillTitle} numberOfLines={1}>{b.title}</Text>
            <Text style={[ag.pillSub, { color: cfg.color }]}>{cfg.label}{mins > 0 ? ` · ${formatDuration(mins)}` : ''}</Text>
          </View>
        </View>
      </View>
    );
  }

  const t      = item.data;
  const isDone = t.status === 'done';
  const accent = t.goal_category ? (CAT_COLOR[t.goal_category] ?? COLORS.primary) : COLORS.primary;
  const startM = toMins(t.start_time ?? '00:00');
  const endM   = t.end_time ? toMins(t.end_time) : startM + t.estimated_minutes;
  const mins   = endM - startM;

  return (
    <TouchableOpacity onPress={() => onToggle(t)} activeOpacity={0.8} style={[ag.row, { borderLeftColor: accent }]}>
      <View style={ag.timeCol}>
        {t.start_time && <Text style={ag.timeText}>{t.start_time}</Text>}
        {t.end_time   && <><Text style={ag.timeSep}>↓</Text><Text style={ag.timeText}>{t.end_time}</Text></>}
      </View>
      <View style={[ag.pill, { backgroundColor: accent + '18' }]}>
        <View style={[ag.check, isDone && { backgroundColor: accent, borderColor: accent }]}>
          {isDone && <Text style={ag.checkMark}>✓</Text>}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[ag.pillTitle, isDone && ag.pillDone]} numberOfLines={1}>{t.title}</Text>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <Text style={ag.pillSub}>{formatDuration(mins)}</Text>
            {t.goal_title && (
              <>
                <View style={[ag.dot, { backgroundColor: accent }]} />
                <Text style={[ag.pillSub, { color: accent }]} numberOfLines={1}>{t.goal_title}</Text>
              </>
            )}
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

// ─── Main screen ───────────────────────────────────────────────────────────────

export default function ScheduleScreen() {
  const { user } = useAuthStore();
  const { updateTaskStatus, todayTasks, goals, resetSchedule } = useScheduleStore();
  const scrollRef = useRef<ScrollView>(null);

  const today = new Date();
  const [selectedDate, setSelectedDate] = useState(today);
  const [weekOffset,   setWeekOffset]   = useState(0);
  const [tasks,      setTasks]      = useState<DailyTask[]>([]);
  const [blocks,     setBlocks]     = useState<TimeBlock[]>([]);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [loading,         setLoading]         = useState(false);
  const [viewMode,        setViewMode]        = useState<'timeline' | 'agenda'>('timeline');
  const [resetConfirm,    setResetConfirm]    = useState(false);

  const isToday    = (d: Date) => d.toDateString() === today.toDateString();
  const isSelected = (d: Date) => d.toDateString() === selectedDate.toDateString();
  const displayTasks = isToday(selectedDate) ? todayTasks : tasks;

  // Week strip — offset by weekOffset weeks from current week's Sunday
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - today.getDay() + weekOffset * 7);
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    return d;
  });

  // Week label e.g. "Mar 10 – 16" or "Mar 31 – Apr 6"
  const wStart = weekDays[0];
  const wEnd   = weekDays[6];
  const sameMonth = wStart.getMonth() === wEnd.getMonth();
  const weekLabel = sameMonth
    ? `${wStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${wEnd.getDate()}`
    : `${wStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${wEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;

  const goToPrevWeek = () => setWeekOffset(o => o - 1);
  const goToNextWeek = () => setWeekOffset(o => o + 1);
  const goToToday   = () => { setWeekOffset(0); setSelectedDate(today); };

  // Auto-scroll to current time (today) or top (other days)
  useEffect(() => {
    const id = setTimeout(() => {
      if (isToday(selectedDate)) {
        const now = new Date();
        const y = Math.max(0, (now.getHours() * 60 + now.getMinutes()) * PMIN - 140);
        scrollRef.current?.scrollTo({ y, animated: true });
      } else {
        scrollRef.current?.scrollTo({ y: 0, animated: false });
      }
    }, 300);
    return () => clearTimeout(id);
  }, [selectedDate]);

  // Fetch active template id once
  useEffect(() => {
    if (!user?.id || templateId) return;
    supabase
      .from('schedule_templates')
      .select('id')
      .eq('user_id', user.id)
      .eq('is_active', true)
      .single()
      .then(({ data }) => { if (data) setTemplateId(data.id); });
  }, [user?.id]);

  // Fetch blocks for selected day
  useEffect(() => {
    if (!templateId) return;
    const dow = selectedDate.getDay();
    supabase
      .from('time_blocks')
      .select('*')
      .eq('template_id', templateId)
      .eq('day_of_week', dow)
      .order('start_time')
      .then(({ data }) => setBlocks((data ?? []) as TimeBlock[]));
  }, [templateId, selectedDate]);

  // Fetch daily tasks (skip today — from store)
  useEffect(() => {
    if (!user?.id || isToday(selectedDate)) return;
    setLoading(true);
    const d = selectedDate;
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    supabase
      .from('daily_tasks')
      .select('*')
      .eq('user_id', user.id)
      .eq('date', dateStr)
      .order('order')
      .then(({ data }) => {
        setTasks((data ?? []) as DailyTask[]);
        setLoading(false);
      });
  }, [selectedDate, user?.id]);

  const onResetSchedule = async () => {
    if (!resetConfirm) {
      // First tap — arm the button
      setResetConfirm(true);
      setTimeout(() => setResetConfirm(false), 3000);
      return;
    }
    // Second tap within 3s — execute reset
    setResetConfirm(false);
    if (!user?.id) return;
    setLoading(true);
    await resetSchedule(user.id);
    setTemplateId(null);
    setTasks([]);
    setBlocks([]);
    setLoading(false);
  };

  const onToggleTask = async (task: DailyTask) => {
    const next = task.status === 'done' ? 'pending' : 'done';
    await updateTaskStatus(task.id, next);
    if (!isToday(selectedDate)) {
      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: next } : t));
    }
  };

  // ── Build calendar data ────────────────────────────────────────────────────
  const dow = selectedDate.getDay();
  // Only show profile blocks when there is an active template (i.e. schedule was generated)
  const profileBlocks = templateId ? getProfileBlocks(user, dow) : [];
  const profileTypes  = new Set(profileBlocks.map(b => b.type));

  const allBlocks: AnyBlock[] = [
    ...profileBlocks,
    ...blocks.filter(b => b.type !== 'goal_task' && !profileTypes.has(b.type)),
  ];

  // Fixed-timing goals override task start/end times
  const fixedGoalMap = new Map(
    goals
      .filter(g => g.fixed_timing && g.fixed_start_time && g.fixed_end_time)
      .map(g => [g.id, { start: g.fixed_start_time!, end: g.fixed_end_time! }])
  );
  const enrichedTasks: DailyTask[] = displayTasks.map(t => {
    const fixed = t.goal_id ? fixedGoalMap.get(t.goal_id) : undefined;
    return fixed ? { ...t, start_time: fixed.start, end_time: fixed.end } : t;
  });

  const nowMins = today.getHours() * 60 + today.getMinutes();

  return (
    <SafeAreaView style={s.safe}>
      {/* Header */}
      <View style={s.header}>
        <View>
          <Text style={s.title}>Schedule</Text>
          <Text style={s.subtitle}>
            {selectedDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
          </Text>
        </View>
        <TouchableOpacity onPress={onResetSchedule} style={[s.resetBtn, resetConfirm && s.resetBtnArmed]} activeOpacity={0.7}>
          <Text style={s.resetBtnText}>{resetConfirm ? '⚠ Confirm?' : '↺ Reset'}</Text>
        </TouchableOpacity>
      </View>

      {/* Week navigation */}
      <View style={s.weekNav}>
        <TouchableOpacity onPress={goToPrevWeek} style={s.weekNavBtn} activeOpacity={0.7}>
          <Text style={s.weekNavArrow}>‹</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={goToToday} activeOpacity={0.8}>
          <Text style={s.weekNavLabel}>{weekLabel}</Text>
          {weekOffset !== 0 && <Text style={s.weekNavToday}>tap to go to today</Text>}
        </TouchableOpacity>
        <TouchableOpacity onPress={goToNextWeek} style={s.weekNavBtn} activeOpacity={0.7}>
          <Text style={s.weekNavArrow}>›</Text>
        </TouchableOpacity>
      </View>

      {/* Week strip */}
      <View style={s.weekStrip}>
        {weekDays.map((day, i) => {
          const sel = isSelected(day);
          const tod = isToday(day);
          return (
            <TouchableOpacity
              key={i}
              onPress={() => setSelectedDate(day)}
              style={[s.dayBtn, sel && s.dayBtnSel, !sel && tod && s.dayBtnToday]}
              activeOpacity={0.7}
            >
              <Text style={[s.dayLabel, sel ? s.dayLabelSel : tod ? s.dayLabelToday : s.dayLabelDim]}>
                {DAYS_OF_WEEK[day.getDay()][0]}
              </Text>
              <Text style={[s.dayNum, sel ? s.dayNumSel : tod ? s.dayNumToday : s.dayNumDim]}>
                {day.getDate()}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* View toggle — only shown when a schedule exists */}
      {templateId && <View style={s.viewToggle}>
        <TouchableOpacity
          onPress={() => setViewMode('timeline')}
          style={[s.viewBtn, viewMode === 'timeline' && s.viewBtnActive]}
          activeOpacity={0.8}
        >
          <Text style={[s.viewBtnText, viewMode === 'timeline' && s.viewBtnTextActive]}>Timeline</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setViewMode('agenda')}
          style={[s.viewBtn, viewMode === 'agenda' && s.viewBtnActive]}
          activeOpacity={0.8}
        >
          <Text style={[s.viewBtnText, viewMode === 'agenda' && s.viewBtnTextActive]}>Agenda</Text>
        </TouchableOpacity>
      </View>}

      {/* Content */}
      {loading ? (
        <View style={s.center}><ActivityIndicator color="#7c3aed" size="small" /></View>
      ) : !templateId ? (
        <View style={s.center}>
          <View style={s.emptyCard}>
            <Text style={{ fontSize: 36 }}>🗓️</Text>
            <Text style={s.emptyTitle}>No schedule yet</Text>
            <Text style={s.emptySub}>Go to Goals and tap "Generate Schedule" to create your AI-powered plan.</Text>
          </View>
        </View>
      ) : viewMode === 'timeline' ? (
        /* ── Timeline view ── */
        <ScrollView ref={scrollRef} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
          <View style={{ flexDirection: 'row', height: DAY_H }}>

            {/* Hour labels */}
            <View style={{ width: TIME_W }}>
              {Array.from({ length: 24 }, (_, h) => (
                <View key={h} style={[s.hourLabelWrap, { top: h * HOUR_H }]}>
                  <Text style={s.hourLabel}>{h.toString().padStart(2, '0')}:00</Text>
                </View>
              ))}
            </View>

            {/* Event area */}
            <View style={s.eventArea}>
              {Array.from({ length: 24 }, (_, h) => (
                <View key={h} style={[s.hourLine, { top: h * HOUR_H }]} />
              ))}
              {Array.from({ length: 24 }, (_, h) => (
                <View key={`half-${h}`} style={[s.halfLine, { top: h * HOUR_H + HOUR_H / 2 }]} />
              ))}
              {isToday(selectedDate) && (
                <View style={[s.nowLine, { top: nowMins * PMIN }]}>
                  <View style={s.nowDot} />
                </View>
              )}
              {allBlocks.map((b, i) => <CalBlock key={`b-${i}`} block={b} />)}
              {enrichedTasks.map(t => <CalTask key={t.id} task={t} onToggle={onToggleTask} />)}
            </View>

          </View>
        </ScrollView>
      ) : (
        /* ── Agenda view ── */
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 40 }}>
          {(() => {
            const items: AgendaItem[] = [
              ...allBlocks.map(b => ({ kind: 'block' as const, data: b })),
              ...enrichedTasks.map(t => ({ kind: 'task' as const, data: t })),
            ].sort((a, b) => {
              const tA = a.kind === 'block' ? a.data.start_time : (a.data.start_time ?? '99:99');
              const tB = b.kind === 'block' ? b.data.start_time : (b.data.start_time ?? '99:99');
              return tA.localeCompare(tB);
            });
            if (items.length === 0) return (
              <View style={s.emptyCard}>
                <Text style={{ fontSize: 36 }}>😴</Text>
                <Text style={s.emptyTitle}>Rest day</Text>
                <Text style={s.emptySub}>No blocks scheduled.</Text>
              </View>
            );
            return items.map((item, i) => (
              <AgendaRow key={i} item={item} onToggle={onToggleTask} />
            ));
          })()}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  safe:     { flex: 1, backgroundColor: '#08080d' },
  header:   { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  resetBtn:      { marginTop: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, backgroundColor: '#1a0a0a', borderWidth: 1, borderColor: '#5c1a1a' },
  resetBtnArmed: { backgroundColor: '#3a0a0a', borderColor: '#ef4444' },
  resetBtnText:  { color: '#ef4444', fontSize: 12, fontWeight: '700' },
  title:    { color: '#ffffff', fontSize: 30, fontWeight: '900', letterSpacing: -1 },
  subtitle: { color: '#6060a0', fontSize: 13, marginTop: 2 },

  weekNav:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 6 },
  weekNavBtn:     { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: '#0e0e16', borderWidth: 1, borderColor: '#1c1828' },
  weekNavArrow:   { color: '#a78bfa', fontSize: 22, fontWeight: '600', lineHeight: 26 },
  weekNavLabel:   { color: '#ffffff', fontSize: 14, fontWeight: '700', textAlign: 'center' },
  weekNavToday:   { color: '#7c3aed', fontSize: 10, fontWeight: '600', textAlign: 'center', marginTop: 1 },

  weekStrip:    { flexDirection: 'row', paddingHorizontal: 16, gap: 6, marginBottom: 8 },
  dayBtn:       { flex: 1, paddingVertical: 10, borderRadius: 16, alignItems: 'center', gap: 4, backgroundColor: '#0e0e16', borderWidth: 1, borderColor: '#1c1828' },
  dayBtnSel:    { backgroundColor: '#7c3aed', borderColor: '#7c3aed' },
  dayBtnToday:  { borderColor: '#7c3aed44' },
  dayLabel:     { fontSize: 10, fontWeight: '700' },
  dayLabelSel:  { color: '#ffffff' },
  dayLabelToday:{ color: '#a78bfa' },
  dayLabelDim:  { color: '#3a3a5a' },
  dayNum:       { fontSize: 15, fontWeight: '800' },
  dayNumSel:    { color: '#ffffff' },
  dayNumToday:  { color: '#a78bfa' },
  dayNumDim:    { color: '#6060a0' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  hourLabelWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'flex-end', paddingRight: 8 },
  hourLabel:     { color: '#2a2a44', fontSize: 10, fontWeight: '600' },

  eventArea: { flex: 1, position: 'relative', borderLeftWidth: 1, borderLeftColor: '#1a1a2e' },
  hourLine:  { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: '#1a1a2e' },
  halfLine:  { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: '#111120' },

  nowLine: {
    position: 'absolute', left: -4, right: 0, height: 2,
    backgroundColor: '#7c3aed', zIndex: 10,
    flexDirection: 'row', alignItems: 'center',
  },
  nowDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#7c3aed', marginLeft: -4 },

  calBlock: {
    position: 'absolute', left: 0, right: 6,
    borderLeftWidth: 3, borderRadius: 4,
    paddingHorizontal: 6, paddingVertical: 3,
    overflow: 'hidden',
  },
  calBlockTitle: { color: '#c8c8e0', fontSize: 11, fontWeight: '700' },
  calBlockSub:   { fontSize: 10, fontWeight: '600', marginTop: 1 },

  calTask: {
    position: 'absolute', left: 6, right: 4,
    borderLeftWidth: 3, borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 5,
    flexDirection: 'row', alignItems: 'center', gap: 8,
    overflow: 'hidden', zIndex: 2,
    borderWidth: 1, borderColor: '#ffffff08',
  },
  calCheck:     { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: '#3a3a5a', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  calCheckMark: { color: '#fff', fontSize: 9, fontWeight: '800' },
  calTaskTitle: { color: '#e0e0f0', fontSize: 12, fontWeight: '600' },
  calTaskDone:  { color: '#3a3a5a', textDecorationLine: 'line-through' },
  calTaskGoal:  { fontSize: 10, fontWeight: '600', marginTop: 2 },

  // View toggle
  viewToggle:       { flexDirection: 'row', marginHorizontal: 16, marginBottom: 10, backgroundColor: '#0e0e16', borderRadius: 12, borderWidth: 1, borderColor: '#1c1828', padding: 3 },
  viewBtn:          { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center' },
  viewBtnActive:    { backgroundColor: '#7c3aed' },
  viewBtnText:      { fontSize: 13, fontWeight: '700', color: '#3a3a5a' },
  viewBtnTextActive:{ color: '#ffffff' },

  // Empty state
  emptyCard:  { backgroundColor: '#0e0e16', borderWidth: 1, borderColor: '#1c1828', borderRadius: 18, padding: 40, alignItems: 'center', gap: 10, marginTop: 8 },
  emptyTitle: { color: '#ffffff', fontSize: 18, fontWeight: '800' },
  emptySub:   { color: '#6060a0', fontSize: 13, textAlign: 'center' },
});

// ─── Agenda styles ─────────────────────────────────────────────────────────────

const ag = StyleSheet.create({
  row:       { flexDirection: 'row', alignItems: 'stretch', gap: 10, borderLeftWidth: 3, borderRadius: 12, overflow: 'hidden', paddingLeft: 10, paddingVertical: 10, paddingRight: 10, backgroundColor: '#0e0e16', borderWidth: 1, borderColor: '#1c1828' },
  timeCol:   { width: 44, alignItems: 'center', justifyContent: 'center', gap: 2 },
  timeText:  { color: '#3a3a5a', fontSize: 10, fontWeight: '700' },
  timeSep:   { color: '#1c1828', fontSize: 9 },
  pill:      { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
  pillTitle: { color: '#e0e0f0', fontSize: 13, fontWeight: '600' },
  pillSub:   { color: '#6060a0', fontSize: 11, fontWeight: '600', marginTop: 2 },
  pillDone:  { color: '#3a3a5a', textDecorationLine: 'line-through' },
  check:     { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#3a3a5a', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  checkMark: { color: '#fff', fontSize: 10, fontWeight: '800' },
  dot:       { width: 5, height: 5, borderRadius: 3 },
});

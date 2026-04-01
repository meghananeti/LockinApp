import { useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, RefreshControl,
  Modal, KeyboardAvoidingView, Platform, StyleSheet, Alert, ActivityIndicator, TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useForm, Controller } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuthStore } from '@/store/authStore';
import { useScheduleStore } from '@/store/scheduleStore';
import { COLORS, GOAL_CATEGORIES, GOAL_HORIZONS } from '@/constants';
import { Goal, GoalCategory, GoalHorizon, LifestyleInput, Milestone } from '@/types';
import { Input } from '@/components/ui/Input';
import { generateGoalPlan } from '@/lib/ai';
import { supabase } from '@/lib/supabase';

const HORIZON_LABEL: Record<string, string> = {
  '1-3mo': '1–3 Months', '3-6mo': '3–6 Months', '6-12mo': '6–12 Months',
};

function isSerious(old: Goal, next: GoalForm): boolean {
  if (old.horizon !== next.horizon) return true;
  if (old.category !== next.category) return true;
  if (Math.abs(old.weekly_hours - Number(next.weekly_hours)) >= 3) return true;
  const oldMs = new Date(old.target_date).getTime();
  const newMs = new Date(next.target_date).getTime();
  if (!isNaN(oldMs) && !isNaN(newMs) && Math.abs(oldMs - newMs) >= 14 * 86400_000) return true;
  return false;
}

const TIME_RE = /^\d{2}:\d{2}$/;

const goalSchema = z.object({
  title:            z.string().min(3, 'Give your goal a title'),
  description:      z.string().min(10, 'Describe your goal in more detail'),
  category:         z.enum(['health','skills','career','finance','personal','learning','creative']),
  horizon:          z.enum(['1-3mo','3-6mo','6-12mo']),
  success_criteria: z.string().min(10, 'What does success look like?'),
  baseline:         z.string().min(5, 'Where are you starting from?'),
  weekly_hours:     z.coerce.number().min(1, 'At least 1 hour/week').max(40),
  target_date:      z.string().min(1, 'Pick a target date (YYYY-MM-DD)'),
  fixed_timing:     z.boolean().default(false),
  fixed_start_time: z.string().optional(),
  fixed_end_time:   z.string().optional(),
}).refine(d => {
  if (!d.fixed_timing) return true;
  return TIME_RE.test(d.fixed_start_time ?? '') && TIME_RE.test(d.fixed_end_time ?? '');
}, { message: 'Enter valid start and end times (HH:MM)', path: ['fixed_start_time'] });
type GoalForm = z.infer<typeof goalSchema>;

type ModalMode = 'add' | 'edit' | null;

export default function GoalsScreen() {
  const { user } = useAuthStore();
  const { goals, milestones, loading, loadToday, createGoal, updateGoal, deleteGoal, regenerateSchedule } = useScheduleStore();

  const [modalMode,   setModalMode]   = useState<ModalMode>(null);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [saving,      setSaving]      = useState(false);
  const [rebuilding,  setRebuilding]  = useState(false);

  // Plan modal state
  const [planGoal,       setPlanGoal]       = useState<Goal | null>(null);
  const [planVisible,    setPlanVisible]    = useState(false);
  const [planGenerating, setPlanGenerating] = useState(false);
  const [planFeedback,   setPlanFeedback]   = useState('');
  const [planError,      setPlanError]      = useState('');

  // Milestone detail modal
  const [milestoneGoal,    setMilestoneGoal]    = useState<Goal | null>(null);
  const [milestoneVisible, setMilestoneVisible] = useState(false);
  const openMilestones = (goal: Goal) => { setMilestoneGoal(goal); setMilestoneVisible(true); };
  const closeMilestones = () => { setMilestoneVisible(false); setMilestoneGoal(null); };

  const { control, handleSubmit, reset, watch, setValue, formState: { errors } } = useForm<GoalForm>({
    resolver: zodResolver(goalSchema),
    defaultValues: { category: 'health', horizon: '3-6mo', weekly_hours: 5, target_date: '' },
  });

  const selectedCategory = watch('category');
  const selectedHorizon  = watch('horizon');
  const fixedTiming      = watch('fixed_timing');

  const onRefresh = () => { if (user?.id) loadToday(user.id); };

  const openAdd = () => {
    reset({ category: 'health', horizon: '3-6mo', weekly_hours: 5, target_date: '', fixed_timing: false, fixed_start_time: '', fixed_end_time: '' });
    setEditingGoal(null);
    setModalMode('add');
  };

  const openEdit = (goal: Goal) => {
    reset({
      title:            goal.title,
      description:      goal.description,
      category:         goal.category,
      horizon:          goal.horizon,
      success_criteria: goal.success_criteria,
      baseline:         goal.baseline,
      weekly_hours:     goal.weekly_hours,
      target_date:      goal.target_date,
      fixed_timing:     goal.fixed_timing ?? false,
      fixed_start_time: goal.fixed_start_time ?? '',
      fixed_end_time:   goal.fixed_end_time ?? '',
    });
    setEditingGoal(goal);
    setModalMode('edit');
  };

  const closeModal = () => { setModalMode(null); setEditingGoal(null); };

  // Open plan modal for a goal
  const openPlan = (goal: Goal) => {
    setPlanGoal(goal);
    setPlanFeedback('');
    setPlanError('');
    setPlanVisible(true);
  };

  const closePlan = () => { setPlanVisible(false); setPlanGoal(null); };

  // Generate (or regenerate) plan
  const runGeneratePlan = async (goal: Goal, feedback?: string) => {
    if (!user) return;
    setPlanGenerating(true);
    setPlanError('');
    try {
      const { plan, milestones } = await generateGoalPlan(goal, {
        wake_time:  user.wake_time,
        sleep_time: user.sleep_time,
        work_start: user.work_start,
        work_end:   user.work_end,
      }, feedback);

      // Save plan to DB
      await supabase.from('goals').update({ plan_content: plan, plan_approved: false }).eq('id', goal.id);

      // Save AI-generated milestones to DB (replace any existing ones for this goal)
      if (milestones.length > 0 && user.id) {
        await supabase.from('milestones').delete().eq('goal_id', goal.id);
        const today = new Date();
        await supabase.from('milestones').insert(
          milestones.map(m => ({
            goal_id:            goal.id,
            user_id:            user.id,
            milestone_number:   m.milestone_number,
            phase_name:         m.phase_name,
            phase_tag:          m.phase_tag,
            neuroscience_note:  m.neuroscience_note,
            start_date:         today.toISOString().split('T')[0],
            target_date:        new Date(today.getTime() + m.target_day * 86400000).toISOString().split('T')[0],
            status:             'pending',
          }))
        );
      }

      // Update local store goal
      const updated = { ...goal, plan_content: plan, plan_approved: false };
      setPlanGoal(updated);
      setPlanFeedback('');
      if (user.id) loadToday(user.id);
    } catch (e: unknown) {
      setPlanError((e as Error).message ?? 'Failed to generate plan.');
    } finally {
      setPlanGenerating(false);
    }
  };

  // Approve plan
  const approvePlan = async () => {
    if (!planGoal || !user) return;
    await supabase.from('goals').update({ plan_approved: true }).eq('id', planGoal.id);
    setPlanGoal({ ...planGoal, plan_approved: true });
    if (user.id) loadToday(user.id);
    closePlan();
  };

  const onSubmit = async (data: GoalForm) => {
    if (!user?.id) return;
    setSaving(true);

    if (modalMode === 'add') {
      const newId = await createGoal(user.id, data);
      setSaving(false);
      closeModal();
      // Auto-generate plan for new goal
      if (newId) {
        const newGoal: Goal = {
          id: newId, user_id: user.id, status: 'active', priority_rank: 1, progress_percent: 0,
          created_at: new Date().toISOString(), ...data,
        };
        openPlan(newGoal);
        runGeneratePlan(newGoal);
      }
    } else if (modalMode === 'edit' && editingGoal) {
      const originalGoal = editingGoal;
      const serious = isSerious(originalGoal, data);
      await updateGoal(originalGoal.id, data);
      setSaving(false);
      closeModal();

      // If goal changed significantly, re-generate plan
      if (serious) {
        const updatedGoal: Goal = { ...originalGoal, ...data };
        setTimeout(() => {
          Alert.alert(
            'Rebuild Your Schedule?',
            'Your goal changed significantly. Rebuild your AI schedule to match the updated plan?',
            [
              { text: 'Keep Existing', style: 'cancel' },
              { text: 'Rebuild Schedule', onPress: () => triggerRebuild(user.id) },
            ],
          );
          // Also offer plan re-generation
          openPlan(updatedGoal);
          runGeneratePlan(updatedGoal, 'Goal was updated — please revise the plan accordingly.');
        }, 400);
      }
    }
  };

  const triggerRebuild = async (userId: string) => {
    if (!user) return;
    setRebuilding(true);
    const lifestyle: LifestyleInput = {
      wake_time:        user.wake_time  ?? '07:00',
      sleep_time:       user.sleep_time ?? '23:00',
      work_start:       user.work_start ?? '09:00',
      work_end:         user.work_end   ?? '17:00',
      work_days:        user.work_days  ?? [1, 2, 3, 4, 5],
      timezone:         user.timezone   ?? 'UTC',
      has_commute:      false,
      commute_minutes:  0,
      meal_prep:        'both',
      rest_days:        [],
      routines:         user.routines?.length ? user.routines : undefined,
    };
    try {
      await regenerateSchedule(userId, lifestyle);
    } catch (e: unknown) {
      Alert.alert('Error', (e as Error).message ?? 'Failed to rebuild schedule.');
    } finally {
      setRebuilding(false);
    }
  };

  const onDelete = (goal: Goal) => {
    Alert.alert(
      'Delete Goal',
      `Delete "${goal.title}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteGoal(goal.id) },
      ],
    );
  };

  const activeGoals    = goals.filter(g => g.status === 'active');
  const completedGoals = goals.filter(g => g.status === 'completed');

  return (
    <SafeAreaView style={s.safeArea}>
      <ScrollView
        contentContainerStyle={s.scrollContent}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={COLORS.primary} />}
      >
        {/* Header */}
        <View style={s.header}>
          <Text style={s.headerTitle}>Goals</Text>
          <View style={s.headerRight}>
            <View style={s.headerBadge}>
              <Text style={s.headerBadgeText}>{activeGoals.length} active</Text>
            </View>
            <TouchableOpacity onPress={openAdd} style={s.addBtn} activeOpacity={0.8}>
              <Text style={s.addBtnText}>+ Add</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Active goals */}
        {activeGoals.length > 0 && (
          <View style={s.section}>
            <Text style={s.sectionLabel}>ACTIVE TARGETS</Text>
            {activeGoals.map((goal) => (
              <GoalCard key={goal.id} goal={goal} goalMilestones={milestones.filter(m => m.goal_id === goal.id)} onEdit={openEdit} onDelete={onDelete} onViewPlan={openPlan} onViewMilestones={openMilestones} />
            ))}
          </View>
        )}

        {/* Completed goals */}
        {completedGoals.length > 0 && (
          <View style={s.section}>
            <Text style={s.sectionLabel}>COMPLETED</Text>
            {completedGoals.map((goal) => (
              <GoalCard key={goal.id} goal={goal} goalMilestones={milestones.filter(m => m.goal_id === goal.id)} onEdit={openEdit} onDelete={onDelete} onViewPlan={openPlan} onViewMilestones={openMilestones} />
            ))}
          </View>
        )}

        {/* Empty state */}
        {activeGoals.length === 0 && !loading && (
          <View style={s.emptyCard}>
            <Text style={s.emptyIcon}>◎</Text>
            <Text style={s.emptyTitle}>No targets set.</Text>
            <Text style={s.emptySubtitle}>Set your first goal and let AI build your plan.</Text>
            <TouchableOpacity onPress={openAdd} style={s.emptyAddBtn} activeOpacity={0.8}>
              <Text style={s.emptyAddBtnText}>+ Add your first goal</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* Rebuilding overlay */}
      <Modal visible={rebuilding} transparent animationType="fade">
        <View style={s.rebuildOverlay}>
          <View style={s.rebuildCard}>
            <ActivityIndicator color="#7c3aed" size="large" />
            <Text style={s.rebuildTitle}>Rebuilding Schedule</Text>
            <Text style={s.rebuildSub}>AI is crafting your updated plan…</Text>
          </View>
        </View>
      </Modal>

      {/* Milestone Detail Modal */}
      <Modal visible={milestoneVisible} animationType="slide" presentationStyle="pageSheet" onRequestClose={closeMilestones}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#08080d' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 }}>
            <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800' }}>🧠 Brain Phases</Text>
            <TouchableOpacity onPress={closeMilestones}><Text style={{ color: '#7c3aed', fontSize: 15, fontWeight: '700' }}>Done</Text></TouchableOpacity>
          </View>
          {milestoneGoal && (
            <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 48 }}>
              <Text style={{ color: '#6060a0', fontSize: 13 }}>{milestoneGoal.title}</Text>
              {milestones.filter(m => m.goal_id === milestoneGoal.id).length === 0 ? (
                <View style={ms.emptyCard}>
                  <Text style={{ fontSize: 32 }}>🧠</Text>
                  <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>No milestones yet</Text>
                  <Text style={{ color: '#6060a0', fontSize: 13, textAlign: 'center' }}>Generate and approve a goal plan to create brain phase milestones.</Text>
                </View>
              ) : milestones.filter(m => m.goal_id === milestoneGoal.id).map((m, i) => {
                const PHASE_COLORS: Record<string, string> = { rewiring: '#7c3aed', myelin: '#2563eb', automaticity: '#059669', mastery: '#d97706' };
                const PHASE_ICONS:  Record<string, string> = { rewiring: '⚡', myelin: '🔗', automaticity: '🚀', mastery: '🏆' };
                const color = PHASE_COLORS[m.phase_tag] ?? '#7c3aed';
                const icon  = PHASE_ICONS[m.phase_tag]  ?? '🧠';
                const today = new Date();
                const start = new Date(m.start_date);
                const target = new Date(m.target_date);
                const totalDays = Math.max(1, Math.ceil((target.getTime() - start.getTime()) / 86400000));
                const elapsed   = Math.max(0, Math.ceil((today.getTime() - start.getTime()) / 86400000));
                const progress  = Math.min(1, elapsed / totalDays);
                const daysLeft  = Math.max(0, Math.ceil((target.getTime() - today.getTime()) / 86400000));
                const isAssessed = m.status === 'assessed';

                return (
                  <View key={m.id} style={[ms.card, { borderColor: color + '44' }]}>
                    <View style={[ms.cardHeader, { backgroundColor: color + '18' }]}>
                      <View style={ms.phaseLeft}>
                        <Text style={{ fontSize: 22 }}>{icon}</Text>
                        <View>
                          <Text style={[ms.phaseTag, { color }]}>PHASE {m.milestone_number} · {m.phase_tag.toUpperCase()}</Text>
                          <Text style={ms.phaseName}>{m.phase_name}</Text>
                        </View>
                      </View>
                      <View style={[ms.statusBadge, { backgroundColor: isAssessed ? '#10b981' + '22' : color + '22' }]}>
                        <Text style={[ms.statusText, { color: isAssessed ? '#10b981' : color }]}>
                          {isAssessed ? '✓ Assessed' : daysLeft === 0 ? 'Due today' : `${daysLeft}d left`}
                        </Text>
                      </View>
                    </View>

                    <View style={ms.cardBody}>
                      {m.neuroscience_note && (
                        <Text style={ms.neuroNote}>{m.neuroscience_note}</Text>
                      )}

                      {/* Progress bar */}
                      <View style={ms.progressRow}>
                        <Text style={ms.progressLabel}>Day {Math.min(elapsed, totalDays)} of {totalDays}</Text>
                        <Text style={ms.progressLabel}>{Math.round(progress * 100)}%</Text>
                      </View>
                      <View style={ms.progressTrack}>
                        <View style={[ms.progressFill, { width: `${progress * 100}%` as any, backgroundColor: color }]} />
                      </View>

                      {/* Dates */}
                      <View style={ms.dateRow}>
                        <Text style={ms.dateLabel}>Started {m.start_date}</Text>
                        <Text style={ms.dateLabel}>Target {m.target_date}</Text>
                      </View>

                      {/* AI Assessment */}
                      {isAssessed && (
                        <View style={ms.assessmentBox}>
                          {m.completion_rate !== undefined && (
                            <View style={ms.scoreRow}>
                              <View style={ms.scoreItem}>
                                <Text style={[ms.scoreVal, { color }]}>{Math.round((m.completion_rate ?? 0) * 100)}%</Text>
                                <Text style={ms.scoreKey}>Completion</Text>
                              </View>
                              <View style={ms.scoreItem}>
                                <Text style={[ms.scoreVal, { color }]}>{Math.round((m.consistency_score ?? 0) * 100)}%</Text>
                                <Text style={ms.scoreKey}>Consistency</Text>
                              </View>
                            </View>
                          )}
                          {m.brain_insight && (
                            <Text style={ms.brainInsight}>💡 {m.brain_insight}</Text>
                          )}
                          {m.ai_assessment && (
                            <Text style={ms.aiAssessment}>{m.ai_assessment}</Text>
                          )}
                          {m.next_phase_guidance && m.next_phase_guidance.length > 0 && (
                            <View style={ms.guidanceBox}>
                              <Text style={ms.guidanceTitle}>Next Phase Focus</Text>
                              {m.next_phase_guidance.map((g, gi) => (
                                <Text key={gi} style={ms.guidanceItem}>• {g}</Text>
                              ))}
                            </View>
                          )}
                        </View>
                      )}
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>

      {/* Add / Edit Modal */}
      <Modal visible={modalMode !== null} animationType="slide" presentationStyle="pageSheet">
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={s.modalContainer}>
          <ScrollView contentContainerStyle={s.modalScroll} keyboardShouldPersistTaps="handled">
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>{modalMode === 'add' ? 'New Goal' : 'Edit Goal'}</Text>
              <TouchableOpacity onPress={closeModal}>
                <Text style={s.modalCancel}>Cancel</Text>
              </TouchableOpacity>
            </View>

            {/* Category picker */}
            <View style={s.fieldGroup}>
              <Text style={s.fieldLabel}>CATEGORY</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={s.chipRow}>
                  {GOAL_CATEGORIES.map((cat) => {
                    const active = selectedCategory === cat.value;
                    return (
                      <TouchableOpacity
                        key={cat.value}
                        onPress={() => setValue('category', cat.value as GoalCategory)}
                        style={[s.chip, active ? { backgroundColor: `${cat.color}22`, borderColor: cat.color } : s.chipInactive]}
                        activeOpacity={0.75}
                      >
                        <Text style={{ fontSize: 14 }}>{cat.icon}</Text>
                        <Text style={[s.chipText, active && { color: cat.color }]}>{cat.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>
            </View>

            {/* Horizon picker */}
            <View style={s.fieldGroup}>
              <Text style={s.fieldLabel}>TIME HORIZON</Text>
              <View style={s.horizonRow}>
                {GOAL_HORIZONS.map((h) => {
                  const active = selectedHorizon === h.value;
                  return (
                    <TouchableOpacity
                      key={h.value}
                      onPress={() => setValue('horizon', h.value as GoalHorizon)}
                      style={[s.horizonChip, active && s.horizonChipActive]}
                      activeOpacity={0.75}
                    >
                      <Text style={[s.horizonLabel, active && s.horizonLabelActive]}>{h.label}</Text>
                      <Text style={s.horizonSub}>{h.sublabel}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Form fields */}
            <Controller control={control} name="title"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input label="Goal Title" placeholder="e.g. Get physically fit"
                  onChangeText={onChange} onBlur={onBlur} value={value} error={errors.title?.message} />
              )}
            />
            <Controller control={control} name="description"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input label="Description" placeholder="What specifically do you want to achieve?"
                  onChangeText={onChange} onBlur={onBlur} value={value} error={errors.description?.message}
                  multiline numberOfLines={3} />
              )}
            />
            <Controller control={control} name="success_criteria"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input label="Success looks like..." placeholder="e.g. Run 5km without stopping"
                  onChangeText={onChange} onBlur={onBlur} value={value} error={errors.success_criteria?.message}
                  multiline numberOfLines={2} />
              )}
            />
            <Controller control={control} name="baseline"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input label="Where are you now?" placeholder="e.g. I don't exercise at all"
                  onChangeText={onChange} onBlur={onBlur} value={value} error={errors.baseline?.message}
                  multiline numberOfLines={2} />
              )}
            />
            <Controller control={control} name="weekly_hours"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input label="Hours per week" placeholder="e.g. 5" keyboardType="numeric"
                  onChangeText={onChange} onBlur={onBlur} value={String(value ?? '')}
                  error={errors.weekly_hours?.message} hint="Be realistic — start lower than you think" />
              )}
            />
            <Controller control={control} name="target_date"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input label="Target Date (YYYY-MM-DD)" placeholder="e.g. 2025-06-30"
                  onChangeText={onChange} onBlur={onBlur} value={value} error={errors.target_date?.message} />
              )}
            />

            {/* Fixed timing toggle */}
            <View style={s.fixedTimingCard}>
              <TouchableOpacity
                onPress={() => setValue('fixed_timing', !fixedTiming, { shouldValidate: true })}
                activeOpacity={0.85}
                style={s.fixedTimingRow}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.fixedTimingTitle}>Fixed Time Slot</Text>
                  <Text style={s.fixedTimingSub}>Always schedule this goal at the same time each day</Text>
                </View>
                <View style={[s.toggle, fixedTiming && s.toggleOn]}>
                  <View style={[s.toggleThumb, fixedTiming && s.toggleThumbOn]} />
                </View>
              </TouchableOpacity>

              {fixedTiming && (
                <View style={s.fixedTimeInputs}>
                  <View style={s.fixedTimeField}>
                    <Text style={s.fixedTimeLabel}>START</Text>
                    <Controller control={control} name="fixed_start_time"
                      render={({ field: { onChange, onBlur, value } }) => (
                        <TextInput value={value} onChangeText={onChange} onBlur={onBlur}
                          placeholder="07:00" placeholderTextColor="#2e2e48"
                          keyboardType="numbers-and-punctuation" style={s.fixedTimeInput} />
                      )}
                    />
                  </View>
                  <Text style={s.fixedTimeSep}>→</Text>
                  <View style={s.fixedTimeField}>
                    <Text style={s.fixedTimeLabel}>END</Text>
                    <Controller control={control} name="fixed_end_time"
                      render={({ field: { onChange, onBlur, value } }) => (
                        <TextInput value={value} onChangeText={onChange} onBlur={onBlur}
                          placeholder="08:00" placeholderTextColor="#2e2e48"
                          keyboardType="numbers-and-punctuation" style={s.fixedTimeInput} />
                      )}
                    />
                  </View>
                </View>
              )}
              {errors.fixed_start_time && (
                <Text style={s.fixedTimeError}>{errors.fixed_start_time.message}</Text>
              )}
            </View>

            {/* Save button */}
            <TouchableOpacity
              onPress={handleSubmit(onSubmit)}
              disabled={saving}
              style={[s.saveBtn, saving && s.saveBtnDisabled]}
              activeOpacity={0.85}
            >
              {saving
                ? <ActivityIndicator color="#fff" size="small" />
                : <Text style={s.saveBtnText}>{modalMode === 'add' ? 'Save & Generate Plan' : 'Save Changes'}</Text>
              }
            </TouchableOpacity>

            {/* Delete (edit mode only) */}
            {modalMode === 'edit' && editingGoal && (
              <TouchableOpacity
                onPress={async () => { const id = editingGoal.id; closeModal(); await deleteGoal(id); }}
                disabled={saving}
                style={[s.deleteBtn, saving && { opacity: 0.5 }]}
                activeOpacity={0.8}
              >
                <Text style={s.deleteBtnText}>Delete Goal</Text>
              </TouchableOpacity>
            )}

            <View style={{ height: 32 }} />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* Plan Modal */}
      {planGoal && (
        <PlanModal
          goal={planGoal}
          visible={planVisible}
          generating={planGenerating}
          feedback={planFeedback}
          error={planError}
          onFeedbackChange={setPlanFeedback}
          onRegenerate={() => runGeneratePlan(planGoal, planFeedback || undefined)}
          onApprove={approvePlan}
          onClose={closePlan}
          onGenerateFirst={() => runGeneratePlan(planGoal)}
        />
      )}
    </SafeAreaView>
  );
}

// ─── Plan Modal ───────────────────────────────────────────────────────────────

function PlanModal({
  goal, visible, generating, feedback, error,
  onFeedbackChange, onRegenerate, onApprove, onClose, onGenerateFirst,
}: {
  goal: Goal;
  visible: boolean;
  generating: boolean;
  feedback: string;
  error: string;
  onFeedbackChange: (v: string) => void;
  onRegenerate: () => void;
  onApprove: () => void;
  onClose: () => void;
  onGenerateFirst: () => void;
}) {
  const cat = GOAL_CATEGORIES.find(c => c.value === goal.category);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <SafeAreaView style={pm.container}>
        {/* Header */}
        <View style={pm.header}>
          <View style={{ flex: 1 }}>
            <Text style={pm.label}>GOAL PLAN</Text>
            <Text style={pm.title} numberOfLines={2}>{goal.title}</Text>
          </View>
          <TouchableOpacity onPress={onClose} style={pm.closeBtn}>
            <Text style={pm.closeText}>✕</Text>
          </TouchableOpacity>
        </View>

        {/* Status badge */}
        <View style={pm.statusRow}>
          <View style={[pm.statusBadge, goal.plan_approved ? pm.statusApproved : pm.statusPending]}>
            <Text style={[pm.statusText, goal.plan_approved ? { color: '#10b981' } : { color: '#f59e0b' }]}>
              {goal.plan_approved ? '✓ Plan Approved' : '⏳ Awaiting Approval'}
            </Text>
          </View>
          {cat && (
            <View style={[pm.catBadge, { backgroundColor: cat.color + '22' }]}>
              <Text style={{ fontSize: 12 }}>{cat.icon}</Text>
              <Text style={[pm.catText, { color: cat.color }]}>{cat.label}</Text>
            </View>
          )}
        </View>

        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={pm.scrollContent} keyboardShouldPersistTaps="handled">

            {/* Plan content area */}
            {generating ? (
              <View style={pm.loadingBox}>
                <ActivityIndicator color="#7c3aed" size="large" />
                <Text style={pm.loadingTitle}>Generating your plan…</Text>
                <Text style={pm.loadingSub}>AI is analyzing your goal and crafting a personalized strategy</Text>
              </View>
            ) : goal.plan_content ? (
              <PlanContent text={goal.plan_content} />
            ) : (
              <View style={pm.emptyPlan}>
                <Text style={{ fontSize: 40 }}>📋</Text>
                <Text style={pm.emptyTitle}>No plan yet</Text>
                <Text style={pm.emptySub}>Generate a personalized AI plan for this goal</Text>
                <TouchableOpacity onPress={onGenerateFirst} style={pm.generateBtn} activeOpacity={0.85}>
                  <Text style={pm.generateBtnText}>Generate Plan</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Error */}
            {!!error && <Text style={pm.errorText}>{error}</Text>}

            {/* Feedback + Regenerate (only when plan exists) */}
            {goal.plan_content && !generating && (
              <View style={pm.feedbackSection}>
                <Text style={pm.feedbackLabel}>ADJUSTMENTS OR NOTES</Text>
                <TextInput
                  value={feedback}
                  onChangeText={onFeedbackChange}
                  placeholder="e.g. I prefer morning workouts, make it 3 days/week…"
                  placeholderTextColor="#3a3a5a"
                  multiline
                  numberOfLines={3}
                  style={pm.feedbackInput}
                />
                <TouchableOpacity onPress={onRegenerate} style={pm.regenBtn} activeOpacity={0.85}>
                  <Text style={pm.regenBtnText}>↺ Regenerate Plan</Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={{ height: 20 }} />
          </ScrollView>

          {/* Approve button */}
          {goal.plan_content && !generating && (
            <View style={pm.footer}>
              <TouchableOpacity
                onPress={onApprove}
                style={[pm.approveBtn, goal.plan_approved && pm.approveBtnDone]}
                activeOpacity={0.85}
              >
                <Text style={pm.approveBtnText}>
                  {goal.plan_approved ? '✓ Plan Approved — Update' : 'Approve Plan'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

// ─── Plan content renderer (simple markdown-like) ─────────────────────────────

function PlanContent({ text }: { text: string }) {
  const lines = text.split('\n');

  return (
    <View style={pm.planBox}>
      {lines.map((line, i) => {
        if (line.startsWith('## ')) {
          return <Text key={i} style={pm.heading2}>{line.slice(3)}</Text>;
        }
        if (line.startsWith('### ')) {
          return <Text key={i} style={pm.heading3}>{line.slice(4)}</Text>;
        }
        if (line.startsWith('**') && line.endsWith('**')) {
          return <Text key={i} style={pm.bold}>{line.slice(2, -2)}</Text>;
        }
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <View key={i} style={pm.bulletRow}>
              <Text style={pm.bullet}>•</Text>
              <Text style={pm.bulletText}>{line.slice(2)}</Text>
            </View>
          );
        }
        if (line.trim() === '') {
          return <View key={i} style={{ height: 6 }} />;
        }
        return <Text key={i} style={pm.body}>{line}</Text>;
      })}
    </View>
  );
}

// ─── Goal Card ────────────────────────────────────────────────────────────────

function getDaysLeftColor(daysLeft: number): string {
  if (daysLeft < 14) return '#ef4444';
  if (daysLeft < 30) return '#f59e0b';
  return '#10b981';
}

function GoalCard({
  goal, goalMilestones, onEdit, onDelete, onViewPlan, onViewMilestones,
}: { goal: Goal; goalMilestones: Milestone[]; onEdit: (g: Goal) => void; onDelete: (g: Goal) => void; onViewPlan: (g: Goal) => void; onViewMilestones: (g: Goal) => void }) {
  const cat = GOAL_CATEGORIES.find(c => c.value === goal.category);
  const color = cat?.color ?? COLORS.primary;
  const daysLeft = Math.max(0, Math.ceil(
    (new Date(goal.target_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
  ));
  const urgencyColor = getDaysLeftColor(daysLeft);

  const planBadgeColor  = goal.plan_approved ? '#10b981' : goal.plan_content ? '#f59e0b' : '#3a3a5a';
  const planBadgeLabel  = goal.plan_approved ? '✓ Plan Active' : goal.plan_content ? 'Review Plan →' : '+ Generate Plan';

  // Active brain phase
  const PHASE_COLORS: Record<string, string> = { rewiring: '#7c3aed', myelin: '#2563eb', automaticity: '#059669', mastery: '#d97706' };
  const PHASE_ICONS:  Record<string, string> = { rewiring: '⚡', myelin: '🔗', automaticity: '🚀', mastery: '🏆' };
  const activeMilestone = goalMilestones.find(m => m.status !== 'assessed') ?? goalMilestones[goalMilestones.length - 1];
  const phaseColor = activeMilestone ? (PHASE_COLORS[activeMilestone.phase_tag] ?? COLORS.primary) : null;
  const phaseIcon  = activeMilestone ? (PHASE_ICONS[activeMilestone.phase_tag]  ?? '🧠') : null;

  return (
    <TouchableOpacity onPress={() => onEdit(goal)} activeOpacity={0.88} style={s.goalCard}>
      <View style={[s.goalAccentBar, { backgroundColor: color }]} />

      <View style={s.goalBody}>
        <View style={s.goalTitleRow}>
          <View style={[s.goalIconBox, { backgroundColor: `${color}22` }]}>
            <Text style={{ fontSize: 20 }}>{cat?.icon}</Text>
          </View>
          <View style={s.goalTitleBlock}>
            <Text style={s.goalTitle} numberOfLines={1}>{goal.title}</Text>
            <Text style={s.goalHorizon}>{HORIZON_LABEL[goal.horizon]}</Text>
          </View>
          <View style={s.goalMeta}>
            <Text style={s.goalPct}>{goal.progress_percent}%</Text>
            <View style={[s.daysLeftBadge, { backgroundColor: `${urgencyColor}18` }]}>
              <Text style={[s.daysLeftText, { color: urgencyColor }]}>{daysLeft}d left</Text>
            </View>
          </View>
        </View>

        <View style={s.progressBarTrack}>
          <View style={[s.progressBarFill, { width: `${goal.progress_percent}%` as any, backgroundColor: color }]} />
        </View>

        <Text style={s.goalDescription} numberOfLines={2}>{goal.description}</Text>

        {/* Brain phase strip */}
        {activeMilestone && phaseColor && (
          <TouchableOpacity
            onPress={() => onViewMilestones(goal)}
            activeOpacity={0.8}
            style={[s.phaseStrip, { backgroundColor: phaseColor + '14', borderColor: phaseColor + '33' }]}
          >
            <Text style={{ fontSize: 13 }}>{phaseIcon}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[s.phaseStripLabel, { color: phaseColor }]}>
                {activeMilestone.phase_name} · {activeMilestone.phase_tag === 'assessed' ? 'Complete' : activeMilestone.status === 'assessed' ? 'Assessed' : `Phase ${activeMilestone.milestone_number}`}
              </Text>
              {activeMilestone.neuroscience_note && (
                <Text style={s.phaseStripNote} numberOfLines={1}>{activeMilestone.neuroscience_note}</Text>
              )}
            </View>
            <Text style={[s.phaseStripArrow, { color: phaseColor }]}>›</Text>
          </TouchableOpacity>
        )}

        <View style={s.successBox}>
          <Text style={s.successLabel}>SUCCESS LOOKS LIKE</Text>
          <Text style={s.successText}>{goal.success_criteria}</Text>
        </View>

        {/* Plan badge + edit hint row */}
        <View style={s.cardFooter}>
          <TouchableOpacity
            onPress={() => onViewPlan(goal)}
            activeOpacity={0.8}
            style={[s.planBadge, { backgroundColor: planBadgeColor + '18', borderColor: planBadgeColor + '44' }]}
          >
            <Text style={[s.planBadgeText, { color: planBadgeColor }]}>{planBadgeLabel}</Text>
          </TouchableOpacity>
          <Text style={s.editHint}>Tap to edit →</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#08080d' },
  scrollContent: { padding: 20, gap: 24, paddingBottom: 48 },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle: { fontSize: 34, fontWeight: '900', color: '#ffffff', letterSpacing: -1.5 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerBadge: { backgroundColor: '#7c3aed22', borderWidth: 1, borderColor: '#7c3aed44', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  headerBadgeText: { color: '#8b5cf6', fontSize: 13, fontWeight: '700' },
  addBtn: { backgroundColor: '#7c3aed', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
  addBtnText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },

  section: { gap: 14 },
  sectionLabel: { fontSize: 11, fontWeight: '700', color: '#3a3a5a', letterSpacing: 2, textTransform: 'uppercase' },

  goalCard: { flexDirection: 'row', backgroundColor: '#0e0e16', borderWidth: 1, borderColor: '#1c1828', borderRadius: 18, overflow: 'hidden' },
  goalAccentBar: { width: 3 },
  goalBody: { flex: 1, padding: 18, gap: 12 },
  goalTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  goalIconBox: { width: 42, height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  goalTitleBlock: { flex: 1, gap: 2 },
  goalTitle: { color: '#ffffff', fontSize: 16, fontWeight: '700', letterSpacing: -0.3 },
  goalHorizon: { color: '#b0b0cc', fontSize: 12 },
  goalMeta: { alignItems: 'flex-end', gap: 4 },
  goalPct: { color: '#ffffff', fontSize: 16, fontWeight: '800', letterSpacing: -0.5 },
  daysLeftBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  daysLeftText: { fontSize: 11, fontWeight: '700' },
  progressBarTrack: { height: 5, backgroundColor: '#1c1828', borderRadius: 3, overflow: 'hidden' },
  progressBarFill: { height: '100%', borderRadius: 3 },
  goalDescription: { color: '#b0b0cc', fontSize: 13, lineHeight: 19 },
  successBox: { backgroundColor: '#08080d', borderRadius: 12, padding: 12, gap: 4 },
  successLabel: { color: '#3a3a5a', fontSize: 10, fontWeight: '700', letterSpacing: 1.5, textTransform: 'uppercase' },
  successText: { color: '#b0b0cc', fontSize: 13, lineHeight: 18 },
  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  planBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, borderWidth: 1 },
  planBadgeText: { fontSize: 11, fontWeight: '700' },
  editHint: { color: '#2e2e48', fontSize: 11 },

  phaseStrip:      { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, marginTop: 4 },
  phaseStripLabel: { fontSize: 12, fontWeight: '700' },
  phaseStripNote:  { fontSize: 11, color: '#6060a0', marginTop: 1 },
  phaseStripArrow: { fontSize: 18, fontWeight: '600' },

  emptyCard: { backgroundColor: '#0e0e16', borderWidth: 1, borderColor: '#1c1828', borderRadius: 18, padding: 48, alignItems: 'center', gap: 10 },
  emptyIcon: { fontSize: 40, color: '#7c3aed', marginBottom: 4 },
  emptyTitle: { color: '#ffffff', fontSize: 20, fontWeight: '800', letterSpacing: -0.5 },
  emptySubtitle: { color: '#b0b0cc', fontSize: 14, textAlign: 'center', lineHeight: 20 },
  emptyAddBtn: { marginTop: 8, backgroundColor: '#7c3aed', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 14 },
  emptyAddBtnText: { color: '#ffffff', fontSize: 14, fontWeight: '700' },

  modalContainer: { flex: 1, backgroundColor: '#08080d' },
  modalScroll: { padding: 24, paddingTop: 32, gap: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { color: '#ffffff', fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  modalCancel: { color: '#6060a0', fontSize: 15, fontWeight: '600' },

  fieldGroup: { gap: 10 },
  fieldLabel: { color: '#6060a0', fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  chipRow: { flexDirection: 'row', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  chipInactive: { borderColor: '#1c1828', backgroundColor: '#0e0e16' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#6060a0' },
  horizonRow: { flexDirection: 'row', gap: 10 },
  horizonChip: { flex: 1, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#1c1828', backgroundColor: '#0e0e16', gap: 2 },
  horizonChipActive: { borderColor: '#7c3aed', backgroundColor: '#7c3aed18' },
  horizonLabel: { color: '#6060a0', fontSize: 13, fontWeight: '700' },
  horizonLabelActive: { color: '#8b5cf6' },
  horizonSub: { color: '#3a3a5a', fontSize: 11 },

  rebuildOverlay: { flex: 1, backgroundColor: '#000000aa', alignItems: 'center', justifyContent: 'center' },
  rebuildCard: { backgroundColor: '#0e0e16', borderWidth: 1, borderColor: '#1c1828', borderRadius: 20, padding: 36, alignItems: 'center', gap: 16, minWidth: 260 },
  rebuildTitle: { color: '#ffffff', fontSize: 18, fontWeight: '800', letterSpacing: -0.4 },
  rebuildSub: { color: '#b0b0cc', fontSize: 13, textAlign: 'center' },

  saveBtn: { backgroundColor: '#7c3aed', borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 4 },
  saveBtnDisabled: { opacity: 0.6 },
  saveBtnText: { color: '#ffffff', fontSize: 16, fontWeight: '800', letterSpacing: -0.3 },
  deleteBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: '#7f1d1d', backgroundColor: '#1f0a0a' },
  deleteBtnText: { color: '#f87171', fontSize: 15, fontWeight: '700' },

  fixedTimingCard: { backgroundColor: '#0e0e16', borderWidth: 1, borderColor: '#1c1828', borderRadius: 14, overflow: 'hidden' },
  fixedTimingRow: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 },
  fixedTimingTitle: { color: '#ffffff', fontSize: 14, fontWeight: '700' },
  fixedTimingSub: { color: '#6060a0', fontSize: 12, lineHeight: 17 },
  toggle: { width: 44, height: 26, borderRadius: 13, backgroundColor: '#1c1828', justifyContent: 'center', paddingHorizontal: 3 },
  toggleOn: { backgroundColor: '#7c3aed' },
  toggleThumb: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#3a3a5a' },
  toggleThumbOn: { backgroundColor: '#ffffff', alignSelf: 'flex-end' },
  fixedTimeInputs: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: 14, paddingBottom: 14 },
  fixedTimeField: { flex: 1, gap: 5 },
  fixedTimeLabel: { color: '#6060a0', fontSize: 10, fontWeight: '700', letterSpacing: 1.5 },
  fixedTimeInput: { backgroundColor: '#0a0a12', borderWidth: 1, borderColor: '#1c1828', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, color: '#ffffff', fontSize: 18, fontWeight: '700', textAlign: 'center', letterSpacing: 2 },
  fixedTimeSep: { color: '#3a3a5a', fontSize: 16, paddingBottom: 10 },
  fixedTimeError: { color: '#f87171', fontSize: 12, paddingHorizontal: 14, paddingBottom: 10 },
});

// ─── Milestone modal styles ───────────────────────────────────────────────────

const ms = StyleSheet.create({
  emptyCard:      { alignItems: 'center', gap: 10, padding: 40, backgroundColor: '#0e0e16', borderRadius: 16, borderWidth: 1, borderColor: '#1c1828' },
  card:           { backgroundColor: '#0e0e16', borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  cardHeader:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14 },
  phaseLeft:      { flexDirection: 'row', alignItems: 'center', gap: 10 },
  phaseTag:       { fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  phaseName:      { color: '#fff', fontSize: 16, fontWeight: '800', marginTop: 2 },
  statusBadge:    { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  statusText:     { fontSize: 11, fontWeight: '700' },
  cardBody:       { padding: 14, gap: 12 },
  neuroNote:      { color: '#a0a0c0', fontSize: 13, lineHeight: 19 },
  progressRow:    { flexDirection: 'row', justifyContent: 'space-between' },
  progressLabel:  { color: '#6060a0', fontSize: 11, fontWeight: '600' },
  progressTrack:  { height: 6, backgroundColor: '#1c1828', borderRadius: 3, overflow: 'hidden' },
  progressFill:   { height: 6, borderRadius: 3 },
  dateRow:        { flexDirection: 'row', justifyContent: 'space-between' },
  dateLabel:      { color: '#3a3a5a', fontSize: 11 },
  assessmentBox:  { backgroundColor: '#08080d', borderRadius: 12, padding: 12, gap: 10 },
  scoreRow:       { flexDirection: 'row', gap: 24 },
  scoreItem:      { alignItems: 'center' },
  scoreVal:       { fontSize: 22, fontWeight: '900' },
  scoreKey:       { color: '#6060a0', fontSize: 11, fontWeight: '600', marginTop: 2 },
  brainInsight:   { color: '#e0e0f0', fontSize: 13, lineHeight: 19, fontStyle: 'italic' },
  aiAssessment:   { color: '#a0a0c0', fontSize: 13, lineHeight: 19 },
  guidanceBox:    { gap: 4 },
  guidanceTitle:  { color: '#6060a0', fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  guidanceItem:   { color: '#c0c0e0', fontSize: 13, lineHeight: 19 },
});

// ─── Plan modal styles ────────────────────────────────────────────────────────

const pm = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#08080d' },
  header: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12, gap: 12 },
  label: { color: '#6060a0', fontSize: 10, fontWeight: '700', letterSpacing: 2, marginBottom: 2 },
  title: { color: '#ffffff', fontSize: 22, fontWeight: '800', letterSpacing: -0.5, lineHeight: 28 },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#1c1828', alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  closeText: { color: '#6060a0', fontSize: 13, fontWeight: '700' },

  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingBottom: 16 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  statusApproved: { backgroundColor: '#10b98118' },
  statusPending: { backgroundColor: '#f59e0b18' },
  statusText: { fontSize: 12, fontWeight: '700' },
  catBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  catText: { fontSize: 11, fontWeight: '700' },

  scrollContent: { padding: 20, paddingTop: 4, gap: 16, paddingBottom: 24 },

  loadingBox: { backgroundColor: '#0e0e16', borderWidth: 1, borderColor: '#1c1828', borderRadius: 18, padding: 48, alignItems: 'center', gap: 16 },
  loadingTitle: { color: '#ffffff', fontSize: 18, fontWeight: '800', letterSpacing: -0.4 },
  loadingSub: { color: '#6060a0', fontSize: 13, textAlign: 'center', lineHeight: 19 },

  emptyPlan: { backgroundColor: '#0e0e16', borderWidth: 1, borderColor: '#1c1828', borderRadius: 18, padding: 48, alignItems: 'center', gap: 12 },
  emptyTitle: { color: '#ffffff', fontSize: 18, fontWeight: '800' },
  emptySub: { color: '#6060a0', fontSize: 13, textAlign: 'center' },
  generateBtn: { backgroundColor: '#7c3aed', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 14, marginTop: 4 },
  generateBtnText: { color: '#ffffff', fontSize: 14, fontWeight: '700' },

  planBox: { backgroundColor: '#0e0e16', borderWidth: 1, borderColor: '#1c1828', borderRadius: 18, padding: 20, gap: 4 },
  heading2: { color: '#ffffff', fontSize: 17, fontWeight: '800', letterSpacing: -0.3, marginTop: 12, marginBottom: 4 },
  heading3: { color: '#a78bfa', fontSize: 14, fontWeight: '700', marginTop: 8, marginBottom: 2 },
  bold: { color: '#e0e0f0', fontSize: 13, fontWeight: '700' },
  body: { color: '#b0b0cc', fontSize: 13, lineHeight: 20 },
  bulletRow: { flexDirection: 'row', gap: 8 },
  bullet: { color: '#7c3aed', fontSize: 13, lineHeight: 20, width: 12 },
  bulletText: { color: '#b0b0cc', fontSize: 13, lineHeight: 20, flex: 1 },

  errorText: { color: '#f87171', fontSize: 13, textAlign: 'center', padding: 12 },

  feedbackSection: { gap: 10 },
  feedbackLabel: { color: '#6060a0', fontSize: 10, fontWeight: '700', letterSpacing: 2 },
  feedbackInput: {
    backgroundColor: '#0e0e16', borderWidth: 1, borderColor: '#1c1828', borderRadius: 14,
    padding: 14, color: '#ffffff', fontSize: 13, lineHeight: 19, minHeight: 80,
    textAlignVertical: 'top',
  },
  regenBtn: { backgroundColor: '#1c1828', borderRadius: 14, paddingVertical: 13, alignItems: 'center', borderWidth: 1, borderColor: '#2a2a44' },
  regenBtnText: { color: '#a78bfa', fontSize: 14, fontWeight: '700' },

  footer: { padding: 20, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#1c1828' },
  approveBtn: { backgroundColor: '#7c3aed', borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  approveBtnDone: { backgroundColor: '#10b98133', borderWidth: 1, borderColor: '#10b98155' },
  approveBtnText: { color: '#ffffff', fontSize: 16, fontWeight: '800', letterSpacing: -0.3 },
});

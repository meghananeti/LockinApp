import { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useOnboardingStore } from '@/store/onboardingStore';
import { DAYS_OF_WEEK } from '@/constants';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { StepHeader } from '@/components/onboarding/StepHeader';
import { Routine, RoutineFrequency } from '@/types';

const schema = z.object({
  wake_time:        z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format'),
  sleep_time:       z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format'),
  work_start:       z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format'),
  work_end:         z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format'),
  commute_minutes:  z.coerce.number().min(0).max(180),
  meal_prep:        z.enum(['cook', 'order', 'both']),
});
type LifestyleForm = z.infer<typeof schema>;

const FREQ_OPTIONS: { value: RoutineFrequency; label: string }[] = [
  { value: 'daily',    label: 'Daily'    },
  { value: 'weekdays', label: 'Weekdays' },
  { value: 'weekends', label: 'Weekends' },
  { value: 'weekly',   label: 'Weekly'   },
];

const FREQ_COLOR: Record<RoutineFrequency, string> = {
  daily:    '#8b5cf6',
  weekdays: '#3b82f6',
  weekends: '#10b981',
  weekly:   '#f59e0b',
};

const DURATION_PRESETS = [15, 30, 45, 60, 90];

export default function LifestyleScreen() {
  const router = useRouter();
  const { lifestyle, setLifestyle } = useOnboardingStore();

  const { control, handleSubmit, watch, setValue, formState: { errors } } = useForm<LifestyleForm>({
    resolver: zodResolver(schema),
    defaultValues: {
      wake_time:       lifestyle.wake_time       ?? '06:00',
      sleep_time:      lifestyle.sleep_time      ?? '22:30',
      work_start:      lifestyle.work_start      ?? '09:00',
      work_end:        lifestyle.work_end        ?? '17:00',
      commute_minutes: lifestyle.commute_minutes ?? 0,
      meal_prep:       (lifestyle.meal_prep as 'cook' | 'order' | 'both') ?? 'cook',
    },
  });

  const [workDays, setWorkDays] = [lifestyle.work_days ?? [1,2,3,4,5], (days: number[]) => setLifestyle({ work_days: days })];
  const [restDays, setRestDays] = [lifestyle.rest_days ?? [0],         (days: number[]) => setLifestyle({ rest_days: days })];

  // ── Routines state ──
  const [routines,      setRoutines]      = useState<Routine[]>(lifestyle.routines ?? []);
  const [showAddForm,   setShowAddForm]   = useState(false);
  const [newTitle,      setNewTitle]      = useState('');
  const [newDuration,   setNewDuration]   = useState('30');
  const [newFreq,       setNewFreq]       = useState<RoutineFrequency>('daily');
  const [routineErr,    setRoutineErr]    = useState('');

  const mealPrep = watch('meal_prep');

  const toggleDay = (day: number, current: number[], setter: (d: number[]) => void) => {
    setter(current.includes(day) ? current.filter(d => d !== day) : [...current, day]);
  };

  const addRoutine = () => {
    const t = newTitle.trim();
    const d = parseInt(newDuration, 10);
    if (!t)       { setRoutineErr('Add a title'); return; }
    if (!d || d < 1) { setRoutineErr('Enter a valid duration'); return; }
    const updated = [...routines, { id: Date.now().toString(), title: t, duration_minutes: d, frequency: newFreq }];
    setRoutines(updated);
    setNewTitle(''); setNewDuration('30'); setNewFreq('daily');
    setRoutineErr(''); setShowAddForm(false);
  };

  const removeRoutine = (id: string) => setRoutines(prev => prev.filter(r => r.id !== id));

  const onSubmit = (data: LifestyleForm) => {
    setLifestyle({
      ...data,
      has_commute: data.commute_minutes > 0,
      work_days:   workDays,
      rest_days:   restDays,
      timezone:    Intl.DateTimeFormat().resolvedOptions().timeZone,
      routines:    routines.length > 0 ? routines : undefined,
    });
    router.push('/(onboarding)/preview');
  };

  return (
    <View className="flex-1 bg-surface">
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 56, gap: 24 }} keyboardShouldPersistTaps="handled">
        <StepHeader
          step={2}
          total={3}
          title="Your daily life"
          subtitle="Help us understand your schedule so we can fit your goals in realistically."
        />

        {/* Sleep */}
        <Card>
          <Text className="text-white font-bold text-base mb-4">Sleep Schedule</Text>
          <View className="flex-row gap-4">
            <View className="flex-1">
              <Controller control={control} name="wake_time"
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input label="Wake up" placeholder="06:00" onChangeText={onChange} onBlur={onBlur} value={value} error={errors.wake_time?.message} />
                )}
              />
            </View>
            <View className="flex-1">
              <Controller control={control} name="sleep_time"
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input label="Bedtime" placeholder="22:30" onChangeText={onChange} onBlur={onBlur} value={value} error={errors.sleep_time?.message} />
                )}
              />
            </View>
          </View>
        </Card>

        {/* Work */}
        <Card>
          <Text className="text-white font-bold text-base mb-4">Work / Study Hours</Text>
          <View className="flex-row gap-4 mb-4">
            <View className="flex-1">
              <Controller control={control} name="work_start"
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input label="Start" placeholder="09:00" onChangeText={onChange} onBlur={onBlur} value={value} error={errors.work_start?.message} />
                )}
              />
            </View>
            <View className="flex-1">
              <Controller control={control} name="work_end"
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input label="End" placeholder="17:00" onChangeText={onChange} onBlur={onBlur} value={value} error={errors.work_end?.message} />
                )}
              />
            </View>
          </View>

          <Text className="text-gray-300 text-sm font-medium mb-2">Work days</Text>
          <View className="flex-row gap-2 flex-wrap">
            {DAYS_OF_WEEK.map((day, i) => (
              <TouchableOpacity
                key={i}
                onPress={() => toggleDay(i, workDays, setWorkDays)}
                className={`w-10 h-10 rounded-full items-center justify-center border ${
                  workDays.includes(i) ? 'bg-primary-600 border-primary-600' : 'bg-card border-border'
                }`}
              >
                <Text className={`text-xs font-bold ${workDays.includes(i) ? 'text-white' : 'text-gray-400'}`}>
                  {day[0]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </Card>

        {/* Commute */}
        <Card>
          <Controller control={control} name="commute_minutes"
            render={({ field: { onChange, onBlur, value } }) => (
              <Input
                label="Daily commute (minutes one-way, 0 if remote)"
                placeholder="0"
                keyboardType="numeric"
                onChangeText={onChange}
                onBlur={onBlur}
                value={String(value ?? '')}
                error={errors.commute_minutes?.message}
              />
            )}
          />
        </Card>

        {/* Meals */}
        <Card>
          <Text className="text-white font-bold text-base mb-3">Meal Prep Style</Text>
          <View className="flex-row gap-3">
            {(['cook', 'order', 'both'] as const).map((opt) => (
              <TouchableOpacity
                key={opt}
                onPress={() => setValue('meal_prep', opt)}
                className={`flex-1 py-3 rounded-xl border items-center ${
                  mealPrep === opt ? 'border-primary-600 bg-primary-600/20' : 'border-border bg-card'
                }`}
              >
                <Text style={{ fontSize: 20 }}>{opt === 'cook' ? '🍳' : opt === 'order' ? '🛵' : '🔀'}</Text>
                <Text className={`text-xs mt-1 font-medium ${mealPrep === opt ? 'text-primary-300' : 'text-gray-400'}`}>
                  {opt === 'cook' ? 'I cook' : opt === 'order' ? 'Order out' : 'Mixed'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </Card>

        {/* Rest days */}
        <Card>
          <Text className="text-white font-bold text-base mb-2">Preferred Rest Days</Text>
          <Text className="text-gray-400 text-sm mb-3">Days with minimal goal tasks</Text>
          <View className="flex-row gap-2 flex-wrap">
            {DAYS_OF_WEEK.map((day, i) => (
              <TouchableOpacity
                key={i}
                onPress={() => toggleDay(i, restDays, setRestDays)}
                className={`w-10 h-10 rounded-full items-center justify-center border ${
                  restDays.includes(i) ? 'bg-green-600 border-green-600' : 'bg-card border-border'
                }`}
              >
                <Text className={`text-xs font-bold ${restDays.includes(i) ? 'text-white' : 'text-gray-400'}`}>
                  {day[0]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </Card>

        {/* ── Daily Routines & Chores ── */}
        <View style={rs.section}>
          <View style={rs.sectionHeader}>
            <View>
              <Text style={rs.sectionTitle}>Daily Routines & Chores</Text>
              <Text style={rs.sectionSub}>The AI will schedule around these automatically.</Text>
            </View>
            {!showAddForm && (
              <TouchableOpacity onPress={() => setShowAddForm(true)} style={rs.addBtn} activeOpacity={0.8}>
                <Text style={rs.addBtnText}>+ Add</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Existing routines */}
          {routines.map(r => (
            <View key={r.id} style={rs.routineRow}>
              <View style={[rs.freqDot, { backgroundColor: FREQ_COLOR[r.frequency] }]} />
              <View style={{ flex: 1 }}>
                <Text style={rs.routineTitle} numberOfLines={1}>{r.title}</Text>
                <Text style={rs.routineMeta}>{r.duration_minutes}min · {FREQ_OPTIONS.find(f => f.value === r.frequency)?.label}</Text>
              </View>
              <TouchableOpacity onPress={() => removeRoutine(r.id)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Text style={rs.deleteX}>✕</Text>
              </TouchableOpacity>
            </View>
          ))}

          {routines.length === 0 && !showAddForm && (
            <TouchableOpacity onPress={() => setShowAddForm(true)} style={rs.emptyBtn} activeOpacity={0.75}>
              <Text style={rs.emptyBtnText}>+ Add routines (cooking, gym, commute…)</Text>
            </TouchableOpacity>
          )}

          {/* Inline add form */}
          {showAddForm && (
            <View style={rs.addForm}>
              <TextInput
                value={newTitle}
                onChangeText={t => { setNewTitle(t); setRoutineErr(''); }}
                placeholder="e.g. Cook dinner, Morning gym…"
                placeholderTextColor="#2e2e48"
                style={rs.input}
                autoFocus
              />

              <Text style={rs.fieldLabel}>DURATION</Text>
              <View style={rs.durationRow}>
                {DURATION_PRESETS.map(d => (
                  <TouchableOpacity
                    key={d}
                    onPress={() => setNewDuration(String(d))}
                    style={[rs.durationChip, String(d) === newDuration && rs.durationChipActive]}
                    activeOpacity={0.75}
                  >
                    <Text style={[rs.durationText, String(d) === newDuration && rs.durationTextActive]}>
                      {d}m
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput
                value={newDuration}
                onChangeText={t => setNewDuration(t.replace(/[^0-9]/g, ''))}
                placeholder="Custom minutes"
                placeholderTextColor="#2e2e48"
                keyboardType="number-pad"
                style={rs.input}
              />

              <Text style={rs.fieldLabel}>FREQUENCY</Text>
              <View style={rs.freqRow}>
                {FREQ_OPTIONS.map(opt => {
                  const active = newFreq === opt.value;
                  const color  = FREQ_COLOR[opt.value];
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      onPress={() => setNewFreq(opt.value)}
                      style={[rs.freqChip, active ? { borderColor: color, backgroundColor: `${color}18` } : rs.freqChipOff]}
                      activeOpacity={0.75}
                    >
                      <Text style={[rs.freqLabel, active && { color }]}>{opt.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {routineErr ? <Text style={rs.errText}>{routineErr}</Text> : null}

              <View style={rs.formActions}>
                <TouchableOpacity onPress={() => { setShowAddForm(false); setRoutineErr(''); }} style={rs.cancelBtn} activeOpacity={0.75}>
                  <Text style={rs.cancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={addRoutine} style={rs.confirmBtn} activeOpacity={0.85}>
                  <Text style={rs.confirmText}>Add Routine</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>

        <View className="h-4" />
      </ScrollView>

      <View className="px-6 pb-10 pt-4 border-t border-border">
        <Button title="Preview My Schedule" onPress={handleSubmit(onSubmit)} size="lg" />
      </View>
    </View>
  );
}

const rs = StyleSheet.create({
  section: {
    backgroundColor: '#0e0e16', borderWidth: 1, borderColor: '#1c1828',
    borderRadius: 16, padding: 18, gap: 12,
  },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  sectionTitle: { color: '#ffffff', fontSize: 15, fontWeight: '700' },
  sectionSub: { color: '#6060a0', fontSize: 12, marginTop: 2 },
  addBtn: { backgroundColor: '#7c3aed', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20 },
  addBtnText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },

  routineRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: '#08080d', borderRadius: 12, padding: 12,
    borderWidth: 1, borderColor: '#1c1828',
  },
  freqDot: { width: 8, height: 8, borderRadius: 4, flexShrink: 0 },
  routineTitle: { color: '#ffffff', fontSize: 14, fontWeight: '600' },
  routineMeta: { color: '#6060a0', fontSize: 12, marginTop: 1 },
  deleteX: { color: '#3a3a5a', fontSize: 16, paddingLeft: 4 },

  emptyBtn: {
    borderWidth: 1, borderColor: '#1c1828', borderStyle: 'dashed',
    borderRadius: 12, paddingVertical: 14, alignItems: 'center',
  },
  emptyBtnText: { color: '#3a3a5a', fontSize: 13, fontWeight: '600' },

  addForm: { gap: 12 },
  input: {
    backgroundColor: '#08080d', borderWidth: 1, borderColor: '#1c1828',
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12,
    color: '#ffffff', fontSize: 15, fontWeight: '500',
  },
  fieldLabel: { color: '#6060a0', fontSize: 10, fontWeight: '700', letterSpacing: 1.5 },

  durationRow: { flexDirection: 'row', gap: 8 },
  durationChip: {
    flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center',
    borderWidth: 1, borderColor: '#1c1828', backgroundColor: '#08080d',
  },
  durationChipActive: { borderColor: '#7c3aed', backgroundColor: '#7c3aed18' },
  durationText: { color: '#6060a0', fontSize: 13, fontWeight: '700' },
  durationTextActive: { color: '#8b5cf6' },

  freqRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  freqChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  freqChipOff: { borderColor: '#1c1828', backgroundColor: '#08080d' },
  freqLabel: { color: '#6060a0', fontSize: 13, fontWeight: '700' },

  errText: { color: '#f87171', fontSize: 13 },
  formActions: { flexDirection: 'row', gap: 10 },
  cancelBtn: {
    flex: 1, paddingVertical: 13, borderRadius: 12, alignItems: 'center',
    borderWidth: 1, borderColor: '#1c1828',
  },
  cancelText: { color: '#6060a0', fontSize: 14, fontWeight: '600' },
  confirmBtn: {
    flex: 2, paddingVertical: 13, borderRadius: 12, alignItems: 'center',
    backgroundColor: '#7c3aed',
  },
  confirmText: { color: '#ffffff', fontSize: 14, fontWeight: '800' },
});

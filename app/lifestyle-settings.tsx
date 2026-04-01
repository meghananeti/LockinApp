import { useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  TextInput, StyleSheet, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/store/authStore';
import { supabase } from '@/lib/supabase';
import { DAYS_OF_WEEK } from '@/constants';

// ─── Constants ────────────────────────────────────────────────────────────────

const MEAL_OPTIONS = [
  { value: 'cook',  label: 'I cook',    icon: '🍳' },
  { value: 'order', label: 'Order out', icon: '🛵' },
  { value: 'both',  label: 'Mixed',     icon: '🔀' },
] as const;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function isValidTime(t: string) {
  return /^\d{2}:\d{2}$/.test(t);
}

// ─── Section components ───────────────────────────────────────────────────────

function SectionCard({ title, subtitle, children }: {
  title: string; subtitle?: string; children: React.ReactNode;
}) {
  return (
    <View style={s.sectionCard}>
      <View style={{ gap: 2 }}>
        <Text style={s.sectionTitle}>{title}</Text>
        {subtitle && <Text style={s.sectionSub}>{subtitle}</Text>}
      </View>
      {children}
    </View>
  );
}

function FieldLabel({ label }: { label: string }) {
  return <Text style={s.fieldLabel}>{label}</Text>;
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function LifestyleSettingsScreen() {
  const router = useRouter();
  const { user, setUser } = useAuthStore();

  // ── Local state (pre-filled from user profile) ──
  const [wakeTime,       setWakeTime]       = useState(user?.wake_time   ?? '06:00');
  const [sleepTime,      setSleepTime]      = useState(user?.sleep_time  ?? '22:30');
  const [workStart,      setWorkStart]      = useState(user?.work_start  ?? '09:00');
  const [workEnd,        setWorkEnd]        = useState(user?.work_end    ?? '17:00');
  const [workDays,       setWorkDays]       = useState<number[]>(user?.work_days  ?? [1,2,3,4,5]);
  const [restDays,       setRestDays]       = useState<number[]>(user?.rest_days ?? []);
  const [commute,        setCommute]        = useState(String(user?.commute_minutes ?? 0));
  const [mealPrep,       setMealPrep]       = useState<'cook' | 'order' | 'both'>(user?.meal_prep ?? 'cook');
  const [saving,         setSaving]         = useState(false);

  const toggleDay = (day: number, current: number[], setter: (d: number[]) => void) => {
    setter(current.includes(day) ? current.filter(d => d !== day) : [...current, day]);
  };

  const validate = (): string | null => {
    if (!isValidTime(wakeTime))  return 'Wake time must be HH:MM';
    if (!isValidTime(sleepTime)) return 'Bedtime must be HH:MM';
    if (!isValidTime(workStart)) return 'Work start must be HH:MM';
    if (!isValidTime(workEnd))   return 'Work end must be HH:MM';
    const c = parseInt(commute, 10);
    if (isNaN(c) || c < 0 || c > 180) return 'Commute must be 0–180 minutes';
    return null;
  };

  const save = async () => {
    const err = validate();
    if (err) { Alert.alert('Invalid Input', err); return; }

    setSaving(true);
    const commuteMin = parseInt(commute, 10);
    const updates = {
      wake_time:       wakeTime,
      sleep_time:      sleepTime,
      work_start:      workStart,
      work_end:        workEnd,
      work_days:       workDays,
      has_commute:     commuteMin > 0,
      commute_minutes: commuteMin,
      meal_prep:       mealPrep,
      rest_days:       restDays,
      timezone:        Intl.DateTimeFormat().resolvedOptions().timeZone,
    };

    const { error } = await supabase.from('users').update(updates).eq('id', user!.id);
    setSaving(false);

    if (error) {
      Alert.alert('Error', error.message);
      return;
    }

    setUser({ ...user!, ...updates });
    router.back();
  };

  return (
    <SafeAreaView style={s.safeArea}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">

        {/* Header */}
        <View style={s.topBar}>
          <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7}>
            <Text style={s.backText}>← Back</Text>
          </TouchableOpacity>
        </View>

        <Text style={s.screenTitle}>Lifestyle</Text>
        <Text style={s.screenSub}>These details help the AI build a schedule that fits your real life.</Text>

        {/* Sleep */}
        <SectionCard title="Sleep Schedule">
          <View style={s.timeRow}>
            <View style={s.timeField}>
              <FieldLabel label="WAKE UP" />
              <TextInput
                value={wakeTime}
                onChangeText={setWakeTime}
                placeholder="06:00"
                placeholderTextColor="#2e2e48"
                keyboardType="numbers-and-punctuation"
                style={s.timeInput}
              />
            </View>
            <Text style={s.timeSep}>→</Text>
            <View style={s.timeField}>
              <FieldLabel label="BEDTIME" />
              <TextInput
                value={sleepTime}
                onChangeText={setSleepTime}
                placeholder="22:30"
                placeholderTextColor="#2e2e48"
                keyboardType="numbers-and-punctuation"
                style={s.timeInput}
              />
            </View>
          </View>
          <Text style={s.hint}>Use 24h format, e.g. 06:00 or 22:30</Text>
        </SectionCard>

        {/* Work */}
        <SectionCard title="Work / Study Hours">
          <View style={s.timeRow}>
            <View style={s.timeField}>
              <FieldLabel label="START" />
              <TextInput
                value={workStart}
                onChangeText={setWorkStart}
                placeholder="09:00"
                placeholderTextColor="#2e2e48"
                keyboardType="numbers-and-punctuation"
                style={s.timeInput}
              />
            </View>
            <Text style={s.timeSep}>→</Text>
            <View style={s.timeField}>
              <FieldLabel label="END" />
              <TextInput
                value={workEnd}
                onChangeText={setWorkEnd}
                placeholder="17:00"
                placeholderTextColor="#2e2e48"
                keyboardType="numbers-and-punctuation"
                style={s.timeInput}
              />
            </View>
          </View>

          <FieldLabel label="WORK DAYS" />
          <View style={s.dayRow}>
            {DAYS_OF_WEEK.map((day, i) => (
              <TouchableOpacity
                key={i}
                onPress={() => toggleDay(i, workDays, setWorkDays)}
                style={[s.dayBtn, workDays.includes(i) && s.dayBtnActive]}
                activeOpacity={0.75}
              >
                <Text style={[s.dayBtnText, workDays.includes(i) && s.dayBtnTextActive]}>
                  {day[0]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </SectionCard>

        {/* Commute */}
        <SectionCard title="Commute" subtitle="One-way minutes. Enter 0 if remote.">
          <TextInput
            value={commute}
            onChangeText={t => setCommute(t.replace(/[^0-9]/g, ''))}
            placeholder="0"
            placeholderTextColor="#2e2e48"
            keyboardType="number-pad"
            style={s.input}
          />
        </SectionCard>

        {/* Meal prep */}
        <SectionCard title="Meal Prep Style">
          <View style={s.mealRow}>
            {MEAL_OPTIONS.map(opt => (
              <TouchableOpacity
                key={opt.value}
                onPress={() => setMealPrep(opt.value)}
                style={[s.mealChip, mealPrep === opt.value && s.mealChipActive]}
                activeOpacity={0.75}
              >
                <Text style={{ fontSize: 22 }}>{opt.icon}</Text>
                <Text style={[s.mealLabel, mealPrep === opt.value && s.mealLabelActive]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </SectionCard>

        {/* Rest days */}
        <SectionCard title="Preferred Rest Days" subtitle="Days with minimal goal tasks scheduled.">
          <View style={s.dayRow}>
            {DAYS_OF_WEEK.map((day, i) => (
              <TouchableOpacity
                key={i}
                onPress={() => toggleDay(i, restDays, setRestDays)}
                style={[s.dayBtn, restDays.includes(i) && s.dayBtnRest]}
                activeOpacity={0.75}
              >
                <Text style={[s.dayBtnText, restDays.includes(i) && s.dayBtnTextActive]}>
                  {day[0]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </SectionCard>

        {/* Routines link */}
        <TouchableOpacity
          onPress={() => router.push('/routines' as any)}
          style={s.routinesLink}
          activeOpacity={0.8}
        >
          <View>
            <Text style={s.routinesLinkTitle}>Daily Routines & Chores</Text>
            <Text style={s.routinesLinkSub}>
              {(user?.routines?.length ?? 0) > 0
                ? `${user!.routines!.length} routine${user!.routines!.length === 1 ? '' : 's'} saved`
                : 'None saved — add them so AI schedules around them'}
            </Text>
          </View>
          <Text style={s.routinesLinkArrow}>›</Text>
        </TouchableOpacity>

        <View style={{ height: 32 }} />
      </ScrollView>

      {/* Save button */}
      <View style={s.footer}>
        <TouchableOpacity onPress={save} disabled={saving} style={s.saveBtn} activeOpacity={0.85}>
          {saving
            ? <ActivityIndicator color="#fff" size="small" />
            : <Text style={s.saveBtnText}>Save Changes</Text>}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#08080d' },
  scroll: { padding: 20, gap: 20, paddingBottom: 20 },

  topBar: { flexDirection: 'row', alignItems: 'center' },
  backText: { color: '#8b5cf6', fontSize: 15, fontWeight: '600' },

  screenTitle: { fontSize: 32, fontWeight: '900', color: '#ffffff', letterSpacing: -1.2, marginTop: 4 },
  screenSub: { color: '#b0b0cc', fontSize: 14, lineHeight: 20, marginTop: -4 },

  sectionCard: {
    backgroundColor: '#0e0e16', borderWidth: 1, borderColor: '#1c1828',
    borderRadius: 18, padding: 18, gap: 14,
  },
  sectionTitle: { color: '#ffffff', fontSize: 15, fontWeight: '700' },
  sectionSub: { color: '#6060a0', fontSize: 12 },

  fieldLabel: { color: '#6060a0', fontSize: 10, fontWeight: '700', letterSpacing: 1.5 },
  hint: { color: '#3a3a5a', fontSize: 11 },

  timeRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  timeField: { flex: 1, gap: 6 },
  timeSep: { color: '#3a3a5a', fontSize: 18, paddingBottom: 12 },
  timeInput: {
    backgroundColor: '#0a0a12', borderWidth: 1, borderColor: '#1c1828', borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 12, color: '#ffffff',
    fontSize: 20, fontWeight: '700', textAlign: 'center', letterSpacing: 2,
  },

  input: {
    backgroundColor: '#0a0a12', borderWidth: 1, borderColor: '#1c1828', borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 13, color: '#ffffff', fontSize: 16, fontWeight: '500',
  },

  dayRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  dayBtn: {
    width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: '#1c1828', backgroundColor: '#0a0a12',
  },
  dayBtnActive: { backgroundColor: '#7c3aed', borderColor: '#7c3aed' },
  dayBtnRest:   { backgroundColor: '#065f46', borderColor: '#065f46' },
  dayBtnText:      { color: '#6060a0', fontSize: 12, fontWeight: '700' },
  dayBtnTextActive: { color: '#ffffff' },

  mealRow: { flexDirection: 'row', gap: 10 },
  mealChip: {
    flex: 1, paddingVertical: 14, borderRadius: 14, alignItems: 'center', gap: 6,
    borderWidth: 1, borderColor: '#1c1828', backgroundColor: '#0a0a12',
  },
  mealChipActive: { borderColor: '#7c3aed', backgroundColor: '#7c3aed18' },
  mealLabel: { color: '#6060a0', fontSize: 12, fontWeight: '600' },
  mealLabelActive: { color: '#a78bfa' },

  routinesLink: {
    backgroundColor: '#0e0e16', borderWidth: 1, borderColor: '#1c1828',
    borderRadius: 18, padding: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  routinesLinkTitle: { color: '#ffffff', fontSize: 15, fontWeight: '700' },
  routinesLinkSub: { color: '#6060a0', fontSize: 12, marginTop: 3 },
  routinesLinkArrow: { color: '#444466', fontSize: 22 },

  footer: { padding: 20, paddingBottom: 32, borderTopWidth: 1, borderTopColor: '#1c1828' },
  saveBtn: {
    backgroundColor: '#7c3aed', borderRadius: 14, paddingVertical: 16,
    alignItems: 'center',
  },
  saveBtnText: { color: '#ffffff', fontSize: 16, fontWeight: '800', letterSpacing: -0.3 },
});

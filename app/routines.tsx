import { useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  Modal, StyleSheet, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/store/authStore';
import { supabase } from '@/lib/supabase';
import { Routine, RoutineFrequency } from '@/types';

// ─── Constants ────────────────────────────────────────────────────────────────

const FREQ_OPTIONS: { value: RoutineFrequency; label: string; sub: string }[] = [
  { value: 'daily',    label: 'Every day',  sub: 'Mon – Sun'   },
  { value: 'weekdays', label: 'Weekdays',   sub: 'Mon – Fri'   },
  { value: 'weekends', label: 'Weekends',   sub: 'Sat & Sun'   },
  { value: 'weekly',   label: 'Weekly',     sub: 'Once a week' },
];

const FREQ_COLOR: Record<RoutineFrequency, string> = {
  daily:    '#8b5cf6',
  weekdays: '#3b82f6',
  weekends: '#10b981',
  weekly:   '#f59e0b',
};

function fmtDuration(min: number): string {
  if (min < 60) return `${min}min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}min`;
}

// ─── Add/Edit Modal ───────────────────────────────────────────────────────────

function RoutineModal({
  visible, initial, onSave, onDelete, onClose,
}: {
  visible: boolean;
  initial?: Routine;
  onSave: (r: Routine) => Promise<void>;
  onDelete?: () => Promise<void>;
  onClose: () => void;
}) {
  const [title,    setTitle]    = useState(initial?.title    ?? '');
  const [duration, setDuration] = useState(String(initial?.duration_minutes ?? 30));
  const [freq,     setFreq]     = useState<RoutineFrequency>(initial?.frequency ?? 'daily');
  const [saving,   setSaving]   = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [err,      setErr]      = useState('');

  const save = async () => {
    const t = title.trim();
    const d = parseInt(duration, 10);
    if (!t)       { setErr('Add a title');              return; }
    if (!d || d < 1) { setErr('Enter a valid duration'); return; }
    setErr('');
    setSaving(true);
    await onSave({
      id:                 initial?.id ?? Date.now().toString(),
      title:              t,
      duration_minutes:   d,
      frequency:          freq,
    });
    setSaving(false);
    onClose();
  };

  const handleDelete = async () => {
    if (!onDelete) return;
    setDeleting(true);
    await onDelete();
    setDeleting(false);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <SafeAreaView style={ms.container}>
        <ScrollView contentContainerStyle={ms.scroll} keyboardShouldPersistTaps="handled">

          <View style={ms.header}>
            <Text style={ms.title}>{initial ? 'Edit Routine' : 'New Routine'}</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={ms.cancel}>Cancel</Text>
            </TouchableOpacity>
          </View>

          {/* Title */}
          <View style={ms.fieldGroup}>
            <Text style={ms.fieldLabel}>TITLE</Text>
            <TextInput
              value={title}
              onChangeText={t => { setTitle(t); setErr(''); }}
              placeholder="e.g. Cook dinner"
              placeholderTextColor="#2e2e48"
              style={ms.input}
              autoFocus={!initial}
            />
          </View>

          {/* Duration */}
          <View style={ms.fieldGroup}>
            <Text style={ms.fieldLabel}>DURATION (MINUTES)</Text>
            <View style={ms.durationRow}>
              {[15, 30, 45, 60, 90].map(d => (
                <TouchableOpacity
                  key={d}
                  onPress={() => setDuration(String(d))}
                  style={[ms.durationChip, String(d) === duration && ms.durationChipActive]}
                  activeOpacity={0.75}
                >
                  <Text style={[ms.durationChipText, String(d) === duration && ms.durationChipTextActive]}>
                    {d}m
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              value={duration}
              onChangeText={t => { setDuration(t.replace(/[^0-9]/g, '')); setErr(''); }}
              placeholder="Custom minutes"
              placeholderTextColor="#2e2e48"
              keyboardType="number-pad"
              style={ms.input}
            />
          </View>

          {/* Frequency */}
          <View style={ms.fieldGroup}>
            <Text style={ms.fieldLabel}>FREQUENCY</Text>
            <View style={ms.freqGrid}>
              {FREQ_OPTIONS.map(opt => {
                const active = freq === opt.value;
                const color  = FREQ_COLOR[opt.value];
                return (
                  <TouchableOpacity
                    key={opt.value}
                    onPress={() => setFreq(opt.value)}
                    style={[
                      ms.freqChip,
                      active
                        ? { borderColor: color, backgroundColor: `${color}18` }
                        : ms.freqChipInactive,
                    ]}
                    activeOpacity={0.75}
                  >
                    <Text style={[ms.freqLabel, active && { color }]}>{opt.label}</Text>
                    <Text style={ms.freqSub}>{opt.sub}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {err ? <Text style={ms.errText}>{err}</Text> : null}

          <TouchableOpacity
            onPress={save}
            disabled={saving || deleting}
            style={[ms.saveBtn, (saving || deleting) && { opacity: 0.6 }]}
            activeOpacity={0.85}
          >
            {saving
              ? <ActivityIndicator color="#fff" size="small" />
              : <Text style={ms.saveBtnText}>{initial ? 'Save Changes' : 'Add Routine'}</Text>}
          </TouchableOpacity>

          {onDelete && (
            <TouchableOpacity
              onPress={handleDelete}
              disabled={deleting || saving}
              style={[ms.deleteBtn, (deleting || saving) && { opacity: 0.6 }]}
              activeOpacity={0.85}
            >
              {deleting
                ? <ActivityIndicator color="#f87171" size="small" />
                : <Text style={ms.deleteBtnText}>Delete Routine</Text>}
            </TouchableOpacity>
          )}

          <View style={{ height: 24 }} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function RoutinesScreen() {
  const router = useRouter();
  const { user, setUser } = useAuthStore();

  const [routines, setRoutines] = useState<Routine[]>(user?.routines ?? []);
  const [editing,  setEditing]  = useState<Routine | undefined>(undefined);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const persist = async (updated: Routine[]) => {
    setSaving(true);
    const { error } = await supabase
      .from('users')
      .update({ routines: updated })
      .eq('id', user!.id);
    if (!error) {
      setRoutines(updated);
      setUser({ ...user!, routines: updated });
    }
    setSaving(false);
  };

  const openAdd = () => { setEditing(undefined); setShowModal(true); };
  const openEdit = (r: Routine) => { setEditing(r); setShowModal(true); };

  const onSave = async (r: Routine) => {
    const updated = editing
      ? routines.map(x => x.id === editing.id ? r : x)
      : [...routines, r];
    await persist(updated);
  };

  const deleteRoutine = async (r: Routine) => {
    await persist(routines.filter(x => x.id !== r.id));
  };

  return (
    <SafeAreaView style={s.safeArea}>
      <ScrollView contentContainerStyle={s.scroll}>

        {/* Header */}
        <View style={s.header}>
          <View>
            <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7} style={{ marginBottom: 8 }}>
              <Text style={s.backText}>← Back</Text>
            </TouchableOpacity>
            <Text style={s.screenTitle}>Daily Routines</Text>
            <Text style={s.screenSub}>The AI will schedule around these when building your plan.</Text>
          </View>
          <TouchableOpacity onPress={openAdd} style={s.addBtn} activeOpacity={0.8}>
            <Text style={s.addBtnText}>+ Add</Text>
          </TouchableOpacity>
        </View>

        {saving && (
          <View style={s.savingRow}>
            <ActivityIndicator color="#7c3aed" size="small" />
            <Text style={s.savingText}>Saving…</Text>
          </View>
        )}

        {/* Routine list */}
        {routines.length === 0 ? (
          <View style={s.emptyCard}>
            <Text style={s.emptyIcon}>🗓️</Text>
            <Text style={s.emptyTitle}>No routines yet.</Text>
            <Text style={s.emptySubtitle}>
              Add your daily chores and habits so the AI can schedule around them.
            </Text>
            <TouchableOpacity onPress={openAdd} style={s.emptyAddBtn} activeOpacity={0.8}>
              <Text style={s.emptyAddBtnText}>+ Add your first routine</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={s.list}>
            {routines.map(r => {
              const color = FREQ_COLOR[r.frequency];
              return (
                <View key={r.id} style={s.routineCard}>
                  <View style={[s.accentBar, { backgroundColor: color }]} />
                  {/* Tappable body → opens edit */}
                  <TouchableOpacity
                    onPress={() => openEdit(r)}
                    activeOpacity={0.85}
                    style={s.routineBody}
                  >
                    <View style={s.routineTitleRow}>
                      <Text style={s.routineTitle} numberOfLines={1}>{r.title}</Text>
                    </View>
                    <View style={s.routineMeta}>
                      <View style={[s.freqBadge, { backgroundColor: `${color}18` }]}>
                        <Text style={[s.freqBadgeText, { color }]}>
                          {FREQ_OPTIONS.find(f => f.value === r.frequency)?.label}
                        </Text>
                      </View>
                      <Text style={s.durationText}>{fmtDuration(r.duration_minutes)}</Text>
                    </View>
                  </TouchableOpacity>
                  {/* Delete button — sibling, not nested inside card touchable */}
                  <TouchableOpacity
                    onPress={() => deleteRoutine(r)}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    style={s.deleteBtn}
                    activeOpacity={0.6}
                  >
                    <Text style={s.deleteX}>✕</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        )}

        <View style={{ height: 32 }} />
      </ScrollView>

      <RoutineModal
        key={editing?.id ?? 'new'}
        visible={showModal}
        initial={editing}
        onSave={onSave}
        onDelete={editing ? () => deleteRoutine(editing) : undefined}
        onClose={() => { setShowModal(false); setEditing(undefined); }}
      />
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#08080d' },
  scroll: { padding: 20, gap: 20 },

  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  backText: { color: '#8b5cf6', fontSize: 14, fontWeight: '600' },
  screenTitle: { fontSize: 32, fontWeight: '900', color: '#ffffff', letterSpacing: -1.2 },
  screenSub: { color: '#b0b0cc', fontSize: 13, lineHeight: 18, marginTop: 4 },
  addBtn: { backgroundColor: '#7c3aed', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, marginBottom: 4 },
  addBtnText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },

  savingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  savingText: { color: '#6060a0', fontSize: 13 },

  list: { gap: 12 },
  routineCard: {
    flexDirection: 'row', backgroundColor: '#0e0e16',
    borderWidth: 1, borderColor: '#1c1828', borderRadius: 16, overflow: 'hidden',
  },
  accentBar: { width: 3 },
  routineBody: { flex: 1, padding: 16, gap: 8 },
  routineTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  routineTitle: { color: '#ffffff', fontSize: 15, fontWeight: '700', flex: 1 },
  deleteX: { color: '#3a3a5a', fontSize: 16, paddingLeft: 12 },
  routineMeta: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  freqBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  freqBadgeText: { fontSize: 12, fontWeight: '700' },
  durationText: { color: '#6060a0', fontSize: 13 },

  emptyCard: {
    backgroundColor: '#0e0e16', borderWidth: 1, borderColor: '#1c1828',
    borderRadius: 18, padding: 40, alignItems: 'center', gap: 10,
  },
  emptyIcon: { fontSize: 40, marginBottom: 4 },
  emptyTitle: { color: '#ffffff', fontSize: 20, fontWeight: '800', letterSpacing: -0.5 },
  emptySubtitle: { color: '#b0b0cc', fontSize: 14, textAlign: 'center', lineHeight: 20 },
  emptyAddBtn: { marginTop: 8, backgroundColor: '#7c3aed', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 14 },
  emptyAddBtnText: { color: '#ffffff', fontSize: 14, fontWeight: '700' },

  deleteBtn: { justifyContent: 'center', paddingHorizontal: 16 },
});

const ms = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#08080d' },
  scroll: { padding: 24, paddingTop: 32, gap: 20 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: '#ffffff', fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  cancel: { color: '#6060a0', fontSize: 15, fontWeight: '600' },

  fieldGroup: { gap: 10 },
  fieldLabel: { color: '#6060a0', fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  input: {
    backgroundColor: '#0a0a12', borderWidth: 1, borderColor: '#1c1828', borderRadius: 13,
    paddingHorizontal: 16, paddingVertical: 14, color: '#ffffff', fontSize: 15, fontWeight: '500',
  },

  durationRow: { flexDirection: 'row', gap: 8 },
  durationChip: {
    flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center',
    borderWidth: 1, borderColor: '#1c1828', backgroundColor: '#0e0e16',
  },
  durationChipActive: { borderColor: '#7c3aed', backgroundColor: '#7c3aed18' },
  durationChipText: { color: '#6060a0', fontSize: 13, fontWeight: '700' },
  durationChipTextActive: { color: '#8b5cf6' },

  freqGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  freqChip: {
    width: '47%', padding: 12, borderRadius: 12, borderWidth: 1, gap: 2,
  },
  freqChipInactive: { borderColor: '#1c1828', backgroundColor: '#0e0e16' },
  freqLabel: { color: '#6060a0', fontSize: 14, fontWeight: '700' },
  freqSub: { color: '#3a3a5a', fontSize: 11 },

  errText: { color: '#f87171', fontSize: 13 },
  saveBtn: {
    backgroundColor: '#7c3aed', borderRadius: 14, paddingVertical: 16,
    alignItems: 'center', marginTop: 4,
  },
  saveBtnText: { color: '#ffffff', fontSize: 16, fontWeight: '800', letterSpacing: -0.3 },
  deleteBtn: {
    borderWidth: 1, borderColor: '#7f1d1d', borderRadius: 14, paddingVertical: 14,
    alignItems: 'center', marginTop: 8,
  },
  deleteBtnText: { color: '#f87171', fontSize: 15, fontWeight: '700' },
});

import { useState, useEffect } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  Switch, TextInput, Modal, ActivityIndicator, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/store/authStore';
import { supabase } from '@/lib/supabase';
import { COLORS } from '@/constants';
import {
  loadNotifPrefs, saveNotifPrefs, requestNotifPermission, cancelAllNotifications,
  type NotifPrefs,
} from '@/lib/notifications';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getInitials(name: string) {
  return name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
}

function memberSince(dateStr?: string) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function parseTime(t: string): { h: number; m: number } {
  const [h, m] = t.split(':').map(Number);
  return { h: h ?? 6, m: m ?? 0 };
}

function formatTime(h: number, m: number) {
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// ─── Avatar ───────────────────────────────────────────────────────────────────

function AvatarRing({ name, size = 80 }: { name: string; size?: number }) {
  const ring = size + 8;
  return (
    <View style={{ width: ring, height: ring, borderRadius: ring / 2, padding: 3, backgroundColor: COLORS.primary }}>
      <View style={{ flex: 1, borderRadius: (ring - 6) / 2, backgroundColor: COLORS.card, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: size * 0.36, color: '#fff', fontWeight: '800' }}>
            {getInitials(name)}
          </Text>
        </View>
      </View>
    </View>
  );
}

// ─── Base Modal Shell ─────────────────────────────────────────────────────────

function ModalShell({ visible, onClose, title, children }: {
  visible: boolean; onClose: () => void; title: string; children: React.ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity
        style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' }}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity activeOpacity={1} onPress={() => {}}>
          <View style={{ backgroundColor: COLORS.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, paddingBottom: 40, borderWidth: 1, borderColor: COLORS.border, gap: 20 }}>
            <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: COLORS.border, alignSelf: 'center' }} />
            <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800' }}>{title}</Text>
            {children}
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

// ─── Time Picker Modal ────────────────────────────────────────────────────────

function TimePickerModal({ visible, label, value, onSave, onClose }: {
  visible: boolean; label: string; value: string;
  onSave: (t: string) => Promise<void>; onClose: () => void;
}) {
  const init = parseTime(value);
  const [h, setH] = useState(init.h);
  const [m, setM] = useState(init.m);
  const [saving, setSaving] = useState(false);

  const adj = (setter: (v: number) => void, cur: number, delta: number, max: number) => {
    setter(((cur + delta) + max) % max);
  };

  const save = async () => {
    setSaving(true);
    await onSave(formatTime(h, m));
    setSaving(false);
    onClose();
  };

  return (
    <ModalShell visible={visible} onClose={onClose} title={label}>
      {/* Wheel */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        {/* Hours */}
        <View style={{ alignItems: 'center', gap: 8 }}>
          <TouchableOpacity onPress={() => adj(setH, h, 1, 24)} style={styles.adjBtn}>
            <Text style={styles.adjArrow}>▲</Text>
          </TouchableOpacity>
          <View style={styles.timeBox}>
            <Text style={styles.timeText}>{String(h).padStart(2, '0')}</Text>
          </View>
          <TouchableOpacity onPress={() => adj(setH, h, -1, 24)} style={styles.adjBtn}>
            <Text style={styles.adjArrow}>▼</Text>
          </TouchableOpacity>
        </View>

        <Text style={{ color: '#fff', fontSize: 32, fontWeight: '300', marginBottom: 4 }}>:</Text>

        {/* Minutes */}
        <View style={{ alignItems: 'center', gap: 8 }}>
          <TouchableOpacity onPress={() => adj(setM, m, 5, 60)} style={styles.adjBtn}>
            <Text style={styles.adjArrow}>▲</Text>
          </TouchableOpacity>
          <View style={styles.timeBox}>
            <Text style={styles.timeText}>{String(m).padStart(2, '0')}</Text>
          </View>
          <TouchableOpacity onPress={() => adj(setM, m, -5, 60)} style={styles.adjBtn}>
            <Text style={styles.adjArrow}>▼</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Buttons */}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <TouchableOpacity onPress={onClose} style={styles.btnSecondary}>
          <Text style={{ color: COLORS.subtext, fontWeight: '600' }}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={save} disabled={saving} style={styles.btnPrimary}>
          {saving
            ? <ActivityIndicator color="#fff" size="small" />
            : <Text style={{ color: '#fff', fontWeight: '700' }}>Save</Text>}
        </TouchableOpacity>
      </View>
    </ModalShell>
  );
}

// ─── Edit Name Modal ──────────────────────────────────────────────────────────

function EditNameModal({ visible, current, onSave, onClose }: {
  visible: boolean; current: string;
  onSave: (n: string) => Promise<void>; onClose: () => void;
}) {
  const [name, setName] = useState(current);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const save = async () => {
    const t = name.trim();
    if (t.length < 2) { setErr('At least 2 characters required'); return; }
    setErr('');
    setSaving(true);
    await onSave(t);
    setSaving(false);
    onClose();
  };

  return (
    <ModalShell visible={visible} onClose={onClose} title="Edit Display Name">
      <View style={{ gap: 6 }}>
        <TextInput
          value={name}
          onChangeText={(t) => { setName(t); setErr(''); }}
          placeholder="Your name"
          placeholderTextColor="#555570"
          autoFocus
          style={[styles.input, err ? { borderColor: COLORS.error } : {}]}
        />
        {err ? <Text style={{ color: COLORS.error, fontSize: 12 }}>{err}</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <TouchableOpacity onPress={onClose} style={styles.btnSecondary}>
          <Text style={{ color: COLORS.subtext, fontWeight: '600' }}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={save} disabled={saving} style={styles.btnPrimary}>
          {saving
            ? <ActivityIndicator color="#fff" size="small" />
            : <Text style={{ color: '#fff', fontWeight: '700' }}>Save</Text>}
        </TouchableOpacity>
      </View>
    </ModalShell>
  );
}

// ─── Change Password Modal ────────────────────────────────────────────────────

function ChangePasswordModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [success, setSuccess] = useState(false);

  const save = async () => {
    if (pw.length < 8) { setErr('Minimum 8 characters'); return; }
    if (pw !== confirm) { setErr('Passwords do not match'); return; }
    setErr('');
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setSaving(false);
    if (error) { setErr(error.message); return; }
    setSuccess(true);
    setTimeout(() => { setSuccess(false); setPw(''); setConfirm(''); onClose(); }, 1500);
  };

  return (
    <ModalShell visible={visible} onClose={onClose} title="Change Password">
      {success ? (
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 16 }}>
          <Text style={{ fontSize: 36 }}>✅</Text>
          <Text style={{ color: COLORS.success, fontWeight: '700', fontSize: 16 }}>Password updated!</Text>
        </View>
      ) : (
        <>
          <View style={{ gap: 12 }}>
            <View style={{ gap: 6 }}>
              <Text style={styles.fieldLabel}>New Password</Text>
              <TextInput
                value={pw}
                onChangeText={(t) => { setPw(t); setErr(''); }}
                placeholder="Min. 8 characters"
                placeholderTextColor="#555570"
                secureTextEntry
                style={styles.input}
              />
            </View>
            <View style={{ gap: 6 }}>
              <Text style={styles.fieldLabel}>Confirm Password</Text>
              <TextInput
                value={confirm}
                onChangeText={(t) => { setConfirm(t); setErr(''); }}
                placeholder="Repeat password"
                placeholderTextColor="#555570"
                secureTextEntry
                style={[styles.input, err ? { borderColor: COLORS.error } : {}]}
              />
            </View>
            {err ? <Text style={{ color: COLORS.error, fontSize: 12 }}>{err}</Text> : null}
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TouchableOpacity onPress={onClose} style={styles.btnSecondary}>
              <Text style={{ color: COLORS.subtext, fontWeight: '600' }}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={save} disabled={saving} style={styles.btnPrimary}>
              {saving
                ? <ActivityIndicator color="#fff" size="small" />
                : <Text style={{ color: '#fff', fontWeight: '700' }}>Update</Text>}
            </TouchableOpacity>
          </View>
        </>
      )}
    </ModalShell>
  );
}

// ─── Delete Account Modal ─────────────────────────────────────────────────────

function DeleteAccountModal({ visible, onClose, onConfirm }: {
  visible: boolean; onClose: () => void; onConfirm: () => Promise<void>;
}) {
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const confirmed = typed.trim().toLowerCase() === 'delete';

  const doDelete = async () => {
    if (!confirmed) return;
    setDeleting(true);
    await onConfirm();
    setDeleting(false);
  };

  return (
    <ModalShell visible={visible} onClose={onClose} title="Delete Account">
      <View style={{ backgroundColor: '#2a0a0a', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#4a1a1a', gap: 6 }}>
        <Text style={{ color: '#fca5a5', fontWeight: '700', fontSize: 14 }}>⚠️ This is permanent</Text>
        <Text style={{ color: '#9ca3af', fontSize: 13, lineHeight: 20 }}>
          All your goals, tasks, and schedule data will be permanently deleted. This cannot be undone.
        </Text>
      </View>
      <View style={{ gap: 8 }}>
        <Text style={styles.fieldLabel}>Type <Text style={{ color: '#f87171', fontWeight: '700' }}>delete</Text> to confirm</Text>
        <TextInput
          value={typed}
          onChangeText={setTyped}
          placeholder="delete"
          placeholderTextColor="#555570"
          autoCapitalize="none"
          style={[styles.input, confirmed ? { borderColor: COLORS.error } : {}]}
        />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <TouchableOpacity onPress={onClose} style={styles.btnSecondary}>
          <Text style={{ color: COLORS.subtext, fontWeight: '600' }}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={doDelete}
          disabled={!confirmed || deleting}
          style={[styles.btnPrimary, { backgroundColor: confirmed ? COLORS.error : '#3a2020', opacity: confirmed ? 1 : 0.6 }]}
        >
          {deleting
            ? <ActivityIndicator color="#fff" size="small" />
            : <Text style={{ color: '#fff', fontWeight: '700' }}>Delete My Account</Text>}
        </TouchableOpacity>
      </View>
    </ModalShell>
  );
}

// ─── Layout primitives ────────────────────────────────────────────────────────

function IconBox({ icon, bg }: { icon: string; bg: string }) {
  return (
    <View style={{ width: 34, height: 34, borderRadius: 9, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 17 }}>{icon}</Text>
    </View>
  );
}

function Row({ icon, iconBg = '#2a2a3a', label, value, onPress, rightNode, danger }: {
  icon: string; iconBg?: string; label: string;
  value?: string; onPress?: () => void;
  rightNode?: React.ReactNode; danger?: boolean;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={!onPress && !rightNode}
      activeOpacity={0.65}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 11, paddingHorizontal: 16 }}
    >
      <IconBox icon={icon} bg={danger ? '#3b1a1a' : iconBg} />
      <Text style={{ flex: 1, fontSize: 15, color: danger ? '#f87171' : '#f9fafb', fontWeight: '500' }}>{label}</Text>
      {value && <Text style={{ color: COLORS.subtext, fontSize: 13 }}>{value}</Text>}
      {rightNode}
      {onPress && !rightNode && <Text style={{ color: '#444466', fontSize: 18 }}>›</Text>}
    </TouchableOpacity>
  );
}

function SectionLabel({ title }: { title: string }) {
  return (
    <Text style={{ color: COLORS.subtext, fontSize: 11, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 }}>
      {title}
    </Text>
  );
}

function Divider() {
  return <View style={{ height: 1, backgroundColor: COLORS.border, marginHorizontal: 16 }} />;
}

function SectionCard({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ backgroundColor: COLORS.card, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, overflow: 'hidden' }}>
      {children}
    </View>
  );
}

// ─── Shared styles ────────────────────────────────────────────────────────────

const styles = {
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 13,
    paddingHorizontal: 16,
    paddingVertical: 13,
    color: '#fff',
    fontSize: 16,
  } as const,
  fieldLabel: {
    color: COLORS.subtext,
    fontSize: 13,
    fontWeight: '500' as const,
  },
  btnPrimary: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderRadius: 13,
    paddingVertical: 14,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  btnSecondary: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 13,
    paddingVertical: 14,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  adjBtn: {
    width: 52,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  adjArrow: {
    color: COLORS.subtext,
    fontSize: 13,
  },
  timeBox: {
    width: 80,
    height: 64,
    borderRadius: 16,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.primary,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  timeText: {
    color: '#fff',
    fontSize: 32,
    fontWeight: '700' as const,
    letterSpacing: 1,
  },
};

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function ProfileScreen() {
  const { user, setUser, signOut, session } = useAuthStore();
  const router = useRouter();

  // Modals
  const [modal, setModal] = useState<'name' | 'password' | 'delete' | null>(null);

  // Notification prefs
  const [notifPrefs, setNotifPrefs] = useState<NotifPrefs>({
    enabled: false, taskReminders: true, morningBriefing: true,
    vibrate: true, sound: true, remindBeforeMinutes: 5,
  });

  useEffect(() => {
    loadNotifPrefs().then(setNotifPrefs);
  }, []);

  const updatePref = async <K extends keyof NotifPrefs>(key: K, value: NotifPrefs[K]) => {
    const next = { ...notifPrefs, [key]: value };
    setNotifPrefs(next);
    await saveNotifPrefs(next);
    // If enabling, request OS permission (mobile only — skip on web)
    if (key === 'enabled' && value === true && Platform.OS !== 'web') {
      const granted = await requestNotifPermission();
      if (!granted) {
        const off = { ...next, enabled: false };
        setNotifPrefs(off);
        await saveNotifPrefs(off);
      }
    }
    // If disabling all, cancel scheduled notifications
    if (key === 'enabled' && value === false) {
      await cancelAllNotifications();
    }
  };

  const isGoogleUser = session?.user?.app_metadata?.provider === 'google';
  const joinedDate   = memberSince(session?.user?.created_at);

  // ── Savers ──

  const saveName = async (name: string) => {
    const { error } = await supabase.from('users').update({ name }).eq('id', user!.id);
    if (!error) setUser({ ...user!, name });
  };

  const deleteAccount = async () => {
    // Full deletion requires a server-side admin call.
    // For now: sign out so user can't access the app.
    // In production, call an edge function: supabase.functions.invoke('delete-user')
    await signOut();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.surface }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }} showsVerticalScrollIndicator={false}>

        {/* ── Hero ── */}
        <View style={{ alignItems: 'center', paddingTop: 32, paddingBottom: 28, paddingHorizontal: 24, gap: 12 }}>
          <View style={{ position: 'absolute', top: 10, width: 180, height: 180, borderRadius: 90, backgroundColor: COLORS.primary, opacity: 0.12 }} />

          <AvatarRing name={user?.name ?? 'User'} size={80} />

          <View style={{ alignItems: 'center', gap: 3 }}>
            <TouchableOpacity onPress={() => setModal('name')} activeOpacity={0.75} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ color: '#fff', fontSize: 24, fontWeight: '800' }}>{user?.name ?? '—'}</Text>
              <View style={{ backgroundColor: '#2a2a3a', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 }}>
                <Text style={{ color: COLORS.subtext, fontSize: 11, fontWeight: '600' }}>EDIT</Text>
              </View>
            </TouchableOpacity>
            <Text style={{ color: COLORS.subtext, fontSize: 14 }}>{user?.email ?? '—'}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.success }} />
              <Text style={{ color: COLORS.subtext, fontSize: 12 }}>Member since {joinedDate}</Text>
            </View>
          </View>

          {isGoogleUser && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#1a1a2e', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: '#2a2a3a' }}>
              <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 11, fontWeight: '800', color: '#4285F4' }}>G</Text>
              </View>
              <Text style={{ color: '#9ca3af', fontSize: 12, fontWeight: '500' }}>Signed in with Google</Text>
            </View>
          )}
        </View>

        <View style={{ paddingHorizontal: 16, gap: 20 }}>

          {/* ── Schedule ── */}
          <SectionCard>
            <SectionLabel title="Schedule" />
            <Row
              icon="🌅" iconBg="#1f2937" label="Lifestyle & Schedule"
              value={`${user?.wake_time ?? '06:00'} – ${user?.sleep_time ?? '22:30'}`}
              onPress={() => router.push('/lifestyle-settings' as any)}
            />
            <Divider />
            <Row
              icon="🗓️" iconBg="#1a1a2a" label="Daily Routines"
              value={`${user?.routines?.length ?? 0} saved`}
              onPress={() => router.push('/routines' as any)}
            />
            <Divider />
            <Row
              icon="🔄" iconBg="#1a2a1a" label="Regenerate Schedule"
              onPress={() => router.push('/rebuild' as any)}
            />
          </SectionCard>

          {/* ── Notifications ── */}
          <SectionCard>
            <SectionLabel title="Notifications" />
            <Row
              icon="🔔" iconBg="#2a1a3a" label="Enable Notifications"
              rightNode={
                <Switch value={notifPrefs.enabled} onValueChange={v => updatePref('enabled', v)}
                  thumbColor="#fff" trackColor={{ true: COLORS.primary, false: COLORS.border }} />
              }
            />
            {notifPrefs.enabled && (
              <>
                <Divider />
                <Row
                  icon="🌅" iconBg="#2a1f0e" label="Morning Briefing"
                  rightNode={
                    <Switch value={notifPrefs.morningBriefing} onValueChange={v => updatePref('morningBriefing', v)}
                      thumbColor="#fff" trackColor={{ true: COLORS.primary, false: COLORS.border }} />
                  }
                />
                <Divider />
                <Row
                  icon="⏰" iconBg="#1a1a2e" label="Task Reminders"
                  rightNode={
                    <Switch value={notifPrefs.taskReminders} onValueChange={v => updatePref('taskReminders', v)}
                      thumbColor="#fff" trackColor={{ true: COLORS.primary, false: COLORS.border }} />
                  }
                />
                <Divider />
                <Row
                  icon="📳" iconBg="#1a2a1a" label="Vibrate"
                  rightNode={
                    <Switch value={notifPrefs.vibrate} onValueChange={v => updatePref('vibrate', v)}
                      thumbColor="#fff" trackColor={{ true: COLORS.primary, false: COLORS.border }} />
                  }
                />
                <Divider />
                <Row
                  icon="🔊" iconBg="#1a1f2a" label="Sound / Ring"
                  rightNode={
                    <Switch value={notifPrefs.sound} onValueChange={v => updatePref('sound', v)}
                      thumbColor="#fff" trackColor={{ true: COLORS.primary, false: COLORS.border }} />
                  }
                />
                <Divider />
                <Row
                  icon="⏱️" iconBg="#2a1a2a" label="Remind before task"
                  value={notifPrefs.remindBeforeMinutes === 0 ? 'At start time' : `${notifPrefs.remindBeforeMinutes} min before`}
                  rightNode={
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {[0, 5, 10, 15].map(min => (
                        <TouchableOpacity
                          key={min}
                          onPress={() => updatePref('remindBeforeMinutes', min)}
                          style={{
                            paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10,
                            backgroundColor: notifPrefs.remindBeforeMinutes === min ? COLORS.primary : COLORS.surface,
                            borderWidth: 1, borderColor: notifPrefs.remindBeforeMinutes === min ? COLORS.primary : COLORS.border,
                          }}
                        >
                          <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>
                            {min === 0 ? 'Now' : `${min}m`}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  }
                />
              </>
            )}
          </SectionCard>

          {/* ── App ── */}
          <SectionCard>
            <SectionLabel title="App" />
            <Row icon="🌍" iconBg="#0e1a2a" label="Timezone" value={Intl.DateTimeFormat().resolvedOptions().timeZone} />
            <Divider />
            <Row icon="📋" iconBg="#1a1a24" label="Version" value="1.0.0" />
          </SectionCard>

          {/* ── Account ── */}
          <SectionCard>
            <SectionLabel title="Account" />
            {!isGoogleUser && (
              <>
                <Row icon="🔐" iconBg="#1a1a2e" label="Change Password" onPress={() => setModal('password')} />
                <Divider />
              </>
            )}
            <Row icon="🚪" iconBg="#3b1a1a" label="Sign Out" onPress={signOut} danger />
            <Divider />
            <Row icon="🗑️" iconBg="#3b1a1a" label="Delete Account" onPress={() => setModal('delete')} danger />
          </SectionCard>

          <Text style={{ color: '#333344', textAlign: 'center', fontSize: 12, paddingTop: 4 }}>
            LockIn v1.0.0 · Built to make you unstoppable
          </Text>
        </View>
      </ScrollView>

      {/* ── Modals ── */}
      <EditNameModal
        visible={modal === 'name'}
        current={user?.name ?? ''}
        onSave={saveName}
        onClose={() => setModal(null)}
      />
      <ChangePasswordModal
        visible={modal === 'password'}
        onClose={() => setModal(null)}
      />
      <DeleteAccountModal
        visible={modal === 'delete'}
        onClose={() => setModal(null)}
        onConfirm={deleteAccount}
      />
    </SafeAreaView>
  );
}

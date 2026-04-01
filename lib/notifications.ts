import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DailyTask } from '@/types';

// ─── Types ────────────────────────────────────────────────────────────────────

export type NotifPrefs = {
  enabled: boolean;
  taskReminders: boolean;
  morningBriefing: boolean;
  vibrate: boolean;
  sound: boolean;
  alarm: boolean; // alarm-style notification at exact task start time
  remindBeforeMinutes: number; // 0 = at task time
};

const PREFS_KEY = 'lockin_notif_prefs';

const DEFAULT_PREFS: NotifPrefs = {
  enabled: false,
  taskReminders: true,
  morningBriefing: true,
  vibrate: true,
  sound: true,
  remindBeforeMinutes: 5,
};

// ─── Prefs storage ────────────────────────────────────────────────────────────

export async function loadNotifPrefs(): Promise<NotifPrefs> {
  try {
    const raw = await AsyncStorage.getItem(PREFS_KEY);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : { ...DEFAULT_PREFS };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export async function saveNotifPrefs(prefs: NotifPrefs): Promise<void> {
  await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}

// ─── Permission + channel setup ───────────────────────────────────────────────

export async function requestNotifPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

export async function setupNotifChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('task-reminders', {
    name: 'Task Reminders',
    description: 'Alerts before your scheduled tasks start',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 300, 200, 300],
    enableVibrate: true,
    sound: 'default',
    showBadge: true,
  });
  await Notifications.setNotificationChannelAsync('morning-briefing', {
    name: 'Morning Briefing',
    description: "Daily summary of today's tasks",
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: 'default',
  });
}

// ─── Notification handler (foreground) ───────────────────────────────────────

export function setupNotifHandler(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

// ─── Schedule task notifications ─────────────────────────────────────────────

export async function scheduleTaskNotifications(
  tasks: DailyTask[],
  prefs: NotifPrefs,
): Promise<void> {
  if (Platform.OS === 'web') return;
  if (!prefs.enabled || !prefs.taskReminders) return;

  // Cancel previous task-reminder notifications
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of scheduled) {
    if ((n.content.data as any)?.type === 'task-reminder') {
      await Notifications.cancelScheduledNotificationAsync(n.identifier);
    }
  }

  const now = new Date();

  for (const task of tasks) {
    if (!task.start_time || task.status === 'done') continue;

    const [h, m] = task.start_time.split(':').map(Number);
    const fireTime = new Date();
    fireTime.setHours(h, (m ?? 0) - prefs.remindBeforeMinutes, 0, 0);

    if (fireTime <= now) continue; // already past

    const body = prefs.remindBeforeMinutes > 0
      ? `Starting in ${prefs.remindBeforeMinutes} min${task.goal_title ? ` · ${task.goal_title}` : ''}`
      : `Time to start${task.goal_title ? ` · ${task.goal_title}` : ''}`;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: `⏰ ${task.title}`,
        body,
        sound: prefs.sound ? 'default' : undefined,
        vibrate: prefs.vibrate ? [0, 300, 200, 300] : undefined,
        data: { type: 'task-reminder', taskId: task.id },
        categoryIdentifier: 'task-reminder',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: fireTime,
        channelId: 'task-reminders',
      },
    });
  }
}

// ─── Morning briefing notification ───────────────────────────────────────────

export async function scheduleMorningBriefing(
  tasks: DailyTask[],
  prefs: NotifPrefs,
  wakeTime: string = '07:00',
): Promise<void> {
  if (Platform.OS === 'web') return;
  if (!prefs.enabled || !prefs.morningBriefing) return;

  // Cancel existing morning briefing
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of scheduled) {
    if ((n.content.data as any)?.type === 'morning-briefing') {
      await Notifications.cancelScheduledNotificationAsync(n.identifier);
    }
  }

  const [h, m] = wakeTime.split(':').map(Number);
  const fireTime = new Date();
  fireTime.setHours(h, (m ?? 0) + 5, 0, 0); // 5 min after wake time

  if (fireTime <= new Date()) return;

  const pending = tasks.filter(t => t.status !== 'done').length;
  if (pending === 0) return;

  await Notifications.scheduleNotificationAsync({
    content: {
      title: `Good morning! 🌅`,
      body: `You have ${pending} task${pending > 1 ? 's' : ''} scheduled today. Let's lock in.`,
      sound: prefs.sound ? 'default' : undefined,
      data: { type: 'morning-briefing' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: fireTime,
      channelId: 'morning-briefing',
    },
  });
}

export async function cancelAllNotifications(): Promise<void> {
  if (Platform.OS !== 'web') {
    await Notifications.cancelAllScheduledNotificationsAsync();
  }
}

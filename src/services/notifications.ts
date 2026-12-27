import { Platform } from 'react-native';

import { LATER_PREFIX, readReminderId, reminderChanges, type PlannedReminder } from '@/domain/reminderPlan';
import { notificationAccess, type NotificationAccess, type NotificationPlatform } from '@/domain/notificationAccess';
import {
  AndroidImportance,
  SchedulableTriggerInputTypes,
  cancelScheduledNotificationAsync,
  dismissNotificationAsync,
  getAllScheduledNotificationsAsync,
  getNotificationChannelAsync,
  getPermissionsAsync,
  getPresentedNotificationsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationCategoryAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
  type NotificationPermissionsStatus,
} from 'expo-notifications';

export const TASK_CATEGORY = 'task-reminder';
export const TASK_DONE = 'task-done';
export const SNOOZE_10 = 'snooze-10';
export const SNOOZE_1H = 'snooze-1h';
export const SNOOZE_TOMORROW = 'snooze-tomorrow';

export const REMINDER_CHANNEL_ID = 'reminders';

let foregroundHandlerInstalled = false;

function installForegroundHandler(): void {
  if (foregroundHandlerInstalled) {
    return;
  }
  foregroundHandlerInstalled = true;
  try {
    setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // The handler module is missing on some targets. Scheduling still reports that it cannot run.
  }
}

installForegroundHandler();

function notificationPlatform(): NotificationPlatform {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  return 'web';
}

function accessFromStatus(status: NotificationPermissionsStatus, channelOff = false): NotificationAccess {
  return notificationAccess({
    platform: notificationPlatform(),
    status: status.status,
    iosStatus: status.ios?.status,
    canAskAgain: status.canAskAgain,
    channelOff,
  });
}

async function reminderChannelOff(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const channel = await getNotificationChannelAsync(REMINDER_CHANNEL_ID);
  return channel != null && channel.importance === AndroidImportance.NONE;
}

export async function readNotificationAccess(): Promise<NotificationAccess> {
  if (Platform.OS === 'web') {
    return { canSchedule: false, canAskAgain: false, channelOff: false };
  }
  const status = await getPermissionsAsync();
  const access = accessFromStatus(status);
  if (!access.canSchedule) return access;
  return accessFromStatus(status, await reminderChannelOff());
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }
  await setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
    name: 'Reminders',
    importance: AndroidImportance.HIGH,
  });
}

async function ensureTaskCategory(): Promise<void> {
  try {
    await setNotificationCategoryAsync(TASK_CATEGORY, [
      // Android shows three buttons at most, so the most useful ones come first.
      { identifier: TASK_DONE, buttonTitle: 'Done' },
      { identifier: SNOOZE_10, buttonTitle: 'In 10 minutes' },
      { identifier: SNOOZE_1H, buttonTitle: 'In 1 hour' },
      { identifier: SNOOZE_TOMORROW, buttonTitle: 'Tomorrow morning' },
    ]);
  } catch {
    // A missing snooze category does not block the reminder itself.
  }
}

function androidChannel(): { channelId?: string } {
  if (Platform.OS !== 'android') {
    return {};
  }
  return { channelId: REMINDER_CHANNEL_ID };
}

/** Prepares the channel and the buttons. It never asks the person for anything. */
export async function setUpNotifications(): Promise<void> {
  installForegroundHandler();
  if (Platform.OS === 'web') return;
  await ensureAndroidChannel();
  await ensureTaskCategory();
}

/** Asks for permission if the phone still allows asking. Called when a reminder first matters. */
export async function askForNotifications(): Promise<NotificationAccess> {
  if (Platform.OS === 'web') return { canSchedule: false, canAskAgain: false, channelOff: false };
  // Android 13 does not show the permission prompt until a channel exists.
  await setUpNotifications();
  let status = await getPermissionsAsync();
  if (!accessFromStatus(status).canSchedule) status = await requestPermissionsAsync();
  return accessFromStatus(status, await reminderChannelOff());
}

function taskContent(taskId: string, title: string, body: string, at: number) {
  return {
    title,
    body,
    data: { url: `/task/${taskId}`, at },
    categoryIdentifier: TASK_CATEGORY,
    sound: 'default' as const,
  };
}

/** Makes the phone hold exactly the planned reminders. Everything that is already right is left alone. */
export async function syncTaskReminders(plan: readonly PlannedReminder[], openIds: ReadonlySet<string>): Promise<void> {
  if (Platform.OS === 'web') return;
  const requests = await getAllScheduledNotificationsAsync();
  const pending = requests.map((request) => ({
    identifier: request.identifier,
    title: request.content.title ?? null,
    url: pathFromNotificationData(request.content.data),
    at: typeof request.content.data?.at === 'number' ? request.content.data.at : null,
  }));
  const changes = reminderChanges(plan, pending, openIds);
  for (const identifier of changes.cancel) await cancelNotification(identifier);
  if (changes.schedule.length === 0 || !(await readNotificationAccess()).canSchedule) return;
  for (const item of changes.schedule) {
    if (item.at <= Date.now()) continue;
    await scheduleNotificationAsync({
      identifier: item.identifier,
      content: taskContent(item.taskId, item.title, item.body, item.at),
      trigger: { type: SchedulableTriggerInputTypes.DATE, date: new Date(item.at), ...androidChannel() },
    });
  }
}

export async function remindLater(taskId: string, title: string, when: Date): Promise<void> {
  const identifier = `${LATER_PREFIX}${taskId}`;
  await cancelNotification(identifier);
  await scheduleNotificationAsync({
    identifier,
    content: taskContent(taskId, title, 'It is time.', when.getTime()),
    trigger: { type: SchedulableTriggerInputTypes.DATE, date: when, ...androidChannel() },
  });
}

/** A finished task should not stay in the notification list, and its "later" should not ring. */
export async function clearTaskNotifications(taskId: string): Promise<void> {
  if (Platform.OS === 'web') return;
  await cancelNotification(`${LATER_PREFIX}${taskId}`);
  const shown = await getPresentedNotificationsAsync();
  for (const item of shown) {
    if (readReminderId(item.request.identifier)?.taskId === taskId) await dismissNotificationAsync(item.request.identifier);
  }
}

export async function cancelNotification(identifier: string): Promise<void> {
  try {
    await cancelScheduledNotificationAsync(identifier);
  } catch {
    // An unknown id is already gone.
  }
}

export function pathFromNotificationData(data: unknown): string | null {
  if (typeof data !== 'object' || data === null || !('url' in data)) {
    return null;
  }
  const url = data.url;
  return typeof url === 'string' ? url : null;
}

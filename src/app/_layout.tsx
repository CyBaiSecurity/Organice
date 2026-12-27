import 'react-native-gesture-handler';

import { useEffect, type ReactNode } from 'react';
import { useFonts } from 'expo-font';
import { NavigationBar } from 'expo-navigation-bar';
import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';

import { SheetHost } from '@/components/sheet';
import { getTask } from '@/db';
import { migrate } from '@/db/migrate';
import { readReminderId } from '@/domain/reminderPlan';
import { snoozedAt, type SnoozeChoice } from '@/domain/snooze';
import {
  SNOOZE_10, SNOOZE_1H, SNOOZE_TOMORROW, TASK_DONE, pathFromNotificationData, remindLater, setUpNotifications,
} from '@/services/notifications';
import { DayProvider, useDay } from '@/state/day';
import { FocusRuntimeProvider } from '@/state/focusRuntime';
import { OrganiceProvider, useOrganice } from '@/state/organice';
import { RoutineReminderProvider } from '@/state/routineReminders';
import { TaskSheetsProvider, useTaskSheets } from '@/state/sheets';
import { FONT, useLook } from '@/theme/look';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, failed] = useFonts({
    [FONT.title]: require('../../assets/fonts/BebasNeue.ttf'),
    [FONT.body]: require('../../assets/fonts/Montserrat-Medium.ttf'),
    [FONT.semi]: require('../../assets/fonts/Montserrat-SemiBold.ttf'),
    [FONT.bold]: require('../../assets/fonts/Montserrat-Bold.ttf'),
    [FONT.icon]: require('../../assets/fonts/OrganiceIcons.ttf'),
  });
  if (!loaded && !failed) return null;
  return (
    <SQLiteProvider databaseName="organice.db" onInit={migrate}>
      <OrganiceProvider>
        <DayProvider>
          <FocusRuntimeProvider>
            <RoutineReminderProvider>
              <SheetHost>
                <TaskSheetsProvider>
                  <Ready>
                    <Shell />
                  </Ready>
                </TaskSheetsProvider>
              </SheetHost>
            </RoutineReminderProvider>
          </FocusRuntimeProvider>
        </DayProvider>
      </OrganiceProvider>
    </SQLiteProvider>
  );
}

/** Keeps the opening picture until the first real screen can be drawn, so nothing blinks. */
function Ready({ children }: { children: ReactNode }) {
  const { loaded } = useOrganice();
  const { ready } = useDay();
  const go = loaded && ready;
  useEffect(() => {
    if (go) SplashScreen.hideAsync();
  }, [go]);
  return go ? children : null;
}

function Shell() {
  const look = useLook();
  const stock = look.dark ? DarkTheme : DefaultTheme;
  const theme = { ...stock, colors: { ...stock.colors, background: look.wall, card: look.wall, text: look.ink, border: look.line, primary: look.ink, notification: look.ink } };
  return (
    <ThemeProvider value={theme}>
      <StatusBar style={look.dark ? 'light' : 'dark'} />
      <NavigationBar style={look.dark ? 'light' : 'dark'} />
      <NotificationBridge />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: look.wall } }} />
    </ThemeProvider>
  );
}

// The last response is read again whenever the bridge restarts. Without this record, one tap
// on Done could also finish the next round of a repeating task.
const handledResponses = new Set<string>();

function NotificationBridge() {
  const db = useSQLiteContext();
  const { settings } = useOrganice();
  const { finish } = useDay();
  const { edit } = useTaskSheets();

  useEffect(() => {
    setUpNotifications().catch(() => undefined);
    const handle = async (response: Notifications.NotificationResponse) => {
      const action = response.actionIdentifier;
      const identifier = response.notification.request.identifier;
      const key = `${identifier}:${response.notification.date}:${action}`;
      if (handledResponses.has(key)) return;
      handledResponses.add(key);
      Notifications.clearLastNotificationResponse();
      const url = pathFromNotificationData(response.notification.request.content.data);
      const taskId = url?.startsWith('/task/') ? url.slice('/task/'.length) : null;
      if (taskId && action === TASK_DONE) {
        await finish(taskId, readReminderId(identifier)?.dayKey);
        return;
      }
      const choice: SnoozeChoice | null =
        action === SNOOZE_10 ? '10m' : action === SNOOZE_1H ? '1h' : action === SNOOZE_TOMORROW ? 'tomorrow' : null;
      if (taskId && choice) {
        const task = await getTask(db, taskId);
        if (task?.status === 'open') await remindLater(taskId, task.title, snoozedAt(choice, new Date(), settings.work_start_minute));
        return;
      }
      if (taskId) {
        router.navigate('/');
        edit(taskId);
      } else if (url) router.navigate(url as never);
    };

    const last = Notifications.getLastNotificationResponse();
    if (last) handle(last).catch(() => undefined);
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      handle(response).catch(() => undefined);
    });
    return () => subscription.remove();
  }, [db, edit, finish, settings.work_start_minute]);

  return null;
}

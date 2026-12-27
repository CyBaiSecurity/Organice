import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Linking, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { Page } from '@/components/page';
import { Sheet } from '@/components/sheet';
import { Body, Chip, MainButton, QuietButton, Row, Toggle } from '@/components/stone';
import { exportIdeas, importReviews } from '@/db';
import type { BackupSummary } from '@/db/backup';
import { buildIdeasFile } from '@/domain/ideasFile';
import { nowIso } from '@/domain/time';
import { chooseBackup, putBackupBack, saveBackup } from '@/services/backup';
import { calendarAvailability, requestCalendarAccess } from '@/services/calendarDevice';
import { askForNotifications, readNotificationAccess } from '@/services/notifications';
import { pickTextFile, shareTextFile } from '@/services/shareFile';
import { report } from '@/state/day';
import { useOrganice } from '@/state/organice';
import type { IconName } from '@/theme/icons';

const LOOKS: { value: string; label: string; icon?: IconName }[] = [
  { value: 'light', label: 'Light', icon: 'sun' },
  { value: 'dark', label: 'Dark', icon: 'moon' },
  { value: 'system', label: 'Auto' },
];
const WHEN = [
  { value: 0, label: 'At that time' },
  { value: 5, label: '5 minutes before' },
  { value: 15, label: '15 minutes before' },
  { value: 60, label: '1 hour before' },
];

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const { settings, saveSettings, refresh } = useOrganice();
  const [sheet, setSheet] = useState<'when' | 'backup' | 'restore' | 'ideas' | null>(null);
  const [found, setFound] = useState<BackupSummary | null>(null);
  const [blocked, setBlocked] = useState<{ reminders: boolean; calendar: boolean }>({ reminders: false, calendar: false });
  const offset = settings.default_reminder_offset;
  const phone = settings.show_phone_calendar === 1;
  const close = () => setSheet(null);

  const check = useCallback(async () => {
    const access = await readNotificationAccess();
    const calendar = await calendarAvailability();
    setBlocked({ reminders: !access.canSchedule || access.channelOff, calendar: calendar !== 'granted' });
  }, []);
  useFocusEffect(useCallback(() => { check().catch(() => undefined); }, [check]));
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => { if (next === 'active') check().catch(() => undefined); });
    return () => subscription.remove();
  }, [check]);

  async function toggleReminders() {
    await saveSettings({ default_reminder_offset: offset == null ? 0 : null });
    if (offset == null) await askForNotifications();
    await check();
  }

  async function togglePhoneCalendar() {
    if (!phone) await requestCalendarAccess();
    await saveSettings({ show_phone_calendar: phone ? 0 : 1 });
    await check();
  }

  async function allowReminders() {
    const access = await askForNotifications();
    if (!access.canSchedule || access.channelOff) await Linking.openSettings();
    await check();
  }

  async function choose() {
    const summary = await chooseBackup();
    if (summary) setFound(summary);
  }

  async function shareIdeas() {
    const ideas = await exportIdeas(db, null);
    if (ideas.length === 0) {
      Alert.alert('No ideas yet', 'Write an idea first. Then you can share it here.');
      return;
    }
    await shareTextFile('ideas.json', JSON.stringify(buildIdeasFile(ideas, nowIso()), null, 2), 'application/json');
  }

  async function bringComments() {
    const text = await pickTextFile();
    if (!text) return;
    const result = await importReviews(db, text);
    if ('error' in result) {
      Alert.alert('This file did not work', 'Choose the ideas file that was sent back to you.');
      return;
    }
    refresh();
    Alert.alert('Comments', result.updated === 0 ? 'There were no new comments in this file.' : `${result.updated} ${result.updated === 1 ? 'idea has' : 'ideas have'} a comment now.`);
  }

  const run = (work: () => Promise<void>) => {
    close();
    work().catch(report);
  };
  const when = WHEN.find((item) => item.value === offset)?.label ?? (offset === 1440 ? '1 day before' : `${offset} minutes before`);

  return (
    <Page title="Settings" onBack={() => router.navigate('/more')}>
      <View style={styles.part}>
        <Body header weight="bold">Look</Body>
        <View style={styles.looks} accessibilityRole="radiogroup">
          {LOOKS.map((item) => (
            <Chip key={item.value} radio small style={styles.grow} label={item.label} icon={item.icon} on={settings.appearance === item.value} onPress={() => { saveSettings({ appearance: item.value }).catch(report); }} />
          ))}
        </View>
      </View>
      <View style={styles.part}>
        <Toggle label="Remind me about tasks" on={offset != null} onPress={() => { toggleReminders().catch(report); }} />
        {offset != null ? <Row last label="When" detail={when} onPress={() => setSheet('when')} /> : null}
        {offset != null && blocked.reminders ? <Blocked text="This phone does not let Organice send reminders yet." onPress={() => { allowReminders().catch(report); }} /> : null}
        <Toggle label="Show my phone calendar" on={phone} onPress={() => { togglePhoneCalendar().catch(report); }} />
        {phone && blocked.calendar ? <Blocked text="This phone does not let Organice see your calendar yet." onPress={() => { Linking.openSettings().catch(report); }} /> : null}
      </View>
      <View style={styles.part}>
        <Body header weight="bold">Your data</Body>
        <Row icon="download-simple" label="Save a backup" onPress={() => setSheet('backup')} />
        <Row icon="upload-simple" label="Restore a backup" onPress={() => setSheet('restore')} />
        <Row last icon="share-network" label="Share my ideas" onPress={() => setSheet('ideas')} />
      </View>
      {sheet === 'when' ? (
        <Sheet title="Remind me" onClose={close}>
          <View>
            {WHEN.map((item, at) => (
              <Row key={item.value} label={item.label} trailing={item.value === offset ? 'check' : null} last={at === WHEN.length - 1} onPress={() => { close(); saveSettings({ default_reminder_offset: item.value }).catch(report); }} />
            ))}
          </View>
        </Sheet>
      ) : null}
      {sheet === 'backup' ? (
        <Sheet title="Save a backup" onClose={close}>
          <Body>This makes one file with everything in Organice. Keep it somewhere safe.</Body>
          <MainButton wide label="Save file" onPress={() => run(() => saveBackup(db))} />
        </Sheet>
      ) : null}
      {sheet === 'restore' ? (
        <Sheet title="Restore a backup" onClose={close}>
          <Body>Choose a file that Organice saved before. You will see what is in it first.</Body>
          <MainButton wide label="Choose file" onPress={() => run(choose)} />
        </Sheet>
      ) : null}
      {found ? (
        <Sheet title="Use this backup?" onClose={() => setFound(null)}>
          <Body weight="semi">{contents(found)}</Body>
          <Body>It replaces everything that is in Organice now.</Body>
          <MainButton wide label="Use this backup" onPress={() => { setFound(null); putBackupBack(db).catch(report); }} />
          <QuietButton label="Keep what I have" onPress={() => setFound(null)} />
        </Sheet>
      ) : null}
      {sheet === 'ideas' ? (
        <Sheet title="Share my ideas" onClose={close}>
          <Body>Send your ideas as a file so someone can comment on them.</Body>
          <MainButton wide label="Share file" onPress={() => run(shareIdeas)} />
          <QuietButton label="Bring comments back" onPress={() => run(bringComments)} />
        </Sheet>
      ) : null}
    </Page>
  );
}

function contents({ tasks, ideas, lists }: BackupSummary): string {
  const count = (many: number, one: string, more: string) => `${many} ${many === 1 ? one : more}`;
  return `${count(tasks, 'open task', 'open tasks')}, ${count(lists, 'list', 'lists')}, ${count(ideas, 'idea', 'ideas')}`;
}

function Blocked({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <View style={styles.blocked}>
      <Body size={15} muted>{text}</Body>
      <Chip small label="Allow it" onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  part: { marginTop: 26 },
  looks: { flexDirection: 'row', gap: 10, marginTop: 12 },
  grow: { flex: 1 },
  blocked: { gap: 12, paddingBottom: 14 },
});

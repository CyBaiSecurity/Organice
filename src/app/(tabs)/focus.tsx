import { memo, useLayoutEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { Page } from '@/components/page';
import { Sheet } from '@/components/sheet';
import { Body, Chip, Headline, MainButton, QuietButton, Row } from '@/components/stone';
import { BREAK_MINUTES, secondsLeft } from '@/domain/focusLifecycle';
import { report, useDay } from '@/state/day';
import { sessionTimes, useFocusRuntime, type FocusSound } from '@/state/focusRuntime';
import { useOrganice } from '@/state/organice';
import type { IconName } from '@/theme/icons';
import { useLook } from '@/theme/look';

const LENGTHS = [10, 25, 45];
const SOUNDS: { value: FocusSound; label: string; icon: IconName }[] = [
  { value: 'silence', label: 'Quiet', icon: 'speaker-simple-slash' },
  { value: 'rain', label: 'Rain', icon: 'cloud-rain' },
  { value: 'wind', label: 'Wind', icon: 'wind' },
  { value: 'cafe', label: 'Café', icon: 'coffee' },
];
const TICKS = Array.from({ length: 60 }, (_, index) => index);
const DIAL = 236;

/** Drawn again only when one more tick fills, not every second. */
const Ticks = memo(function Ticks({ filled, color }: { filled: number; color: string }) {
  return TICKS.map((index) => (
    <View key={index} style={[styles.tick, { backgroundColor: color, opacity: index < filled ? 0.95 : 0.17, transform: [{ rotate: `${index * 6}deg` }, { translateY: -(DIAL / 2 - 19) }] }]} />
  ));
});

export default function FocusScreen() {
  const look = useLook();
  const { settings, saveSettings } = useOrganice();
  const { open, todayKey, itemsOn } = useDay();
  const { session, breakOffered, start, startBreak, skipBreak, pause, resume, stop, setSound } = useFocusRuntime();
  // Undefined until something is chosen. Then the next task of today is suggested.
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const [choosing, setChoosing] = useState(false);
  // The time left is kept here. Reading the clock while drawing would show the first value forever,
  // because the React Compiler reuses it.
  const [counted, setCounted] = useState(0);

  const running = session != null && session.paused_at == null;
  useLayoutEffect(() => {
    if (!session) return;
    const count = () => setCounted(secondsLeft(sessionTimes(session), Date.now()));
    count();
    if (session.paused_at != null) return;
    const timer = setInterval(count, 250);
    return () => clearInterval(timer);
  }, [session]);

  const today = itemsOn(todayKey).filter((item) => !item.done);
  const suggested = picked === undefined ? today[0]?.taskId ?? null : picked;
  const taskId = session?.phase === 'focus' ? session.task_id : suggested;
  const task = open.find((item) => item.id === taskId);
  const resting = session?.phase === 'break' || (session == null && breakOffered);
  const total = session?.planned_seconds ?? (resting ? BREAK_MINUTES : settings.focus_minutes) * 60;
  const left = session ? counted : total;
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  const sound = (session?.phase === 'focus' ? session.sound : settings.white_noise) as FocusSound;
  const act = (work: Promise<unknown>) => { work.catch(report); };

  return (
    <Page title="Focus timer" onBack={() => router.navigate('/more')}>
      <View style={[styles.dial, look.stone]}>
        <Ticks filled={total > 0 ? Math.round(60 * (1 - left / total)) : 0} color={look.ink} />
        <View style={[styles.face, look.well]}>
          <Headline size={66} label={`${Math.floor(left / 60)} minutes ${left % 60} seconds left`}>{clock}</Headline>
        </View>
      </View>
      {resting ? (
        <Body weight="bold" size={19} style={styles.rest}>Good work. Take a short break.</Body>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Working on ${task?.title ?? 'anything'}`}
          accessibilityHint={session ? undefined : 'Chooses a task'}
          disabled={session != null}
          onPress={() => setChoosing(true)}
          style={({ pressed }) => [styles.job, pressed ? { opacity: 0.55 } : null]}>
          <Body size={14} muted>Working on</Body>
          <Body weight="bold" size={19} lines={2} style={styles.center}>{task?.title ?? 'Anything'}</Body>
        </Pressable>
      )}
      {session == null && !resting ? (
        <View style={styles.pick} accessibilityRole="radiogroup">
          {LENGTHS.map((minutes) => (
            <Chip key={minutes} radio small style={styles.grow} label={`${minutes} min`} on={settings.focus_minutes === minutes} onPress={() => act(saveSettings({ focus_minutes: minutes }))} />
          ))}
        </View>
      ) : null}
      {resting ? null : (
        <View style={styles.pick} accessibilityRole="radiogroup">
          {SOUNDS.map((item) => (
            <Chip
              key={item.value}
              radio
              stacked
              style={styles.grow}
              label={item.label}
              icon={item.icon}
              on={sound === item.value}
              onPress={() => act(Promise.all([saveSettings({ white_noise: item.value }), session ? setSound(item.value) : null]))}
            />
          ))}
        </View>
      )}
      <View style={styles.actions}>
        {session ? (
          <MainButton wide icon={running ? 'pause' : 'play'} label={running ? 'Pause' : 'Continue'} onPress={() => act(running ? pause() : resume())} />
        ) : resting ? (
          <MainButton wide icon="play" label="Start break" onPress={() => act(startBreak())} />
        ) : (
          <MainButton wide icon="play" label="Start" onPress={() => act(start({ minutes: settings.focus_minutes, sound, taskId: task?.id ?? null }))} />
        )}
        {session ? <QuietButton label={resting ? 'Skip break' : 'Stop'} onPress={() => act(stop())} /> : null}
        {!session && resting ? <QuietButton label="Skip break" onPress={skipBreak} /> : null}
      </View>
      {choosing ? (
        <Sheet title="Work on what?" onClose={() => setChoosing(false)}>
          <View>
            {today.map((item) => (
              <Row key={item.key} label={item.title} trailing={item.taskId === taskId ? 'check' : null} onPress={() => { setPicked(item.taskId); setChoosing(false); }} />
            ))}
            <Row last label="Anything" trailing={task ? null : 'check'} onPress={() => { setPicked(null); setChoosing(false); }} />
          </View>
        </Sheet>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  dial: { width: DIAL, height: DIAL, borderRadius: DIAL / 2, alignSelf: 'center', marginTop: 20, alignItems: 'center', justifyContent: 'center' },
  face: { width: DIAL - 76, height: DIAL - 76, borderRadius: (DIAL - 76) / 2, alignItems: 'center', justifyContent: 'center', paddingTop: 6 },
  tick: { position: 'absolute', width: 3, height: 14, borderRadius: 2, left: DIAL / 2 - 1.5, top: DIAL / 2 - 7 },
  job: { minHeight: 52, marginVertical: 12, alignItems: 'center', justifyContent: 'center' },
  rest: { textAlign: 'center', marginVertical: 22 },
  center: { textAlign: 'center' },
  pick: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  grow: { flex: 1 },
  actions: { gap: 10, marginTop: 4 },
});

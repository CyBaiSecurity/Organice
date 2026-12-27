import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { Page } from '@/components/page';
import { Sheet } from '@/components/sheet';
import { Body, Chip, Field, Headline, MainButton, QuietButton } from '@/components/stone';
import { addBlockToDay, addRoutineBlock, changeBlockOnDay, openRoutine } from '@/db';
import { manilaParts, type RoutineBlockView } from '@/domain/routine';
import { WEEK_LABELS } from '@/domain/time';
import { clockLabel } from '@/state/clock';
import { report, useDay } from '@/state/day';
import { blocksOnWeekday, useRoutineBlocks } from '@/state/routine';
import { TimeStep } from '@/state/sheets';
import { useLook } from '@/theme/look';

const NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const EXAMPLE = [['Wake up', 360], ['Breakfast', 420], ['Lunch', 720], ['Dinner', 1140], ['Sleep', 1320]] as const;

export default function RoutineScreen() {
  const db = useSQLiteContext();
  const look = useLook();
  const { now } = useDay();
  const { blocks, changed } = useRoutineBlocks();
  const clock = manilaParts(now);
  const [day, setDay] = useState(clock.isoWeekday);
  const [chosen, setChosen] = useState<RoutineBlockView | 'new' | null>(null);
  const rows = blocksOnWeekday(blocks ?? [], day);
  const current = day === clock.isoWeekday ? rows.filter((row) => row.startMinute != null && row.startMinute <= clock.minute).at(-1) : undefined;

  async function example() {
    await openRoutine(db);
    for (const [title, startMinute] of EXAMPLE) {
      await addRoutineBlock(db, { pattern: 'mon_wed', weekdays: [1, 2, 3, 4, 5, 6, 7], title, startMinute, role: 'fixed' });
    }
    changed();
  }

  return (
    <Page title="Daily routine" onBack={() => router.navigate('/more')}>
      <View style={styles.week} accessibilityRole="tablist">
        {WEEK_LABELS.map((item) => {
          const on = item.iso === day;
          return (
            <Pressable
              key={item.iso}
              accessibilityRole="tab"
              accessibilityLabel={NAMES[item.iso]}
              accessibilityState={{ selected: on }}
              onPress={() => setDay(item.iso)}
              style={({ pressed }) => [styles.day, on ? look.chosen : pressed ? look.pressed : null]}>
              <Body size={15} weight="semi" color={on ? look.onMain : look.ink}>{item.label[0]}</Body>
            </Pressable>
          );
        })}
      </View>
      {rows.map((row, at) => {
        const on = row === current;
        return (
          <Pressable
            key={row.id}
            accessibilityRole="button"
            accessibilityLabel={`${row.startMinute == null ? 'Any time' : clockLabel(row.startMinute)}, ${row.title}${on ? ', now' : ''}`}
            onPress={() => setChosen(row)}
            style={({ pressed }) => [styles.block, pressed ? { opacity: 0.6 } : null]}>
            <Body size={14} muted style={styles.time}>{row.startMinute == null ? 'Any time' : clockLabel(row.startMinute)}</Body>
            <View style={styles.knot}>
              <View style={[styles.cord, { backgroundColor: look.cord }, at === 0 ? { top: '50%' } : null, at === rows.length - 1 ? { bottom: '50%' } : null]} />
              <View style={[styles.bead, on ? look.chosen : look.knob]} />
            </View>
            {on ? <Headline size={31} style={styles.grow}>{row.title}</Headline> : <Body weight="semi" style={styles.grow}>{row.title}</Body>}
          </Pressable>
        );
      })}
      {blocks && rows.length === 0 ? <Body muted style={styles.none}>{blocks.length === 0 ? 'Write how a usual day goes, one part at a time.' : `Nothing on ${NAMES[day]} yet.`}</Body> : null}
      <Chip icon="plus" label="Add to this day" style={styles.add} onPress={() => setChosen('new')} />
      {blocks?.length === 0 ? <View style={styles.example}><QuietButton label="Start with an example" onPress={() => { example().catch(report); }} /></View> : null}
      {chosen ? (
        <BlockSheet
          key={chosen === 'new' ? 'new' : chosen.id}
          block={chosen === 'new' ? null : chosen}
          day={day}
          onClose={() => setChosen(null)}
          onSaved={() => { setChosen(null); changed(); }}
        />
      ) : null}
    </Page>
  );
}

function BlockSheet({ block, day, onClose, onSaved }: { block: RoutineBlockView | null; day: number; onClose: () => void; onSaved: () => void }) {
  const db = useSQLiteContext();
  const [title, setTitle] = useState(block?.title ?? '');
  const [minute, setMinute] = useState<number | null>(block ? block.startMinute : 720);
  const [timing, setTiming] = useState(false);
  const [sure, setSure] = useState(false);

  async function save() {
    if (block) await changeBlockOnDay(db, block.id, day, { title, startMinute: minute });
    else {
      await openRoutine(db);
      await addBlockToDay(db, day, title, minute ?? 720);
    }
    onSaved();
  }

  if (timing) {
    return <TimeStep minute={minute} onBack={() => setTiming(false)} onClose={onClose} onDone={(next) => { setMinute(next); setTiming(false); }} />;
  }
  return (
    <Sheet title={block ? 'Change' : `Add to ${NAMES[day]}`} onClose={onClose}>
      <Field autoFocus={!block} value={title} onChangeText={setTitle} accessibilityLabel="Name" placeholder="Example: Breakfast" maxLength={200} returnKeyType="done" />
      <Chip icon="clock" label={minute == null ? 'Set a time' : clockLabel(minute)} onPress={() => setTiming(true)} />
      {block && block.weekdays.length > 1 ? <Body size={15} muted>{`This changes ${NAMES[day]} only.`}</Body> : null}
      <MainButton wide label="Save" disabled={!title.trim()} onPress={() => { save().catch(report); }} />
      {block ? (
        <QuietButton
          icon="trash"
          label={sure ? 'Tap again to delete' : 'Delete'}
          onPress={() => {
            if (!sure) { setSure(true); return; }
            changeBlockOnDay(db, block.id, day, null).then(onSaved).catch(report);
          }}
        />
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 20, marginBottom: 14, marginHorizontal: -4 },
  day: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  block: { flexDirection: 'row', alignItems: 'center', minHeight: 64 },
  time: { width: 82 },
  knot: { width: 40, alignSelf: 'stretch', justifyContent: 'center' },
  cord: { position: 'absolute', left: 13, top: 0, bottom: 0, width: 2 },
  bead: { width: 28, height: 28, borderRadius: 14 },
  grow: { flex: 1 },
  none: { paddingVertical: 12 },
  add: { marginTop: 18 },
  example: { marginTop: 10 },
});

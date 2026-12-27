import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type TextInput } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';

import { Month } from '@/components/month';
import { Sheet } from '@/components/sheet';
import { Body, Check, Chip, Field, MainButton, QuietButton, Row } from '@/components/stone';
import { TimeWheel } from '@/components/wheel';
import { createTask, getTask, listChecklist, markIdeaUsed, setChecklistDone, updateTask, type ChecklistRow, type TaskRow } from '@/db';
import { dayLabel, repeatLabel } from '@/domain/capture';
import { dueFor } from '@/domain/day';
import { NO_REPEAT, readChangedTask, readNewTask, storedDayFor, type FormPick, type FormResult, type Repeat } from '@/domain/taskForm';
import { addLocalDays, localDateKey, minutesOfDay, parseLocalDateKey, startOfLocalDay } from '@/domain/time';
import { askForNotifications } from '@/services/notifications';
import { clockLabel } from '@/state/clock';
import { report, useDay } from '@/state/day';
import { useOrganice } from '@/state/organice';

type AddOptions = { text?: string; notes?: string; ideaId?: string };
type Sheets = { add: (options?: AddOptions) => void; edit: (taskId: string) => void };
type Open = { kind: 'add'; options: AddOptions; pick: FormPick; at: number } | { kind: 'edit'; task: TaskRow; at: number } | null;

const Context = createContext<Sheets | null>(null);

export function TaskSheetsProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [open, setOpen] = useState<Open>(null);
  // Words typed and not added yet are still there after closing the sheet by mistake.
  const draft = useRef<FormPick | null>(null);

  const add = useCallback((options: AddOptions = {}) => {
    const kept = options.text == null ? draft.current : null;
    setOpen({ kind: 'add', options, pick: kept ?? { text: options.text ?? '' }, at: Date.now() });
  }, []);
  const edit = useCallback((taskId: string) => {
    getTask(db, taskId)
      .then((task) => { if (task) setOpen({ kind: 'edit', task, at: Date.now() }); })
      .catch(report);
  }, [db]);
  const value = useMemo(() => ({ add, edit }), [add, edit]);

  return (
    <Context.Provider value={value}>
      {children}
      {open?.kind === 'add' ? (
        <AddSheet
          key={open.at}
          first={open.pick}
          options={open.options}
          onClose={(left) => {
            if (open.options.text == null) draft.current = left.text.trim() ? left : null;
            setOpen(null);
          }}
        />
      ) : null}
      {open?.kind === 'edit' ? <EditSheet key={open.at} task={open.task} onClose={() => setOpen(null)} /> : null}
    </Context.Provider>
  );
}

export function useTaskSheets(): Sheets {
  const value = useContext(Context);
  if (!value) throw new Error('TaskSheetsProvider is missing.');
  return value;
}

type Step = 'form' | 'day' | 'time' | 'list';

/** "Today", "Every day", "Every Mon, Wed", then the time. */
export function whenLabel(result: Pick<FormResult, 'dayKey' | 'minute' | 'repeat'>, todayKey: string): string {
  const time = result.minute == null ? null : clockLabel(result.minute);
  if (!result.dayKey) return '';
  const day = repeatName(result.repeat) ?? dayLabel(parseLocalDateKey(result.dayKey), parseLocalDateKey(todayKey));
  return [day, time].filter(Boolean).join(', ');
}

export function repeatName(repeat: Repeat): string | null {
  if (repeat.kind === 'none') return null;
  if (repeat.kind === 'after_complete') return 'Repeats';
  const days = (repeat.days ?? '').split(',').map(Number).filter(Boolean);
  if (repeat.kind === 'weekly' && days.length === 0) return 'Every week';
  return repeatLabel(repeat.kind, days);
}

function WhenChips({
  result, todayKey, pick, onPick, onStep, canClear,
}: {
  result: FormResult;
  todayKey: string;
  pick: FormPick;
  onPick: (next: FormPick) => void;
  onStep: (step: Step) => void;
  canClear?: boolean;
}) {
  const tomorrowKey = localDateKey(addLocalDays(startOfLocalDay(parseLocalDateKey(todayKey)), 1));
  const plain = result.repeat.kind === 'none';
  const daily = result.repeat.kind === 'daily';
  const other = daily || result.dayKey == null ? false : !plain || (result.dayKey !== todayKey && result.dayKey !== tomorrowKey);
  const choose = (dayKey: string) => {
    const again = plain && result.dayKey === dayKey && canClear;
    onPick({ ...pick, dayKey: again ? null : dayKey, repeat: NO_REPEAT, ...(again ? { minute: null } : {}) });
  };
  const mark = (on: boolean) => (on ? ('check' as const) : undefined);
  return (
    <View style={styles.chips}>
      <View style={styles.pair}>
        <Chip style={styles.half} label="Today" icon={mark(plain && result.dayKey === todayKey)} on={plain && result.dayKey === todayKey} onPress={() => choose(todayKey)} />
        <Chip style={styles.half} label="Tomorrow" icon={mark(plain && result.dayKey === tomorrowKey)} on={plain && result.dayKey === tomorrowKey} onPress={() => choose(tomorrowKey)} />
      </View>
      <View style={styles.pair}>
        <Chip
          style={styles.half}
          label="Every day"
          icon={mark(daily)}
          on={daily}
          onPress={() => onPick({ ...pick, dayKey: undefined, repeat: daily ? NO_REPEAT : { kind: 'daily', days: null } })}
        />
        <Chip
          style={styles.half}
          label={other ? repeatName(result.repeat) ?? dayLabel(parseLocalDateKey(result.dayKey ?? todayKey), parseLocalDateKey(todayKey)) : 'Pick a day'}
          icon={mark(other)}
          on={other}
          onPress={() => onStep('day')}
        />
      </View>
      <Chip label={result.minute == null ? 'Set a time' : clockLabel(result.minute)} icon="clock" on={result.minute != null} onPress={() => onStep('time')} />
    </View>
  );
}

function DayStep({ result, todayKey, onDone, onBack, onClose }: { result: FormResult; todayKey: string; onDone: (day: string) => void; onBack: () => void; onClose: () => void }) {
  return (
    <Sheet title="Which day?" onBack={onBack} onClose={onClose}>
      <Month selected={result.repeat.kind === 'none' ? result.dayKey : null} todayKey={todayKey} notBefore={todayKey} onSelect={onDone} />
    </Sheet>
  );
}

/** Also used by the routine, where a time is always needed. */
export function TimeStep({
  minute, onDone, onBack, onClose, canRemove,
}: {
  minute: number | null;
  onDone: (minute: number | null) => void;
  onBack: () => void;
  onClose: () => void;
  canRemove?: boolean;
}) {
  // The wheel opens on the next full hour, because that is close to most answers.
  const [value, setValue] = useState(() => minute ?? Math.min(23, Math.floor(minutesOfDay(new Date()) / 60) + 1) * 60);
  return (
    <Sheet title="What time?" onBack={onBack} onClose={onClose}>
      <TimeWheel minute={value} onChange={setValue} />
      <MainButton wide label={`Set ${clockLabel(value)}`} onPress={() => onDone(value)} />
      {canRemove && minute != null ? <QuietButton label="Remove time" onPress={() => onDone(null)} /> : null}
    </Sheet>
  );
}

function AddSheet({ first, options, onClose }: { first: FormPick; options: AddOptions; onClose: (left: FormPick) => void }) {
  const db = useSQLiteContext();
  const { settings } = useOrganice();
  const { now, todayKey, lists, inboxId, changed, addDay } = useDay();
  const [pick, showPick] = useState<FormPick>(first);
  // The newest words. A quick tap on the keyboard's tick can come before React has drawn the last one.
  const latest = useRef(first);
  const setPick = (next: FormPick) => {
    latest.current = next;
    showPick(next);
  };
  const [step, setStep] = useState<Step>('form');
  const [added, setAdded] = useState<{ id: string; title: string; when: string }[]>([]);
  const input = useRef<TextInput>(null);
  const saving = useRef(false);
  const idea = useRef(options.ideaId ?? null);
  const calendarDay = addDay.current && addDay.current >= todayKey ? addDay.current : todayKey;
  const read = (from: FormPick) => readNewTask(from, { now, lists: lists.filter((list) => list.is_inbox !== 1), defaultDayKey: calendarDay });
  const result = read(pick);
  const has = pick.text.trim().length > 0;
  const close = () => onClose(latest.current);

  /** The keyboard's tick brings its own text, because it can overtake the last letters. */
  async function save(typed = latest.current.text) {
    const current = { ...latest.current, text: typed };
    const result = read(current);
    if (!current.text.trim()) {
      if (added.length > 0) close();
      return;
    }
    const listId = result.listId ?? settings.default_list_id ?? inboxId;
    // A line such as "bukas 5pm" is all date and no task. Its words are then the title.
    const title = result.title || current.text.trim();
    if (saving.current || !listId) return;
    saving.current = true;
    try {
      const task = await createTask(db, {
        list_id: listId,
        title,
        notes: idea.current ? options.notes : '',
        ...dueFor(result.dayKey, result.minute),
        repeat_kind: result.repeat.kind,
        repeat_days: result.repeat.days,
      });
      if (idea.current) {
        await markIdeaUsed(db, idea.current, task.id);
        idea.current = null;
      }
      setAdded((rows) => [...rows, { id: task.id, title, when: whenLabel(result, todayKey) }]);
      // The next one is probably for the same day, but not at the same time.
      input.current?.clear();
      setPick({ text: '', dayKey: current.repeat ? undefined : current.dayKey });
      if (result.minute != null && settings.default_reminder_offset != null) await askForNotifications().catch(() => undefined);
      await changed(task.id);
      // An idea is one task, so the sheet is finished. Otherwise it waits for the next one.
      if (options.ideaId) onClose({ text: '' });
      else input.current?.focus();
    } catch (error) {
      report(error);
    } finally {
      saving.current = false;
    }
  }

  if (step === 'day') {
    return (
      <DayStep
        result={result}
        todayKey={todayKey}
        onBack={() => setStep('form')}
        onClose={close}
        onDone={(dayKey) => { setPick({ ...pick, dayKey, repeat: NO_REPEAT }); setStep('form'); }}
      />
    );
  }
  if (step === 'time') {
    return (
      <TimeStep
        minute={result.minute}
        canRemove
        onBack={() => setStep('form')}
        onClose={close}
        onDone={(minute) => { setPick({ ...pick, minute }); setStep('form'); }}
      />
    );
  }
  return (
    <Sheet
      title="Add tasks"
      onClose={close}
      footer={<MainButton wide label={has || added.length === 0 ? 'Add' : 'Done'} disabled={!has && added.length === 0} onPress={() => { save(); }} />}>
      {added.length > 0 ? <Added rows={added} /> : null}
      <Field
        ref={input}
        autoFocus
        value={pick.text}
        onChangeText={(text) => setPick({ ...latest.current, text })}
        placeholder={added.length > 0 ? 'Add another' : 'What do you need to do?'}
        maxLength={300}
        returnKeyType="done"
        submitBehavior="submit"
        onSubmitEditing={(event) => { save(event.nativeEvent.text); }}
      />
      <WhenChips result={result} todayKey={todayKey} pick={pick} onPick={setPick} onStep={setStep} />
    </Sheet>
  );
}

function Added({ rows }: { rows: { id: string; title: string; when: string }[] }) {
  const scroll = useRef<ScrollView>(null);
  return (
    <ScrollView ref={scroll} style={styles.added} nestedScrollEnabled keyboardShouldPersistTaps="handled" onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
      {rows.map((row) => (
        <View key={row.id} accessible accessibilityLiveRegion="polite" accessibilityLabel={`Added ${row.title}, ${row.when}`} style={styles.addedRow}>
          <Body weight="semi" lines={1} style={styles.grow}>{row.title}</Body>
          <Body size={15} muted lines={1}>{row.when}</Body>
        </View>
      ))}
    </ScrollView>
  );
}

function EditSheet({ task, onClose }: { task: TaskRow; onClose: () => void }) {
  const db = useSQLiteContext();
  const { settings } = useOrganice();
  const { now, todayKey, lists, inboxId, changed, remove } = useDay();
  const [pick, setPick] = useState<FormPick>({ text: task.title });
  const [notes, setNotes] = useState(task.notes);
  const [step, setStep] = useState<Step>('form');
  const [sure, setSure] = useState(false);
  const [steps, setSteps] = useState<ChecklistRow[]>([]);
  const result = readChangedTask(pick, task, now);
  const list = lists.find((item) => item.id === result.listId);

  useEffect(() => {
    listChecklist(db, task.id).then(setSteps).catch(() => undefined);
  }, [db, task.id]);

  async function save() {
    try {
      const storedDay = storedDayFor(result, task, todayKey);
      const due = dueFor(storedDay, result.minute);
      // A task from an earlier version can have a start. It keeps its length.
      const start = task.start_at && task.due_at && due.due_at && due.all_day === 0
        ? new Date(new Date(due.due_at).getTime() - (new Date(task.due_at).getTime() - new Date(task.start_at).getTime())).toISOString()
        : null;
      await updateTask(db, task.id, {
        title: result.title,
        ...(notes !== task.notes ? { notes } : {}),
        ...(result.listId && result.listId !== task.list_id ? { list_id: result.listId } : {}),
        ...(result.moved ? { ...due, start_at: start, repeat_kind: result.repeat.kind, repeat_days: result.repeat.days } : {}),
      });
      onClose();
      if (result.moved && result.minute != null && settings.default_reminder_offset != null) await askForNotifications().catch(() => undefined);
      await changed(task.id);
    } catch (error) {
      report(error);
    }
  }

  if (step === 'day') {
    return (
      <DayStep
        result={result}
        todayKey={todayKey}
        onBack={() => setStep('form')}
        onClose={onClose}
        onDone={(dayKey) => { setPick({ ...pick, dayKey, repeat: NO_REPEAT }); setStep('form'); }}
      />
    );
  }
  if (step === 'time') {
    return (
      <TimeStep
        minute={result.minute}
        canRemove
        onBack={() => setStep('form')}
        onClose={onClose}
        onDone={(minute) => { setPick({ ...pick, minute }); setStep('form'); }}
      />
    );
  }
  if (step === 'list') {
    const choose = (listId: string | null) => { setPick({ ...pick, listId }); setStep('form'); };
    return (
      <Sheet title="Which list?" onBack={() => setStep('form')} onClose={onClose}>
        <View>
          {lists.filter((item) => item.is_inbox !== 1).map((item) => (
            <Row key={item.id} label={item.name} trailing={item.id === result.listId ? 'check' : null} onPress={() => choose(item.id)} />
          ))}
          <Row last label="No list" trailing={result.listId === inboxId ? 'check' : null} onPress={() => choose(inboxId)} />
        </View>
      </Sheet>
    );
  }
  return (
    <Sheet title="Change task" onClose={onClose}>
      <Field value={pick.text} onChangeText={(text) => setPick({ ...pick, text })} accessibilityLabel="Task" placeholder="What do you need to do?" maxLength={300} returnKeyType="done" />
      <WhenChips result={result} todayKey={todayKey} pick={pick} onPick={setPick} onStep={setStep} canClear />
      {lists.length > 1 ? <Chip icon="folder-simple" label={list && list.is_inbox !== 1 ? list.name : 'No list'} onPress={() => setStep('list')} /> : null}
      {steps.length > 0 ? (
        <View>
          {steps.map((item) => (
            <View key={item.id} style={styles.stepRow}>
              <Check
                done={item.done === 1}
                label={item.title}
                onPress={() => {
                  const done = item.done === 1 ? 0 : 1;
                  setChecklistDone(db, item.id, done)
                    .then(() => setSteps((current) => current.map((row) => (row.id === item.id ? { ...row, done } : row))))
                    .catch(report);
                }}
              />
              <Body weight="semi" muted={item.done === 1} style={styles.grow}>{item.title}</Body>
            </View>
          ))}
        </View>
      ) : null}
      {task.notes ? <Field multiline value={notes} onChangeText={setNotes} accessibilityLabel="Notes" placeholder="Notes" /> : null}
      <MainButton wide label="Save" disabled={!result.title} onPress={() => { save(); }} />
      <QuietButton
        icon="trash"
        label={sure ? 'Tap again to delete' : 'Delete'}
        onPress={() => {
          if (!sure) { setSure(true); return; }
          onClose();
          remove(task.id).catch(report);
        }}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  chips: { gap: 12 },
  pair: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  grow: { flex: 1 },
  added: { maxHeight: 112, flexGrow: 0 },
  addedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7 },
  stepRow: { flexDirection: 'row', alignItems: 'center' },
});

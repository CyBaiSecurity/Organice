import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { Page } from '@/components/page';
import { QuickAdd } from '@/components/quickAdd';
import { Body, QuietButton, TaskLine } from '@/components/stone';
import { createTask, deleteListKeepingTasks, listTasks, type TaskRow } from '@/db';
import { dueFor, openDayKey, taskMinute } from '@/domain/day';
import { readNewTask } from '@/domain/taskForm';
import { report, useDay } from '@/state/day';
import { useTaskSheets, whenLabel } from '@/state/sheets';

const DONE_SHOWN = 20;

export default function ListScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // A new key gives every list its own page, although they share one tab.
  return <ListPage key={id} id={id} />;
}

function ListPage({ id }: { id: string }) {
  const db = useSQLiteContext();
  const { lists, open, now, todayKey, itemsOn, changed, toggle } = useDay();
  const { edit } = useTaskSheets();
  const [done, setDone] = useState<TaskRow[]>([]);
  const [sure, setSure] = useState(false);
  const list = lists.find((item) => item.id === id);
  const inbox = list?.is_inbox === 1;
  const belongs = (task: TaskRow) => task.list_id === id && (!inbox || !task.due_at);
  // A repeating task that was done today is already waiting for its next day. It still shows as done.
  const rounds = new Map(itemsOn(todayKey).filter((item) => item.roundId).map((item) => [item.taskId, item.roundId]));
  const all = open.filter(belongs);
  const tasks = [...all.filter((task) => !rounds.has(task.id)), ...all.filter((task) => rounds.has(task.id))];

  useEffect(() => {
    listTasks(db, { listId: id, status: 'completed' })
      .then((rows) => setDone(rows.sort((left, right) => (right.completed_at ?? '').localeCompare(left.completed_at ?? '')).slice(0, DONE_SHOWN)))
      .catch(report);
  }, [db, id, open]);

  async function add(text: string) {
    const result = readNewTask({ text }, { now, lists: [], defaultDayKey: null });
    await createTask(db, {
      list_id: id, title: result.title || text, ...dueFor(result.dayKey, result.minute), repeat_kind: result.repeat.kind, repeat_days: result.repeat.days,
    });
    await changed();
  }

  const back = () => router.navigate('/lists');
  if (!list) return <Page title="Lists" onBack={back}><Body muted style={{ marginTop: 22 }}>This list is gone.</Body></Page>;
  const name = inbox ? 'No day yet' : list.name;
  return (
    <Page title={name} onBack={back}>
      <QuickAdd placeholder={inbox ? 'Add a task' : `Add to ${list.name}`} onAdd={add} />
      {tasks.length === 0 && done.length === 0 ? <Body muted style={{ paddingVertical: 12 }}>Nothing here yet.</Body> : null}
      <View>
        {tasks.map((task) => (
          <TaskLine
            key={task.id}
            title={task.title}
            detail={whenLabel({ dayKey: openDayKey(task, todayKey), minute: taskMinute(task), repeat: { kind: task.repeat_kind, days: task.repeat_days } }, todayKey)}
            done={rounds.has(task.id)}
            onToggle={() => { toggle({ taskId: task.id, done: rounds.has(task.id), roundId: rounds.get(task.id) ?? null }); }}
            onPress={() => edit(task.id)}
          />
        ))}
        {done.filter(belongs).map((task) => (
          <TaskLine key={task.id} title={task.title} done onToggle={() => { toggle({ taskId: task.id, done: true, roundId: null }); }} onPress={() => edit(task.id)} />
        ))}
      </View>
      {inbox ? null : (
        <View style={{ marginTop: 18, alignItems: 'center' }}>
          <QuietButton
            icon="trash"
            label={sure ? 'Tap again to delete this list' : 'Delete list'}
            onPress={() => {
              if (!sure) { setSure(true); return; }
              back();
              deleteListKeepingTasks(db, id).then(() => changed()).catch(report);
            }}
          />
          {sure ? <Body size={15} muted>Your tasks will be kept.</Body> : null}
        </View>
      )}
    </Page>
  );
}

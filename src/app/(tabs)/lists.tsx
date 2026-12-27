import { View } from 'react-native';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { Page } from '@/components/page';
import { QuickAdd } from '@/components/quickAdd';
import { Body, Row } from '@/components/stone';
import { createList } from '@/db';
import { useDay } from '@/state/day';

export default function ListsScreen() {
  const db = useSQLiteContext();
  const { lists, open, inboxId, changed } = useDay();
  const own = lists.filter((list) => list.is_inbox !== 1);
  const count = (id: string) => open.filter((task) => task.list_id === id).length;
  // Tasks with no day and no list would be on no screen at all, so they are gathered here.
  const loose = open.filter((task) => task.list_id === inboxId && !task.due_at).length;

  return (
    <Page title="Lists" onBack={() => router.navigate('/more')}>
      <QuickAdd placeholder="New list" onAdd={async (name) => { await createList(db, { name, accent: 'ink' }); await changed(); }} />
      {own.length === 0 && loose === 0 ? <Body muted style={{ paddingVertical: 12 }}>For things that belong together, like groceries.</Body> : null}
      <View>
        {own.map((list, at) => (
          <Row
            key={list.id}
            label={list.name}
            detail={count(list.id) ? String(count(list.id)) : null}
            last={at === own.length - 1 && loose === 0}
            onPress={() => router.navigate({ pathname: '/list/[id]', params: { id: list.id } })}
          />
        ))}
        {loose > 0 && inboxId ? (
          <Row last label="No day yet" detail={String(loose)} onPress={() => router.navigate({ pathname: '/list/[id]', params: { id: inboxId } })} />
        ) : null}
      </View>
    </Page>
  );
}

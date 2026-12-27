import { useEffect } from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';

import { useTaskSheets } from '@/state/sheets';

/** A link to a task, for example from a reminder, opens Today with that task's sheet. */
export default function TaskLink() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { edit } = useTaskSheets();
  useEffect(() => { if (id) edit(id); }, [edit, id]);
  return <Redirect href="/" />;
}

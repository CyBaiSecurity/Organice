import { useCallback, useEffect, useState } from 'react';
import { useSQLiteContext } from 'expo-sqlite';

import { listRoutineBlocks, toRoutineBlockView } from '@/db';
import type { RoutineBlockView } from '@/domain/routine';
import { report } from '@/state/day';
import { useOrganice } from '@/state/organice';

/** The blocks of the week. `refresh` also brings the routine reminders on the phone up to date. */
export function useRoutineBlocks(): { blocks: RoutineBlockView[] | null; changed: () => void } {
  const db = useSQLiteContext();
  const { tick, refresh } = useOrganice();
  const [blocks, setBlocks] = useState<RoutineBlockView[] | null>(null);
  useEffect(() => {
    listRoutineBlocks(db).then((rows) => setBlocks(rows.map(toRoutineBlockView))).catch(report);
  }, [db, tick]);
  return { blocks, changed: useCallback(() => refresh(), [refresh]) };
}

/** A weekday in clock order. Parts without a time come last, in the order they were written. */
export function blocksOnWeekday(blocks: readonly RoutineBlockView[], iso: number): RoutineBlockView[] {
  return blocks
    .filter((block) => block.enabled && block.weekdays.includes(iso))
    .sort((left, right) => (left.startMinute ?? 1440) - (right.startMinute ?? 1440) || left.sort - right.sort);
}

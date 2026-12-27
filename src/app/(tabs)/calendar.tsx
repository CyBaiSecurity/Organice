import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { Month } from '@/components/month';
import { Page } from '@/components/page';
import { Body, Row, TaskLine } from '@/components/stone';
import { dayLabel } from '@/domain/capture';
import { markedDays } from '@/domain/day';
import { addLocalDays, localDateKey, parseLocalDateKey, startOfLocalDay } from '@/domain/time';
import { calendarAvailability, eventsBetween, openDeviceEvent, type DeviceEvent } from '@/services/calendarDevice';
import { clockLabel, formatTime } from '@/state/clock';
import { report, useDay } from '@/state/day';
import { useOrganice } from '@/state/organice';
import { useTaskSheets } from '@/state/sheets';

function eventIsOn(event: DeviceEvent, dayKey: string): boolean {
  if (event.allDay) {
    const first = event.startAt.slice(0, 10);
    // The phone gives the day after the last one as the end.
    return first === dayKey || (first < dayKey && event.endAt.slice(0, 10) > dayKey);
  }
  const start = startOfLocalDay(parseLocalDateKey(dayKey));
  return new Date(event.startAt) < addLocalDays(start, 1) && new Date(event.endAt) > start;
}

export default function CalendarScreen() {
  const { settings } = useOrganice();
  const { todayKey, open, itemsOn, toggle, needSince, addDay } = useDay();
  const { edit } = useTaskSheets();
  const [selected, setSelected] = useState(todayKey);
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [events, setEvents] = useState<DeviceEvent[]>([]);
  const [visits, setVisits] = useState(0);
  const phone = settings.show_phone_calendar === 1;

  // While this screen is open, Add puts new tasks on the chosen day.
  useFocusEffect(useCallback(() => {
    addDay.current = selected;
    return () => { addDay.current = null; };
  }, [addDay, selected]));
  useFocusEffect(useCallback(() => setVisits((value) => value + 1), []));

  useEffect(() => {
    needSince(localDateKey(month));
  }, [month, needSince]);

  useEffect(() => {
    let live = true;
    async function read(): Promise<DeviceEvent[]> {
      if (!phone || (await calendarAvailability()) !== 'granted') return [];
      return eventsBetween(month, new Date(month.getFullYear(), month.getMonth() + 1, 1));
    }
    read().catch(() => []).then((rows) => { if (live) setEvents(rows); });
    return () => { live = false; };
  }, [month, phone, visits]);

  const linked = new Set(open.map((task) => task.calendar_event_id).filter(Boolean));
  const shown = events.filter((event) => !linked.has(event.id));
  const items = itemsOn(selected);
  const today = shown.filter((event) => eventIsOn(event, selected));

  return (
    <Page title="Calendar">
      <Month
        selected={selected}
        todayKey={todayKey}
        onSelect={setSelected}
        onMonth={(next) => {
          // The list below always belongs to the month on screen.
          const first = localDateKey(next);
          setMonth(next);
          setSelected(todayKey.slice(0, 7) === first.slice(0, 7) ? todayKey : first);
        }}
        marked={(days) => {
          const dots = markedDays(open, days, todayKey);
          for (const day of days) if (shown.some((event) => eventIsOn(event, day))) dots.add(day);
          return dots;
        }}
      />
      <Body header weight="bold" style={styles.day}>
        {/^\w+$/.test(dayLabel(parseLocalDateKey(selected), parseLocalDateKey(todayKey)))
          ? dayLabel(parseLocalDateKey(selected), parseLocalDateKey(todayKey))
          : parseLocalDateKey(selected).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
      </Body>
      {items.length === 0 && today.length === 0 ? <Body muted style={styles.none}>Nothing planned</Body> : null}
      <View>
        {items.map((item) => (
          <TaskLine
            key={item.key}
            title={item.title}
            detail={item.minute == null ? null : clockLabel(item.minute)}
            done={item.done}
            waiting={!item.canToggle && !item.done}
            onToggle={() => { if (item.canToggle) toggle(item); }}
            onPress={() => edit(item.taskId)}
          />
        ))}
        {today.map((event, at) => (
          <Row
            key={`${event.id}:${event.startAt}`}
            icon="calendar-blank"
            label={event.title || 'Busy'}
            detail={event.allDay ? 'All day' : formatTime(new Date(event.startAt))}
            trailing={null}
            last={at === today.length - 1}
            onPress={() => { openDeviceEvent(event.id).catch(report); }}
          />
        ))}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  day: { marginTop: 24, marginBottom: 6 },
  none: { paddingVertical: 10 },
});

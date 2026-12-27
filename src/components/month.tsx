import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Body, Headline, RoundButton } from '@/components/stone';
import { localDateKey, parseLocalDateKey, WEEK_LABELS } from '@/domain/time';
import { useLook } from '@/theme/look';

function firstOf(dayKey: string): Date {
  const day = parseLocalDateKey(dayKey);
  return new Date(day.getFullYear(), day.getMonth(), 1);
}

export function monthDays(cursor: Date): string[] {
  const count = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  return Array.from({ length: count }, (_, index) => localDateKey(new Date(cursor.getFullYear(), cursor.getMonth(), index + 1)));
}

export function Month({
  selected, todayKey, onSelect, marked, notBefore, onMonth,
}: {
  selected: string | null;
  todayKey: string;
  onSelect: (dayKey: string) => void;
  marked?: (days: string[]) => ReadonlySet<string>;
  /** Earlier days can not be chosen. */
  notBefore?: string;
  onMonth?: (first: Date) => void;
}) {
  const look = useLook();
  const [cursor, setCursor] = useState(() => firstOf(selected ?? todayKey));
  const days = monthDays(cursor);
  const dots = marked?.(days);
  const cells: (string | null)[] = [...Array.from({ length: cursor.getDay() }, () => null), ...days];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));

  function move(by: number) {
    const next = new Date(cursor.getFullYear(), cursor.getMonth() + by, 1);
    setCursor(next);
    onMonth?.(next);
  }

  return (
    <View>
      <View style={styles.head}>
        <RoundButton icon="caret-left" label="Month before" onPress={() => move(-1)} />
        <Headline size={27}>{cursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</Headline>
        <RoundButton icon="caret-right" label="Month after" onPress={() => move(1)} />
      </View>
      <View style={styles.week} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {WEEK_LABELS.map((day) => <View key={day.iso} style={styles.cell}><Body size={14} weight="semi" muted>{day.label[0]}</Body></View>)}
      </View>
      {weeks.map((week, at) => (
        <View key={at} style={styles.week}>
          {week.map((day, column) => {
            if (!day) return <View key={`empty-${column}`} style={styles.cell} />;
            const on = day === selected;
            const today = day === todayKey;
            const off = notBefore != null && day < notBefore;
            return (
              <View key={day} style={styles.cell}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${parseLocalDateKey(day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}${today ? ', today' : ''}${dots?.has(day) ? ', has tasks' : ''}`}
                  accessibilityState={{ selected: on, disabled: off }}
                  disabled={off}
                  onPress={() => onSelect(day)}
                  style={({ pressed }) => [styles.day, on ? look.chosen : pressed ? look.pressed : null, off ? styles.off : null]}>
                  <Body size={16} weight={on || today ? 'bold' : 'medium'} color={on ? look.onMain : look.ink} style={today && !on ? styles.today : null}>
                    {String(Number(day.slice(8)))}
                  </Body>
                  {dots?.has(day) ? <View style={[styles.dot, { backgroundColor: on ? look.onMain : look.ink }]} /> : null}
                </Pressable>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 20, marginBottom: 12 },
  week: { flexDirection: 'row', marginHorizontal: -4 },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 28 },
  day: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  today: { textDecorationLine: 'underline' },
  off: { opacity: 0.4 },
  dot: { position: 'absolute', bottom: 5, width: 5, height: 5, borderRadius: 2.5 },
});

import { useEffect, useRef, useState } from 'react';
import { PixelRatio, ScrollView, StyleSheet, Text, View, type AccessibilityActionEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { FONT, useLook } from '@/theme/look';

// A whole number of pixels, or the rows slowly drift away from the middle.
const ROW = PixelRatio.roundToNearestPixel(60);
const HEIGHT = 220;
const PAD = (HEIGHT - ROW) / 2;
const HOURS = Array.from({ length: 12 }, (_, index) => String(index + 1));
const MINUTES = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, '0'));
const HALVES = ['AM', 'PM'];

/** With `loops` above 1 the values repeat, so 45 is a short spin back from 00. */
function Column({ label, values, index, loops = 1, onIndex }: { label: string; values: readonly string[]; index: number; loops?: number; onIndex: (next: number) => void }) {
  const look = useLook();
  const scroll = useRef<ScrollView>(null);
  const count = values.length;
  const middle = Math.floor(loops / 2) * count;
  // The row the wheel stands on. A change that comes from the finger must not scroll it again.
  const row = useRef(middle + index);
  const [start] = useState(() => (middle + index) * ROW);
  const [stops] = useState(() => Array.from({ length: count * loops }, (_, at) => at * ROW));

  useEffect(() => {
    if (row.current % count === index) return;
    row.current = middle + index;
    scroll.current?.scrollTo({ y: row.current * ROW, animated: true });
  }, [count, index, middle]);

  function settle(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const next = Math.min(count * loops - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.y / ROW)));
    if (next === row.current) return;
    row.current = next;
    onIndex(next % count);
  }

  /** Back to the middle turn, which looks the same, so the wheel never reaches an end. */
  function recentre(event: NativeSyntheticEvent<NativeScrollEvent>) {
    settle(event);
    const home = middle + (row.current % count);
    if (home === row.current) return;
    row.current = home;
    scroll.current?.scrollTo({ y: home * ROW, animated: false });
  }

  function step(event: AccessibilityActionEvent) {
    const move = event.nativeEvent.actionName === 'increment' ? 1 : -1;
    onIndex((index + move + count) % count);
  }

  return (
    <ScrollView
      ref={scroll}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: values[index] }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={step}
      style={styles.column}
      contentContainerStyle={styles.pad}
      contentOffset={{ x: 0, y: start }}
      onLayout={() => scroll.current?.scrollTo({ y: row.current * ROW, animated: false })}
      nestedScrollEnabled
      showsVerticalScrollIndicator={false}
      overScrollMode="never"
      snapToOffsets={stops}
      decelerationRate="normal"
      scrollEventThrottle={32}
      onScroll={settle}
      onMomentumScrollEnd={recentre}>
      {Array.from({ length: count * loops }, (_, at) => (
        <Text
          key={at}
          allowFontScaling={false}
          onPress={() => scroll.current?.scrollTo({ y: at * ROW, animated: true })}
          suppressHighlighting
          style={[styles.value, { color: look.ink }]}>
          {values[at % count]}
        </Text>
      ))}
    </ScrollView>
  );
}

/** Hour, minute and AM/PM. Every minute can be chosen. The value is minutes since midnight. */
export function TimeWheel({ minute, onChange }: { minute: number; onChange: (minute: number) => void }) {
  const look = useLook();
  // Quick spins of two columns can land before React draws again, so the newest value is kept here.
  const latest = useRef(minute);
  latest.current = minute;
  const hour24 = Math.floor(minute / 60);

  function set(part: { hour?: number; minute?: number; half?: number }) {
    const now = latest.current;
    const half = part.half ?? (now >= 720 ? 1 : 0);
    const hour = part.hour ?? Math.floor(now / 60) % 12;
    const next = (hour % 12) * 60 + (part.minute ?? now % 60) + half * 720;
    latest.current = next;
    onChange(next);
  }

  return (
    <View style={[styles.wheel, look.wheel]}>
      <View pointerEvents="none" style={[styles.mark, look.wheelMark]} />
      <Column label="Hour" loops={5} values={HOURS} index={(hour24 + 11) % 12} onIndex={(at) => set({ hour: at + 1 })} />
      <Column label="Minutes" loops={3} values={MINUTES} index={minute % 60} onIndex={(at) => set({ minute: at })} />
      <Column label="AM or PM" values={HALVES} index={hour24 >= 12 ? 1 : 0} onIndex={(at) => set({ half: at })} />
      <View pointerEvents="none" style={[styles.fade, { top: 0, experimental_backgroundImage: `linear-gradient(180deg, ${look.wheelFade[0]} 0%, ${look.wheelFade[1]} 100%)` }]} />
      <View pointerEvents="none" style={[styles.fade, { bottom: 0, experimental_backgroundImage: `linear-gradient(0deg, ${look.wheelFade[0]} 0%, ${look.wheelFade[1]} 100%)` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  wheel: { flexDirection: 'row', height: HEIGHT, borderRadius: 28, overflow: 'hidden' },
  mark: { position: 'absolute', left: 12, right: 12, top: PAD, height: ROW, borderRadius: 20 },
  column: { flex: 1, height: HEIGHT },
  pad: { paddingVertical: PAD },
  value: { height: ROW, lineHeight: ROW + 4, textAlign: 'center', textAlignVertical: 'center', includeFontPadding: false, fontFamily: FONT.title, fontSize: 42, letterSpacing: 0.8 },
  fade: { position: 'absolute', left: 0, right: 0, height: PAD - 4 },
});

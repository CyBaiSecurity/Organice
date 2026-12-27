import { StyleSheet, Pressable, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Page } from '@/components/page';
import { Body, Caps, Headline, MainButton, TaskLine } from '@/components/stone';
import { parseLocalDateKey } from '@/domain/time';
import { clockLabel } from '@/state/clock';
import { useDay } from '@/state/day';
import { useTaskSheets } from '@/state/sheets';
import { useLook } from '@/theme/look';

/** Long titles get smaller letters, so the next thing to do is always readable at a glance. */
function heroSize(title: string): number {
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length));
  if (title.length < 20 && longest < 11) return 86;
  if (title.length < 34 && longest < 14) return 62;
  if (title.length < 60 && longest < 19) return 46;
  return 34;
}

function Hero({ title, hint, onPress }: { title: string; hint: string; onPress: () => void }) {
  const size = heroSize(title);
  return (
    // The key makes a new headline rise into place once, and only when its words change.
    <Animated.View key={title} entering={FadeInDown.duration(320).withInitialValues({ transform: [{ translateY: 10 }] })} style={styles.hero}>
      <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={hint} onPress={onPress} style={({ pressed }) => (pressed ? { opacity: 0.6 } : null)}>
        <Headline size={size} style={{ lineHeight: Math.round(size * 0.94) }}>{title}</Headline>
      </Pressable>
    </Animated.View>
  );
}

export default function TodayScreen() {
  const look = useLook();
  const { todayKey, itemsOn, toggle } = useDay();
  const { add, edit } = useTaskSheets();
  const items = itemsOn(todayKey);
  const next = items.find((item) => !item.done);
  const left = items.filter((item) => !item.done).length;
  const rest = items.filter((item) => item !== next);
  const date = parseLocalDateKey(todayKey).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

  return (
    <Page vase>
      <View style={styles.top}>
        <View>
          <Caps>{date}</Caps>
          <View style={[styles.dash, { backgroundColor: look.ink }]} />
        </View>
        {left > 0 ? <Caps>{`${left} left`}</Caps> : null}
      </View>
      {next ? (
        <>
          <Hero title={next.title} hint="Opens it to change it" onPress={() => edit(next.taskId)} />
          <Caps style={styles.when}>{next.minute == null ? 'Any time' : clockLabel(next.minute)}</Caps>
          <MainButton label="Done" icon="check" a11yLabel={`Done: ${next.title}`} onPress={() => { toggle(next); }} />
        </>
      ) : (
        <>
          <Hero title={items.length > 0 ? 'All done today' : 'What will you do today?'} hint="Adds a task" onPress={() => add()} />
          <Body size={16} style={styles.when}>{items.length > 0 ? 'Enjoy the rest of your day.' : 'Start with one small thing.'}</Body>
          <MainButton label="Add a task" icon="plus" onPress={() => add()} />
        </>
      )}
      {rest.length > 0 ? (
        <View style={styles.list}>
          {rest.map((item) => (
            <TaskLine
              key={item.key}
              title={item.title}
              detail={item.minute == null ? null : clockLabel(item.minute)}
              done={item.done}
              onToggle={() => { toggle(item); }}
              onPress={() => edit(item.taskId)}
            />
          ))}
        </View>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between' },
  dash: { width: 34, height: 1.5, marginTop: 10 },
  hero: { marginTop: 42 },
  when: { marginTop: 16, marginBottom: 24 },
  // The vase stands on the right, so the list keeps to the left of it.
  list: { marginTop: 38, width: '62%' },
});

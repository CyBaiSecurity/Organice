import { Pressable, StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Body, Icon } from '@/components/stone';
import { useTaskSheets } from '@/state/sheets';
import { ADD_RISE, BAR_HEIGHT, barBottom } from '@/theme/dock';
import type { IconName } from '@/theme/icons';
import { useLook } from '@/theme/look';

const PLACES: { route: string; label: string; icon: IconName }[] = [
  { route: 'index', label: 'Today', icon: 'sun-horizon' },
  { route: 'calendar', label: 'Calendar', icon: 'calendar-blank' },
  { route: 'more', label: 'More', icon: 'squares-four' },
];

/** Three places and one action. Pages opened from More keep More marked. */
export function Bar({ state, navigation }: BottomTabBarProps) {
  const look = useLook();
  const insets = useSafeAreaInsets();
  const { add } = useTaskSheets();
  const current = state.routes[state.index]?.name;
  const active = current === 'index' || current === 'calendar' ? current : 'more';

  return (
    <View pointerEvents="box-none" style={[styles.dock, { bottom: barBottom(insets.bottom) }]}>
      <View pointerEvents="none" style={[styles.pill, look.bar]} />
      <View pointerEvents="box-none" style={styles.slots}>
        {PLACES.map((place) => {
          const on = place.route === active;
          return (
            <Pressable
              key={place.route}
              accessibilityRole="tab"
              accessibilityLabel={place.label}
              accessibilityState={{ selected: on }}
              onPress={() => {
                const route = state.routes.find((item) => item.name === place.route);
                if (!route || current === place.route) return;
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!event.defaultPrevented) navigation.navigate(route.name);
              }}
              style={({ pressed }) => [styles.slot, pressed ? { opacity: 0.55 } : null]}>
              <Icon name={place.icon} color={on ? look.ink : look.muted} />
              <Body snug lines={1} size={13} weight={on ? 'bold' : 'medium'} color={on ? look.ink : look.muted}>{place.label}</Body>
            </Pressable>
          );
        })}
        <Pressable accessibilityRole="button" accessibilityLabel="Add tasks" onPress={() => add()} style={styles.add}>
          {({ pressed }) => (
            <>
              <View style={[styles.stone, pressed ? look.pressed : look.stone, pressed ? { transform: [{ translateY: 2 }] } : null]}>
                <Icon name="plus" size={30} />
              </View>
              <Body snug lines={1} size={13} weight="bold">Add</Body>
            </>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: { position: 'absolute', left: 14, right: 14, height: BAR_HEIGHT + ADD_RISE, maxWidth: 560, marginHorizontal: 'auto' },
  pill: { position: 'absolute', left: 0, right: 0, bottom: 0, height: BAR_HEIGHT, borderRadius: BAR_HEIGHT / 2 },
  slots: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 8 },
  slot: { flex: 1, height: BAR_HEIGHT, alignItems: 'center', justifyContent: 'center', gap: 3 },
  add: { width: 92, alignItems: 'center', paddingBottom: 13, gap: 2 },
  stone: { width: 66, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center' },
});

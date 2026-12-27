import { Pressable, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';

import { Page } from '@/components/page';
import { Body, Icon } from '@/components/stone';
import type { IconName } from '@/theme/icons';
import { useLook } from '@/theme/look';

const PLACES: { label: string; icon: IconName; href: Href }[] = [
  { label: 'Focus timer', icon: 'timer', href: '/focus' },
  { label: 'Ideas', icon: 'lightbulb', href: '/ideas' },
  { label: 'Lists', icon: 'list-checks', href: '/lists' },
  { label: 'Daily routine', icon: 'repeat', href: '/routine' },
  { label: 'Settings', icon: 'gear-six', href: '/settings' },
];

export default function MoreScreen() {
  const look = useLook();
  return (
    <Page title="More">
      <View style={styles.list}>
        {PLACES.map((place) => (
          <Pressable
            key={place.label}
            accessibilityRole="button"
            accessibilityLabel={place.label}
            onPress={() => router.navigate(place.href)}
            style={styles.row}>
            {({ pressed }) => (
              <>
                <View style={[styles.tile, pressed ? look.pressed : look.stone]}><Icon name={place.icon} /></View>
                <Body weight="semi" size={18} style={styles.grow}>{place.label}</Body>
                <Icon name="caret-right" size={20} />
              </>
            )}
          </Pressable>
        ))}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  list: { marginTop: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 18, minHeight: 80 },
  tile: { width: 56, height: 56, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
});

import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Headline, RoundButton } from '@/components/stone';
import { BAR_HEIGHT, barBottom, barClearance } from '@/theme/dock';
import { useLook } from '@/theme/look';

// The vase was cut, faded and toned for a 390-wide screen. It keeps its place at the right edge.
const VASE = { width: 330 / 390, ratio: 587 / 330, right: -52 / 390, bottom: 35 };

function Backdrop({ vase }: { vase: boolean }) {
  const look = useLook();
  const { width } = useWindowDimensions();
  const size = Math.min(width, 520);
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, styles.clip, look.backdrop]}>
      {vase ? (
        <Image
          source={require('../../assets/images/vase.webp')}
          contentFit="fill"
          style={{
            position: 'absolute',
            right: Math.round(VASE.right * size),
            bottom: VASE.bottom,
            width: Math.round(VASE.width * size),
            height: Math.round(VASE.width * size * VASE.ratio),
          }}
        />
      ) : (
        <Image source={require('../../assets/images/leaf.webp')} contentFit="cover" style={StyleSheet.absoluteFill} />
      )}
      {look.veil ? <View style={[StyleSheet.absoluteFill, { backgroundColor: look.veil }]} /> : null}
    </View>
  );
}

export function Page({ title, onBack, vase = false, children }: { title?: string; onBack?: () => void; vase?: boolean; children: ReactNode }) {
  const look = useLook();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.fill}>
      <Backdrop vase={vase} />
      <ScrollView
        style={styles.fill}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 18, paddingBottom: barClearance(insets.bottom) }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}>
        {title ? (
          <View style={styles.head}>
            {onBack ? <RoundButton icon="arrow-left" label="Back" onPress={onBack} /> : null}
            <Headline size={onBack ? 50 : 64} style={onBack ? styles.beside : null}>{title}</Headline>
          </View>
        ) : null}
        {children}
      </ScrollView>
      {/* Words that scroll away melt into the wall instead of running through the clock or under the bar. */}
      <View pointerEvents="none" style={[styles.edge, { top: 0, height: insets.top + 14, experimental_backgroundImage: `linear-gradient(180deg, ${look.mist} 60%, ${look.mist}00 100%)` }]} />
      <View pointerEvents="none" style={[styles.edge, { bottom: 0, height: barBottom(insets.bottom) + BAR_HEIGHT, experimental_backgroundImage: `linear-gradient(0deg, ${look.mist} 20%, ${look.mist}00 100%)` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  edge: { position: 'absolute', left: 0, right: 0 },
  clip: { overflow: 'hidden' },
  content: { paddingHorizontal: 24, width: '100%', maxWidth: 560, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  beside: { flex: 1, paddingTop: 4 },
});

import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Keyboard, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Headline, RoundButton } from '@/components/stone';
import { useLook } from '@/theme/look';

type Entry = { id: string; node: ReactNode };
const Context = createContext<((id: string, node: ReactNode | null) => void) | null>(null);

/** Sheets are drawn here, above the bottom bar, wherever they are written. */
export function SheetHost({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const put = useCallback((id: string, node: ReactNode | null) => {
    setEntries((current) => {
      const at = current.findIndex((entry) => entry.id === id);
      if (node == null) return at < 0 ? current : current.filter((entry) => entry.id !== id);
      if (at < 0) return [...current, { id, node }];
      const next = current.slice();
      next[at] = { id, node };
      return next;
    });
  }, []);
  const open = entries.length > 0;
  return (
    <Context.Provider value={put}>
      <View style={styles.fill} importantForAccessibility={open ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={open}>
        {children}
      </View>
      {entries.map((entry) => <View key={entry.id} style={StyleSheet.absoluteFill} pointerEvents="box-none">{entry.node}</View>)}
    </Context.Provider>
  );
}

type SheetProps = {
  title: string;
  onClose: () => void;
  /** Shows an arrow in place of the X, for a step inside a sheet. */
  onBack?: () => void;
  /** Stays in view under the part that scrolls, also above the keyboard. */
  footer?: ReactNode;
  children: ReactNode;
};

export function Sheet(props: SheetProps) {
  const put = useContext(Context);
  const id = useId();
  if (!put) throw new Error('SheetHost is missing.');
  useLayoutEffect(() => put(id, <Frame {...props} />));
  useLayoutEffect(() => () => put(id, null), [id, put]);
  return null;
}

function Frame({ title, onClose, onBack, footer, children }: SheetProps) {
  const look = useLook();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const lift = useSharedValue(0);
  const leave = useRef(onBack ?? onClose);
  leave.current = onBack ?? onClose;

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      leave.current();
      return true;
    });
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (event) => {
      lift.set(withTiming(event.endCoordinates.height, { duration: 180 }));
    });
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => {
      lift.set(withTiming(0, { duration: 160 }));
    });
    return () => {
      back.remove();
      show.remove();
      hide.remove();
    };
  }, [lift]);

  const space = insets.bottom;
  const raised = useAnimatedStyle(() => ({ paddingBottom: Math.max(space, lift.get() + (Platform.OS === 'android' ? insets.bottom : 0)) }));
  const room = useMemo(() => ({ maxHeight: height - insets.top - 12 }), [height, insets.top]);

  return (
    <View style={styles.fill} accessibilityViewIsModal>
      <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(140)} style={StyleSheet.absoluteFill}>
        <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose} style={[styles.fill, { backgroundColor: look.dim }]} />
      </Animated.View>
      <Animated.View entering={SlideInDown.duration(240)} exiting={SlideOutDown.duration(180)} style={[styles.sheet, look.sheet, room, raised]}>
        <View style={styles.head}>
          <Headline size={36}>{title}</Headline>
          <RoundButton icon={onBack ? 'arrow-left' : 'x'} label={onBack ? 'Back' : 'Close'} onPress={onBack ?? onClose} />
        </View>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.body, footer ? styles.bodyAbove : null]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          alwaysBounceVertical={false}>
          {children}
        </ScrollView>
        {footer ? <View style={styles.foot}>{footer}</View> : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, width: '100%', maxWidth: 600, marginHorizontal: 'auto', borderTopLeftRadius: 34, borderTopRightRadius: 34, paddingTop: 18 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  // The sides leave room for the soft shadows of the buttons.
  body: { paddingHorizontal: 24, paddingTop: 18, paddingBottom: 34, gap: 18 },
  bodyAbove: { paddingBottom: 20 },
  foot: { paddingHorizontal: 24, paddingBottom: 30 },
});

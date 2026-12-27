import { useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';

import { ICONS, type IconName } from '@/theme/icons';
import { FONT, useLook } from '@/theme/look';

/** An icon is one character of a small font, so it is there at once and always sharp. */
export function Icon({ name, size = 26, color }: { name: IconName; size?: number; color?: string }) {
  const look = useLook();
  return (
    <Text
      accessible={false}
      importantForAccessibility="no"
      allowFontScaling={false}
      style={{ fontFamily: FONT.icon, fontSize: size, lineHeight: size, width: size, height: size, includeFontPadding: false, color: color ?? look.ink }}>
      {ICONS[name]}
    </Text>
  );
}

const WEIGHT = { medium: FONT.body, semi: FONT.semi, bold: FONT.bold } as const;

export function Body({
  children, weight = 'medium', size = 17, muted, color, style, lines, header, snug,
}: {
  children: ReactNode;
  weight?: keyof typeof WEIGHT;
  size?: number;
  muted?: boolean;
  color?: string;
  style?: StyleProp<TextStyle>;
  lines?: number;
  header?: boolean;
  /** For one word in a narrow place: it grows less with the phone's text size, and shrinks before it is cut. */
  snug?: boolean;
}) {
  const look = useLook();
  return (
    <Text
      numberOfLines={lines}
      maxFontSizeMultiplier={snug ? 1.15 : 1.4}
      adjustsFontSizeToFit={snug}
      accessibilityRole={header ? 'header' : undefined}
      style={[{ fontFamily: WEIGHT[weight], fontSize: size, lineHeight: Math.round(size * 1.36), color: color ?? (muted ? look.muted : look.ink) }, style]}>
      {children}
    </Text>
  );
}

/** The tall poster letters. */
export function Headline({ children, size, style, label }: { children: string; size: number; style?: StyleProp<TextStyle>; label?: string }) {
  const look = useLook();
  return (
    <Text
      accessibilityRole="header"
      accessibilityLabel={label ?? children}
      maxFontSizeMultiplier={1.15}
      style={[{ fontFamily: FONT.title, fontSize: size, lineHeight: Math.round(size * 1.02), letterSpacing: size * 0.025, color: look.ink, includeFontPadding: false }, style]}>
      {children.toLocaleUpperCase()}
    </Text>
  );
}

export function Caps({ children, style }: { children: string; style?: StyleProp<TextStyle> }) {
  const look = useLook();
  return (
    <Text maxFontSizeMultiplier={1.3} accessibilityLabel={children} style={[styles.caps, { color: look.ink }, style]}>
      {children.toLocaleUpperCase()}
    </Text>
  );
}

/** The one main action. There is never more than one on a screen or a sheet. */
export function MainButton({
  label, icon, onPress, disabled, wide, a11yLabel,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  disabled?: boolean;
  wide?: boolean;
  a11yLabel?: string;
}) {
  const look = useLook();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11yLabel ?? label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.main,
        wide ? styles.wide : styles.snug,
        pressed ? look.mainPressed : look.main,
        pressed ? styles.down : null,
        disabled ? styles.off : null,
      ]}>
      {icon ? <Icon name={icon} size={24} color={look.onMain} /> : null}
      <Body weight="semi" size={18} color={look.onMain} lines={1}>{label}</Body>
    </Pressable>
  );
}

export function RoundButton({
  icon, label, onPress, size = 50, disabled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  size?: number;
  disabled?: boolean;
}) {
  const look = useLook();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [
        styles.center,
        { width: size, height: size, borderRadius: size / 2 },
        pressed ? look.pressed : look.stone,
        pressed ? styles.downSmall : null,
      ]}>
      <Icon name={icon} size={22} />
    </Pressable>
  );
}

export function Chip({
  label, icon, on, onPress, style, small, stacked, radio,
}: {
  label: string;
  icon?: IconName;
  on?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
  /** Icon above the word. */
  stacked?: boolean;
  radio?: boolean;
}) {
  const look = useLook();
  return (
    <Pressable
      accessibilityRole={radio ? 'radio' : 'button'}
      accessibilityLabel={label}
      accessibilityState={on === undefined ? undefined : radio ? { checked: on } : { selected: on }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        stacked ? styles.chipStacked : null,
        on || pressed ? look.pressed : look.stone,
        pressed ? styles.downSmall : null,
        style,
      ]}>
      {icon ? <Icon name={icon} size={22} /> : null}
      <Body lines={1} weight={on ? 'bold' : 'medium'} size={stacked ? 14 : small ? 15 : 16}>{label}</Body>
    </Pressable>
  );
}

export function QuietButton({ label, icon, onPress }: { label: string; icon?: IconName; onPress: () => void }) {
  const look = useLook();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.quiet, pressed ? { opacity: 0.55 } : null]}>
      {icon ? <Icon name={icon} size={21} color={look.muted} /> : null}
      <Body weight="semi" muted>{label}</Body>
    </Pressable>
  );
}

/**
 * The phone keeps the words while someone types. Handing `value` back to it on every letter can
 * put an older line over a newer one, and then fast typing loses letters.
 */
export function Field({ ref, style, multiline, value = '', onChangeText, ...props }: Omit<TextInputProps, 'defaultValue'> & { ref?: Ref<TextInput> }) {
  const look = useLook();
  const [focused, setFocused] = useState(false);
  const [start, setStart] = useState({ round: 0, text: value });
  const input = useRef<TextInput>(null);
  /** What the phone shows now, and the lines before it that React has not drawn yet. */
  const shown = useRef(value);
  const waiting = useRef<string[]>([]);
  useImperativeHandle(ref, () => input.current as TextInput);
  useLayoutEffect(() => {
    if (value === shown.current) { waiting.current = []; return; }
    if (waiting.current.includes(value)) return;
    // The app itself changed the text, for example to empty the line after a task is added.
    shown.current = value;
    waiting.current = [];
    if (value === '') input.current?.clear();
    else setStart((last) => ({ round: last.round + 1, text: value }));
  }, [value]);
  return (
    <TextInput
      key={start.round}
      ref={input}
      defaultValue={start.text}
      onChangeText={(text) => {
        waiting.current.push(shown.current);
        shown.current = text;
        onChangeText?.(text);
      }}
      accessibilityLabel={props.placeholder}
      placeholderTextColor={look.muted}
      cursorColor={look.ink}
      selectionColor={look.dark ? 'rgba(242,238,233,.35)' : 'rgba(29,28,26,.22)'}
      underlineColorAndroid="transparent"
      maxFontSizeMultiplier={1.3}
      multiline={multiline}
      {...props}
      onFocus={(event) => { setFocused(true); props.onFocus?.(event); }}
      onBlur={(event) => { setFocused(false); props.onBlur?.(event); }}
      style={[
        styles.field,
        look.field,
        { color: look.ink, borderColor: focused ? look.muted : 'transparent' },
        multiline ? styles.area : null,
        style,
      ]}
    />
  );
}

/** A carved circle that fills when the task is done. The part that can be tapped is larger. */
export function Check({ done, label, onPress, disabled }: { done: boolean; label: string; onPress: () => void; disabled?: boolean }) {
  const look = useLook();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: done, disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={styles.checkHit}>
      {({ pressed }) => (
        <View style={[styles.check, styles.center, done ? look.chosen : look.well, pressed ? { opacity: 0.6 } : null]}>
          {done ? <Icon name="check-bold" size={18} color={look.onMain} /> : null}
        </View>
      )}
    </Pressable>
  );
}

export function TaskLine({
  title, detail, done, onToggle, onPress, waiting,
}: {
  title: string;
  detail?: string | null;
  done: boolean;
  onToggle: () => void;
  onPress: () => void;
  /** A later round of a repeating task. It can be opened but not ticked yet. */
  waiting?: boolean;
}) {
  const look = useLook();
  return (
    <View style={styles.line}>
      {waiting ? (
        <View style={styles.checkHit}>
          <View style={[styles.check, styles.center]}><Icon name="repeat" size={22} color={look.muted} /></View>
        </View>
      ) : (
        <Check done={done} label={title} onPress={onToggle} />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}${detail && !done ? `, ${detail}` : ''}${done ? ', done' : ''}`}
        accessibilityHint="Opens it to change it"
        onPress={onPress}
        style={({ pressed }) => [styles.lineText, pressed ? { opacity: 0.55 } : null]}>
        <Body weight="semi" muted={done} style={done ? styles.crossed : null}>{title}</Body>
        {detail && !done ? <Body size={14} muted>{detail}</Body> : null}
      </Pressable>
    </View>
  );
}

/** A plain row that opens something or picks something. */
export function Row({
  label, detail, icon, trailing = 'caret-right', onPress, last,
}: {
  label: string;
  detail?: string | null;
  icon?: IconName;
  trailing?: IconName | null;
  onPress: () => void;
  last?: boolean;
}) {
  const look = useLook();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      accessibilityState={trailing === 'check' ? { selected: true } : undefined}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        last ? null : { borderBottomWidth: 1, borderBottomColor: look.line },
        pressed ? { opacity: 0.55 } : null,
      ]}>
      {icon ? <Icon name={icon} size={26} /> : null}
      <Body weight="semi" style={styles.grow}>{label}</Body>
      {detail ? <Body size={15} muted lines={1}>{detail}</Body> : null}
      {trailing ? <Icon name={trailing} size={20} /> : null}
    </Pressable>
  );
}

export function Toggle({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const look = useLook();
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress} style={styles.toggle}>
      <Body weight="semi" style={styles.grow}>{label}</Body>
      <View style={[styles.track, on ? look.chosen : look.well]}>
        <View style={[styles.knob, look.knob, { transform: [{ translateX: on ? 30 : 0 }] }]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  caps: { fontFamily: FONT.body, fontSize: 14, lineHeight: 20, letterSpacing: 1.96 },
  main: { minHeight: 60, paddingHorizontal: 28, borderRadius: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  wide: { alignSelf: 'stretch', marginHorizontal: 5 },
  snug: { alignSelf: 'flex-start', marginLeft: 5 },
  off: { opacity: 0.4 },
  down: { transform: [{ translateY: 3 }, { scale: 0.985 }] },
  downSmall: { transform: [{ translateY: 2 }] },
  chip: { minHeight: 54, borderRadius: 20, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  chipStacked: { flexDirection: 'column', gap: 4, minHeight: 72, paddingHorizontal: 4 },
  quiet: { minHeight: 48, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  field: { minHeight: 62, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 22, borderWidth: 1.5, fontFamily: FONT.body, fontSize: 18 },
  area: { minHeight: 110, textAlignVertical: 'top', paddingTop: 16 },
  checkHit: { width: 50, minHeight: 58, justifyContent: 'center' },
  check: { width: 34, height: 34, borderRadius: 17 },
  line: { flexDirection: 'row', alignItems: 'center', minHeight: 66 },
  lineText: { flex: 1, minHeight: 58, justifyContent: 'center', paddingVertical: 6 },
  crossed: { textDecorationLine: 'line-through' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 66, paddingVertical: 10 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 66 },
  track: { width: 68, height: 38, borderRadius: 19 },
  knob: { position: 'absolute', left: 4, top: 4, width: 30, height: 30, borderRadius: 15 },
});

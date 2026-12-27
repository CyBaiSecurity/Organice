import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { Field, RoundButton } from '@/components/stone';
import { report } from '@/state/day';

/** One line and a plus. It stays ready for the next one. */
export function QuickAdd({ placeholder, onAdd }: { placeholder: string; onAdd: (text: string) => Promise<void> }) {
  const [text, setText] = useState('');
  const input = useRef<TextInput>(null);
  const busy = useRef(false);
  // The newest words. A quick tap on the keyboard's tick can come before React has drawn the last one.
  const latest = useRef('');
  const change = (next: string) => {
    latest.current = next;
    setText(next);
  };

  /** The keyboard's tick brings its own text, because it can overtake the last letters. */
  async function save(typed = latest.current) {
    const line = typed.trim();
    if (!line) { input.current?.focus(); return; }
    if (busy.current) return;
    busy.current = true;
    input.current?.clear();
    change('');
    try {
      await onAdd(line);
    } catch (error) {
      change(line);
      report(error);
    } finally {
      busy.current = false;
    }
  }

  return (
    <View style={styles.row}>
      <Field ref={input} style={styles.field} value={text} onChangeText={change} placeholder={placeholder} maxLength={300} returnKeyType="done" submitBehavior="submit" onSubmitEditing={(event) => { save(event.nativeEvent.text); }} />
      <RoundButton icon="plus" label={placeholder} size={60} onPress={() => { save(); }} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 22, marginBottom: 10 },
  field: { flex: 1 },
});

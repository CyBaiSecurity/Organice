import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { Page } from '@/components/page';
import { QuickAdd } from '@/components/quickAdd';
import { Sheet } from '@/components/sheet';
import { Body, Field, MainButton, QuietButton, Row } from '@/components/stone';
import { createIdea, deleteIdea, getIdea, listIdeas, updateIdea, type IdeaDetail, type IdeaRow } from '@/db';
import { report, useDay } from '@/state/day';
import { useOrganice } from '@/state/organice';
import { useTaskSheets } from '@/state/sheets';

export default function IdeasScreen() {
  const db = useSQLiteContext();
  const { tick, refresh } = useOrganice();
  const { open } = useDay();
  const [ideas, setIdeas] = useState<IdeaRow[] | null>(null);
  const [chosen, setChosen] = useState<IdeaDetail | null>(null);

  // `open` changes when an idea becomes a task, and then it leaves this list.
  useEffect(() => {
    listIdeas(db).then((rows) => setIdeas(rows.filter((idea) => idea.status !== 'compiled'))).catch(report);
  }, [db, tick, open]);

  return (
    <Page title="Ideas" onBack={() => router.navigate('/more')}>
      <QuickAdd placeholder="Write an idea" onAdd={async (title) => { await createIdea(db, { title }); refresh(); }} />
      {ideas?.length === 0 ? <Body muted style={{ paddingVertical: 12 }}>Nothing here yet.</Body> : null}
      <View>
        {ideas?.map((idea, at) => (
          <Row
            key={idea.id}
            label={idea.title}
            detail={idea.status === 'reviewed' ? 'Comment' : null}
            last={at === ideas.length - 1}
            onPress={() => { getIdea(db, idea.id).then(setChosen).catch(report); }}
          />
        ))}
      </View>
      {chosen ? <IdeaSheet key={chosen.id} idea={chosen} onClose={() => setChosen(null)} /> : null}
    </Page>
  );
}

function IdeaSheet({ idea, onClose }: { idea: IdeaDetail; onClose: () => void }) {
  const db = useSQLiteContext();
  const { refresh } = useOrganice();
  const { add } = useTaskSheets();
  const [title, setTitle] = useState(idea.title);
  const [body, setBody] = useState(idea.body);
  const [sure, setSure] = useState(false);

  // Leaving the sheet keeps what was written. There is no separate Save to forget.
  async function keep(words: string) {
    if (words.trim() && (words.trim() !== idea.title || body !== idea.body)) {
      await updateIdea(db, idea.id, { title: words, body });
      refresh();
    }
  }
  const close = (words = title) => {
    onClose();
    keep(words).catch(report);
  };

  return (
    <Sheet title="Idea" onClose={() => close()}>
      <Field value={title} onChangeText={setTitle} accessibilityLabel="Idea" placeholder="Write an idea" maxLength={300} returnKeyType="done" onSubmitEditing={(event) => close(event.nativeEvent.text)} />
      {idea.body ? <Field multiline value={body} onChangeText={setBody} accessibilityLabel="Notes" placeholder="Notes" /> : null}
      {idea.review_text ? (
        <View style={{ gap: 4 }}>
          <Body size={14} muted>Comment</Body>
          <Body>{idea.review_text}</Body>
        </View>
      ) : null}
      <MainButton
        wide
        label="Make it a task"
        disabled={!title.trim()}
        onPress={() => {
          close();
          add({ text: title.trim(), notes: body, ideaId: idea.id });
        }}
      />
      <QuietButton
        icon="trash"
        label={sure ? 'Tap again to delete' : 'Delete'}
        onPress={() => {
          if (!sure) { setSure(true); return; }
          onClose();
          deleteIdea(db, idea.id).then(refresh).catch(report);
        }}
      />
    </Sheet>
  );
}

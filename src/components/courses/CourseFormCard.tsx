import React, { useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';
import { AppInput, EditorialCard } from '../ui/Primitives';
import { NativeActionButton, NativeSwitch } from '../ui/NativeControls';
import { SPACING, useTheme } from '../../theme/tokens';

interface CourseFormCardProps {
  onCreate: (payload: { title: string; description?: string; socraticMode?: boolean }) => Promise<void>;
}

export function CourseFormCard({ onCreate }: CourseFormCardProps) {
  const theme = useTheme();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [socraticMode, setSocraticMode] = useState(true);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async () => {
    if (!title.trim()) {
      Alert.alert('Required', 'Enter a course title.');
      return;
    }
    setBusy(true);
    try {
      await onCreate({
        title: title.trim(),
        description: description.trim() || undefined,
        socraticMode,
      });
      setTitle('');
      setDescription('');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to create course');
    } finally {
      setBusy(false);
    }
  };

  return (
    <EditorialCard style={styles.card}>
      <Text style={[styles.heading, { color: theme.text }]}>New Course</Text>
      <AppInput
        placeholder="Title (e.g. CS 301 · Neural Networks)"
        value={title}
        onChangeText={setTitle}
      />
      <AppInput
        placeholder="Brief syllabus description (optional)"
        value={description}
        onChangeText={setDescription}
      />
      <NativeSwitch
        label="Socratic Tutor Default"
        subtitle="Guide students with hints & citations first"
        value={socraticMode}
        onValueChange={setSocraticMode}
      />
      <NativeActionButton
        title={busy ? 'Creating…' : 'Create Course'}
        loading={busy}
        onPress={handleSubmit}
      />
    </EditorialCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: SPACING.sm,
  },
  heading: {
    fontSize: 15,
    fontWeight: '700',
  },
});

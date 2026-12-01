import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppInput, EditorialCard, StatusBadge } from '../ui/Primitives';
import { NativeActionButton } from '../ui/NativeControls';
import { SPACING, TYPOGRAPHY, useTheme } from '../../theme/tokens';

export interface CourseDocumentSummary {
  id: string;
  name: string;
  storage_provider: string;
  embedding_status: string;
  chunk_count: number;
  created_at: string;
}

interface CourseMaterialsTabProps {
  isStaff: boolean;
  documents: CourseDocumentSummary[];
  docTitle: string;
  docContent: string;
  docBusy: boolean;
  onDocTitleChange: (val: string) => void;
  onDocContentChange: (val: string) => void;
  onUploadAndIndex: () => void;
}

export function CourseMaterialsTab({
  isStaff,
  documents,
  docTitle,
  docContent,
  docBusy,
  onDocTitleChange,
  onDocContentChange,
  onUploadAndIndex,
}: CourseMaterialsTabProps) {
  const theme = useTheme();

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      {isStaff ? (
        <EditorialCard style={styles.card}>
          <Text style={[styles.heading, { color: theme.text }]}>
            Upload &amp; Vectorize Course Notes
          </Text>
          <AppInput
            placeholder="Document title (e.g. Lecture 05 Notes)"
            value={docTitle}
            onChangeText={onDocTitleChange}
          />
          <AppInput
            placeholder="Paste lecture notes, syllabus, or policy text…"
            multiline
            numberOfLines={5}
            value={docContent}
            onChangeText={onDocContentChange}
            style={{ minHeight: 110, textAlignVertical: 'top' }}
          />
          <NativeActionButton
            title={docBusy ? 'Indexing…' : 'Upload to Storage & Index Vectors'}
            loading={docBusy}
            onPress={onUploadAndIndex}
          />
        </EditorialCard>
      ) : null}

      {documents.map((doc) => (
        <EditorialCard key={doc.id} style={styles.rowBetween}>
          <View style={styles.docInfo}>
            <Text style={[styles.docTitle, { color: theme.text }]}>{doc.name}</Text>
            <Text style={[styles.docMeta, { color: theme.textMuted, fontFamily: TYPOGRAPHY.mono }]}>
              {doc.storage_provider.toUpperCase()} · {doc.chunk_count} chunks
            </Text>
          </View>
          <StatusBadge
            label={doc.embedding_status}
            tone={doc.embedding_status === 'completed' ? 'sage' : 'amber'}
          />
        </EditorialCard>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    padding: SPACING.md,
    gap: SPACING.md,
  },
  card: {
    gap: SPACING.sm,
  },
  heading: {
    fontSize: 15,
    fontWeight: '700',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  docInfo: {
    flex: 1,
    gap: 4,
  },
  docTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  docMeta: {
    fontSize: 12,
  },
});

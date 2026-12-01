import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppInput, EditorialCard, StatusBadge } from '@ui/Primitives';
import { NativeActionButton } from '@ui/NativeControls';
import { ProgressBar } from '@ui/ProgressBar';
import { RADII, SPACING, useTheme } from '@theme/tokens';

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
  uploadProgress: number;
  uploadStage: string;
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
  uploadProgress,
  uploadStage,
  onDocTitleChange,
  onDocContentChange,
  onUploadAndIndex,
}: CourseMaterialsTabProps) {
  const theme = useTheme();

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      {isStaff ? (
        <EditorialCard style={styles.card}>
          <View style={styles.titleRow}>
            <Ionicons name="document-text-outline" size={18} color={theme.sage} />
            <Text style={[styles.heading, { color: theme.text }]}>Add Course Materials</Text>
          </View>
          <AppInput
            placeholder="Title (e.g. Lecture 05 Notes)"
            value={docTitle}
            onChangeText={onDocTitleChange}
          />
          <AppInput
            placeholder="Paste lecture notes, syllabus, or study guide…"
            multiline
            numberOfLines={5}
            value={docContent}
            onChangeText={onDocContentChange}
            style={{ minHeight: 110, textAlignVertical: 'top' }}
          />
          {docBusy ? (
            <ProgressBar progress={uploadProgress} label={uploadStage || 'Uploading…'} />
          ) : null}
          <NativeActionButton
            title={docBusy ? 'Processing…' : 'Upload & Process Material'}
            loading={docBusy}
            onPress={onUploadAndIndex}
          />
        </EditorialCard>
      ) : null}

      {documents.map((doc) => (
        <EditorialCard key={doc.id} style={styles.rowBetween}>
          <View style={[styles.docIcon, { backgroundColor: theme.sageSoft }]}>
            <Ionicons name="document-outline" size={18} color={theme.sage} />
          </View>
          <View style={styles.docInfo}>
            <Text style={[styles.docTitle, { color: theme.text }]}>{doc.name}</Text>
            <Text style={[styles.docMeta, { color: theme.textMuted }]}>
              {doc.chunk_count} sections processed
            </Text>
          </View>
          <StatusBadge
            label={doc.embedding_status === 'completed' ? 'Ready' : 'Processing'}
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
    paddingBottom: SPACING.xxl,
    gap: SPACING.md,
  },
  card: {
    gap: SPACING.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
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
  docIcon: {
    width: 36,
    height: 36,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docInfo: {
    flex: 1,
    gap: 2,
  },
  docTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  docMeta: {
    fontSize: 12,
  },
});

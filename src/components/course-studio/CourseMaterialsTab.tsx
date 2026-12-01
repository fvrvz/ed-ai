import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useToast } from '@contexts/ToastContext';
import { api } from '@lib/api-client';
import {
  loadOfflineBundle,
  saveOfflineBundle,
  updateFlashcardEase,
  type OfflineCourseBundle,
} from '@lib/offline-cache';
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
  courseId: string;
  isStaff: boolean;
  documents: CourseDocumentSummary[];
  docTitle: string;
  docContent: string;
  docBusy: boolean;
  uploadProgress: number;
  uploadStage: string;
  onDocTitleChange: (val: string) => void;
  onDocContentChange: (val: string) => void;
  onUploadAndIndex: (override?: { title: string; content: string }) => void;
}

function extractReadableText(raw: string): string {
  const printable = raw.replace(/[^\x20-\x7E\n\r\t]/g, ' ').replace(/\s{3,}/g, ' ').trim();
  return printable;
}

export function CourseMaterialsTab({
  courseId,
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
  const { showToast } = useToast();
  const [offlineBundle, setOfflineBundle] = useState<OfflineCourseBundle | null>(null);
  const [savingOffline, setSavingOffline] = useState(false);
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    if (!courseId) return;
    loadOfflineBundle(courseId).then(setOfflineBundle).catch(() => {});
  }, [courseId]);

  const handlePickFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['text/*', 'application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const rawText = await new File(asset.uri).text();
      const cleaned = extractReadableText(rawText);
      if (cleaned.length < 20) {
        showToast({
          type: 'error',
          title: 'Could not extract text',
          message: 'Try a text-based PDF/TXT/MD or paste notes directly.',
        });
        return;
      }
      const title = asset.name.replace(/\.[^.]+$/, '');
      onDocTitleChange(title);
      onDocContentChange(cleaned.slice(0, 60000));
      onUploadAndIndex({ title, content: cleaned.slice(0, 60000) });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'File error',
        message: err instanceof Error ? err.message : 'Unable to read file',
      });
    }
  };

  const handleSaveOffline = async () => {
    setSavingOffline(true);
    try {
      const data = await api.getCourseOfflineBundle(courseId);
      const saved = await saveOfflineBundle(courseId, data);
      setOfflineBundle(saved);
      setCardIdx(0);
      setFlipped(false);
      showToast({
        type: 'success',
        title: 'Saved for offline study',
        message: `${saved.notes.length} note sections & ${saved.flashcards.length} flashcards cached.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Offline save failed',
        message: err instanceof Error ? err.message : 'Check your connection',
      });
    } finally {
      setSavingOffline(false);
    }
  };

  const handleRateCard = async (ease: 'again' | 'good' | 'easy') => {
    if (!offlineBundle || offlineBundle.flashcards.length === 0) return;
    const current = offlineBundle.flashcards[cardIdx];
    const updated = await updateFlashcardEase(courseId, current.id, ease);
    if (updated) setOfflineBundle(updated);
    setFlipped(false);
    setCardIdx((prev) => (prev + 1) % offlineBundle.flashcards.length);
  };

  const currentCard = offlineBundle?.flashcards[cardIdx];

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <EditorialCard style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.titleRow}>
            <Ionicons name="cloud-offline-outline" size={18} color={theme.sage} />
            <Text style={[styles.heading, { color: theme.text }]}>Offline Notes &amp; Flashcards</Text>
          </View>
          {offlineBundle ? <StatusBadge label="Cached" tone="sage" /> : null}
        </View>
        <Text style={[styles.subText, { color: theme.textMuted }]}>
          {offlineBundle
            ? `${offlineBundle.notes.length} note sections · ${offlineBundle.flashcards.length} flashcards available offline`
            : 'Download course notes and quiz flashcards to study without internet.'}
        </Text>
        <NativeActionButton
          title={savingOffline ? 'Downloading…' : offlineBundle ? 'Refresh Offline Cache' : 'Save Offline'}
          variant="secondary"
          loading={savingOffline}
          onPress={handleSaveOffline}
        />

        {currentCard ? (
          <View style={styles.flashWrap}>
            <Pressable
              onPress={() => setFlipped((f) => !f)}
              style={[styles.flashcard, { backgroundColor: theme.bgElevated, borderColor: theme.borderStrong }]}
            >
              <Text style={[styles.flashTag, { color: theme.sage }]}>
                {flipped ? 'ANSWER' : `CARD ${cardIdx + 1} / ${offlineBundle.flashcards.length}`} · TAP TO FLIP
              </Text>
              <Text style={[styles.flashText, { color: theme.text }]}>
                {flipped ? currentCard.back : currentCard.front}
              </Text>
            </Pressable>
            {flipped ? (
              <View style={styles.easeRow}>
                {(['again', 'good', 'easy'] as const).map((ease) => (
                  <Pressable
                    key={ease}
                    onPress={() => handleRateCard(ease)}
                    style={[styles.easeBtn, { backgroundColor: theme.sageSoft }]}
                  >
                    <Text style={[styles.easeText, { color: theme.sage }]}>{ease.toUpperCase()}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </EditorialCard>

      {isStaff ? (
        <EditorialCard style={styles.card}>
          <View style={styles.titleRow}>
            <Ionicons name="document-text-outline" size={18} color={theme.sage} />
            <Text style={[styles.heading, { color: theme.text }]}>Add Course Materials</Text>
          </View>
          <NativeActionButton
            title="Pick PDF / TXT / MD / DOCX File"
            variant="secondary"
            disabled={docBusy}
            onPress={handlePickFile}
          />
          <AppInput
            placeholder="Title (e.g. Lecture 05 Notes)"
            value={docTitle}
            onChangeText={onDocTitleChange}
          />
          <AppInput
            placeholder="Or paste lecture notes, syllabus, or study guide…"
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
            onPress={() => onUploadAndIndex()}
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
  subText: {
    fontSize: 12,
    lineHeight: 17,
  },
  flashWrap: {
    gap: SPACING.sm,
    marginTop: 4,
  },
  flashcard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    minHeight: 110,
    justifyContent: 'center',
    gap: 6,
  },
  flashTag: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  flashText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  easeRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  easeBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  easeText: {
    fontSize: 12,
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

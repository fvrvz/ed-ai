import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { IssueItem } from '@lib/api-client';
import { AppInput, EditorialCard, StatusBadge } from '@ui/Primitives';
import { NativeActionButton } from '@ui/NativeControls';
import { RADII, SPACING, useTheme } from '@theme/tokens';

interface CourseIssuesTabProps {
  isStaff: boolean;
  issues: IssueItem[];
  newIssueTitle: string;
  newIssueBody: string;
  drafts: Record<string, string>;
  polishingId: string | null;
  onNewTitleChange: (val: string) => void;
  onNewBodyChange: (val: string) => void;
  onDraftChange: (issueId: string, val: string) => void;
  onCreateIssue: () => void;
  onPolishAndResolve: (issueId: string) => void;
}

export function CourseIssuesTab({
  isStaff,
  issues,
  newIssueTitle,
  newIssueBody,
  drafts,
  polishingId,
  onNewTitleChange,
  onNewBodyChange,
  onDraftChange,
  onCreateIssue,
  onPolishAndResolve,
}: CourseIssuesTabProps) {
  const theme = useTheme();

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <EditorialCard style={styles.card}>
        <Text style={[styles.heading, { color: theme.text }]}>
          {isStaff ? 'Raise Faculty Issue or Announcement' : 'Raise Course Issue'}
        </Text>
        <AppInput placeholder="Issue title…" value={newIssueTitle} onChangeText={onNewTitleChange} />
        <AppInput
          placeholder="Describe the missing topic, question, or reason…"
          multiline
          value={newIssueBody}
          onChangeText={onNewBodyChange}
        />
        <NativeActionButton title="Submit Issue" variant="secondary" onPress={onCreateIssue} />
      </EditorialCard>

      {issues.map((issue) => (
        <EditorialCard key={issue.id} style={styles.card}>
          <View style={styles.rowBetween}>
            <StatusBadge
              label={`#${issue.code} · ${issue.source.replace(/_/g, ' ')}`}
              tone={issue.status === 'resolved' ? 'sage' : 'terracotta'}
            />
            <StatusBadge
              label={issue.status.toUpperCase()}
              tone={issue.status === 'resolved' ? 'sage' : 'amber'}
            />
          </View>
          <Text style={[styles.issueTitle, { color: theme.text }]}>{issue.title}</Text>
          <Text style={[styles.issueBody, { color: theme.textMuted }]}>{issue.context_body}</Text>

          {issue.resolution_answer ? (
            <View style={[styles.resolutionBox, { backgroundColor: theme.sageSoft }]}>
              <Text style={[styles.resLabel, { color: theme.sage }]}>
                Verified Answer {issue.is_indexed_to_rag ? '· Added to Course Knowledge' : ''}
              </Text>
              <Text style={[styles.resText, { color: theme.text }]}>{issue.resolution_answer}</Text>
            </View>
          ) : isStaff ? (
            <>
              <AppInput
                placeholder="Write rough answer or notes…"
                multiline
                value={drafts[issue.id] ?? ''}
                onChangeText={(val) => onDraftChange(issue.id, val)}
              />
              <NativeActionButton
                title={polishingId === issue.id ? 'Polishing…' : 'Polish & Publish Answer'}
                loading={polishingId === issue.id}
                onPress={() => onPolishAndResolve(issue.id)}
              />
            </>
          ) : null}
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
  issueTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  issueBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  resolutionBox: {
    padding: SPACING.md,
    borderRadius: RADII.md,
  },
  resLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  resText: {
    fontSize: 13,
    marginTop: 4,
    lineHeight: 19,
  },
});

import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppInput, EditorialCard, StatusBadge } from '@ui/Primitives';
import { NativeSwitch } from '@ui/NativeControls';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/tokens';
import type { LocalChatMsg } from '@components/course-studio/types';

interface CourseChatTabProps {
  messages: LocalChatMsg[];
  chatInput: string;
  chatBusy: boolean;
  socraticOverride: boolean;
  onSocraticChange: (next: boolean) => void;
  onChatInputChange: (next: string) => void;
  onSend: () => void;
  onFlagAnswer: (msg: LocalChatMsg) => void;
}

export function CourseChatTab({
  messages,
  chatInput,
  chatBusy,
  socraticOverride,
  onSocraticChange,
  onChatInputChange,
  onSend,
  onFlagAnswer,
}: CourseChatTabProps) {
  const theme = useTheme();

  return (
    <View style={styles.flex}>
      <View style={[styles.socraticBar, { borderBottomColor: theme.border, backgroundColor: theme.bgElevated }]}>
        <NativeSwitch
          label="Socratic Tutor Mode"
          subtitle="Guides with hints & page citations instead of direct answers"
          value={socraticOverride}
          onValueChange={onSocraticChange}
        />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {messages.length === 0 ? (
          <EditorialCard style={styles.emptyCard}>
            <StatusBadge label="AI Study Assistant" tone="sage" />
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              Ask anything from your course materials
            </Text>
            <Text style={[styles.emptyBody, { color: theme.textMuted }]}>
              Answers are grounded in your course notes. If a topic is missing, a question is sent to your faculty automatically.
            </Text>
          </EditorialCard>
        ) : null}

        {messages.map((msg) => {
          const isUser = msg.sender === 'user';
          return (
            <View
              key={msg.id}
              style={[
                styles.bubble,
                isUser
                  ? [styles.userBubble, { backgroundColor: theme.sage }]
                  : [styles.aiBubble, { backgroundColor: theme.card, borderColor: theme.border }],
              ]}
            >
              <Text style={[styles.msgText, { color: isUser ? theme.onAccent : theme.text }]}>
                {msg.content}
              </Text>

              {msg.citations && msg.citations.length > 0 ? (
                <View style={styles.citations}>
                  {msg.citations.map((c, idx) => (
                    <View key={idx} style={[styles.citationChip, { backgroundColor: theme.sageSoft }]}>
                      <Text style={[styles.citationText, { color: theme.sage, fontFamily: TYPOGRAPHY.mono }]}>
                        {c.documentName} {c.pageLabel ? `· ${c.pageLabel}` : ''}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}

              {msg.autoIssueCode ? (
                <View style={{ marginTop: 6 }}>
                  <StatusBadge label={`Auto-logged Issue #${msg.autoIssueCode}`} tone="amber" />
                </View>
              ) : null}

              {!isUser ? (
                <Pressable onPress={() => onFlagAnswer(msg)} style={styles.flagBtn}>
                  <Ionicons name="flag-outline" size={13} color={theme.textSubtle} />
                  <Text style={[styles.flagText, { color: theme.textSubtle }]}>
                    Raise issue / unclear
                  </Text>
                </Pressable>
              ) : null}
            </View>
          );
        })}

        {chatBusy ? (
          <View style={styles.busyRow}>
            <ActivityIndicator size="small" color={theme.sage} />
            <Text style={[styles.busyText, { color: theme.textMuted }]}>
              Checking course notes…
            </Text>
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.composer, { borderTopColor: theme.border, backgroundColor: theme.card }]}>
        <View style={styles.flex}>
          <AppInput
            placeholder="Ask a course question…"
            value={chatInput}
            onChangeText={onChatInputChange}
            onSubmitEditing={onSend}
          />
        </View>
        <Pressable
          onPress={onSend}
          disabled={chatBusy}
          style={[styles.sendBtn, { backgroundColor: theme.sage, opacity: chatBusy ? 0.5 : 1 }]}
        >
          <Ionicons name="arrow-up" size={18} color={theme.onAccent} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  socraticBar: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
  },
  scroll: {
    padding: SPACING.md,
    gap: SPACING.md,
    width: '100%',
    maxWidth: 860,
    alignSelf: 'center',
  },
  emptyCard: {
    gap: SPACING.xs,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 4,
  },
  emptyBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  bubble: {
    padding: SPACING.md,
    borderRadius: RADII.lg,
    maxWidth: '88%',
  },
  userBubble: {
    alignSelf: 'flex-end',
  },
  aiBubble: {
    alignSelf: 'flex-start',
    borderWidth: 1,
  },
  msgText: {
    fontSize: 14,
    lineHeight: 20,
  },
  citations: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  citationChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.sm,
  },
  citationText: {
    fontSize: 11,
    fontWeight: '600',
  },
  flagBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
  },
  flagText: {
    fontSize: 11,
  },
  busyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  busyText: {
    fontSize: 12,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.sm,
    borderTopWidth: 1,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../../contexts/AuthContext';
import { api, QuizQuestion, RagCitation } from '../../../lib/api-client';
import {
  AppButton,
  AppInput,
  EditorialCard,
  ScreenContainer,
  StatusBadge,
} from '../../../components/ui/Primitives';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '../../../theme/tokens';

type WorkspaceTab = 'chat' | 'issues' | 'materials' | 'quizzes';

interface LocalChatMsg {
  id: string;
  sender: 'user' | 'assistant';
  content: string;
  citations?: RagCitation[];
  autoIssueCode?: string | null;
}

export default function CourseWorkspaceScreen() {
  const { id: courseId } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { isAdmin, isTeacher, isSuperAdmin } = useAuth();
  const isStaff = isAdmin || isTeacher || isSuperAdmin;

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('chat');
  const [socraticOverride, setSocraticOverride] = useState(false);

  // Chat state
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [messages, setMessages] = useState<LocalChatMsg[]>([]);

  // Material upload state
  const [docTitle, setDocTitle] = useState('');
  const [docContent, setDocContent] = useState('');
  const [docBusy, setDocBusy] = useState(false);

  // Issue & 1-click AI polish state
  const [newIssueTitle, setNewIssueTitle] = useState('');
  const [newIssueBody, setNewIssueBody] = useState('');
  const [polishingId, setPolishingId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  // Quiz state
  const [quizTitle, setQuizTitle] = useState('');
  const [quizBusy, setQuizBusy] = useState(false);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, Record<number, number>>>({});

  const docsQuery = useQuery({
    queryKey: ['course-docs', courseId],
    queryFn: () => api.listDocuments(courseId),
    enabled: Boolean(courseId),
  });

  const issuesQuery = useQuery({
    queryKey: ['course-issues', courseId],
    queryFn: () => api.listIssues({ courseId }),
    enabled: Boolean(courseId),
  });

  const quizzesQuery = useQuery({
    queryKey: ['course-quizzes', courseId],
    queryFn: () => api.listQuizzes(courseId),
    enabled: Boolean(courseId),
  });

  const handleSendChat = async () => {
    const q = chatInput.trim();
    if (!q || chatBusy || !courseId) return;

    setChatInput('');
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, sender: 'user', content: q }]);
    setChatBusy(true);

    try {
      const res = await api.sendChat(courseId, {
        sessionId,
        message: q,
        socraticOverride,
      });
      setSessionId(res.sessionId);
      setMessages((prev) => [
        ...prev,
        {
          id: res.messageId,
          sender: 'assistant',
          content: res.reply,
          citations: res.citations,
          autoIssueCode: res.autoIssueCode,
        },
      ]);
      if (res.autoIssueCode) {
        queryClient.invalidateQueries({ queryKey: ['course-issues', courseId] });
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'assistant',
          content: err instanceof Error ? err.message : 'Unable to reach EdAI RAG server.',
        },
      ]);
    } finally {
      setChatBusy(false);
    }
  };

  const handleFlagAnswer = async (msg: LocalChatMsg) => {
    if (!courseId) return;
    try {
      const created = await api.createIssue({
        courseId,
        title: `Flagged AI Response`,
        contextBody: msg.content.slice(0, 400),
        source: 'student_flag',
      });
      Alert.alert('Issue Raised', `Issue #${created.code} sent to faculty.`);
      queryClient.invalidateQueries({ queryKey: ['course-issues', courseId] });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not raise issue');
    }
  };

  const handleUploadAndIndex = async () => {
    if (!courseId || !docTitle.trim() || !docContent.trim()) return;
    setDocBusy(true);
    try {
      const doc = await api.uploadDocumentText(courseId, docTitle.trim(), docContent.trim());
      // Chunk into ~900 char segments cleanly on-device to stay well under Worker CPU limit
      const raw = docContent.trim();
      const chunks: Array<{ content: string; pageLabel?: string }> = [];
      for (let i = 0; i < raw.length; i += 900) {
        chunks.push({
          content: raw.slice(i, i + 950),
          pageLabel: `Part ${chunks.length + 1}`,
        });
      }
      await api.ingestDocumentChunks(doc.id, chunks);
      setDocTitle('');
      setDocContent('');
      queryClient.invalidateQueries({ queryKey: ['course-docs', courseId] });
      Alert.alert('Indexed', `Uploaded to storage and indexed ${chunks.length} vector chunks.`);
    } catch (err) {
      Alert.alert('Upload Failed', err instanceof Error ? err.message : 'Failed to upload document');
    } finally {
      setDocBusy(false);
    }
  };

  const handleCreateIssue = async () => {
    if (!courseId || !newIssueTitle.trim() || !newIssueBody.trim()) return;
    try {
      const res = await api.createIssue({
        courseId,
        title: newIssueTitle.trim(),
        contextBody: newIssueBody.trim(),
      });
      setNewIssueTitle('');
      setNewIssueBody('');
      queryClient.invalidateQueries({ queryKey: ['course-issues', courseId] });
      Alert.alert('Created', `Issue #${res.code} posted.`);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not create issue');
    }
  };

  const handlePolishAndResolve = async (issueId: string) => {
    const draft = drafts[issueId]?.trim();
    if (!draft) {
      Alert.alert('Draft Required', 'Write a short answer or notes first, then polish with AI.');
      return;
    }
    setPolishingId(issueId);
    try {
      await api.polishAndResolveIssue(issueId, draft, true);
      queryClient.invalidateQueries({ queryKey: ['course-issues', courseId] });
      queryClient.invalidateQueries({ queryKey: ['course-docs', courseId] });
      Alert.alert('Resolved & Indexed', 'AI polished your answer and indexed it into Vectorize.');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to polish');
    } finally {
      setPolishingId(null);
    }
  };

  const handleGenerateQuiz = async () => {
    if (!courseId || !quizTitle.trim()) return;
    setQuizBusy(true);
    try {
      await api.generateQuiz(courseId, quizTitle.trim(), 5);
      setQuizTitle('');
      queryClient.invalidateQueries({ queryKey: ['course-quizzes', courseId] });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not generate quiz');
    } finally {
      setQuizBusy(false);
    }
  };

  const handleSubmitQuiz = async (quizId: string, questions: QuizQuestion[]) => {
    const picked = selectedAnswers[quizId] || {};
    const answers = questions.map((_, idx) => picked[idx] ?? -1);
    const score = questions.reduce((acc, q, idx) => (answers[idx] === q.correctIndex ? acc + 1 : acc), 0);
    try {
      await api.submitQuizAttempt(quizId, answers, score, questions.length);
      Alert.alert('Quiz Submitted', `You scored ${score} / ${questions.length}!`);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not submit quiz');
    }
  };

  return (
    <ScreenContainer scroll={false} keyboardAware>
      {/* Top Workspace Bar */}
      <View style={[styles.topBar, { borderBottomColor: theme.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </Pressable>
        <View style={styles.topTitleWrap}>
          <Text style={[styles.topTitle, { color: theme.text, fontFamily: TYPOGRAPHY.serif }]} numberOfLines={1}>
            Course Workspace
          </Text>
          <Text style={[styles.topSub, { color: theme.textMuted, fontFamily: TYPOGRAPHY.mono }]}>
            RAG • Issues • Materials • Quizzes
          </Text>
        </View>
      </View>

      {/* Segmented Tabs */}
      <View style={[styles.tabRow, { borderBottomColor: theme.border, backgroundColor: theme.bgElevated }]}>
        {(['chat', 'issues', 'materials', 'quizzes'] as WorkspaceTab[]).map((tab) => {
          const active = activeTab === tab;
          return (
            <Pressable
              key={tab}
              onPress={() => setActiveTab(tab)}
              style={[
                styles.tabBtn,
                active && { borderBottomColor: theme.sage, borderBottomWidth: 2 },
              ]}
            >
              <Text
                style={{
                  color: active ? theme.sage : theme.textMuted,
                  fontWeight: active ? '700' : '500',
                  fontSize: 13,
                  textTransform: 'capitalize',
                }}
              >
                {tab}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Tab 1: Course-Locked RAG Chat */}
      {activeTab === 'chat' ? (
        <View style={styles.flex}>
          <View style={[styles.socraticBar, { borderBottomColor: theme.border, backgroundColor: theme.bgElevated }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontWeight: '600', fontSize: 13 }}>Socratic Tutor Mode</Text>
              <Text style={{ color: theme.textMuted, fontSize: 11 }}>
                Guides with hints &amp; page citations instead of direct answers
              </Text>
            </View>
            <Switch
              value={socraticOverride}
              onValueChange={setSocraticOverride}
              trackColor={{ false: theme.borderStrong, true: theme.sage }}
            />
          </View>

          <ScrollView contentContainerStyle={styles.chatScroll} keyboardShouldPersistTaps="handled">
            {messages.length === 0 ? (
              <EditorialCard>
                <StatusBadge label="Course-Locked Vectorize RAG" tone="sage" />
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16, marginTop: 8 }}>
                  Ask anything from your course materials
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 4 }}>
                  If a topic is missing or confidence is low, EdAI automatically creates a Knowledge Gap issue for faculty instead of guessing.
                </Text>
              </EditorialCard>
            ) : null}

            {messages.map((msg) => (
              <View
                key={msg.id}
                style={[
                  styles.msgBubble,
                  msg.sender === 'user'
                    ? { alignSelf: 'flex-end', backgroundColor: theme.sage, maxWidth: '86%' }
                    : { alignSelf: 'stretch', backgroundColor: theme.card, borderColor: theme.border, borderWidth: 1 },
                ]}
              >
                <Text style={{ color: msg.sender === 'user' ? theme.onAccent : theme.text, fontSize: 14, lineHeight: 20 }}>
                  {msg.content}
                </Text>

                {msg.autoIssueCode ? (
                  <View style={{ marginTop: 8 }}>
                    <StatusBadge label={`Auto-Flagged #${msg.autoIssueCode}`} tone="terracotta" />
                  </View>
                ) : null}

                {msg.citations && msg.citations.length > 0 ? (
                  <View style={styles.citationsWrap}>
                    {msg.citations.map((ct) => (
                      <StatusBadge
                        key={ct.chunkId}
                        tone="sage"
                        label={`${ct.documentName}${ct.pageLabel ? ` · ${ct.pageLabel}` : ''} · ${Math.round(ct.score * 100)}%`}
                      />
                    ))}
                  </View>
                ) : null}

                {msg.sender === 'assistant' ? (
                  <Pressable onPress={() => handleFlagAnswer(msg)} style={styles.flagBtn}>
                    <Text style={{ color: theme.terracotta, fontSize: 12, fontWeight: '600' }}>
                      Flag Wrong / Missing Answer
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ))}

            {chatBusy ? <ActivityIndicator size="small" color={theme.sage} /> : null}
          </ScrollView>

          <View style={[styles.chatComposer, { borderTopColor: theme.border, backgroundColor: theme.card }]}>
            <View style={{ flex: 1 }}>
              <AppInput
                placeholder="Ask about lectures, labs, or syllabus..."
                value={chatInput}
                onChangeText={setChatInput}
                onSubmitEditing={handleSendChat}
              />
            </View>
            <AppButton label="Ask" onPress={handleSendChat} loading={chatBusy} style={{ minWidth: 72 }} />
          </View>
        </View>
      ) : null}

      {/* Tab 2: Two-Way Issues & 1-Click AI Polish */}
      {activeTab === 'issues' ? (
        <ScrollView contentContainerStyle={styles.scrollPad} keyboardShouldPersistTaps="handled">
          <EditorialCard style={{ gap: SPACING.sm }}>
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>
              {isStaff ? 'Raise Faculty Issue or Announcement' : 'Raise Course Issue'}
            </Text>
            <AppInput placeholder="Issue title..." value={newIssueTitle} onChangeText={setNewIssueTitle} />
            <AppInput
              placeholder="Describe the missing topic, question, or reason..."
              multiline
              value={newIssueBody}
              onChangeText={setNewIssueBody}
            />
            <AppButton label="Submit Issue" variant="terracotta" onPress={handleCreateIssue} />
          </EditorialCard>

          {(issuesQuery.data?.issues || []).map((issue) => (
            <EditorialCard key={issue.id} style={{ gap: SPACING.sm }}>
              <View style={styles.rowBetween}>
                <StatusBadge
                  label={`#${issue.code} · ${issue.source.replace(/_/g, ' ')}`}
                  tone={issue.status === 'resolved' ? 'sage' : 'terracotta'}
                />
                <StatusBadge label={issue.status.toUpperCase()} tone={issue.status === 'resolved' ? 'sage' : 'amber'} />
              </View>
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{issue.title}</Text>
              <Text style={{ color: theme.textMuted, fontSize: 13 }}>{issue.context_body}</Text>

              {issue.resolution_answer ? (
                <View style={[styles.resolutionBox, { backgroundColor: theme.sageSoft }]}>
                  <Text style={{ color: theme.sage, fontWeight: '700', fontSize: 12 }}>
                    Verified Answer {issue.is_indexed_to_rag ? '• Indexed to Vectorize' : ''}
                  </Text>
                  <Text style={{ color: theme.text, fontSize: 13, marginTop: 4 }}>{issue.resolution_answer}</Text>
                </View>
              ) : isStaff ? (
                <View style={{ gap: SPACING.sm, marginTop: 4 }}>
                  <AppInput
                    placeholder="Write rough answer or notes..."
                    multiline
                    value={drafts[issue.id] ?? ''}
                    onChangeText={(val) => setDrafts((prev) => ({ ...prev, [issue.id]: val }))}
                  />
                  <AppButton
                    label="✦ 1-Click AI Polish & Re-Index"
                    loading={polishingId === issue.id}
                    onPress={() => handlePolishAndResolve(issue.id)}
                  />
                </View>
              ) : null}
            </EditorialCard>
          ))}
        </ScrollView>
      ) : null}

      {/* Tab 3: Course Materials (Tigris / R2 + Vectorize) */}
      {activeTab === 'materials' ? (
        <ScrollView contentContainerStyle={styles.scrollPad} keyboardShouldPersistTaps="handled">
          {isStaff ? (
            <EditorialCard style={{ gap: SPACING.sm }}>
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>
                Upload &amp; Vectorize Course Notes
              </Text>
              <AppInput placeholder="Document title (e.g. Lecture 05 Notes)" value={docTitle} onChangeText={setDocTitle} />
              <AppInput
                placeholder="Paste lecture notes, syllabus, or policy text..."
                multiline
                numberOfLines={5}
                value={docContent}
                onChangeText={setDocContent}
                style={{ minHeight: 110, textAlignVertical: 'top' }}
              />
              <AppButton label="Upload to Storage & Index Vectors" loading={docBusy} onPress={handleUploadAndIndex} />
            </EditorialCard>
          ) : null}

          {(docsQuery.data?.documents || []).map((doc) => (
            <EditorialCard key={doc.id} style={styles.rowBetween}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 14 }}>{doc.name}</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12, fontFamily: TYPOGRAPHY.mono }}>
                  {doc.storage_provider.toUpperCase()} • {doc.chunk_count} chunks
                </Text>
              </View>
              <StatusBadge
                label={doc.embedding_status}
                tone={doc.embedding_status === 'completed' ? 'sage' : 'amber'}
              />
            </EditorialCard>
          ))}
        </ScrollView>
      ) : null}

      {/* Tab 4: AI / RAG Online Quizzes */}
      {activeTab === 'quizzes' ? (
        <ScrollView contentContainerStyle={styles.scrollPad} keyboardShouldPersistTaps="handled">
          {isStaff ? (
            <EditorialCard style={{ gap: SPACING.sm }}>
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>
                Generate Syllabus-Locked Quiz (AI)
              </Text>
              <AppInput placeholder="Quiz title (e.g. Week 4 Backprop Check)" value={quizTitle} onChangeText={setQuizTitle} />
              <AppButton label="✦ Generate 5-Question Quiz" loading={quizBusy} onPress={handleGenerateQuiz} />
            </EditorialCard>
          ) : null}

          {(quizzesQuery.data?.quizzes || []).map((quiz) => {
            let parsed: QuizQuestion[] = [];
            try {
              parsed = JSON.parse(quiz.questions_json) as QuizQuestion[];
            } catch {
              parsed = [];
            }
            return (
              <EditorialCard key={quiz.id} style={{ gap: SPACING.md }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>{quiz.title}</Text>
                {parsed.map((q, qIdx) => (
                  <View key={qIdx} style={{ gap: 6 }}>
                    <Text style={{ color: theme.text, fontWeight: '600', fontSize: 14 }}>
                      {qIdx + 1}. {q.question}
                    </Text>
                    {q.options.map((opt, oIdx) => {
                      const chosen = selectedAnswers[quiz.id]?.[qIdx] === oIdx;
                      return (
                        <Pressable
                          key={oIdx}
                          onPress={() =>
                            setSelectedAnswers((prev) => ({
                              ...prev,
                              [quiz.id]: { ...(prev[quiz.id] || {}), [qIdx]: oIdx },
                            }))
                          }
                          style={[
                            styles.optionBtn,
                            {
                              borderColor: chosen ? theme.sage : theme.borderStrong,
                              backgroundColor: chosen ? theme.sageSoft : theme.bgElevated,
                            },
                          ]}
                        >
                          <Text style={{ color: theme.text, fontSize: 13 }}>{opt}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
                {parsed.length > 0 ? (
                  <AppButton label="Submit Quiz Attempt" onPress={() => handleSubmitQuiz(quiz.id, parsed)} />
                ) : null}
              </EditorialCard>
            );
          })}
        </ScrollView>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
  },
  backBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitleWrap: { flex: 1 },
  topTitle: { fontSize: 22 },
  topSub: { fontSize: 11 },
  tabRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tabBtn: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  socraticBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
  },
  chatScroll: {
    padding: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  msgBubble: {
    padding: SPACING.md,
    borderRadius: RADII.lg,
  },
  citationsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  flagBtn: {
    marginTop: 8,
    minHeight: 32,
    justifyContent: 'center',
  },
  chatComposer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderTopWidth: 1,
  },
  scrollPad: {
    padding: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: SPACING.xxl * 2,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  resolutionBox: {
    padding: SPACING.md,
    borderRadius: RADII.md,
  },
  optionBtn: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
});

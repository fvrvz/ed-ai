import React, { useState } from 'react';
import { Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@contexts/AuthContext';
import { api, type QuizQuestion } from '@lib/api-client';
import { ScreenContainer } from '@ui/Primitives';
import { CourseStudioHeader } from '@components/course-studio/CourseStudioHeader';
import { CourseChatTab } from '@components/course-studio/CourseChatTab';
import { CourseIssuesTab } from '@components/course-studio/CourseIssuesTab';
import { CourseMaterialsTab } from '@components/course-studio/CourseMaterialsTab';
import { CourseQuizTab } from '@components/course-studio/CourseQuizTab';
import type { LocalChatMsg, WorkspaceTab } from '@components/course-studio/types';

export default function CourseStudioScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const courseId = String(id || '');
  const router = useRouter();
  const { isAdmin, isTeacher, isSuperAdmin } = useAuth();
  const isStaff = isAdmin || isTeacher || isSuperAdmin;
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('chat');
  const [socraticOverride, setSocraticOverride] = useState(false);

  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [messages, setMessages] = useState<LocalChatMsg[]>([]);

  const [docTitle, setDocTitle] = useState('');
  const [docContent, setDocContent] = useState('');
  const [docBusy, setDocBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState('');

  const [newIssueTitle, setNewIssueTitle] = useState('');
  const [newIssueBody, setNewIssueBody] = useState('');
  const [polishingId, setPolishingId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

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
      const res = await api.sendChat(courseId, { sessionId, message: q, socraticOverride });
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
          content: err instanceof Error ? err.message : 'Unable to reach EdAI assistant.',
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
        title: 'Flagged AI Response',
        contextBody: msg.content.slice(0, 400),
        source: 'student_flag',
      });
      Alert.alert('Issue Raised', `Issue #${created.code} sent to faculty.`);
      queryClient.invalidateQueries({ queryKey: ['course-issues', courseId] });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not raise issue');
    }
  };

  const handleUploadAndIndex = async (override?: { title: string; content: string }) => {
    const targetTitle = (override?.title ?? docTitle).trim();
    const targetContent = (override?.content ?? docContent).trim();
    if (!courseId || !targetTitle || !targetContent) return;
    setDocBusy(true);
    setUploadProgress(20);
    setUploadStage('Uploading material…');
    try {
      const doc = await api.uploadDocumentText(courseId, targetTitle, targetContent);
      setUploadProgress(55);
      setUploadStage('Preparing study sections…');
      const chunks: Array<{ content: string; pageLabel?: string }> = [];
      for (let i = 0; i < targetContent.length; i += 900) {
        chunks.push({ content: targetContent.slice(i, i + 950), pageLabel: `Part ${chunks.length + 1}` });
      }
      setUploadProgress(80);
      setUploadStage('Adding to course knowledge…');
      await api.ingestDocumentChunks(doc.id, chunks);
      setUploadProgress(100);
      setDocTitle('');
      setDocContent('');
      queryClient.invalidateQueries({ queryKey: ['course-docs', courseId] });
      Alert.alert('Ready', `Added "${targetTitle}" (${chunks.length} sections) to your course.`);
    } catch (err) {
      Alert.alert('Upload Failed', err instanceof Error ? err.message : 'Failed to upload material');
    } finally {
      setDocBusy(false);
      setUploadProgress(0);
      setUploadStage('');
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
      Alert.alert('Published', 'Your answer has been polished and added to course knowledge.');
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
    const score = questions.reduce(
      (acc, q, idx) => (answers[idx] === q.correctIndex ? acc + 1 : acc),
      0,
    );
    try {
      await api.submitQuizAttempt(quizId, answers, score, questions.length);
      Alert.alert('Quiz Submitted', `You scored ${score} / ${questions.length}!`);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not submit quiz');
    }
  };

  return (
    <ScreenContainer scroll={false} keyboardAware>
      <CourseStudioHeader
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onBack={() => router.back()}
      />

      {activeTab === 'chat' ? (
        <CourseChatTab
          messages={messages}
          chatInput={chatInput}
          chatBusy={chatBusy}
          socraticOverride={socraticOverride}
          onSocraticChange={setSocraticOverride}
          onChatInputChange={setChatInput}
          onSend={handleSendChat}
          onFlagAnswer={handleFlagAnswer}
        />
      ) : null}

      {activeTab === 'issues' ? (
        <CourseIssuesTab
          isStaff={isStaff}
          issues={issuesQuery.data?.issues || []}
          newIssueTitle={newIssueTitle}
          newIssueBody={newIssueBody}
          drafts={drafts}
          polishingId={polishingId}
          onNewTitleChange={setNewIssueTitle}
          onNewBodyChange={setNewIssueBody}
          onDraftChange={(issueId, val) => setDrafts((prev) => ({ ...prev, [issueId]: val }))}
          onCreateIssue={handleCreateIssue}
          onPolishAndResolve={handlePolishAndResolve}
        />
      ) : null}

      {activeTab === 'materials' ? (
        <CourseMaterialsTab
          courseId={courseId}
          isStaff={isStaff}
          documents={docsQuery.data?.documents || []}
          docTitle={docTitle}
          docContent={docContent}
          docBusy={docBusy}
          uploadProgress={uploadProgress}
          uploadStage={uploadStage}
          onDocTitleChange={setDocTitle}
          onDocContentChange={setDocContent}
          onUploadAndIndex={handleUploadAndIndex}
        />
      ) : null}

      {activeTab === 'quizzes' ? (
        <CourseQuizTab
          isStaff={isStaff}
          quizzes={quizzesQuery.data?.quizzes || []}
          quizTitle={quizTitle}
          quizBusy={quizBusy}
          selectedAnswers={selectedAnswers}
          onQuizTitleChange={setQuizTitle}
          onGenerateQuiz={handleGenerateQuiz}
          onSelectAnswer={(quizId, qIdx, oIdx) =>
            setSelectedAnswers((prev) => ({
              ...prev,
              [quizId]: { ...(prev[quizId] || {}), [qIdx]: oIdx },
            }))
          }
          onSubmitQuiz={handleSubmitQuiz}
        />
      ) : null}
    </ScreenContainer>
  );
}

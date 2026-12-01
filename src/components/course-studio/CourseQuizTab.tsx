import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { QuizItem, QuizQuestion } from '@lib/api-client';
import { AppInput, EditorialCard } from '@ui/Primitives';
import { NativeActionButton } from '@ui/NativeControls';
import { ProgressBar } from '@ui/ProgressBar';
import { RADII, SPACING, useTheme } from '@theme/tokens';

interface CourseQuizTabProps {
  isStaff: boolean;
  quizzes: QuizItem[];
  quizTitle: string;
  quizBusy: boolean;
  selectedAnswers: Record<string, Record<number, number>>;
  onQuizTitleChange: (val: string) => void;
  onGenerateQuiz: () => void;
  onSelectAnswer: (quizId: string, questionIndex: number, optionIndex: number) => void;
  onSubmitQuiz: (quizId: string, questions: QuizQuestion[]) => void;
}

export function CourseQuizTab({
  isStaff,
  quizzes,
  quizTitle,
  quizBusy,
  selectedAnswers,
  onQuizTitleChange,
  onGenerateQuiz,
  onSelectAnswer,
  onSubmitQuiz,
}: CourseQuizTabProps) {
  const theme = useTheme();

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      {isStaff ? (
        <EditorialCard style={styles.card}>
          <Text style={[styles.heading, { color: theme.text }]}>
            Create Practice Quiz
          </Text>
          <AppInput
            placeholder="Quiz title (e.g. Week 4 Check)"
            value={quizTitle}
            onChangeText={onQuizTitleChange}
          />
          {quizBusy ? <ProgressBar progress={68} label="Generating questions from course notes…" /> : null}
          <NativeActionButton
            title={quizBusy ? 'Generating…' : 'Generate 5-Question Quiz'}
            loading={quizBusy}
            onPress={onGenerateQuiz}
          />
        </EditorialCard>
      ) : null}

      {quizzes.map((quiz) => {
        let parsed: QuizQuestion[] = [];
        try {
          parsed = JSON.parse(quiz.questions_json) as QuizQuestion[];
        } catch {
          parsed = [];
        }

        return (
          <EditorialCard key={quiz.id} style={styles.quizCard}>
            <Text style={[styles.quizTitle, { color: theme.text }]}>{quiz.title}</Text>
            {parsed.map((q, qIdx) => (
              <View key={qIdx} style={styles.questionBlock}>
                <Text style={[styles.questionText, { color: theme.text }]}>
                  {qIdx + 1}. {q.question}
                </Text>
                {q.options.map((opt, oIdx) => {
                  const chosen = selectedAnswers[quiz.id]?.[qIdx] === oIdx;
                  return (
                    <Pressable
                      key={oIdx}
                      onPress={() => onSelectAnswer(quiz.id, qIdx, oIdx)}
                      style={[
                        styles.optionBtn,
                        {
                          borderColor: chosen ? theme.sage : theme.borderStrong,
                          backgroundColor: chosen ? theme.sageSoft : theme.bgElevated,
                        },
                      ]}
                    >
                      <Text style={[styles.optionText, { color: theme.text }]}>{opt}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
            {parsed.length > 0 ? (
              <NativeActionButton
                title="Submit Quiz Attempt"
                onPress={() => onSubmitQuiz(quiz.id, parsed)}
              />
            ) : null}
          </EditorialCard>
        );
      })}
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
  quizCard: {
    gap: SPACING.md,
  },
  heading: {
    fontSize: 15,
    fontWeight: '700',
  },
  quizTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  questionBlock: {
    gap: 6,
  },
  questionText: {
    fontSize: 14,
    fontWeight: '600',
  },
  optionBtn: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.sm,
  },
  optionText: {
    fontSize: 13,
  },
});

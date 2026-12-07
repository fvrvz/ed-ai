import AsyncStorage from '@react-native-async-storage/async-storage';
import type { QuizQuestion } from '@lib/api-client';

export interface OfflineFlashcard {
  id: string;
  front: string;
  back: string;
  ease: 'again' | 'good' | 'easy';
}

export interface OfflineCourseBundle {
  courseId: string;
  title: string;
  savedAt: string;
  notes: Array<{ doc_name: string; page_label: string | null; content: string }>;
  flashcards: OfflineFlashcard[];
}

const keyFor = (courseId: string) => `edai.offline.course.${courseId}`;

export async function saveOfflineBundle(
  courseId: string,
  payload: {
    course: { id: string; title: string };
    notes: Array<{ doc_name: string; page_label: string | null; content: string }>;
    quizzes: Array<{ title: string; questions_json: string }>;
  },
): Promise<OfflineCourseBundle> {
  const flashcards: OfflineFlashcard[] = [];
  for (const qz of payload.quizzes) {
    try {
      const parsed = JSON.parse(qz.questions_json) as QuizQuestion[];
      parsed.forEach((q, idx) => {
        flashcards.push({
          id: `${qz.title}-${idx}`,
          front: q.question,
          back: `${q.options[q.correctIndex] ?? ''}${q.explanation ? `\n\n${q.explanation}` : ''}`,
          ease: 'good',
        });
      });
    } catch {
      // ignore invalid quiz json
    }
  }

  const bundle: OfflineCourseBundle = {
    courseId,
    title: payload.course.title,
    savedAt: new Date().toISOString(),
    notes: payload.notes,
    flashcards,
  };
  await AsyncStorage.setItem(keyFor(courseId), JSON.stringify(bundle));
  return bundle;
}

export async function loadOfflineBundle(courseId: string): Promise<OfflineCourseBundle | null> {
  const raw = await AsyncStorage.getItem(keyFor(courseId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as OfflineCourseBundle;
  } catch {
    return null;
  }
}

export async function updateFlashcardEase(
  courseId: string,
  cardId: string,
  ease: OfflineFlashcard['ease'],
): Promise<OfflineCourseBundle | null> {
  const bundle = await loadOfflineBundle(courseId);
  if (!bundle) return null;
  bundle.flashcards = bundle.flashcards.map((c) => (c.id === cardId ? { ...c, ease } : c));
  await AsyncStorage.setItem(keyFor(courseId), JSON.stringify(bundle));
  return bundle;
}

export async function clearAllOfflineBundles(): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const offlineKeys = keys.filter((k) => k.startsWith('edai.offline.course.'));
    if (offlineKeys.length > 0) {
      await AsyncStorage.multiRemove(offlineKeys);
    }
  } catch {
    // Ignore cleanup errors
  }
}

import type { RagCitation } from '../../lib/api-client';

export type WorkspaceTab = 'chat' | 'issues' | 'materials' | 'quizzes';

export interface LocalChatMsg {
  id: string;
  sender: 'user' | 'assistant';
  content: string;
  citations?: RagCitation[];
  autoIssueCode?: string | null;
}

export const STUDIO_TABS: ReadonlyArray<{ value: WorkspaceTab; label: string }> = [
  { value: 'chat', label: 'Chat' },
  { value: 'issues', label: 'Issues' },
  { value: 'materials', label: 'Notes' },
  { value: 'quizzes', label: 'Quiz' },
];

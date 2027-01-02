export type BlockType = 'heading' | 'paragraph' | 'list-item' | 'code';
export interface Block { type: BlockType; text: string; level?: number }
export interface Page { number: number; text: string }
export interface Material { file: string; pages: Page[] }
export interface Chunk { file: string; pages: number[]; text: string; title: string }
import type { CommandExplainer } from '../../../src/lessons/commandSchema';
import type { Visual } from '../../../src/lessons/visualSchema';
export type { Visual } from '../../../src/lessons/visualSchema';
export interface Activity {
  id: string; number: number; title: string; instructions: string;
  commands: string[]; commandExplainers?: CommandExplainer[]; expectedOutput: string | null;
  verification: { type: 'git-state' | 'output' | 'file' | 'manual'; commands: string[]; expect: string };
  hint: string; needsTrainerReview: boolean; sourceRef: string;
}
export interface Section {
  id: string; number: number; title: string; pageRef: string; sourceRef: string;
  notes: string[]; keyTerms: { term: string; meaning: string }[];
  visuals: Visual[]; commandExplainers?: CommandExplainer[]; activities: Activity[];
  quickChecks: { id: string; question: string; options: string[]; answerIndex: number; explanation: string; optionExplanations?: string[] }[];
}
export interface Lesson {
  kind?: 'lesson';
  status?: 'draft' | 'published'; dueDate?: string; description?: string;
  id: string; title: string; source: { file: string; pages: string };
  objectives: string[]; sections: Section[];
}

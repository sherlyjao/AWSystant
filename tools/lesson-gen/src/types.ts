export type BlockType = 'heading' | 'paragraph' | 'list-item' | 'code';
export interface Block { type: BlockType; text: string; level?: number }
export interface Page { number: number; text: string }
export interface Material { file: string; pages: Page[] }
export interface Chunk { file: string; pages: number[]; text: string; title: string }
export interface Visual {
  id: string; type: 'mermaid' | 'steps' | 'table'; title: string; caption: string;
  mermaid?: string;
  steps?: { label: string; detail: string }[];
  table?: { headers: string[]; rows: string[][] };
}
export interface Activity {
  id: string; number: number; title: string; instructions: string;
  commands: string[]; expectedOutput: string | null;
  verification: { type: 'git-state' | 'output' | 'file' | 'manual'; commands: string[]; expect: string };
  hint: string; needsTrainerReview: boolean; sourceRef: string;
}
export interface Section {
  id: string; number: number; title: string; pageRef: string; sourceRef: string;
  notes: string[]; keyTerms: { term: string; meaning: string }[];
  visuals: Visual[]; activities: Activity[];
  quickChecks: { id: string; question: string; options: string[]; answerIndex: number; explanation: string }[];
}
export interface Lesson {
  id: string; title: string; source: { file: string; pages: string };
  objectives: string[]; sections: Section[];
}

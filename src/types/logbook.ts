export type LogbookMode = 'extend' | 'variation';

export type LogbookTone =
  | 'profesional'
  | 'magang'
  | 'akademis'
  | 'teknis'
  | 'naratif';

export type LogbookLength = 'ringkas' | 'sedang' | 'panjang';

export type LogbookElaboration = 'setia' | 'kreatif' | 'penuh';

export type LogbookLanguage = 'id' | 'en';

export type LogbookCategory =
  | 'Pendampingan ABK'
  | 'Pekerjaan'
  | 'Magang / KP'
  | 'Riset'
  | 'Rapat'
  | 'Pengembangan'
  | 'Lainnya';

export interface GeneratedVariation {
  title: string;
  angle: string;
  text: string;
}

export interface TransformResponse {
  detectedKeywords: string[];
  variations: GeneratedVariation[];
}

export interface LogbookEntry {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  partnerName: string;
  childName: string;
  specialNeeds: string;
  category: LogbookCategory;
  mode: LogbookMode;
  tone: LogbookTone;
  originalText: string;
  finalText: string;
  variations: string[];
  tags: string[];
  wordCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface LogbookStats {
  totalEntries: number;
  activeDays: number;
  totalWords: number;
  todayCount: number;
}

export interface EntriesQueryResponse {
  entries: LogbookEntry[];
  stats: LogbookStats;
}

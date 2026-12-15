import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  LogbookCategory,
  LogbookEntry,
  LogbookMode,
  LogbookStats,
  LogbookTone,
} from '../src/types/logbook.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'logbook-entries.json');

let writeChain: Promise<void> = Promise.resolve();

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function formatDateOffset(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function normalizeMode(mode: unknown): LogbookMode {
  return mode === 'variation' ? 'variation' : 'extend';
}

function createInitialEntries(): LogbookEntry[] {
  const today = formatDateOffset(0);
  const yesterday = formatDateOffset(-1);
  const nowIso = new Date().toISOString();

  return [
    {
      id: randomUUID(),
      date: today,
      time: '09:30',
      partnerName: 'SLB Harapan Bangsa',
      childName: 'Ananda Raka',
      specialNeeds: 'Autisme (ASD) & hambatan komunikasi',
      category: 'Pendampingan ABK',
      mode: 'extend',
      tone: 'magang',
      originalText: 'pendampingan Ananda Raka dengan autisme latihan kontak mata dan menyusun balok warna',
      finalText:
        'Melaksanakan sesi pendampingan belajar individual bersama Ananda Raka yang memiliki kebutuhan khusus Autisme (ASD) dan hambatan komunikasi di SLB Harapan Bangsa. Kegiatan diawali dengan pendekatan visual yang tenang, dilanjutkan latihan kontak mata bertahap serta permainan menyusun balok warna untuk melatih fokus dan koordinasi motorik halus.',
      variations: [
        'Mendampingi Ananda Raka (Autisme / ASD dengan hambatan komunikasi) dalam kegiatan latihan kontak mata dan klasifikasi balok warna di SLB Harapan Bangsa guna meningkatkan atensi dan respons interaksi dua arah.',
      ],
      tags: ['pendampingan abk', 'ananda raka', 'autisme', 'kontak mata'],
      wordCount: 47,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: randomUUID(),
      date: today,
      time: '13:45',
      partnerName: 'Dinas Kominfo Daerah',
      childName: '',
      specialNeeds: '',
      category: 'Rapat',
      mode: 'variation',
      tone: 'magang',
      originalText:
        'Mengikuti rapat koordinasi mingguan dengan pembimbing lapangan untuk membahas progres modul pelaporan.',
      finalText:
        'Berpartisipasi aktif dalam sesi koordinasi mingguan bersama pembimbing lapangan di Dinas Kominfo Daerah guna memaparkan capaian pengembangan modul pelaporan serta menyelaraskan prioritas pekerjaan pekan berikutnya.',
      variations: [
        'Menghadiri pertemuan evaluasi mingguan bersama tim Dinas Kominfo Daerah untuk meninjau kemajuan fitur pelaporan dan mencatat masukan perbaikan.',
      ],
      tags: ['rapat', 'kominfo', 'modul pelaporan', 'pembimbing'],
      wordCount: 27,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: randomUUID(),
      date: yesterday,
      time: '16:10',
      partnerName: 'CV Karya Digital Nusantara',
      childName: '',
      specialNeeds: '',
      category: 'Riset',
      mode: 'variation',
      tone: 'profesional',
      originalText: 'baca literatur struktur indeks pencarian teks cepat dan rangkum hasilnya',
      finalText:
        'Mengkaji literatur teknis mengenai strategi pengindeksan pencarian teks secara efisien serta menyusun ringkasan komparatif sebagai dasar perancangan fitur pencarian arsip harian untuk CV Karya Digital Nusantara.',
      variations: [
        'Melaksanakan studi pustaka terkait optimasi pencarian berbasis kata kunci dan mendokumentasikan poin implementasi yang relevan bagi proyek CV Karya Digital Nusantara.',
      ],
      tags: ['riset', 'literatur', 'pencarian', 'arsip'],
      wordCount: 26,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

async function ensureDbFile(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(DB_FILE);
  } catch {
    const initial = createInitialEntries();
    await fs.writeFile(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
  }
}

async function readAllEntries(): Promise<LogbookEntry[]> {
  await ensureDbFile();
  const raw = await fs.readFile(DB_FILE, 'utf8');
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      ...(item as LogbookEntry),
      partnerName: typeof item.partnerName === 'string' ? item.partnerName : '',
      childName: typeof item.childName === 'string' ? item.childName : '',
      specialNeeds: typeof item.specialNeeds === 'string' ? item.specialNeeds : '',
      mode: normalizeMode(item.mode),
    }));
  } catch {
    return [];
  }
}

async function writeAllEntries(entries: LogbookEntry[]): Promise<void> {
  await ensureDbFile();
  const tempFile = `${DB_FILE}.tmp`;
  await fs.writeFile(tempFile, JSON.stringify(entries, null, 2), 'utf8');
  await fs.rename(tempFile, DB_FILE);
}

function enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
  const result = writeChain.then(task);
  writeChain = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

export interface QueryEntriesParams {
  q?: string;
  date?: string;
  from?: string;
  to?: string;
  category?: string;
}

export async function queryEntries(
  params: QueryEntriesParams,
): Promise<{ entries: LogbookEntry[]; stats: LogbookStats }> {
  const all = await readAllEntries();
  const todayStr = formatDateOffset(0);

  const q = (params.q ?? '').trim().toLowerCase();
  const date = (params.date ?? '').trim();
  const from = (params.from ?? '').trim();
  const to = (params.to ?? '').trim();
  const category = (params.category ?? '').trim();

  const filtered = all
    .filter((entry) => {
      if (date && entry.date !== date) return false;
      if (from && entry.date < from) return false;
      if (to && entry.date > to) return false;
      if (category && category !== 'Semua' && entry.category !== category) {
        return false;
      }
      if (q) {
        const haystack = [
          entry.finalText,
          entry.originalText,
          entry.partnerName,
          entry.childName,
          entry.specialNeeds,
          entry.category,
          entry.date,
          ...(entry.tags ?? []),
          ...(entry.variations ?? []),
        ]
          .join(' ')
          .toLowerCase();
        const terms = q.split(/\s+/).filter(Boolean);
        if (!terms.every((term) => haystack.includes(term))) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      if (a.time !== b.time) return b.time.localeCompare(a.time);
      return b.createdAt.localeCompare(a.createdAt);
    });

  const uniqueDays = new Set(all.map((e) => e.date));
  const stats: LogbookStats = {
    totalEntries: all.length,
    activeDays: uniqueDays.size,
    totalWords: all.reduce((sum, e) => sum + (e.wordCount || countWords(e.finalText)), 0),
    todayCount: all.filter((e) => e.date === todayStr).length,
  };

  return { entries: filtered, stats };
}

export interface CreateEntryInput {
  date: string;
  time: string;
  partnerName?: string;
  childName?: string;
  specialNeeds?: string;
  category: LogbookCategory;
  mode: LogbookMode;
  tone: LogbookTone;
  originalText: string;
  finalText: string;
  variations?: string[];
  tags?: string[];
}

export async function createEntry(input: CreateEntryInput): Promise<LogbookEntry> {
  return enqueueWrite(async () => {
    const entries = await readAllEntries();
    const nowIso = new Date().toISOString();
    const cleanFinal = input.finalText.trim();
    const cleanOriginal = input.originalText.trim();

    const newEntry: LogbookEntry = {
      id: randomUUID(),
      date: input.date,
      time: input.time,
      partnerName: (input.partnerName ?? '').trim(),
      childName: (input.childName ?? '').trim(),
      specialNeeds: (input.specialNeeds ?? '').trim(),
      category: input.category,
      mode: normalizeMode(input.mode),
      tone: input.tone,
      originalText: cleanOriginal,
      finalText: cleanFinal,
      variations: (input.variations ?? []).map((v) => v.trim()).filter(Boolean).slice(0, 6),
      tags: (input.tags ?? [])
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 8),
      wordCount: countWords(cleanFinal),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    entries.unshift(newEntry);
    await writeAllEntries(entries);
    return newEntry;
  });
}

export interface UpdateEntryInput {
  date?: string;
  time?: string;
  partnerName?: string;
  childName?: string;
  specialNeeds?: string;
  category?: LogbookCategory;
  finalText?: string;
  originalText?: string;
  tags?: string[];
  variations?: string[];
}

export async function updateEntry(
  id: string,
  patch: UpdateEntryInput,
): Promise<LogbookEntry | null> {
  return enqueueWrite(async () => {
    const entries = await readAllEntries();
    const index = entries.findIndex((e) => e.id === id);
    if (index === -1) return null;

    const current = entries[index];
    const nextFinal =
      patch.finalText !== undefined ? patch.finalText.trim() : current.finalText;

    const updated: LogbookEntry = {
      ...current,
      date: patch.date ?? current.date,
      time: patch.time ?? current.time,
      partnerName:
        patch.partnerName !== undefined
          ? patch.partnerName.trim()
          : current.partnerName,
      childName:
        patch.childName !== undefined
          ? patch.childName.trim()
          : current.childName,
      specialNeeds:
        patch.specialNeeds !== undefined
          ? patch.specialNeeds.trim()
          : current.specialNeeds,
      category: patch.category ?? current.category,
      originalText:
        patch.originalText !== undefined
          ? patch.originalText.trim()
          : current.originalText,
      finalText: nextFinal,
      tags:
        patch.tags !== undefined
          ? patch.tags.map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 8)
          : current.tags,
      variations:
        patch.variations !== undefined
          ? patch.variations.map((v) => v.trim()).filter(Boolean).slice(0, 6)
          : current.variations,
      wordCount: countWords(nextFinal),
      updatedAt: new Date().toISOString(),
    };

    entries[index] = updated;
    await writeAllEntries(entries);
    return updated;
  });
}

export async function deleteEntry(id: string): Promise<boolean> {
  return enqueueWrite(async () => {
    const entries = await readAllEntries();
    const next = entries.filter((e) => e.id !== id);
    if (next.length === entries.length) return false;
    await writeAllEntries(next);
    return true;
  });
}

export async function importEntries(incoming: LogbookEntry[]): Promise<number> {
  return enqueueWrite(async () => {
    const existing = await readAllEntries();
    const existingIds = new Set(existing.map((e) => e.id));
    let addedCount = 0;

    for (const item of incoming) {
      if (!item || typeof item.finalText !== 'string' || !item.finalText.trim()) {
        continue;
      }
      const id =
        typeof item.id === 'string' && item.id && !existingIds.has(item.id)
          ? item.id
          : randomUUID();
      existingIds.add(id);

      const finalText = item.finalText.trim();
      const nowIso = new Date().toISOString();

      existing.push({
        id,
        date: typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date)
          ? item.date
          : formatDateOffset(0),
        time: typeof item.time === 'string' && /^\d{2}:\d{2}$/.test(item.time)
          ? item.time
          : '09:00',
        partnerName: typeof item.partnerName === 'string' ? item.partnerName.trim() : '',
        childName: typeof item.childName === 'string' ? item.childName.trim() : '',
        specialNeeds: typeof item.specialNeeds === 'string' ? item.specialNeeds.trim() : '',
        category: item.category || 'Lainnya',
        mode: normalizeMode(item.mode),
        tone: item.tone || 'profesional',
        originalText: typeof item.originalText === 'string' ? item.originalText.trim() : finalText,
        finalText,
        variations: Array.isArray(item.variations) ? item.variations.slice(0, 6) : [],
        tags: Array.isArray(item.tags) ? item.tags.slice(0, 8) : [],
        wordCount: countWords(finalText),
        createdAt: item.createdAt || nowIso,
        updatedAt: nowIso,
      });
      addedCount += 1;
    }

    await writeAllEntries(existing);
    return addedCount;
  });
}

import type { LogbookEntry, LogbookMode, LogbookTone } from '../types/logbook';

export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getCurrentTimeString(): string {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function formatIndonesianDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;

  const [year, month, day] = parts;
  const dateObj = new Date(year, month - 1, day);
  const formatted = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dateObj);

  const today = getTodayDateString();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = `${yesterdayDate.getFullYear()}-${String(
    yesterdayDate.getMonth() + 1,
  ).padStart(2, '0')}-${String(yesterdayDate.getDate()).padStart(2, '0')}`;

  if (dateStr === today) return `Hari Ini · ${formatted}`;
  if (dateStr === yesterday) return `Kemarin · ${formatted}`;
  return formatted;
}

export const MODE_LABELS: Record<LogbookMode, string> = {
  extend: 'Perpanjang Kalimat',
  variation: 'Variasi Kalimat',
};

export const TONE_LABELS: Record<LogbookTone, string> = {
  profesional: 'Profesional',
  magang: 'Laporan Magang / KP',
  akademis: 'Akademis / Riset',
  teknis: 'Teknis',
  naratif: 'Naratif Harian',
};

export function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function exportEntriesToCsv(entries: LogbookEntry[]) {
  const headers = [
    'Tanggal',
    'Waktu',
    'Nama Mitra',
    'Nama Anak',
    'Kebutuhan Khusus',
    'Kategori',
    'Mode',
    'Gaya',
    'Isi Logbook',
    'Catatan Awal',
    'Kata Kunci',
    'Jumlah Kata',
  ];
  const escape = (val: string | number) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };
  const rows = entries.map((e) =>
    [
      e.date,
      e.time,
      e.partnerName || '-',
      e.childName || '-',
      e.specialNeeds || '-',
      e.category,
      MODE_LABELS[e.mode] ?? e.mode,
      TONE_LABELS[e.tone] ?? e.tone,
      e.finalText,
      e.originalText,
      (e.tags ?? []).join(', '),
      e.wordCount,
    ]
      .map(escape)
      .join(','),
  );
  const csv = [headers.map(escape).join(','), ...rows].join('\n');
  downloadFile(
    `malas-nugas-logbook-${getTodayDateString()}.csv`,
    '\uFEFF' + csv,
    'text/csv;charset=utf-8',
  );
}

export function exportEntriesToMarkdown(entries: LogbookEntry[]) {
  const grouped = new Map<string, LogbookEntry[]>();
  for (const entry of entries) {
    const list = grouped.get(entry.date) ?? [];
    list.push(entry);
    grouped.set(entry.date, list);
  }

  const lines: string[] = ['# Arsip Logbook Harian — Malas Nugas', ''];
  for (const [date, items] of grouped.entries()) {
    lines.push(`## ${formatIndonesianDate(date)}`);
    lines.push('');
    for (const item of items) {
      const partnerPart = item.partnerName ? ` · ${item.partnerName}` : '';
      const childPart = item.childName
        ? ` · ${item.childName}${item.specialNeeds ? ` (${item.specialNeeds})` : ''}`
        : item.specialNeeds
          ? ` · ${item.specialNeeds}`
          : '';
      lines.push(`- **${item.time}${partnerPart}${childPart} · ${item.category}**`);
      lines.push(`  ${item.finalText}`);
      if (item.tags.length > 0) {
        lines.push(`  _Kata kunci: ${item.tags.join(', ')}_`);
      }
      lines.push('');
    }
  }
  downloadFile(
    `malas-nugas-logbook-${getTodayDateString()}.md`,
    lines.join('\n'),
    'text/markdown;charset=utf-8',
  );
}

import { Fragment, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Pencil,
  Repeat,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  LogbookCategory,
  LogbookEntry,
  LogbookStats,
} from '../types/logbook';
import {
  MODE_LABELS,
  TONE_LABELS,
  downloadFile,
  formatIndonesianDate,
  getTodayDateString,
} from '../utils/formatters';

export type DateFilterMode = 'all' | 'today' | 'week' | 'custom';

interface DailyArchiveProps {
  entries: LogbookEntry[];
  stats: LogbookStats;
  isLoading: boolean;
  error: string | null;
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  dateFilterMode: DateFilterMode;
  onDateFilterModeChange: (mode: DateFilterMode) => void;
  customDate: string;
  onCustomDateChange: (date: string) => void;
  onResetFilters: () => void;
  onRevariation: (entry: LogbookEntry) => void;
  onUpdateEntry: (
    id: string,
    patch: Partial<
      Pick<
        LogbookEntry,
        | 'finalText'
        | 'date'
        | 'time'
        | 'partnerName'
        | 'childName'
        | 'specialNeeds'
        | 'category'
        | 'tags'
      >
    >,
  ) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onImportEntries: (entries: LogbookEntry[]) => Promise<number>;
}

const FILTER_CATEGORIES = [
  'Semua',
  'Pendampingan ABK',
  'Magang / KP',
  'Pekerjaan',
  'Riset',
  'Rapat',
  'Pengembangan',
  'Lainnya',
];

function HighlightedText({ text, query }: { text: string; query: string }) {
  const cleanQuery = query.trim();
  if (!cleanQuery) return <>{text}</>;

  const terms = cleanQuery
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

  if (terms.length === 0) return <>{text}</>;

  const regex = new RegExp(`(${terms.join('|')})`, 'gi');
  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, idx) =>
        terms.some((t) => new RegExp(`^${t}$`, 'i').test(part)) ? (
          <mark
            key={idx}
            className="bg-[#DBEAFE] text-[#1E3A8A] px-0.5 rounded-xs"
          >
            {part}
          </mark>
        ) : (
          <Fragment key={idx}>{part}</Fragment>
        ),
      )}
    </>
  );
}

export function DailyArchive({
  entries,
  stats,
  isLoading,
  error,
  searchQuery,
  onSearchQueryChange,
  selectedCategory,
  onSelectCategory,
  dateFilterMode,
  onDateFilterModeChange,
  customDate,
  onCustomDateChange,
  onResetFilters,
  onRevariation,
  onUpdateEntry,
  onDeleteEntry,
  onImportEntries,
}: DailyArchiveProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedDay, setCopiedDay] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [editFinalText, setEditFinalText] = useState<string>('');
  const [editPartnerName, setEditPartnerName] = useState<string>('');
  const [editChildName, setEditChildName] = useState<string>('');
  const [editSpecialNeeds, setEditSpecialNeeds] = useState<string>('');
  const [editDate, setEditDate] = useState<string>('');
  const [editTime, setEditTime] = useState<string>('');
  const [editCategory, setEditCategory] = useState<LogbookCategory>('Pekerjaan');
  const [editTags, setEditTags] = useState<string>('');
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const groupedByDate = entries.reduce<Array<{ date: string; items: LogbookEntry[] }>>(
    (acc, entry) => {
      const existing = acc.find((group) => group.date === entry.date);
      if (existing) {
        existing.items.push(entry);
      } else {
        acc.push({ date: entry.date, items: [entry] });
      }
      return acc;
    },
    [],
  );

  async function copyText(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard blocked
    }
  }

  async function copyDailyGroup(date: string, items: LogbookEntry[]) {
    const header = formatIndonesianDate(date);
    const body = items
      .map((item) => {
        const partner = item.partnerName ? ` (${item.partnerName})` : '';
        return `- [${item.time}]${partner} ${item.finalText}`;
      })
      .join('\n');
    try {
      await navigator.clipboard.writeText(`${header}\n${body}`);
      setCopiedDay(date);
      setTimeout(() => setCopiedDay(null), 1800);
    } catch {
      // Clipboard blocked
    }
  }

  function startEdit(entry: LogbookEntry) {
    setEditingId(entry.id);
    setEditFinalText(entry.finalText);
    setEditPartnerName(entry.partnerName || '');
    setEditChildName(entry.childName || '');
    setEditSpecialNeeds(entry.specialNeeds || '');
    setEditDate(entry.date);
    setEditTime(entry.time);
    setEditCategory(entry.category);
    setEditTags((entry.tags ?? []).join(', '));
    setConfirmDeleteId(null);
  }

  async function handleSaveEdit(entryId: string) {
    if (!editFinalText.trim()) return;
    setIsMutating(true);
    try {
      await onUpdateEntry(entryId, {
        finalText: editFinalText.trim(),
        partnerName: editPartnerName.trim(),
        childName: editChildName.trim(),
        specialNeeds: editSpecialNeeds.trim(),
        date: editDate,
        time: editTime,
        category: editCategory,
        tags: editTags
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean),
      });
      setEditingId(null);
    } finally {
      setIsMutating(false);
    }
  }

  async function handleSwapVariation(entry: LogbookEntry, newText: string) {
    setIsMutating(true);
    try {
      await onUpdateEntry(entry.id, { finalText: newText });
    } finally {
      setIsMutating(false);
    }
  }

  async function handleDeleteConfirmed(id: string) {
    setIsMutating(true);
    try {
      await onDeleteEntry(id);
      setConfirmDeleteId(null);
    } finally {
      setIsMutating(false);
    }
  }

  function handleBackupJson() {
    downloadFile(
      `malasngisi-backup-${getTodayDateString()}.json`,
      JSON.stringify(entries, null, 2),
      'application/json',
    );
  }

  async function handleImportFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      const parsed = JSON.parse(content);
      if (!Array.isArray(parsed)) {
        setImportStatus('Format JSON tidak valid (harus berupa daftar entri).');
        return;
      }
      const added = await onImportEntries(parsed as LogbookEntry[]);
      setImportStatus(`Berhasil mengimpor ${added} catatan logbook.`);
    } catch {
      setImportStatus('Gagal membaca berkas JSON cadangan.');
    } finally {
      event.target.value = '';
    }
  }

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedCategory !== 'Semua' ||
    dateFilterMode !== 'all';

  return (
    <section
      aria-label="Arsip Logbook Harian"
      className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7"
    >
      {/* Header & Clean Tabular Metrics */}
      <div className="flex flex-wrap items-baseline justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Arsip Logbook Harian
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Tersimpan per tanggal di database untuk pencarian cepat berdasarkan kata kunci atau mitra.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 tabular-nums">
          <span>
            <strong className="text-slate-900">{stats.totalEntries}</strong>{' '}
            catatan
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-slate-900">{stats.activeDays}</strong>{' '}
            hari aktif
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-slate-900">{stats.totalWords}</strong>{' '}
            total kata
          </span>
        </div>
      </div>

      {/* Search & Date Filter Controls */}
      <div className="mt-5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder="Cari kata kunci, nama mitra, isi logbook, atau tanggal..."
              aria-label="Cari catatan logbook"
              className="w-full h-10 pl-10 pr-9 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchQueryChange('')}
                aria-label="Hapus kata kunci pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 overflow-x-auto">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'today', label: 'Hari Ini' },
                { id: 'week', label: '7 Hari' },
                { id: 'custom', label: 'Tanggal' },
              ] as { id: DateFilterMode; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onDateFilterModeChange(opt.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  dateFilterMode === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {dateFilterMode === 'custom' && (
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-slate-500" />
            <input
              type="date"
              value={customDate}
              onChange={(e) => onCustomDateChange(e.target.value)}
              aria-label="Pilih tanggal spesifik"
              className="h-9 px-3 text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-[#2563EB]"
            />
          </div>
        )}

        {/* Category Segmented Filter */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1">
          {FILTER_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => onSelectCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg"
        >
          {error}
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="mt-6 space-y-4">
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="p-4 border border-slate-100 rounded-xl bg-slate-50/70 animate-pulse space-y-2.5"
            >
              <div className="h-3.5 w-48 bg-slate-200 rounded" />
              <div className="h-4 w-full bg-slate-200 rounded" />
              <div className="h-4 w-2/3 bg-slate-200 rounded" />
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!isLoading && groupedByDate.length === 0 && (
        <div className="mt-8 py-12 px-4 text-center border border-dashed border-slate-200 rounded-xl">
          <p className="text-lg font-semibold text-slate-900">
            {hasActiveFilters
              ? 'Tidak ada catatan yang cocok dengan pencarian'
              : 'Belum ada catatan logbook tersimpan'}
          </p>
          <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
            {hasActiveFilters
              ? 'Coba ubah kata kunci pencarian atau setel ulang filter tanggal dan kategori.'
              : 'Mulai tulis catatan singkat atau unggah gambar di Penulisan Logbook lalu simpan ke arsip harian.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-4 px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              Setel Ulang Pencarian
            </button>
          )}
        </div>
      )}

      {/* Daily-Grouped Entries */}
      {!isLoading && groupedByDate.length > 0 && (
        <div className="mt-6 space-y-7">
          {groupedByDate.map((group) => (
            <div key={group.date}>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
                <div className="flex items-baseline gap-2.5">
                  <h3 className="text-base font-bold text-slate-900">
                    {formatIndonesianDate(group.date)}
                  </h3>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {group.items.length} catatan
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => copyDailyGroup(group.date, group.items)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#2563EB] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedDay === group.date ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Tersalin Semua</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Harian</span>
                    </>
                  )}
                </button>
              </div>

              <div className="divide-y divide-slate-100">
                {group.items.map((entry) => {
                  const isEditing = editingId === entry.id;
                  const isExpanded = expandedId === entry.id;
                  const isConfirmingDelete = confirmDeleteId === entry.id;

                  return (
                    <article key={entry.id} className="py-4">
                      {isEditing ? (
                        <div className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                          <input
                            type="text"
                            value={editPartnerName}
                            onChange={(e) => setEditPartnerName(e.target.value)}
                            placeholder="Nama Mitra / Instansi"
                            className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg"
                          />
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              type="text"
                              value={editChildName}
                              onChange={(e) => setEditChildName(e.target.value)}
                              placeholder="Nama Anak"
                              className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg"
                            />
                            <input
                              type="text"
                              value={editSpecialNeeds}
                              onChange={(e) => setEditSpecialNeeds(e.target.value)}
                              placeholder="Kebutuhan Khusus Anak"
                              className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg"
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <input
                              type="date"
                              value={editDate}
                              onChange={(e) => setEditDate(e.target.value)}
                              className="h-9 px-2.5 text-xs tabular-nums bg-white border border-slate-200 rounded-lg"
                            />
                            <input
                              type="time"
                              value={editTime}
                              onChange={(e) => setEditTime(e.target.value)}
                              className="h-9 px-2.5 text-xs tabular-nums bg-white border border-slate-200 rounded-lg"
                            />
                            <select
                              value={editCategory}
                              onChange={(e) =>
                                setEditCategory(e.target.value as LogbookCategory)
                              }
                              className="h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg"
                            >
                              {FILTER_CATEGORIES.filter((c) => c !== 'Semua').map(
                                (cat) => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ),
                              )}
                            </select>
                          </div>

                          <textarea
                            rows={3}
                            value={editFinalText}
                            onChange={(e) => setEditFinalText(e.target.value)}
                            className="w-full p-3 text-sm leading-relaxed bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
                          />

                          <input
                            type="text"
                            value={editTags}
                            onChange={(e) => setEditTags(e.target.value)}
                            placeholder="Kata kunci dipisah koma..."
                            className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg"
                          />

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => handleSaveEdit(entry.id)}
                              className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer"
                            >
                              Simpan Perubahan
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {/* Unboxed Metadata Line (Zero-Pill Discipline) */}
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                            <span className="font-semibold text-slate-700 tabular-nums">
                              {entry.time}
                            </span>
                            {entry.partnerName && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-slate-800">
                                  <HighlightedText
                                    text={entry.partnerName}
                                    query={searchQuery}
                                  />
                                </span>
                              </>
                            )}
                            {(entry.childName || entry.specialNeeds) && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-slate-800">
                                  <HighlightedText
                                    text={[
                                      entry.childName,
                                      entry.specialNeeds ? `(${entry.specialNeeds})` : '',
                                    ]
                                      .filter(Boolean)
                                      .join(' ')}
                                    query={searchQuery}
                                  />
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-slate-700">
                              {entry.category}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{MODE_LABELS[entry.mode] ?? entry.mode}</span>
                            <span aria-hidden="true">·</span>
                            <span>{TONE_LABELS[entry.tone] ?? entry.tone}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {entry.wordCount} kata
                            </span>
                          </div>

                          {/* Main Logbook Prose */}
                          <p className="mt-2 text-[15px] leading-[1.65] text-slate-800">
                            <HighlightedText
                              text={entry.finalText}
                              query={searchQuery}
                            />
                          </p>

                          {/* Unboxed Keywords Line */}
                          {entry.tags && entry.tags.length > 0 && (
                            <p className="mt-2 text-xs text-slate-500">
                              Kata kunci:{' '}
                              <HighlightedText
                                text={entry.tags.join(' · ')}
                                query={searchQuery}
                              />
                            </p>
                          )}

                          {/* Action Bar */}
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => copyText(entry.finalText, entry.id)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {copiedId === entry.id ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>Tersalin</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>Salin</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => onRevariation(entry)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-[#2563EB] hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Repeat className="w-3.5 h-3.5" />
                                <span>Variasi Ulang</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => startEdit(entry)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>

                              {(entry.originalText !== entry.finalText ||
                                (entry.variations && entry.variations.length > 0)) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedId(isExpanded ? null : entry.id)
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  {isExpanded ? (
                                    <>
                                      <ChevronUp className="w-3.5 h-3.5" />
                                      <span>Sembunyikan Detail</span>
                                    </>
                                  ) : (
                                    <>
                                      <ChevronDown className="w-3.5 h-3.5" />
                                      <span>Catatan Awal & Variasi</span>
                                    </>
                                  )}
                                </button>
                              )}
                            </div>

                            {isConfirmingDelete ? (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isMutating}
                                  onClick={() => handleDeleteConfirmed(entry.id)}
                                  className="px-2.5 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer"
                                >
                                  Konfirmasi Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(entry.id)}
                                aria-label="Hapus catatan"
                                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-slate-500 hover:text-red-600 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </div>

                          {/* Expanded Original Draft & Saved Alternative Variations */}
                          {isExpanded && (
                            <div className="mt-3 pt-3 border-t border-slate-100 space-y-3 text-xs text-slate-600">
                              {entry.originalText !== entry.finalText && (
                                <div>
                                  <span className="font-medium text-slate-700">
                                    Catatan awal:{' '}
                                  </span>
                                  <span>
                                    <HighlightedText
                                      text={entry.originalText}
                                      query={searchQuery}
                                    />
                                  </span>
                                </div>
                              )}

                              {entry.variations && entry.variations.length > 0 && (
                                <div className="space-y-2">
                                  <p className="font-medium text-slate-700">
                                    Variasi lain yang tersimpan (klik untuk pakai):
                                  </p>
                                  <div className="space-y-1.5">
                                    {entry.variations.map((alt, vIdx) => (
                                      <div
                                        key={vIdx}
                                        className="flex items-start justify-between gap-3 p-2.5 bg-slate-50 rounded-lg border border-slate-100"
                                      >
                                        <p className="leading-relaxed text-slate-700">
                                          {alt}
                                        </p>
                                        <button
                                          type="button"
                                          disabled={isMutating}
                                          onClick={() =>
                                            handleSwapVariation(entry, alt)
                                          }
                                          className="px-2.5 py-1 text-xs font-medium text-[#2563EB] hover:bg-white rounded border border-transparent hover:border-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                                        >
                                          Pakai
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Database Backup & Restore Footer */}
      <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
        <span>Database lokal terintegrasi (JSON)</span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBackupJson}
            className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Cadangkan JSON</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Pulihkan JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>
      </div>

      {importStatus && (
        <p className="mt-2 text-xs text-slate-700">{importStatus}</p>
      )}
    </section>
  );
}

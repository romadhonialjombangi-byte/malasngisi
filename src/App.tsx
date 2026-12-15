import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DailyArchive,
  type DateFilterMode,
} from './components/DailyArchive';
import { SentenceStudio, type StudioSeed } from './components/SentenceStudio';
import { TopBar } from './components/TopBar';
import type {
  EntriesQueryResponse,
  LogbookEntry,
  LogbookStats,
} from './types/logbook';
import { getTodayDateString } from './utils/formatters';

function getWeekStartDateString(): string {
  const d = new Date();
  d.setDate(d.getDate() - 6);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function App() {
  const [activeSection, setActiveSection] = useState<'all' | 'archive'>('all');
  const [entries, setEntries] = useState<LogbookEntry[]>([]);
  const [stats, setStats] = useState<LogbookStats>({
    totalEntries: 0,
    activeDays: 0,
    totalWords: 0,
    todayCount: 0,
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [dateFilterMode, setDateFilterMode] = useState<DateFilterMode>('all');
  const [customDate, setCustomDate] = useState<string>(getTodayDateString());

  const [studioSeed, setStudioSeed] = useState<StudioSeed | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchEntries = useCallback(async () => {
    setIsLoading(true);
    setArchiveError(null);
    try {
      const params = new URLSearchParams();
      if (debouncedQuery.trim()) params.set('q', debouncedQuery.trim());
      if (selectedCategory !== 'Semua') params.set('category', selectedCategory);

      if (dateFilterMode === 'today') {
        params.set('date', getTodayDateString());
      } else if (dateFilterMode === 'week') {
        params.set('from', getWeekStartDateString());
        params.set('to', getTodayDateString());
      } else if (dateFilterMode === 'custom' && customDate) {
        params.set('date', customDate);
      }

      const response = await fetch(`/api/entries?${params.toString()}`);
      const payload = (await response.json()) as EntriesQueryResponse & {
        error?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error || 'Gagal memuat arsip logbook.');
      }
      setEntries(payload.entries);
      setStats(payload.stats);
    } catch (error) {
      setArchiveError(
        error instanceof Error
          ? error.message
          : 'Tidak dapat terhubung ke database logbook.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [debouncedQuery, selectedCategory, dateFilterMode, customDate]);

  useEffect(() => {
    fetchEntries();
  }, [fetchEntries]);

  const knownPartners = useMemo(() => {
    const set = new Set<string>();
    for (const entry of entries) {
      if (entry.partnerName && entry.partnerName.trim()) {
        set.add(entry.partnerName.trim());
      }
    }
    return Array.from(set);
  }, [entries]);

  function handleNewEntry() {
    setActiveSection('all');
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    setStudioSeed({
      id: Date.now(),
      text: '',
      partnerName: knownPartners[0] || '',
      childName: '',
      specialNeeds: '',
      mode: 'extend',
      tone: 'magang',
      category: 'Pendampingan ABK',
      date: getTodayDateString(),
      time: `${hh}:${mm}`,
    });
  }

  function handleRevariation(entry: LogbookEntry) {
    setActiveSection('all');
    setStudioSeed({
      id: Date.now(),
      text: entry.finalText,
      partnerName: entry.partnerName || '',
      childName: entry.childName || '',
      specialNeeds: entry.specialNeeds || '',
      mode: 'variation',
      tone: entry.tone,
      category: entry.category,
      date: entry.date,
      time: entry.time,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleUpdateEntry(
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
  ) {
    const response = await fetch(`/api/entries/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error || 'Gagal memperbarui catatan.');
    }
    await fetchEntries();
  }

  async function handleDeleteEntry(id: string) {
    const response = await fetch(`/api/entries/${id}`, {
      method: 'DELETE',
    });
    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error || 'Gagal menghapus catatan.');
    }
    await fetchEntries();
  }

  async function handleImportEntries(incoming: LogbookEntry[]): Promise<number> {
    const response = await fetch('/api/entries/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entries: incoming }),
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Gagal mengimpor catatan.');
    }
    await fetchEntries();
    return Number(data.importedCount || 0);
  }

  function handleResetFilters() {
    setSearchQuery('');
    setSelectedCategory('Semua');
    setDateFilterMode('all');
  }

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#F7F8FA] text-slate-900">
      <TopBar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onNewEntry={handleNewEntry}
      />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <div
          className={
            activeSection === 'all'
              ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'
              : 'max-w-4xl mx-auto'
          }
        >
          {activeSection !== 'archive' && (
            <div className={activeSection === 'all' ? 'lg:col-span-6' : ''}>
              <SentenceStudio
                seed={studioSeed}
                knownPartners={knownPartners}
                onEntrySaved={fetchEntries}
              />
            </div>
          )}

          <div className={activeSection === 'all' ? 'lg:col-span-6' : ''}>
            <DailyArchive
              entries={entries}
              stats={stats}
              isLoading={isLoading}
              error={archiveError}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              dateFilterMode={dateFilterMode}
              onDateFilterModeChange={setDateFilterMode}
              customDate={customDate}
              onCustomDateChange={setCustomDate}
              onResetFilters={handleResetFilters}
              onRevariation={handleRevariation}
              onUpdateEntry={handleUpdateEntry}
              onDeleteEntry={handleDeleteEntry}
              onImportEntries={handleImportEntries}
            />
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>malasngisi · Penulisan & Arsip Logbook Harian</span>
        </div>
      </footer>
    </div>
  );
}

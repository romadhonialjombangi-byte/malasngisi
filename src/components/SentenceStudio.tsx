import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  FilePlus2,
  ImagePlus,
  Loader2,
  PenLine,
  RefreshCw,
  Wand2,
  X,
} from 'lucide-react';
import type {
  GeneratedVariation,
  LogbookCategory,
  LogbookElaboration,
  LogbookLanguage,
  LogbookLength,
  LogbookMode,
  LogbookTone,
  TransformResponse,
} from '../types/logbook';
import {
  countWords,
  getCurrentTimeString,
  getTodayDateString,
} from '../utils/formatters';

export interface StudioSeed {
  id: number;
  text: string;
  partnerName: string;
  childName: string;
  specialNeeds: string;
  mode: LogbookMode;
  tone: LogbookTone;
  category: LogbookCategory;
  date: string;
  time: string;
}

interface SentenceStudioProps {
  seed: StudioSeed | null;
  knownPartners: string[];
  onEntrySaved: () => Promise<void>;
}

const CATEGORIES: LogbookCategory[] = [
  'Pendampingan ABK',
  'Magang / KP',
  'Pekerjaan',
  'Riset',
  'Rapat',
  'Pengembangan',
  'Lainnya',
];

const QUICK_PROMPTS: {
  label: string;
  partner: string;
  childName: string;
  specialNeeds: string;
  category: LogbookCategory;
  text: string;
  mode: LogbookMode;
  elaboration: LogbookElaboration;
}[] = [
  {
    label: 'Pendampingan ABK (karang detail)',
    partner: 'SLB Harapan Bangsa',
    childName: 'Ananda Raka',
    specialNeeds: 'Autisme (ASD) & hambatan komunikasi',
    category: 'Pendampingan ABK',
    text: 'latihan kontak mata dan menyusun balok warna bersama anak',
    mode: 'extend',
    elaboration: 'penuh',
  },
  {
    label: 'Bantu admin (karang detail)',
    partner: 'Dinas Kominfo Daerah',
    childName: '',
    specialNeeds: '',
    category: 'Magang / KP',
    text: 'bantu input data dan merapikan berkas administrasi',
    mode: 'extend',
    elaboration: 'penuh',
  },
  {
    label: 'Variasi laporan harian',
    partner: 'Klinik Tumbuh Kembang',
    childName: 'Alya',
    specialNeeds: 'Speech Delay',
    category: 'Pendampingan ABK',
    text: 'mengajak Alya menirukan kosakata benda sehari-hari lewat kartu bergambar',
    mode: 'variation',
    elaboration: 'kreatif',
  },
];

const MODE_META: Record<
  LogbookMode,
  { label: string; buttonText: string; helper: string }
> = {
  extend: {
    label: 'Perpanjang Kalimat',
    buttonText: 'Perpanjang & Tambah Detail',
    helper:
      'Perpanjang poin singkat atau karang rangkaian kegiatan pendukung yang sesuai nama mitra.',
  },
  variation: {
    label: 'Buat Variasi',
    buttonText: 'Buat 4 Variasi',
    helper:
      'Hasilkan beberapa variasi struktur kalimat dan rincian kegiatan agar laporan tidak monoton.',
  },
};

const ELABORATION_META: Record<
  LogbookElaboration,
  { label: string; hint: string }
> = {
  setia: {
    label: 'Sesuai Catatan',
    hint: 'Hanya merapikan poin yang Anda tulis tanpa menambah kegiatan baru.',
  },
  kreatif: {
    label: 'Tambah Detail',
    hint: 'Menambahkan sub-kegiatan pendukung yang relevan (koordinasi, pengecekan, dokumentasi).',
  },
  penuh: {
    label: 'Karang Penuh',
    hint: 'Mengarang alur kegiatan lengkap dari awal hingga akhir (bisa tanpa menulis catatan).',
  },
};

interface UploadedImagePayload {
  name: string;
  mimeType: string;
  data: string;
  previewUrl: string;
}

async function compressImageFile(file: File): Promise<UploadedImagePayload> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak dapat diproses.'));
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx || width === 0 || height === 0) {
          const base64 = dataUrl.split(',')[1] || '';
          resolve({
            name: file.name,
            mimeType: file.type || 'image/jpeg',
            data: base64,
            previewUrl: dataUrl,
          });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressedUrl = canvas.toDataURL('image/jpeg', 0.85);
        const base64 = compressedUrl.split(',')[1] || '';
        resolve({
          name: file.name,
          mimeType: 'image/jpeg',
          data: base64,
          previewUrl: compressedUrl,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function SentenceStudio({
  seed,
  knownPartners,
  onEntrySaved,
}: SentenceStudioProps) {
  const [mode, setMode] = useState<LogbookMode>('extend');
  const [tone, setTone] = useState<LogbookTone>('magang');
  const [length, setLength] = useState<LogbookLength>('panjang');
  const [elaboration, setElaboration] = useState<LogbookElaboration>('kreatif');
  const [language, setLanguage] = useState<LogbookLanguage>('id');
  const [category, setCategory] = useState<LogbookCategory>('Magang / KP');
  const [partnerName, setPartnerName] = useState<string>('');
  const [childName, setChildName] = useState<string>('');
  const [specialNeeds, setSpecialNeeds] = useState<string>('');
  const [date, setDate] = useState<string>(getTodayDateString());
  const [time, setTime] = useState<string>(getCurrentTimeString());

  const [draftText, setDraftText] = useState<string>('');
  const [uploadedImage, setUploadedImage] = useState<UploadedImagePayload | null>(null);
  const [isDraggingImage, setIsDraggingImage] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [variations, setVariations] = useState<GeneratedVariation[]>([]);
  const [detectedTags, setDetectedTags] = useState<string[]>([]);

  const [editorText, setEditorText] = useState<string>('');
  const [tagsInput, setTagsInput] = useState<string>('');
  const [showFinalEditor, setShowFinalEditor] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [savingIndex, setSavingIndex] = useState<number | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const draftRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!seed) return;
    setDraftText(seed.text);
    setPartnerName(seed.partnerName);
    setChildName(seed.childName);
    setSpecialNeeds(seed.specialNeeds);
    setMode(seed.mode);
    setTone(seed.tone);
    setCategory(seed.category);
    setDate(seed.date);
    setTime(seed.time);
    setUploadedImage(null);
    setVariations([]);
    setGenerateError(null);
    setShowFinalEditor(false);
    setFeedbackMessage(null);
    setTimeout(() => {
      draftRef.current?.focus();
    }, 50);
  }, [seed]);

  async function handleImageSelected(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setGenerateError('File yang dipilih harus berupa gambar (JPG, PNG, WEBP).');
      return;
    }
    setGenerateError(null);
    try {
      const processed = await compressImageFile(file);
      setUploadedImage(processed);
    } catch (err) {
      setGenerateError(
        err instanceof Error ? err.message : 'Gagal memuat gambar yang dipilih.',
      );
    }
  }

  async function handleGenerate(overrideElaboration?: LogbookElaboration) {
    const activeElaboration = overrideElaboration ?? elaboration;
    if (!draftText.trim() && !uploadedImage && activeElaboration !== 'penuh') {
      setGenerateError(
        'Tuliskan kata kunci singkat, unggah gambar kegiatan, atau klik "Karang Kegiatan Penuh".',
      );
      draftRef.current?.focus();
      return;
    }

    if (overrideElaboration) {
      setElaboration(overrideElaboration);
    }

    setIsGenerating(true);
    setGenerateError(null);
    setFeedbackMessage(null);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 50000);

    try {
      const response = await fetch('/api/ai/transform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          text: draftText,
          partnerName,
          childName,
          specialNeeds,
          image: uploadedImage
            ? {
                mimeType: uploadedImage.mimeType,
                data: uploadedImage.data,
              }
            : null,
          mode,
          tone,
          length,
          elaboration: activeElaboration,
          language,
          category,
        }),
      });

      const rawResponseText = await response.text();
      let payload: (TransformResponse & { error?: string }) | null = null;
      try {
        payload = JSON.parse(rawResponseText) as TransformResponse & {
          error?: string;
        };
      } catch {
        payload = null;
      }

      if (!response.ok) {
        throw new Error(
          payload?.error ||
            (response.status === 413
              ? 'Ukuran gambar terlalu besar. Coba pilih gambar yang lebih kecil.'
              : `Server mengembalikan status ${response.status}. Silakan coba lagi.`),
        );
      }

      if (!payload || !Array.isArray(payload.variations) || payload.variations.length === 0) {
        throw new Error('Hasil variasi kalimat kosong. Silakan coba lagi.');
      }

      setVariations(payload.variations);
      setDetectedTags(payload.detectedKeywords || []);
      setTagsInput((payload.detectedKeywords || []).join(', '));
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        setGenerateError(
          'Permintaan memakan waktu terlalu lama. Silakan klik ulang tombol proses.',
        );
      } else {
        setGenerateError(
          error instanceof Error
            ? error.message
            : 'Terjadi gangguan jaringan saat menghubungi server.',
        );
      }
    } finally {
      clearTimeout(timeoutId);
      setIsGenerating(false);
    }
  }

  async function handleCopy(text: string, index: number) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 1800);
    } catch {
      setGenerateError('Tidak dapat menyalin otomatis. Silakan salin manual.');
    }
  }

  async function saveToDatabase(
    finalTextToSave: string,
    indexForSpinner: number | null = null,
  ) {
    const cleanFinal = finalTextToSave.trim();
    if (!cleanFinal) {
      setGenerateError('Isi logbook akhir tidak boleh kosong.');
      return;
    }

    setIsSaving(true);
    setSavingIndex(indexForSpinner);
    setGenerateError(null);

    const parsedTags = tagsInput
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    const otherVariations = variations
      .map((v) => v.text.trim())
      .filter((t) => t && t !== cleanFinal);

    try {
      const response = await fetch('/api/entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date,
          time,
          partnerName,
          childName,
          specialNeeds,
          category,
          mode,
          tone,
          originalText:
            draftText.trim() ||
            (uploadedImage ? `[Dari gambar: ${uploadedImage.name}]` : cleanFinal),
          finalText: cleanFinal,
          variations: otherVariations,
          tags: parsedTags.length > 0 ? parsedTags : detectedTags,
        }),
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || 'Gagal menyimpan catatan ke database.');
      }

      await onEntrySaved();
      setFeedbackMessage(`Tersimpan ke arsip tanggal ${date}.`);
      setShowFinalEditor(false);
      setEditorText('');
    } catch (error) {
      setGenerateError(
        error instanceof Error ? error.message : 'Gagal menyimpan ke database.',
      );
    } finally {
      setIsSaving(false);
      setSavingIndex(null);
    }
  }

  function handleOpenInEditor(text: string) {
    setEditorText(text);
    setShowFinalEditor(true);
    setFeedbackMessage(null);
  }

  return (
    <section
      aria-label="Penulisan Logbook"
      className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 text-balance">
            Penulisan Logbook
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {MODE_META[mode].helper}
          </p>
        </div>
        <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
          {countWords(draftText)} kata input
        </span>
      </div>

      {/* Mode Segmented Tabs (2 Modes: Perpanjang & Variasi) */}
      <div className="mt-5">
        <div
          role="tablist"
          aria-label="Mode Pengolahan Kalimat"
          className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg"
        >
          {(['extend', 'variation'] as LogbookMode[]).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={`px-3 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === m
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {MODE_META[m].label}
            </button>
          ))}
        </div>
      </div>

      {/* Nama Mitra, Nama Anak & Kebutuhan Khusus Inputs */}
      <div className="mt-4 space-y-3">
        <label className="block">
          <span className="block text-xs font-medium text-slate-600 mb-1">
            Nama Mitra / Instansi (opsional, otomatis menyesuaikan kalimat)
          </span>
          <input
            type="text"
            list="partner-suggestions"
            value={partnerName}
            onChange={(e) => setPartnerName(e.target.value)}
            placeholder="Contoh: SLB Harapan Bangsa, PT Telkom Indonesia, Dinas Kominfo..."
            className="w-full h-10 px-3.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:bg-white"
          />
          <datalist id="partner-suggestions">
            {knownPartners.map((partner) => (
              <option key={partner} value={partner} />
            ))}
          </datalist>
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">
              Nama Anak (opsional, wajib dipertahankan di kalimat)
            </span>
            <input
              type="text"
              value={childName}
              onChange={(e) => setChildName(e.target.value)}
              placeholder="Contoh: Ananda Raka, Alya..."
              className="w-full h-10 px-3.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:bg-white"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">
              Kebutuhan Khusus Anak (opsional, wajib dipertahankan)
            </span>
            <input
              type="text"
              value={specialNeeds}
              onChange={(e) => setSpecialNeeds(e.target.value)}
              placeholder="Contoh: Autisme (ASD), ADHD, Speech Delay..."
              className="w-full h-10 px-3.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:bg-white"
            />
          </label>
        </div>
      </div>

      {/* Metadata & Configuration Controls */}
      <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label className="block">
          <span className="block text-xs font-medium text-slate-600 mb-1">
            Tanggal
          </span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full h-10 px-3 text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-[#2563EB] focus:bg-white"
          />
        </label>

        <label className="block">
          <span className="block text-xs font-medium text-slate-600 mb-1">
            Waktu
          </span>
          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="w-full h-10 px-3 text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-[#2563EB] focus:bg-white"
          />
        </label>

        <label className="block">
          <span className="block text-xs font-medium text-slate-600 mb-1">
            Kategori
          </span>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as LogbookCategory)}
            className="w-full h-10 px-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-[#2563EB] focus:bg-white"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="block text-xs font-medium text-slate-600 mb-1">
            Gaya Bahasa
          </span>
          <select
            value={tone}
            onChange={(e) => setTone(e.target.value as LogbookTone)}
            className="w-full h-10 px-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-[#2563EB] focus:bg-white"
          >
            <option value="magang">Laporan Magang / KP</option>
            <option value="profesional">Profesional</option>
            <option value="akademis">Akademis / Riset</option>
            <option value="teknis">Teknis</option>
            <option value="naratif">Naratif Harian</option>
          </select>
        </label>
      </div>

      {/* Elaboration, Length and Language row */}
      <div className="mt-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['setia', 'kreatif', 'penuh'] as LogbookElaboration[]).map((elb) => (
              <button
                key={elb}
                type="button"
                onClick={() => setElaboration(elb)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  elaboration === elb
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {ELABORATION_META[elb].label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['ringkas', 'sedang', 'panjang'] as LogbookLength[]).map((len) => (
                <button
                  key={len}
                  type="button"
                  onClick={() => setLength(len)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    length === len
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {len}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setLanguage('id')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  language === 'id'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ID
              </button>
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  language === 'en'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500">
          {ELABORATION_META[elaboration].hint}
        </p>
      </div>

      {/* Input Textarea */}
      <div className="mt-3">
        <label htmlFor="logbook-draft" className="sr-only">
          Catatan singkat atau kata kunci kegiatan
        </label>
        <textarea
          id="logbook-draft"
          ref={draftRef}
          rows={4}
          value={draftText}
          onChange={(e) => setDraftText(e.target.value)}
          placeholder={
            elaboration === 'penuh'
              ? 'Tulis topik singkat (misal: bantu tim IT, cek berkas, atau biarkan kosong lalu klik Karang Kegiatan Penuh)...'
              : 'Contoh: rapat dengan tim frontend, bantu input data, atau cek bug tampilan...'
          }
          className="w-full p-4 text-[15px] leading-relaxed bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:bg-white resize-y"
        />

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>Contoh cepat:</span>
            {QUICK_PROMPTS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  setDraftText(item.text);
                  setPartnerName(item.partner);
                  setChildName(item.childName);
                  setSpecialNeeds(item.specialNeeds);
                  setCategory(item.category);
                  setMode(item.mode);
                  setElaboration(item.elaboration);
                  setGenerateError(null);
                }}
                className="text-slate-700 hover:text-[#2563EB] underline underline-offset-4 decoration-slate-300 hover:decoration-[#2563EB] transition-colors whitespace-nowrap cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Upload Gambar Kegiatan */}
      <div className="mt-4">
        <span className="block text-xs font-medium text-slate-600 mb-1.5">
          Unggah Gambar Kegiatan (opsional — AI akan membaca foto untuk mengarang kegiatan)
        </span>

        {uploadedImage ? (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-start gap-3.5">
            <img
              src={uploadedImage.previewUrl}
              alt={uploadedImage.name}
              referrerPolicy="no-referrer"
              className="w-24 h-24 object-cover rounded-lg border border-slate-200 shrink-0 bg-white"
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">
                {uploadedImage.name}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Gambar siap dianalisis. Anda bisa langsung klik tombol di bawah untuk mengarang kalimat kegiatan dari gambar ini.
              </p>
              <div className="mt-2.5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                >
                  Ganti Gambar
                </button>
                <button
                  type="button"
                  onClick={() => setUploadedImage(null)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-red-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Hapus Gambar</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingImage(true);
            }}
            onDragLeave={() => setIsDraggingImage(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingImage(false);
              const file = e.dataTransfer.files?.[0];
              void handleImageSelected(file);
            }}
            className={`p-4 border border-dashed rounded-xl transition-colors flex flex-col sm:flex-row items-center justify-between gap-3 ${
              isDraggingImage
                ? 'border-[#2563EB] bg-[#EFF6FF]'
                : 'border-slate-300 bg-slate-50/70 hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center gap-3 text-left">
              <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0 text-slate-600">
                <ImagePlus className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-800">
                  Pilih atau seret foto kegiatan ke sini
                </p>
                <p className="text-xs text-slate-500">
                  Format JPG, PNG, atau WEBP — cocok untuk dokumentasi pendampingan atau pekerjaan.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Pilih Gambar
            </button>
          </div>
        )}

        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => {
            const file = e.target.files?.[0];
            void handleImageSelected(file);
            e.target.value = '';
          }}
          className="hidden"
        />
      </div>

      {/* Primary CTA, Karang Otomatis & Direct Save */}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => handleGenerate()}
          disabled={isGenerating}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Memproses kalimat...</span>
            </>
          ) : (
            <>
              <Wand2 className="w-4 h-4" />
              <span>{MODE_META[mode].buttonText}</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => handleGenerate('penuh')}
          disabled={isGenerating}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Karang Kegiatan Penuh</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!showFinalEditor && draftText.trim()) {
              setEditorText(draftText.trim());
            }
            setShowFinalEditor((prev) => !prev);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <PenLine className="w-4 h-4" />
          <span>{showFinalEditor ? 'Tutup Editor Manual' : 'Tulis Manual'}</span>
        </button>

        {variations.length > 0 && !isGenerating && (
          <button
            type="button"
            onClick={() => handleGenerate()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Buat Ulang</span>
          </button>
        )}
      </div>

      {/* Status & Errors */}
      {generateError && (
        <div
          role="alert"
          className="mt-4 p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg"
        >
          {generateError}
        </div>
      )}

      {feedbackMessage && (
        <div
          role="status"
          className="mt-4 p-3.5 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between gap-2"
        >
          <span>{feedbackMessage}</span>
        </div>
      )}

      {/* Optional Manual / Polish Editor */}
      {showFinalEditor && (
        <div className="mt-6 pt-5 border-t border-slate-200">
          <div className="flex items-center justify-between gap-4 mb-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Editor Catatan Final
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {countWords(editorText)} kata
            </span>
          </div>
          <textarea
            rows={4}
            value={editorText}
            onChange={(e) => setEditorText(e.target.value)}
            placeholder="Sunting kalimat akhir sebelum disimpan ke arsip harian..."
            className="w-full p-3.5 text-[15px] leading-relaxed bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-[#2563EB] focus:bg-white"
          />
          <div className="mt-3">
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                Kata Kunci Pencarian (pisah dengan koma)
              </span>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="misal: bug, validasi, api, rapat"
                className="w-full h-9 px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-[#2563EB] focus:bg-white"
              />
            </label>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => saveToDatabase(editorText, null)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSaving && savingIndex === null ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FilePlus2 className="w-4 h-4" />
              )}
              <span>Simpan ke Arsip Harian</span>
            </button>
          </div>
        </div>
      )}

      {/* Loading Skeleton for Variations */}
      {isGenerating && (
        <div className="mt-6 pt-6 border-t border-slate-200 space-y-4">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="p-4 border border-slate-100 rounded-xl bg-slate-50/70 animate-pulse space-y-2.5"
            >
              <div className="h-3.5 w-44 bg-slate-200 rounded" />
              <div className="h-4 w-full bg-slate-200 rounded" />
              <div className="h-4 w-5/6 bg-slate-200 rounded" />
            </div>
          ))}
        </div>
      )}

      {/* Generated Variations Output */}
      {!isGenerating && variations.length > 0 && (
        <div className="mt-6 pt-6 border-t border-slate-200">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <h2 className="text-lg font-bold text-slate-900">
              Hasil Variasi & Pengembangan
            </h2>
            {detectedTags.length > 0 && (
              <p className="text-xs text-slate-500">
                Kata kunci terdeteksi: {detectedTags.join(' · ')}
              </p>
            )}
          </div>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
            {variations.map((item, idx) => (
              <article
                key={`${item.title}-${idx}`}
                className="p-4 sm:p-5 bg-white hover:bg-slate-50/60 transition-colors"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900 tabular-nums">
                      0{idx + 1}.
                    </span>
                    <span className="font-semibold text-slate-800">{item.title}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.angle}</span>
                  </div>
                  <span className="tabular-nums">
                    {countWords(item.text)} kata
                  </span>
                </div>

                <p className="mt-2.5 text-[15px] leading-[1.65] text-slate-800">
                  {item.text}
                </p>

                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => saveToDatabase(item.text, idx)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isSaving && savingIndex === idx ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FilePlus2 className="w-3.5 h-3.5" />
                    )}
                    <span>Simpan ke Logbook</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopy(item.text, idx)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedIndex === idx ? (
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
                    onClick={() => handleOpenInEditor(item.text)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <PenLine className="w-3.5 h-3.5" />
                    <span>Sunting Dulu</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

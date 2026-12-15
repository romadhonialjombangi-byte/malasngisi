import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  createEntry,
  deleteEntry,
  importEntries,
  queryEntries,
  updateEntry,
} from './server/db.ts';
import type {
  LogbookCategory,
  LogbookElaboration,
  LogbookLanguage,
  LogbookLength,
  LogbookMode,
  LogbookTone,
  TransformResponse,
} from './src/types/logbook.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
let primaryQuotaCooldownUntil = 0;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi pada environment server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const MODE_INSTRUCTIONS: Record<LogbookMode, string> = {
  extend:
    'Perpanjang catatan singkat atau poin mentah pengguna menjadi kalimat atau paragraf logbook yang utuh, runtut, dan informatif (mencakup konteks kegiatan, proses yang dilakukan, dan hasil/tujuan). Buat 3 opsi pengembangan kalimat yang kaya tanpa mengada-ada angka atau fakta fiktif.',
  variation:
    'Buat 4 variasi kalimat logbook yang berbeda secara struktur, pembukaan kalimat, dan pilihan kosakata agar catatan harian tidak terdengar monoton jika dibaca berurutan di laporan harian.',
};

const TONE_INSTRUCTIONS: Record<LogbookTone, string> = {
  profesional: 'Formal profesional, objektif, lugas, dan rapi untuk laporan kerja harian.',
  magang:
    'Bahasa baku laporan kegiatan magang / kerja praktik (KP) yang sopan, terstruktur, dan jelas bagi pembimbing.',
  akademis:
    'Gaya bahasa akademis dan ilmiah, menggunakan diksi analitis yang cocok untuk logbook riset atau skripsi.',
  teknis:
    'Fokus pada ketepatan istilah teknis, alur implementasi, pengujian, dan penyelesaian masalah.',
  naratif:
    'Mengalir seperti catatan jurnal harian yang reflektif, jelas, namun tetap rapi dan profesional.',
};

const LENGTH_INSTRUCTIONS: Record<LogbookLength, string> = {
  ringkas: '1–2 kalimat padat dan jelas (sekitar 20–32 kata per opsi).',
  sedang: '2–3 kalimat terstruktur dengan konteks dan hasil (sekitar 35–55 kata per opsi).',
  panjang:
    '1 paragraf komprehensif (3–5 kalimat, sekitar 60–95 kata per opsi) yang menjelaskan latar belakang, proses kerja, dan capaian.',
};

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/entries', async (req, res) => {
    try {
      const result = await queryEntries({
        q: typeof req.query.q === 'string' ? req.query.q : '',
        date: typeof req.query.date === 'string' ? req.query.date : '',
        from: typeof req.query.from === 'string' ? req.query.from : '',
        to: typeof req.query.to === 'string' ? req.query.to : '',
        category: typeof req.query.category === 'string' ? req.query.category : '',
      });
      res.json(result);
    } catch (error) {
      console.error('GET /api/entries error:', error);
      res.status(500).json({ error: 'Gagal memuat data logbook dari database.' });
    }
  });

  app.post('/api/entries', async (req, res) => {
    try {
      const {
        date,
        time,
        partnerName,
        childName,
        specialNeeds,
        category,
        mode,
        tone,
        originalText,
        finalText,
        variations,
        tags,
      } = req.body ?? {};

      if (typeof finalText !== 'string' || !finalText.trim()) {
        res.status(400).json({ error: 'Isi logbook tidak boleh kosong.' });
        return;
      }

      const validDate =
        typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
          ? date
          : new Date().toISOString().slice(0, 10);
      const validTime =
        typeof time === 'string' && /^\d{2}:\d{2}$/.test(time)
          ? time
          : new Date().toTimeString().slice(0, 5);

      const created = await createEntry({
        date: validDate,
        time: validTime,
        partnerName: typeof partnerName === 'string' ? partnerName : '',
        childName: typeof childName === 'string' ? childName : '',
        specialNeeds: typeof specialNeeds === 'string' ? specialNeeds : '',
        category: (category as LogbookCategory) || 'Pekerjaan',
        mode: mode === 'variation' ? 'variation' : 'extend',
        tone: (tone as LogbookTone) || 'profesional',
        originalText:
          typeof originalText === 'string' && originalText.trim()
            ? originalText
            : finalText,
        finalText,
        variations: Array.isArray(variations) ? variations : [],
        tags: Array.isArray(tags) ? tags : [],
      });

      res.status(201).json(created);
    } catch (error) {
      console.error('POST /api/entries error:', error);
      res.status(500).json({ error: 'Gagal menyimpan catatan logbook.' });
    }
  });

  app.patch('/api/entries/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const {
        date,
        time,
        partnerName,
        childName,
        specialNeeds,
        category,
        finalText,
        originalText,
        tags,
        variations,
      } = req.body ?? {};

      if (finalText !== undefined && (typeof finalText !== 'string' || !finalText.trim())) {
        res.status(400).json({ error: 'Teks logbook tidak boleh kosong.' });
        return;
      }

      const updated = await updateEntry(id, {
        date,
        time,
        partnerName,
        childName,
        specialNeeds,
        category,
        finalText,
        originalText,
        tags,
        variations,
      });

      if (!updated) {
        res.status(404).json({ error: 'Catatan logbook tidak ditemukan.' });
        return;
      }

      res.json(updated);
    } catch (error) {
      console.error('PATCH /api/entries/:id error:', error);
      res.status(500).json({ error: 'Gagal memperbarui catatan logbook.' });
    }
  });

  app.delete('/api/entries/:id', async (req, res) => {
    try {
      const deleted = await deleteEntry(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: 'Catatan logbook tidak ditemukan.' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      console.error('DELETE /api/entries/:id error:', error);
      res.status(500).json({ error: 'Gagal menghapus catatan logbook.' });
    }
  });

  app.post('/api/entries/import', async (req, res) => {
    try {
      const { entries } = req.body ?? {};
      if (!Array.isArray(entries)) {
        res.status(400).json({ error: 'Format impor tidak valid.' });
        return;
      }
      const importedCount = await importEntries(entries);
      res.json({ importedCount });
    } catch (error) {
      console.error('POST /api/entries/import error:', error);
      res.status(500).json({ error: 'Gagal mengimpor arsip logbook.' });
    }
  });

  app.post('/api/ai/transform', async (req, res) => {
    try {
      const {
        text = '',
        partnerName = '',
        childName = '',
        specialNeeds = '',
        image = null,
        mode = 'extend',
        tone = 'profesional',
        length = 'sedang',
        elaboration = 'kreatif',
        language = 'id',
        category = 'Pekerjaan',
      } = (req.body ?? {}) as {
        text?: string;
        partnerName?: string;
        childName?: string;
        specialNeeds?: string;
        image?: { mimeType?: string; data?: string } | null;
        mode?: LogbookMode;
        tone?: LogbookTone;
        length?: LogbookLength;
        elaboration?: LogbookElaboration;
        language?: LogbookLanguage;
        category?: string;
      };

      const cleanText = typeof text === 'string' ? text.trim().slice(0, 4000) : '';
      const safeElaboration: LogbookElaboration =
        elaboration === 'setia' || elaboration === 'penuh' ? elaboration : 'kreatif';

      const allowedMimeTypes = new Set([
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/gif',
      ]);
      const rawBase64 =
        image && typeof image.data === 'string'
          ? image.data.replace(/^data:image\/[a-zA-Z+]+;base64,/, '').trim()
          : '';
      const imageMime =
        image && typeof image.mimeType === 'string' && allowedMimeTypes.has(image.mimeType)
          ? image.mimeType
          : 'image/jpeg';
      const hasImage = Boolean(rawBase64);

      if (!cleanText && !hasImage && safeElaboration !== 'penuh') {
        res.status(400).json({
          error:
            'Masukkan poin kegiatan, unggah gambar kegiatan, atau klik "Karang Kegiatan Penuh".',
        });
        return;
      }

      const cleanPartner = typeof partnerName === 'string' ? partnerName.trim().slice(0, 160) : '';
      const cleanChildName = typeof childName === 'string' ? childName.trim().slice(0, 120) : '';
      const cleanSpecialNeeds =
        typeof specialNeeds === 'string' ? specialNeeds.trim().slice(0, 200) : '';
      const safeMode: LogbookMode = mode === 'variation' ? 'variation' : 'extend';
      const ai = getAiClient();

      const targetLangText =
        language === 'en'
          ? 'Bahasa Inggris (English) yang alami dan profesional'
          : 'Bahasa Indonesia yang baik, alami, dan sesuai EYD';

      const partnerInstruction = cleanPartner
        ? `Nama Mitra / Instansi: ${cleanPartner} (Sertakan dan sesuaikan konteks kegiatan secara alami dengan nama mitra "${cleanPartner}", misalnya menyebut koordinasi bersama tim, lingkungan kerja, sistem, atau kebutuhan operasional di ${cleanPartner}).`
        : 'Nama Mitra / Instansi: Tidak disebutkan (tulis kalimat logbook secara umum tanpa menyebut nama instansi tertentu).';

      const childContextLines: string[] = [];
      if (cleanChildName) {
        childContextLines.push(
          `Nama Anak / Peserta Didik: "${cleanChildName}" (WAJIB disebutkan secara eksplisit di SETIAP variasi kalimat. Jangan menggantinya menjadi "anak tersebut" atau menghilangkannya).`,
        );
      }
      if (cleanSpecialNeeds) {
        childContextLines.push(
          `Kebutuhan Khusus Anak: "${cleanSpecialNeeds}" (WAJIB disebutkan secara eksplisit dan jelas di SETIAP variasi kalimat sebagai bagian dari konteks pendampingan/penyesuaian kegiatan. Jangan dihapus atau disamarkan).`,
        );
      }

      const ELABORATION_INSTRUCTIONS: Record<LogbookElaboration, string> = {
        setia:
          'Kembangkan dan perhalus catatan pengguna tanpa menambahkan aktivitas baru di luar poin yang ditulis.',
        kreatif:
          'Aktif tambahkan dan perkaya rincian sub-kegiatan pendukung yang realistis di sekitar catatan pengguna (misalnya tahap persiapan, pendampingan/pendekatan yang sesuai, koordinasi dengan rekan/pembimbing/orang tua, pengecekan respons atau hasil, hingga dokumentasi evaluasi) agar logbook terasa lengkap dan berbobot.',
        penuh:
          'Karang rangkaian kegiatan harian yang lengkap, runtut, dan realistis berdasarkan topik singkat, kategori, nama mitra, nama anak, dan kebutuhan khusus anak (jika ada). Tambahkan tahapan aktivitas dari awal hingga selesai secara masuk akal agar siap langsung dikumpulkan sebagai logbook harian.',
      };

      const hasChildContext = Boolean(
        cleanChildName || cleanSpecialNeeds || category === 'Pendampingan ABK',
      );

      const userDraftBlock = cleanText
        ? ['Catatan / Kata Kunci Awal Pengguna:', `"""${cleanText}"""`]
        : hasImage
          ? [
              'Catatan / Kata Kunci Awal Pengguna: (Kosong — amati gambar kegiatan yang diunggah lalu karang dan kembangkan kalimat logbook berdasarkan aktivitas, objek, alat/media, dan suasana yang terlihat pada gambar tersebut).',
            ]
          : [
              'Catatan / Kata Kunci Awal Pengguna: (Kosong — pengguna meminta Anda mengarang kegiatan harian yang relevan dengan kategori dan mitra di atas).',
            ];

      const imageGuidance = hasImage
        ? '- Amati gambar yang dilampirkan secara cermat (jenis aktivitas, alat/media yang digunakan, lingkungan/ruangan, dan bentuk pendampingan atau interaksi yang terlihat), lalu jadikan inti narasi kegiatan logbook.'
        : '';

      const childRule = hasChildContext
        ? '- JANGAN PERNAH menghilangkan, menyamarkan, atau menghapus NAMA ANAK maupun KEBUTUHAN KHUSUS ANAK yang tercantum baik di kolom khusus maupun di dalam catatan pengguna. Setiap variasi kalimat HARUS tetap mencantumkan nama anak dan kebutuhan khususnya secara eksplisit.'
        : '- Apabila catatan pengguna menyebutkan nama anak atau kebutuhan khusus tertentu, pertahankan secara eksplisit pada setiap variasi; jika tidak ada dan kategorinya umum (mis. Magang/Pekerjaan), fokuslah pada aktivitas kategori tersebut tanpa mengada-ada nama anak.';

      const prompt = [
        `Kategori Aktivitas: ${category}`,
        partnerInstruction,
        ...childContextLines,
        `Mode Tugas: ${MODE_INSTRUCTIONS[safeMode]}`,
        `Tingkat Pengayaan Kegiatan: ${ELABORATION_INSTRUCTIONS[safeElaboration]}`,
        `Gaya Bahasa: ${TONE_INSTRUCTIONS[tone] ?? TONE_INSTRUCTIONS.profesional}`,
        `Target Panjang: ${LENGTH_INSTRUCTIONS[length] ?? LENGTH_INSTRUCTIONS.sedang}`,
        `Bahasa Output: ${targetLangText}`,
        '',
        ...userDraftBlock,
        '',
        'Aturan Wajib yang Tidak Boleh Dilanggar:',
        childRule,
        ...(imageGuidance ? [imageGuidance] : []),
        '- Pastikan alur kegiatan masuk akal dan relevan dengan kategori aktivitas dan nama mitra.',
        '- Hindari kalimat klise atau pembuka yang berulang-ulang antar variasi.',
        '- Setiap variasi harus langsung siap disalin ke dalam logbook harian.',
        '- Berikan judul singkat gaya (title) dan catatan sudut pandang (angle) untuk tiap variasi.',
        '- Ekstrak 3-5 kata kunci singkat (lowercase, 1-2 kata per tag) ke dalam detectedKeywords untuk memudahkan pencarian database.',
      ].join('\n');

      const systemInstruction =
        'Anda adalah asisten penulis logbook harian yang kreatif, teliti, dan berpengalaman (termasuk untuk logbook magang, pekerjaan, riset, maupun pendampingan anak berkebutuhan khusus / pendidikan inklusi). Tugas Anda memperpanjang catatan singkat, mengamati foto/gambar kegiatan bila dilampirkan untuk dikarang menjadi narasi logbook yang hidup, menambahkan detail sub-kegiatan pendukung yang realistis, membuat variasi kalimat, serta menyesuaikan konteks dengan nama mitra dan kategori yang dipilih. ATURAN MUTLAK: Apabila terdapat nama anak dan kebutuhan khusus anak pada catatan atau parameter input, Anda WAJIB mempertahankan penyebutan nama anak dan kebutuhan khususnya secara eksplisit pada setiap variasi kalimat yang dihasilkan—jangan pernah menghapus atau menggantinya hanya dengan kata ganti umum.';

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          detectedKeywords: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '3 sampai 5 kata kunci relevan untuk pencarian arsip logbook.',
          },
          variations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: {
                  type: Type.STRING,
                  description: 'Label singkat jenis variasi, misal: Fokus Capaian, Runtut & Formal.',
                },
                angle: {
                  type: Type.STRING,
                  description: 'Penjelasan singkat pendekatan kalimat ini (3-7 kata).',
                },
                text: {
                  type: Type.STRING,
                  description: 'Kalimat atau paragraf logbook hasil pengembangan/variasi.',
                },
              },
              required: ['title', 'angle', 'text'],
            },
          },
        },
        required: ['detectedKeywords', 'variations'],
      };

      const modelContents = hasImage
        ? {
            parts: [
              {
                inlineData: {
                  mimeType: imageMime,
                  data: rawBase64,
                },
              },
              { text: prompt },
            ],
          }
        : prompt;

      const isAuthError = (msg: string) =>
        msg.includes('403') ||
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('API_KEY_INVALID');

      const isQuotaError = (msg: string) =>
        msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');

      const callModel = async (
        modelName: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite',
        attempt = 0,
      ): Promise<TransformResponse> => {
        const controller = new AbortController();
        const timeoutMs = modelName === 'gemini-4-hydrogen' ? 18000 : 22000;
        const timer = setTimeout(() => controller.abort(new Error('MODEL_TIMEOUT')), timeoutMs);

        try {
          const response = await ai.models.generateContent({
            model: modelName,
            contents: modelContents,
            config: {
              abortSignal: controller.signal,
              systemInstruction,
              thinkingConfig: {
                thinkingLevel:
                  modelName === 'gemini-4-hydrogen'
                    ? ThinkingLevel.LOW
                    : ThinkingLevel.MINIMAL,
              },
              responseMimeType: 'application/json',
              responseSchema,
            },
          });

          const rawJson = (response.text ?? '{}')
            .trim()
            .replace(/^```json\s*/i, '')
            .replace(/```$/i, '')
            .trim();
          const parsed = JSON.parse(rawJson) as TransformResponse;
          if (!parsed || !Array.isArray(parsed.variations) || parsed.variations.length === 0) {
            throw new Error('EMPTY_VARIATIONS');
          }
          return parsed;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const maxRetries = modelName === 'gemini-3.5-flash-lite' ? 2 : 0;

          if (!isAuthError(msg) && !isQuotaError(msg) && attempt < maxRetries) {
            const backoffMs = attempt === 0 ? 700 : 1500;
            await new Promise((r) => setTimeout(r, backoffMs));
            return callModel(modelName, attempt + 1);
          }
          throw err;
        } finally {
          clearTimeout(timer);
        }
      };

      let parsed: TransformResponse;
      if (Date.now() < primaryQuotaCooldownUntil) {
        parsed = await callModel('gemini-3.5-flash-lite');
      } else {
        try {
          parsed = await callModel('gemini-4-hydrogen');
        } catch (primaryError) {
          const rawErr =
            primaryError instanceof Error ? primaryError.message : String(primaryError);
          if (isAuthError(rawErr)) {
            throw primaryError;
          }
          if (isQuotaError(rawErr)) {
            primaryQuotaCooldownUntil = Date.now() + 2 * 60 * 1000;
          }
          console.warn('Primary model unavailable, falling back to gemini-3.5-flash-lite:', rawErr);
          parsed = await callModel('gemini-3.5-flash-lite');
        }
      }

      if (!parsed || !Array.isArray(parsed.variations) || parsed.variations.length === 0) {
        res.status(502).json({ error: 'Respons model kosong. Silakan coba lagi.' });
        return;
      }

      res.json({
        detectedKeywords: Array.isArray(parsed.detectedKeywords)
          ? parsed.detectedKeywords.slice(0, 6)
          : [],
        variations: parsed.variations,
      });
    } catch (error) {
      console.error('POST /api/ai/transform error:', error);
      const rawMessage =
        error instanceof Error ? error.message : 'Terjadi kesalahan saat memproses kalimat.';

      if (rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error:
            'Kuota harian gratis Gemini API sudah mencapai batas. Anda dapat menggunakan API key berbayar melalui panel Settings > Secrets atau mencoba kembali setelah kuota direset.',
        });
        return;
      }

      if (
        rawMessage.includes('503') ||
        rawMessage.includes('UNAVAILABLE') ||
        rawMessage.includes('high demand')
      ) {
        res.status(503).json({
          error:
            'Server AI sedang mengalami lonjakan trafik sementara. Silakan klik ulang tombol proses beberapa detik lagi.',
        });
        return;
      }

      if (rawMessage.includes('MODEL_TIMEOUT') || rawMessage.includes('aborted')) {
        res.status(504).json({
          error:
            'Permintaan ke server AI melebihi batas waktu. Silakan coba kembali.',
        });
        return;
      }

      if (
        rawMessage.includes('403') ||
        rawMessage.includes('PERMISSION_DENIED') ||
        rawMessage.includes('API_KEY_INVALID')
      ) {
        res.status(403).json({
          error:
            'API key Gemini tidak valid atau belum memiliki izin akses. Silakan periksa API key di panel Settings > Secrets.',
        });
        return;
      }

      if (rawMessage.includes('GEMINI_API_KEY')) {
        res.status(500).json({ error: rawMessage });
        return;
      }

      res.status(500).json({
        error: 'Gagal memproses kalimat dengan AI. Silakan coba kembali beberapa saat lagi.',
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Malas Nugas server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

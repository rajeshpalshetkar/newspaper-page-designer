import express from 'express';
import type { Request, Response } from 'express';
import multer from 'multer';
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const NEWS_AI_MODEL = 'gemini-4-hydrogen';

const ALLOWED_AI_ACTIONS = new Set([
  'generate-article',
  'rewrite-headline',
  'generate-subheadline',
  'expand-article',
  'summarize-article',
]);

const ALLOWED_CATEGORIES = new Set([
  'Maharashtra',
  'District',
  'Local',
  'National',
  'Business',
  'Education',
  'Agriculture',
  'Crime',
  'Politics',
  'Sports',
  'Technology',
  'Health',
  'Public Interest',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 80 * 1024 * 1024 },
});

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function checkGhostscript(): Promise<{ available: boolean; version: string | null }> {
  try {
    const { stdout } = await execFileAsync('gs', ['--version']);
    return { available: true, version: stdout.trim() };
  } catch {
    return { available: false, version: null };
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/news/ai/status', (_req: Request, res: Response) => {
    const configured = Boolean(process.env.GEMINI_API_KEY?.trim());
    res.json({
      available: configured,
      model: NEWS_AI_MODEL,
    });
  });

  app.post('/api/news/ai', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable AI News Assistant.',
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const action = typeof body.action === 'string' ? body.action.trim() : '';
    if (!ALLOWED_AI_ACTIONS.has(action)) {
      res.status(400).json({ error: 'Invalid AI news action.' });
      return;
    }

    const language =
      body.language === 'Hindi' || body.language === 'English' ? body.language : 'Marathi';
    const category =
      typeof body.category === 'string' && ALLOWED_CATEGORIES.has(body.category)
        ? body.category
        : 'Maharashtra';
    const lengthVariant =
      body.lengthVariant === 'short' || body.lengthVariant === 'long'
        ? body.lengthVariant
        : 'medium';

    const boxFormat =
      body.boxFormat === 'fact-box' ||
      body.boxFormat === 'public-info' ||
      body.boxFormat === 'district-brief'
        ? body.boxFormat
        : 'standard';

    const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 500) : '';
    const currentHeadline =
      typeof body.headline === 'string' ? body.headline.trim().slice(0, 300) : '';
    const currentSubheadline =
      typeof body.subheadline === 'string' ? body.subheadline.trim().slice(0, 400) : '';
    const currentBody = typeof body.body === 'string' ? body.body.trim().slice(0, 8000) : '';
    const existingHeadlines = Array.isArray(body.existingHeadlines)
      ? body.existingHeadlines
          .filter((h: unknown): h is string => typeof h === 'string' && h.trim().length > 0)
          .slice(0, 40)
      : [];

    if (action !== 'generate-article' && !currentHeadline && !currentBody) {
      res.status(400).json({ error: 'Headline or article body is required for this AI action.' });
      return;
    }

    const wordGuide =
      lengthVariant === 'short'
        ? '100 to 150 words (compact newspaper brief for smaller boxes)'
        : lengthVariant === 'long'
          ? '400 to 600 words across 4-5 clear structured paragraphs (detailed newspaper story)'
          : '200 to 300 words across 2-3 clear paragraphs (standard newspaper report)';

    const formatInstruction =
      boxFormat === 'fact-box'
        ? 'Format as a structured newspaper Fact Box with concise bullet points ("• ") summarizing key verified civic checkpoints without inventing numbers.'
        : boxFormat === 'public-info'
          ? 'Format as a Public Information / Citizen Advisory Box with clear actionable points and "[अधिकृत तपशील तपासा]" where department contact details belong.'
          : boxFormat === 'district-brief'
            ? 'Format as a District News Brief round-up covering 2-3 concise local updates separated cleanly into short paragraphs.'
            : 'Format as standard multi-paragraph broadsheet newspaper prose.';

    const todayIso = new Date().toISOString().slice(0, 10);

    const systemInstruction = [
      `You are a senior ${language} newspaper sub-editor helping prepare print-ready editorial drafts for a Desktop Publishing studio.`,
      'CRITICAL EDITORIAL INTEGRITY RULES:',
      '1. NEVER invent real-world breaking events, fabricated statistics, exact rupee figures, percentages, official government orders, dates of real incidents, or direct quotations attributed to real officials/citizens unless explicitly provided by the editor in the input.',
      '2. When drafting a sample/placeholder layout story without verified facts, write realistic civic/public-interest editorial sample prose using general advisory framing or clearly bracketed editorial placeholders like [तपशील/आकडेवारी तपासा] so the editor fills verified facts before publication.',
      '3. Maintain crisp, authentic journalistic style suitable for a broadsheet Marathi daily newspaper.',
      '4. Do NOT duplicate or closely paraphrase any headline in the existingHeadlines list.',
      '5. Vary headline length naturally (concise punchy 4-8 words or deck-style 7-11 words).',
    ].join('\n');

    let taskPrompt = '';
    if (action === 'generate-article') {
      taskPrompt = [
        `Draft an editorial sample news article in ${language}.`,
        `Category: ${category}`,
        `Target body length: ${wordGuide}`,
        `Format guidance: ${formatInstruction}`,
        topic ? `Editor brief / focus area: ${topic}` : `Focus: General ${category} public-interest layout draft`,
        existingHeadlines.length > 0
          ? `Avoid duplicating these existing headlines:\n- ${existingHeadlines.join('\n- ')}`
          : '',
        `Publication date: ${todayIso}`,
        'Return JSON with headline, subheadline, byline (format: "शहर / विभाग | प्रतिनिधी"), body, category, and publicationDate.',
      ]
        .filter(Boolean)
        .join('\n\n');
    } else if (action === 'rewrite-headline') {
      taskPrompt = [
        `Rewrite and sharpen this newspaper headline in ${language} so it is distinct, punchy, and print-ready without altering factual claims.`,
        `Current headline: ${currentHeadline}`,
        currentSubheadline ? `Subheadline: ${currentSubheadline}` : '',
        currentBody ? `Article context: ${currentBody.slice(0, 1200)}` : '',
        existingHeadlines.length > 0
          ? `Must be clearly different from:\n- ${existingHeadlines.join('\n- ')}`
          : '',
        'Keep the existing subheadline, byline, and body intact or lightly harmonized; return the updated JSON object.',
      ]
        .filter(Boolean)
        .join('\n\n');
    } else if (action === 'generate-subheadline') {
      taskPrompt = [
        `Write a crisp 1-line newspaper subheadline (deck) in ${language} summarizing the key angle of this story without inventing facts.`,
        `Headline: ${currentHeadline}`,
        currentBody ? `Body: ${currentBody.slice(0, 1600)}` : '',
        'Return JSON keeping the headline and body intact and filling the new subheadline.',
      ]
        .filter(Boolean)
        .join('\n\n');
    } else if (action === 'expand-article') {
      taskPrompt = [
        `Expand this ${language} newspaper article into ${wordGuide} with well-balanced print paragraphs, background civic context, and clear editorial flow while preserving all editor facts and never fabricating statistics, quotes, or government orders.`,
        `Category: ${category}`,
        `Headline: ${currentHeadline}`,
        currentSubheadline ? `Subheadline: ${currentSubheadline}` : '',
        `Existing draft:\n${currentBody}`,
        'Return the full updated article JSON.',
      ]
        .filter(Boolean)
        .join('\n\n');
    } else {
      taskPrompt = [
        `Summarize and tighten this ${language} newspaper article into a concise 100-140 word brief suitable for a compact news box, preserving core facts without dropping attribution.`,
        `Headline: ${currentHeadline}`,
        currentSubheadline ? `Subheadline: ${currentSubheadline}` : '',
        `Existing article:\n${currentBody}`,
        'Return the tightened article JSON.',
      ]
        .filter(Boolean)
        .join('\n\n');
    }

    try {
      const response = await ai.models.generateContent({
        model: NEWS_AI_MODEL,
        contents: taskPrompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING, description: 'Newspaper headline' },
              subheadline: { type: Type.STRING, description: 'Short supporting deck/subheadline' },
              byline: { type: Type.STRING, description: 'Location and reporter credit line' },
              body: { type: Type.STRING, description: 'Full newspaper article body paragraphs' },
              category: { type: Type.STRING, description: 'News category' },
              publicationDate: { type: Type.STRING, description: 'YYYY-MM-DD publication date' },
            },
            required: ['headline', 'subheadline', 'byline', 'body', 'category', 'publicationDate'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini API returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        headline?: string;
        subheadline?: string;
        byline?: string;
        body?: string;
        category?: string;
        publicationDate?: string;
      };

      res.json({
        headline: (parsed.headline || currentHeadline || '').trim(),
        subheadline: (parsed.subheadline || currentSubheadline || '').trim(),
        byline: (parsed.byline || 'जिल्हा वृत्तसेवा | प्रतिनिधी').trim(),
        body: (parsed.body || currentBody || '').trim(),
        category: ALLOWED_CATEGORIES.has(parsed.category || '') ? parsed.category : category,
        publicationDate: parsed.publicationDate || todayIso,
        verificationStatus: 'ai-sample',
        verificationLabel: 'AI Sample / Verification Required',
        approvalStatus: 'pending',
        model: NEWS_AI_MODEL,
      });
    } catch (err: unknown) {
      const apiErr = err as { status?: number; message?: string };
      const statusCode =
        typeof apiErr?.status === 'number' && apiErr.status >= 400 && apiErr.status < 600
          ? apiErr.status
          : 500;
      const message =
        statusCode === 403 || statusCode === 401
          ? 'Gemini API authentication failed. Please verify GEMINI_API_KEY in Settings > Secrets.'
          : statusCode === 429
            ? 'Gemini API rate limit or quota reached. Please retry shortly or check your API plan.'
            : apiErr?.message || 'AI news generation failed.';
      console.error('AI news endpoint error:', err);
      res.status(statusCode).json({ error: message });
    }
  });

  app.get('/api/prepress/status', async (_req: Request, res: Response) => {
    const gs = await checkGhostscript();
    res.json({
      service: 'newspaper-dtp-prepress',
      ghostscriptAvailable: gs.available,
      ghostscriptVersion: gs.version,
      capabilities: gs.available
        ? ['cmyk-conversion', 'prepress-300dpi', 'font-embedding']
        : [],
    });
  });

  app.post('/api/prepress/convert', upload.single('pdf'), async (req: Request, res: Response) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Missing PDF file upload.' });
      return;
    }

    const gs = await checkGhostscript();
    if (!gs.available) {
      res.status(503).json({ error: 'Ghostscript prepress engine is not available on this host.' });
      return;
    }

    const colorMode = req.body?.colorMode === 'rgb' ? 'rgb' : 'cmyk';
    const pdfx = req.body?.pdfx === 'true';
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'np-prepress-'));
    const inputPath = path.join(tmpDir, 'input.pdf');
    const outputPath = path.join(tmpDir, 'output.pdf');

    try {
      await fs.writeFile(inputPath, file.buffer);

      const args: string[] = [
        '-dBATCH',
        '-dNOPAUSE',
        '-dSAFER',
        '-sDEVICE=pdfwrite',
        '-dCompatibilityLevel=1.4',
        '-dPDFSETTINGS=/prepress',
        '-dEmbedAllFonts=true',
        '-dSubsetFonts=true',
        '-dAutoRotatePages=/None',
        '-dColorImageResolution=300',
        '-dGrayImageResolution=300',
        '-dMonoImageResolution=1200',
        '-dDownsampleColorImages=false',
        '-dDownsampleGrayImages=false',
        '-dDownsampleMonoImages=false',
      ];

      if (colorMode === 'cmyk') {
        args.push(
          '-sColorConversionStrategy=CMYK',
          '-dProcessColorModel=/DeviceCMYK',
          '-dConvertCMYKImagesToRGB=false',
        );
      }

      if (pdfx) {
        args.push('-dPDFX=true', '-dUseCIEColor=false');
      }

      args.push(`-sOutputFile=${outputPath}`, inputPath);

      await execFileAsync('gs', args, { timeout: 90000 });
      const outputBuffer = await fs.readFile(outputPath);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="newspaper-prepress-cmyk.pdf"');
      res.setHeader('X-Prepress-Engine', `Ghostscript ${gs.version ?? '9.x'}`);
      res.setHeader('X-Color-Model', colorMode.toUpperCase());
      res.send(outputBuffer);
    } catch (err) {
      console.error('Prepress conversion failed:', err);
      res.status(500).json({ error: 'Prepress PDF conversion failed.' });
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`Newspaper DTP Studio listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

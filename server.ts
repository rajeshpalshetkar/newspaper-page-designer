import express from 'express';
import type { Request, Response } from 'express';
import multer from 'multer';
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 80 * 1024 * 1024 },
});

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

  app.get('/api/prepress/status', async (_req: Request, res: Response) => {
    const gs = await checkGhostscript();
    res.json({
      service: 'newspaper-dtp-prepress',
      ghostscriptAvailable: gs.available,
      ghostscriptVersion: gs.version,
      capabilities: gs.available
        ? ['cmyk-conversion', 'prepress-300dpi', 'pdfx-compatibility', 'font-embedding']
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

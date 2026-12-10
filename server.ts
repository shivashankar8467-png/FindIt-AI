import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { rankCandidateMatches } from './src/shared/matching.ts';
import {
  analyzeItemWithGemini,
  isGeminiConfigured,
  rerankMatchesWithGemini,
  verifyOwnershipWithGemini,
} from './server/gemini.ts';
import {
  validateAnalyzeInput,
  validateMatchRequest,
  validateVerifyOwnershipInput,
} from './server/validation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface AuthedRequest extends Request {
  firebaseUser?: VerifiedFirebaseUser;
}

function readFirebaseApiKey(): string | null {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { apiKey?: string };
    return raw.apiKey || null;
  } catch {
    return null;
  }
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser | null> {
  const apiKey = readFirebaseApiKey();
  if (!apiKey) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.localId) return null;
    return {
      uid: user.localId,
      email: user.email || '',
      emailVerified: Boolean(user.emailVerified),
    };
  } catch {
    return null;
  }
}

// Simple sliding-window rate limiter per IP for AI endpoints
const rateBucket = new Map<string, number[]>();
function checkRateLimit(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = 40;
  const hits = (rateBucket.get(ip) || []).filter((ts) => now - ts < windowMs);
  if (hits.length >= maxRequests) {
    res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    return;
  }
  hits.push(now);
  rateBucket.set(ip, hits);
  next();
}

async function requireAuthOrDemo(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const verified = await verifyFirebaseIdToken(token);
    if (!verified) {
      res.status(401).json({ error: 'Invalid or expired authentication token.' });
      return;
    }
    req.firebaseUser = verified;
    next();
    return;
  }

  // Allow explicitly flagged Demonstration Mode requests (no private user data accessed)
  if (req.body && typeof req.body === 'object' && (req.body as { demoMode?: boolean }).demoMode === true) {
    next();
    return;
  }

  res.status(401).json({ error: 'Authentication required. Please sign in or use Demonstration Mode.' });
}

export async function createApp(options?: { attachVite?: boolean }) {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'findit-ai',
      geminiConfigured: isGeminiConfigured(),
      firebaseConfigured: Boolean(readFirebaseApiKey()),
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/analyze-item', checkRateLimit, requireAuthOrDemo, async (req: AuthedRequest, res) => {
    const validation = validateAnalyzeInput(req.body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    if (!isGeminiConfigured()) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server.',
        code: 'GEMINI_NOT_CONFIGURED',
      });
      return;
    }

    try {
      const analysis = await analyzeItemWithGemini(validation.data);
      res.json({ analysis });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gemini analysis failed';
      if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
        res.status(429).json({ error: 'AI quota limit reached. Please try again shortly.' });
        return;
      }
      if (message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
        res.status(502).json({ error: 'Gemini API key was rejected. Check Settings > Secrets.' });
        return;
      }
      console.error('Analyze error:', message);
      res.status(502).json({ error: 'Unable to analyze item right now. Please try again.' });
    }
  });

  app.post('/api/match-score', checkRateLimit, requireAuthOrDemo, async (req: AuthedRequest, res) => {
    const validation = validateMatchRequest(req.body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const { target, candidates, useAiRerank } = validation;
    // First pass: deterministic pre-filter to top 10 opposite-type candidates
    const preliminary = rankCandidateMatches(target, candidates, undefined, 15);
    const topForAi = preliminary.slice(0, 10).map((m) => m.candidate);

    let semanticBoosts: Record<string, { score: number; note: string }> = {};
    let aiEnhanced = false;

    if (useAiRerank && isGeminiConfigured() && topForAi.length > 0) {
      try {
        semanticBoosts = await rerankMatchesWithGemini(target, topForAi);
        aiEnhanced = Object.keys(semanticBoosts).length > 0;
      } catch (error) {
        console.warn(
          'AI rerank skipped due to upstream error:',
          error instanceof Error ? error.message : String(error)
        );
      }
    }

    const matches = rankCandidateMatches(target, candidates, semanticBoosts, 25);
    res.json({
      matches,
      aiEnhanced,
    });
  });

  app.post('/api/verify-ownership', checkRateLimit, requireAuthOrDemo, async (req: AuthedRequest, res) => {
    const validation = validateVerifyOwnershipInput(req.body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    if (!isGeminiConfigured()) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server.',
        code: 'GEMINI_NOT_CONFIGURED',
      });
      return;
    }

    try {
      const assessment = await verifyOwnershipWithGemini(validation.data);
      res.json({ assessment });
    } catch (error) {
      console.error('Verify ownership error:', error instanceof Error ? error.message : String(error));
      res.status(502).json({ error: 'Unable to evaluate ownership verification right now.' });
    }
  });

  // Frontend serving (Vite middleware in dev, static dist in production)
  const attachVite = options?.attachVite ?? true;
  if (attachVite) {
    let useProductionStatic = process.env.NODE_ENV === 'production';
    if (!useProductionStatic) {
      try {
        const { createServer: createViteServer } = await import('vite');
        const vite = await createViteServer({
          server: { middlewareMode: true },
          appType: 'spa',
        });
        app.use(vite.middlewares);
      } catch {
        useProductionStatic = true;
      }
    }

    if (useProductionStatic) {
      const distPath = path.resolve(__dirname, 'dist');
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  return app;
}

const isDirectExecution =
  Boolean(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fs.realpathSync(__filename);

if (isDirectExecution && !process.env.VITEST) {
  const PORT = Number(process.env.PORT || 3000);
  createApp()
    .then((app) => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`FindIt AI server listening on http://0.0.0.0:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start FindIt AI server:', err);
      process.exit(1);
    });
}

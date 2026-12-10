import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'http';
import { createApp } from '../server.ts';
import { DEMO_ITEMS } from '../src/lib/demoData.ts';

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  const app = await createApp({ attachVite: false });
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

afterAll(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

describe('FindIt AI Express API Integration', () => {
  it('GET /api/health returns service status without leaking secrets', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.status).toBe('ok');
    expect(body.service).toBe('findit-ai');
    expect(typeof body.geminiConfigured).toBe('boolean');
    expect(JSON.stringify(body)).not.toContain('GEMINI_API_KEY');
  });

  it('POST /api/match-score blocks unauthenticated non-demo requests with 401', async () => {
    const res = await fetch(`${baseUrl}/api/match-score`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target: DEMO_ITEMS[0],
        candidates: DEMO_ITEMS,
        useAiRerank: false,
      }),
    });
    expect(res.status).toBe(401);
  });

  it('POST /api/match-score ranks matching items in demonstration mode', async () => {
    const res = await fetch(`${baseUrl}/api/match-score`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target: DEMO_ITEMS[0],
        candidates: DEMO_ITEMS,
        useAiRerank: false,
        demoMode: true,
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      matches: Array<{ candidateId: string; score: number }>;
    };
    expect(body.matches.length).toBeGreaterThan(0);
    expect(body.matches[0].candidateId).toBe('demo_found_satchel');
    expect(body.matches[0].score).toBeGreaterThanOrEqual(70);
  });

  it('POST /api/analyze-item rejects invalid payloads with 400', async () => {
    const res = await fetch(`${baseUrl}/api/analyze-item`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'invalid_type',
        demoMode: true,
      }),
    });
    expect(res.status).toBe(400);
  });

  it('POST /api/verify-ownership rejects short proof payloads with 400', async () => {
    const res = await fetch(`${baseUrl}/api/verify-ownership`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        proofDescription: 'short',
        verificationAnswer: 'a',
        demoMode: true,
      }),
    });
    expect(res.status).toBe(400);
  });
});

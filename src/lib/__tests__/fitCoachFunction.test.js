// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { handler, isAllowedOrigin, corsHeaders } from '../../../netlify/functions/fit-coach.js';

const jsonResp = (status, body, headers = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers }
  });

/**
 * Sahte ağ: Supabase auth, kota RPC'si, eski ai_usage uçları ve DeepSeek.
 * rpc: RPC yanıtını üreten fonksiyon; calls: çağrılan URL'ler.
 */
function mockNetwork({ rpc, usageCount = 0, user = { id: 'u1' } } = {}) {
  const calls = [];
  globalThis.fetch = vi.fn(async (url, init = {}) => {
    const u = String(url);
    const method = init.method || 'GET';
    calls.push(`${method} ${u}`);
    if (u.endsWith('/auth/v1/user')) return jsonResp(200, user);
    if (u.endsWith('/rest/v1/rpc/consume_ai_credit')) return rpc();
    if (u.includes('/rest/v1/ai_usage') && method === 'HEAD') {
      return new Response(null, { status: 200, headers: { 'content-range': `0-0/${usageCount}` } });
    }
    if (u.includes('/rest/v1/ai_usage') && method === 'POST') return new Response(null, { status: 201 });
    if (u.startsWith('https://api.deepseek.com')) {
      return jsonResp(200, { choices: [{ message: { content: 'Merhaba!' } }] });
    }
    throw new Error(`Beklenmeyen istek: ${method} ${u}`);
  });
  return calls;
}

const chatEvent = (origin) => ({
  httpMethod: 'POST',
  headers: { authorization: 'Bearer tok', ...(origin ? { origin } : {}) },
  body: JSON.stringify({ mode: 'chat', question: 'Bugün ne yiyeyim?' })
});

describe('fit-coach: atomik kota', () => {
  const realFetch = globalThis.fetch;
  beforeEach(() => {
    vi.stubEnv('DEEPSEEK_API_KEY', 'test-key');
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('RPC izin verirse 200 döner, kalan hak/limit/seviye eklenir ve ayrıca kayıt atılmaz', async () => {
    const calls = mockNetwork({
      rpc: () => jsonResp(200, { allowed: true, tier: 'free', limit: 40, used: 3, remaining: 37 })
    });
    const res = await handler(chatEvent());
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body).toMatchObject({ answer: 'Merhaba!', remaining: 37, limit: 40, tier: 'free' });
    // Hak AI çağrısından ÖNCE tüketilmeli
    const rpcIdx = calls.findIndex((c) => c.includes('consume_ai_credit'));
    const aiIdx = calls.findIndex((c) => c.includes('api.deepseek.com'));
    expect(rpcIdx).toBeGreaterThan(-1);
    expect(rpcIdx).toBeLessThan(aiIdx);
    expect(calls.some((c) => c.startsWith('POST') && c.includes('/rest/v1/ai_usage'))).toBe(false);
  });

  it('RPC reddederse 429 QUOTA döner ve AI çağrılmaz', async () => {
    const calls = mockNetwork({
      rpc: () => jsonResp(200, { allowed: false, tier: 'guest', limit: 10, used: 10, remaining: 0 })
    });
    const res = await handler(chatEvent());
    expect(res.statusCode).toBe(429);
    const body = JSON.parse(res.body);
    expect(body.code).toBe('QUOTA');
    expect(body.tier).toBe('guest');
    expect(body.error).toMatch(/Misafir/);
    expect(calls.some((c) => c.includes('api.deepseek.com'))).toBe(false);
  });

  it('RPC kurulu değilse (404 / PGRST202) eski sayım + kayıt yoluna düşer', async () => {
    const calls = mockNetwork({
      rpc: () => jsonResp(404, { code: 'PGRST202', message: 'Could not find the function' }),
      usageCount: 5
    });
    const res = await handler(chatEvent());
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body).toMatchObject({ remaining: 34, limit: 40, tier: 'free' });
    expect(calls.some((c) => c.startsWith('HEAD') && c.includes('/rest/v1/ai_usage'))).toBe(true);
    expect(calls.some((c) => c.startsWith('POST') && c.includes('/rest/v1/ai_usage'))).toBe(true);
  });

  it('eski yolda limit dolmuşsa 429 döner', async () => {
    mockNetwork({ rpc: () => jsonResp(404, { code: 'PGRST202' }), usageCount: 40 });
    const res = await handler(chatEvent());
    expect(res.statusCode).toBe(429);
    expect(JSON.parse(res.body).code).toBe('QUOTA');
  });
});

describe('fit-coach: CORS', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('üretim, native ve yerel geliştirme origin\'lerine izin verir', () => {
    expect(isAllowedOrigin('https://lighthearted-gaufre-61028a.netlify.app')).toBe(true);
    expect(isAllowedOrigin('https://localhost')).toBe(true);
    expect(isAllowedOrigin('capacitor://localhost')).toBe(true);
    expect(isAllowedOrigin('ionic://localhost')).toBe(true);
    expect(isAllowedOrigin('http://localhost:5173')).toBe(true);
    expect(isAllowedOrigin('http://127.0.0.1:8888')).toBe(true);
  });

  it('Netlify URL ve ALLOWED_ORIGINS ortam değişkenlerini okur', () => {
    vi.stubEnv('URL', 'https://fitatelier.app');
    vi.stubEnv('ALLOWED_ORIGINS', 'https://www.fitatelier.app, https://beta.fitatelier.app/');
    expect(isAllowedOrigin('https://fitatelier.app')).toBe(true);
    expect(isAllowedOrigin('https://www.fitatelier.app')).toBe(true);
    expect(isAllowedOrigin('https://beta.fitatelier.app')).toBe(true);
  });

  it('yabancı origin\'leri reddeder', () => {
    expect(isAllowedOrigin('https://evil.example.com')).toBe(false);
    expect(isAllowedOrigin('http://localhost.evil.com')).toBe(false);
    expect(isAllowedOrigin('https://localhost:3000')).toBe(false);
    expect(isAllowedOrigin('')).toBe(false);
  });

  it('izinli origin\'i yansıtır, izinsizde ACAO koymaz; her iki durumda Vary: Origin', () => {
    const ok = corsHeaders('http://localhost:5173');
    expect(ok['Access-Control-Allow-Origin']).toBe('http://localhost:5173');
    expect(ok.Vary).toBe('Origin');
    const bad = corsHeaders('https://evil.example.com');
    expect(bad['Access-Control-Allow-Origin']).toBeUndefined();
    expect(bad.Vary).toBe('Origin');
  });

  it('OPTIONS ön uçuşu izinsiz origin için ACAO döndürmez', async () => {
    const res = await handler({ httpMethod: 'OPTIONS', headers: { origin: 'https://evil.example.com' } });
    expect(res.statusCode).toBe(204);
    expect(res.headers['Access-Control-Allow-Origin']).toBeUndefined();
    const okRes = await handler({ httpMethod: 'OPTIONS', headers: { origin: 'capacitor://localhost' } });
    expect(okRes.headers['Access-Control-Allow-Origin']).toBe('capacitor://localhost');
  });
});

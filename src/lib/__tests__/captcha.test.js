// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCaptchaToken } from '../captcha.js';
import { authErrorKey } from '../authCopy.js';
import { handler } from '../../../netlify/functions/captcha.js';

const tick = () => new Promise((r) => setTimeout(r, 0));
const frame = () => document.querySelector('.dz-captcha iframe');
const post = (data, over = {}) =>
  window.dispatchEvent(
    new MessageEvent('message', { source: frame().contentWindow, origin: window.location.origin, data: { source: 'fit-captcha', ...data }, ...over })
  );

describe('robot doğrulaması', () => {
  beforeEach(() => document.body.replaceChildren());
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('anahtar yoksa pencere açmaz', async () => {
    expect(await getCaptchaToken(false)).toBeUndefined();
    expect(frame()).toBeNull();
  });

  it('tokenı yalnızca kendi sayfasından kabul eder ve pencereyi kapatır', async () => {
    const result = getCaptchaToken(true);
    await tick();
    post({ type: 'token', token: 'sahte' }, { origin: 'https://kotu.example' });
    post({ type: 'token', token: 'sahte' }, { source: window });
    expect(frame()).not.toBeNull();
    post({ type: 'token', token: 'gercek' });
    expect(await result).toBe('gercek');
    expect(frame()).toBeNull();
  });

  it('sessiz başlar, dokunma gerekince görünür, vazgeçilince anlaşılır hata verir', async () => {
    const result = getCaptchaToken(true);
    const caught = result.catch((e) => e);
    await tick();
    const overlay = document.querySelector('.dz-captcha');
    expect(overlay.dataset.silent).toBe('true');
    post({ type: 'interactive' });
    expect(overlay.dataset.silent).toBeUndefined();
    overlay.querySelector('button').click();
    const err = await caught;
    expect(err.code).toBe('cancelled');
    expect(authErrorKey(err.message)).toBe('errCaptcha');
    expect(authErrorKey('captcha protection: request disallowed')).toBe('errCaptcha');
  });

  it('hatadan sonra yeniden denenebilir', async () => {
    const first = getCaptchaToken(true).catch((e) => e.code);
    await tick();
    post({ type: 'error' });
    expect(await first).toBe('failed');
    const second = getCaptchaToken(true);
    await tick();
    post({ type: 'token', token: 'iki' });
    expect(await second).toBe('iki');
  });

  it('sayfa iOS ve Android kabuğunda açılabilir, anahtar yoksa ya da bozuksa 503 verir', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '1x00000000000000000000AA');
    const ok = await handler({ httpMethod: 'GET', queryStringParameters: { theme: 'dark' } });
    expect(ok.statusCode).toBe(200);
    const csp = ok.headers['Content-Security-Policy'];
    expect(csp).toContain('frame-ancestors');
    expect(csp).toContain('ionic://localhost');
    expect(ok.body).toContain('"1x00000000000000000000AA"');
    for (const bad of ['', '"><script>']) {
      vi.stubEnv('VITE_TURNSTILE_SITE_KEY', bad);
      expect((await handler({ httpMethod: 'GET' })).statusCode).toBe(503);
    }
  });
});

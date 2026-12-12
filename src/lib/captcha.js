/**
 * Robot doğrulaması. Supabase'de CAPTCHA açıkken kayıt, giriş, şifre sıfırlama ve misafir AI
 * oturumu bir token ister. Doğrulama çoğu zaman görünmeden biter; Cloudflare dokunma isterse
 * pencere açılır. VITE_TURNSTILE_SITE_KEY tanımlı değilse hiç devreye girmez.
 */
import { functionUrl } from './apiBase.js';

const SILENT_TIMEOUT_MS = 25000;
let pending = null;

export class CaptchaError extends Error {
  constructor(code) {
    super(`captcha ${code}`);
    this.code = code;
  }
}

/** Token döndürür; CAPTCHA kapalıysa undefined. Tokenlar tek kullanımlıktır, her istek için yeniden çağrılır. */
export function getCaptchaToken(enabled = Boolean(import.meta.env.VITE_TURNSTILE_SITE_KEY)) {
  if (!enabled || typeof document === 'undefined') return Promise.resolve(undefined);
  // Aynı anda iki pencere açılmasın: önceki bitince sıradaki başlar
  const run = (pending || Promise.resolve()).catch(() => {}).then(openChallenge);
  pending = run;
  return run;
}

function openChallenge() {
  const theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  const url = new URL(functionUrl('captcha'), window.location.href);
  url.searchParams.set('theme', theme);
  const returnFocus = document.activeElement;

  return new Promise((resolve, reject) => {
    const overlay = document.createElement('div');
    overlay.className = 'fx-modalBackdrop dz-captcha';
    overlay.dataset.silent = 'true';
    overlay.setAttribute('aria-hidden', 'true');

    const box = document.createElement('div');
    box.className = 'fx-modal dz-modal';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'fit-captcha-title');
    const head = document.createElement('header');
    head.className = 'dz-modalHead';
    const title = document.createElement('h3');
    title.id = 'fit-captcha-title';
    title.textContent = 'Robot olmadığını doğrula';
    head.append(title);
    const body = document.createElement('div');
    body.className = 'dz-modalBody';
    const frame = document.createElement('iframe');
    frame.title = 'Robot doğrulaması';
    frame.tabIndex = -1;
    body.append(frame);
    const foot = document.createElement('footer');
    foot.className = 'dz-modalFoot dz-btnRow';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'fx-btn fx-btn--ghost';
    cancel.textContent = 'Vazgeç';
    cancel.tabIndex = -1;
    foot.append(cancel);
    box.append(head, body, foot);
    overlay.append(box);

    let shown = false;
    const finish = (settle, value) => {
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      overlay.remove();
      if (shown) returnFocus?.focus?.();
      settle(value);
    };
    const onMessage = (e) => {
      if (e.source !== frame.contentWindow || e.origin !== url.origin || e.data?.source !== 'fit-captcha') return;
      if (e.data.type === 'token' && typeof e.data.token === 'string') finish(resolve, e.data.token);
      else if (e.data.type === 'error') finish(reject, new CaptchaError('failed'));
      else if (e.data.type === 'interactive' && !shown) {
        shown = true;
        clearTimeout(timer);
        delete overlay.dataset.silent;
        overlay.removeAttribute('aria-hidden');
        frame.tabIndex = 0;
        cancel.tabIndex = 0;
        cancel.focus();
      }
    };
    const timer = setTimeout(() => finish(reject, new CaptchaError('timeout')), SILENT_TIMEOUT_MS);
    cancel.onclick = () => finish(reject, new CaptchaError('cancelled'));
    overlay.onkeydown = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      finish(reject, new CaptchaError('cancelled'));
    };
    window.addEventListener('message', onMessage);
    frame.src = url.href;
    document.body.append(overlay);
  });
}

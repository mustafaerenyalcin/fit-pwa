/**
 * Robot doğrulaması sayfası (Cloudflare Turnstile).
 * Turnstile yalnızca gerçek bir http(s) sayfasında çalışır; iOS uygulaması ise ionic://localhost
 * adresindedir. Bu yüzden doğrulama bu sayfada yapılır, uygulama onu iframe içinde açar ve
 * sonucu postMessage ile alır. Netlify başlık kuralları fonksiyonlara uygulanmaz, hepsi burada.
 */
import { randomBytes } from 'node:crypto';

const FRAMES = "'self' https://localhost ionic://localhost capacitor://localhost";

export async function handler(event) {
  const key = process.env.VITE_TURNSTILE_SITE_KEY || '';
  if (event.httpMethod !== 'GET') return { statusCode: 405, body: '' };
  if (!/^[\w-]{10,60}$/.test(key)) return { statusCode: 503, body: 'VITE_TURNSTILE_SITE_KEY tanımlı değil.' };

  const dark = event.queryStringParameters?.theme === 'dark';
  const nonce = randomBytes(16).toString('base64');
  const cf = 'https://challenges.cloudflare.com';
  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}' ${cf}; style-src 'unsafe-inline'; img-src ${cf} data:; connect-src 'self' ${cf}; frame-src ${cf}; base-uri 'none'; form-action 'none'; frame-ancestors ${FRAMES}`
    },
    body: `<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Doğrulama</title>
<style>:root{color-scheme:${dark ? 'dark' : 'light'}}html,body{margin:0;background:transparent}#w{display:flex;justify-content:center}</style></head>
<body><div id="w"></div>
<script nonce="${nonce}">
var send = function (type, token) { parent.postMessage({ source: 'fit-captcha', type: type, token: token }, '*'); };
window.onReady = function () {
  turnstile.render('#w', {
    sitekey: ${JSON.stringify(key)},
    theme: ${JSON.stringify(dark ? 'dark' : 'light')},
    language: 'tr',
    appearance: 'interaction-only',
    callback: function (token) { send('token', token); },
    'before-interactive-callback': function () { send('interactive'); },
    'error-callback': function () { send('error'); return true; },
    'unsupported-callback': function () { send('error'); },
    'timeout-callback': function () { send('error'); }
  });
};
</script>
<script nonce="${nonce}" src="${cf}/turnstile/v0/api.js?render=explicit&onload=onReady" async defer></script>
</body></html>`
  };
}

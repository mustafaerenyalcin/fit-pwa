import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Yerel geliştirmede (npm run dev) /.netlify/functions/ isteklerini
 * doğrudan sunucu tarafında çalıştırır. API anahtarı tarayıcıya hiç çıkmaz.
 */
function netlifyFunctionDevPlugin() {
  return {
    name: 'netlify-function-dev',
    configureServer(server) {
      const env = loadEnv('development', process.cwd(), '');
      Object.assign(process.env, env);
      // Yerel geliştirmede misafir ('local:') hesapla AI denenebilsin
      if (!process.env.ALLOW_LOCAL_AI) process.env.ALLOW_LOCAL_AI = 'true';

      server.middlewares.use('/.netlify/functions/', async (req, res, next) => {
        const url = new URL(req.url, 'http://localhost');
        const name = url.pathname.slice(1);
        if (!['fit-coach', 'captcha'].includes(name)) return next();
        try {
          const chunks = [];
          for await (const chunk of req) chunks.push(chunk);
          const rawBody = Buffer.concat(chunks).toString('utf8');

          const { handler } = await import(`./netlify/functions/${name}.js`);
          const result = await handler({
            httpMethod: req.method,
            headers: req.headers,
            queryStringParameters: Object.fromEntries(url.searchParams),
            body: rawBody
          });

          res.statusCode = result.statusCode || 200;
          if (result.headers) {
            for (const [k, v] of Object.entries(result.headers)) {
              res.setHeader(k, v);
            }
          }
          res.end(result.body || '');
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err.message || 'Yerel fonksiyon hatası' }));
        }
      });
    }
  };
}

/**
 * Derlenen dosyaların listesini sw.js içine yazar: uygulama ilk ziyaretten sonra
 * internetsiz açılır, her yeni derleme de kendi önbelleğini kullanır.
 */
function serviceWorkerAssetsPlugin() {
  return {
    name: 'service-worker-assets',
    apply: 'build',
    closeBundle() {
      const files = readdirSync('dist/assets').filter((f) => /\.(js|css|woff2)$/.test(f));
      const version = createHash('sha256').update(files.join()).digest('hex').slice(0, 10);
      const sw = readFileSync('dist/sw.js', 'utf8')
        .replace("const BUILD = 'dev'", `const BUILD = '${version}'`)
        .replace('const BUILD_ASSETS = []', `const BUILD_ASSETS = ${JSON.stringify(files.map((f) => `/assets/${f}`))}`);
      writeFileSync('dist/sw.js', sw);
    }
  };
}

export default defineConfig({
  plugins: [react(), netlifyFunctionDevPlugin(), serviceWorkerAssetsPlugin()],
  resolve: {
    dedupe: ['react', 'react-dom']
  },
  base: './',
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-icons': ['lucide-react'],
          'vendor-supabase': ['@supabase/supabase-js'],
          'vendor-capacitor': ['@capacitor/core', '@capacitor/local-notifications', '@capacitor/app'],
          'data-exercises': ['./src/lib/exerciseMedia.js', './src/lib/workoutPlans.js', './src/lib/exerciseGuide.js'],
          'data-nutrition': ['./src/lib/foodDatabase.js', './src/lib/programGenerator.js'],
          'vendor-i18n': ['./src/lib/i18n.js']
        }
      }
    }
  },
  server: {
    port: 5173,
    open: true,
    host: '0.0.0.0'
  }
});

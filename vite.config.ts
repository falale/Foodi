import os from 'node:os';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Détecte l'adresse IPv4 locale (Wi-Fi / LAN) de la machine pour que les QR Codes
 * générés en mode développement local soient directement scannables depuis un smartphone
 * connecté au même réseau Wi-Fi (au lieu de http://localhost:5173 qui pointe vers le téléphone).
 */
function detectLanIp(): string | null {
  const nets = os.networkInterfaces();
  const candidates: Array<{ ip: string; priority: number }> = [];

  for (const [name, list] of Object.entries(nets)) {
    if (!list) continue;
    for (const addr of list) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue; // link-local APIPA
      let priority = 1;
      if (/wi-?fi|wlan|wireless/i.test(name)) priority += 3;
      if (addr.address.startsWith('192.168.')) priority += 2;
      else if (addr.address.startsWith('10.')) priority += 1;
      candidates.push({ ip: addr.address, priority });
    }
  }

  candidates.sort((a, b) => b.priority - a.priority);
  return candidates[0]?.ip ?? null;
}

/**
 * Plugin strictement DEV (absent du build production) permettant de synchroniser
 * en temps réel les commandes scannées par QR Code depuis un smartphone sur le même Wi-Fi
 * vers l'écran Caisse & Cuisine KDS du PC (avant branchement Supabase).
 */
function foodiDevLanSyncPlugin(): Plugin {
  let stateVersion = 0;
  let stateJson: string | null = null;

  return {
    name: 'foodi-dev-lan-sync',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__foodi_dev_sync', (req, res, next) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');

        if (req.method === 'GET') {
          const url = new URL(req.url || '/', 'http://localhost');
          const since = Number(url.searchParams.get('since') || '0');
          if (!stateJson || stateVersion <= since) {
            res.end(JSON.stringify({ version: stateVersion, unchanged: true }));
            return;
          }
          res.end(JSON.stringify({ version: stateVersion, db: JSON.parse(stateJson) }));
          return;
        }

        if (req.method === 'POST') {
          let body = '';
          let bytes = 0;
          req.on('data', (chunk: Buffer) => {
            bytes += chunk.length;
            if (bytes > 2 * 1024 * 1024) {
              res.statusCode = 413;
              res.end(JSON.stringify({ error: 'Payload too large' }));
              req.destroy();
              return;
            }
            body += chunk.toString('utf8');
          });
          req.on('end', () => {
            try {
              const parsed = JSON.parse(body) as { db?: unknown };
              if (!parsed || typeof parsed.db !== 'object' || parsed.db === null) {
                res.statusCode = 400;
                res.end(JSON.stringify({ error: 'Invalid payload' }));
                return;
              }
              const nextJson = JSON.stringify(parsed.db);
              if (nextJson !== stateJson) {
                stateJson = nextJson;
                stateVersion += 1;
              }
              res.end(JSON.stringify({ version: stateVersion }));
            } catch {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: 'Invalid JSON' }));
            }
          });
          return;
        }

        next();
      });
    }
  };
}

export default defineConfig(({ command }) => {
  const port = 5173;
  const lanIp = command === 'serve' ? detectLanIp() : null;
  const lanOrigin = lanIp ? `http://${lanIp}:${port}` : '';

  return {
    plugins: [react(), foodiDevLanSyncPlugin()],
    define: {
      __FOODI_LAN_ORIGIN__: JSON.stringify(lanOrigin)
    },
    server: {
      port,
      host: true
    },
    build: {
      outDir: 'dist',
      sourcemap: false
    }
  };
});

import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync, existsSync } from 'node:fs';

/** `npm run dev` serves dev/snapshot.json at /api/snapshot, so the UI works without the Worker. */
const devSnapshot = (): Plugin => ({
  name: 'dev-snapshot',
  configureServer(server) {
    server.middlewares.use('/api/snapshot', (_req, res) => {
      const file = 'dev/snapshot.json';
      res.setHeader('content-type', 'application/json');
      if (!existsSync(file)) {
        res.statusCode = 503;
        res.end(JSON.stringify({ error: 'dev/snapshot.json missing' }));
        return;
      }
      res.end(readFileSync(file));
    });
  },
});

export default defineConfig({
  plugins: [react(), devSnapshot()],
  build: { outDir: 'dist' },
});

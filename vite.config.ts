import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Tauri expects a fixed port.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: 1420, strictPort: true, watch: { ignored: ['**/src-tauri/**'] } },
  build: {
    rolldownOptions: {
      output: {
        // Language data is loaded on demand (see src/languages/index.ts). The big JSON files get their own
        // chunks so the per-language chunks stay small.
        codeSplitting: {
          groups: [
            { name: 'data-ja-audio', test: /data\/ja\/audio\.json/ },
            { name: 'data-ja-strokes', test: /data\/ja\/strokes\.json/ },
            { name: 'data-ko-audio', test: /data\/ko\/audio\.json/ },
            { name: 'data-ko-vocab', test: /data\/ko\/vocab\.json/ },
          ],
        },
      },
    },
  },
  test: { environment: 'node', include: ['src/**/*.test.{ts,tsx}'] },
});

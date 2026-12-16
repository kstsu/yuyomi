import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Tauri expects a fixed port.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: 1420, strictPort: true, watch: { ignored: ['**/src-tauri/**'] } },
  build: {
    rolldownOptions: {
      // The mini window (quick review, look up) has its own small entry; it never loads the main app bundle.
      input: { main: 'index.html', mini: 'mini.html' },
      output: {
        // Language data is loaded on demand (see src/languages/index.ts). The big JSON files get their own
        // chunks so the per-language chunks stay small.
        codeSplitting: {
          groups: [
            // Shared by the main window and the mini window.
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'data-ja-audio', test: /data\/ja\/audio\.json/ },
            { name: 'data-ja-strokes', test: /data\/ja\/strokes\.json/ },
            { name: 'data-ko-audio', test: /data\/ko\/audio\.json/ },
            // Anchored: src/desktop/builtInCards.ts imports vocab.json?url, which must stay a small URL module.
            { name: 'data-ko-vocab', test: /data\/ko\/vocab\.json$/ },
          ],
        },
      },
    },
  },
  test: { environment: 'node', include: ['src/**/*.test.{ts,tsx}'] },
});

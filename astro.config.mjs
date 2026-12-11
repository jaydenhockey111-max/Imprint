import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// Static output. Phase 1 prototypes only.
export default defineConfig({
  output: 'static',
  devToolbar: { enabled: false },
  integrations: [react()],
  build: { format: 'directory' },
  vite: { build: { assetsInlineLimit: 0 } },
});

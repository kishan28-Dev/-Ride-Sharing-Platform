import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The frontend runs on http://localhost:5173 and calls the API gateway
// (VITE_API_URL, default http://localhost:5000/api). Never a service port directly.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173 },
  // Vitest = unit tests in src/. The browser tests in e2e/ are run by Playwright.
  test: { environment: 'node', include: ['src/**/*.test.{js,jsx}'] },
});

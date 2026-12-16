import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [
    {
      name: 'strip-dev-controls-in-prod',
      transformIndexHtml(html, ctx) {
        if (ctx?.server) return html;
        return html.replace(/\s*<button id="btn-next"[^>]*>.*?<\/button>/, '');
      },
    },
  ],
})

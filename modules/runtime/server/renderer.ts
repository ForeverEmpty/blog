import type { RendererPlugin } from "nuxt/server";

export default (({ hooks }) => {
  hooks.hook("render:html", (html) => {
    const code = `
(() => {
  try {
    const mode = localStorage.getItem('chanko-theme-mode') || 'system'
    const root = document.documentElement
    if (mode === 'dark' || mode === 'light') {
      root.dataset.theme = mode
    } else {
      root.removeAttribute('data-theme')
    }
    root.dataset.themeMode = mode
  } catch {}
})()
`.trim();
    html.head.push(`<script>${code}</script>`);
  });
}) satisfies RendererPlugin;

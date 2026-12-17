// https://nuxt.com/docs/api/configuration/nuxt-config
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";

const legacyCssSourcemapKey = "devSourcemap";

export default defineNuxtConfig({
  alias: {
    pinia: fileURLToPath(import.meta.resolve("pinia")),
  },
  compatibilityDate: "2025-07-15",
  css: ["~/assets/css/index.css"],
  devtools: { enabled: true },
  app: {
    head: {
      link: [
        {
          rel: "icon",
          type: "image/svg+xml",
          sizes: "any",
          href: "/favicon.svg?v=20260603",
        },
      ],
    },
  },
  runtimeConfig: {
    adminUsername:
      process.env.NUXT_ADMIN_USERNAME || process.env.ADMIN_USERNAME || "admin",
    adminPassword:
      process.env.NUXT_ADMIN_PASSWORD || process.env.ADMIN_PASSWORD || "",
    adminSessionSecret:
      process.env.NUXT_ADMIN_SESSION_SECRET ||
      process.env.ADMIN_SESSION_SECRET ||
      "",
    aiSummaryApiKey:
      process.env.NUXT_AI_SUMMARY_API_KEY ||
      process.env.AI_SUMMARY_API_KEY ||
      process.env.OPENAI_API_KEY ||
      "",
    aiSummaryEndpoint:
      process.env.NUXT_AI_SUMMARY_ENDPOINT ||
      process.env.AI_SUMMARY_ENDPOINT ||
      process.env.OPENAI_API_ENDPOINT ||
      "",
    notificationSmtpHost:
      process.env.NUXT_NOTIFICATION_SMTP_HOST ||
      process.env.NOTIFICATION_SMTP_HOST ||
      "",
    notificationSmtpPort:
      process.env.NUXT_NOTIFICATION_SMTP_PORT ||
      process.env.NOTIFICATION_SMTP_PORT ||
      "",
    notificationSmtpSecure:
      process.env.NUXT_NOTIFICATION_SMTP_SECURE ||
      process.env.NOTIFICATION_SMTP_SECURE ||
      "",
    notificationSmtpUser:
      process.env.NUXT_NOTIFICATION_SMTP_USER ||
      process.env.NOTIFICATION_SMTP_USER ||
      "",
    notificationSmtpPassword:
      process.env.NUXT_NOTIFICATION_SMTP_PASSWORD ||
      process.env.NOTIFICATION_SMTP_PASSWORD ||
      "",
    notificationEmailFrom:
      process.env.NUXT_NOTIFICATION_EMAIL_FROM ||
      process.env.NOTIFICATION_EMAIL_FROM ||
      "",
    notificationEmailTo:
      process.env.NUXT_NOTIFICATION_EMAIL_TO ||
      process.env.NOTIFICATION_EMAIL_TO ||
      "",
    public: {
      siteUrl:
        process.env.NUXT_PUBLIC_SITE_URL ||
        process.env.SITE_URL ||
        "http://localhost:3000",
      walineServerURL:
        process.env.NUXT_PUBLIC_WALINE_SERVER_URL || "http://localhost:8360",
    },
  },
  modules: [
    "@nuxt/icon",
    "@pinia/nuxt",
    "@nuxt/image",
    "@nuxt/content",
    "@nuxtjs/seo",
  ],
  site: {
    url: process.env.NUXT_PUBLIC_SITE_URL || process.env.SITE_URL,
    name: "ChankoBlog",
    description: "记录一些清醒的片刻，也收藏路过心上的风。",
    defaultLocale: "zh-CN",
  },
  seo: {
    automaticTwitterTags: false,
  },
  aiReady: false,
  skewProtection: false,
  robots: {
    sitemap: ["/sitemap.xml"],
    disallow: ["/admin", "/admin/**", "/api/admin", "/api/admin/**"],
    robotsEnabledValue:
      "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
    robotsDisabledValue: "noindex, nofollow",
    credits: false,
  },
  sitemap: {
    sources: ["/api/__sitemap__/urls"],
    exclude: ["/admin/**", "/api/admin/**"],
    credits: false,
    cacheMaxAgeSeconds: 900,
  },
  mdc: {
    highlight: {
      noApiRoute: true,
      theme: {
        default: "github-light",
        dark: "github-dark",
      },
      langs: [
        "bash",
        "css",
        "html",
        "js",
        "json",
        "md",
        "mdc",
        "ts",
        "tsx",
        "vue",
        "yaml",
      ],
    },
  },
  ogImage: {
    enabled: false,
  },
  icon: {
    serverBundle: {
      collections: ["lucide"],
    },
  },
  vite: {
    plugins: [
      {
        name: "chanko:css-sourcemap-compat",
        config(config) {
          const css = config.css;
          if (!css) return;

          // Normalize the legacy value supplied by Nuxt before Vite resolves its options.
          const legacyValue: unknown = Reflect.get(css, legacyCssSourcemapKey);
          if (typeof legacyValue !== "boolean") return;
          Reflect.deleteProperty(css, legacyCssSourcemapKey);

          const sourcemap = config.dev?.sourcemap;
          if (typeof sourcemap !== "boolean" && sourcemap?.css === undefined) {
            return { dev: { sourcemap: { css: legacyValue } } };
          }
        },
        configResolved(config) {
          // Tailwind 4.3 still reads the legacy key from the resolved config.
          Reflect.set(config.css, legacyCssSourcemapKey, config.dev.sourcemap.css);
        },
      },
      tailwindcss(),
    ],
    optimizeDeps: {
      include: ["fuse.js"],
    },
  },
  nitro: {
    // Serve managed media from disk so a build cannot keep serving renamed files.
    ignore: [fileURLToPath(new URL("./public/media/**", import.meta.url)).replaceAll("\\", "/")],
    storage: {
      aiSummary: {
        driver: "fs",
        base: ".data/ai-summary",
      },
    },
  },
});

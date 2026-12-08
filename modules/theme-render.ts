import { addRendererPlugin, createResolver, defineNuxtModule } from "@nuxt/kit";

export default defineNuxtModule({
  meta: { name: "theme-render" },
  setup: () => {
    const { resolve } = createResolver(import.meta.url);

    addRendererPlugin(resolve("./runtime/server/renderer"));
  },
});

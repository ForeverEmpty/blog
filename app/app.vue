<script setup lang="ts">
const appConfig = useAppConfig();
const unlockTarget = useArticleUnlock();
const clipboardFallback = useClipboardFallback();
const route = useRoute();
watch(() => route.fullPath, () => {
  unlockTarget.value = null;
  clipboardFallback.value = null;
});

useHead({
  htmlAttrs: {
    lang: appConfig.site.locale,
  },
  script: [
    {
      key: 'website-json-ld',
      type: 'application/ld+json',
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: appConfig.site.name,
        description: appConfig.site.description,
        url: useAbsoluteSiteUrl('/'),
        inLanguage: appConfig.site.locale,
        publisher: {
          '@type': 'Person',
          name: appConfig.site.author,
          url: useAbsoluteSiteUrl('/about'),
        },
        potentialAction: {
          '@type': 'SearchAction',
          target: `${useAbsoluteSiteUrl('/blog')}?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      }),
    },
  ],
});
</script>

<template>
  <NuxtLayout>
    <NuxtPage
      :transition="{
        name: 'page'
      }"
    />
  </NuxtLayout>
  <ArticleUnlockForm
    v-if="unlockTarget"
    :key="unlockTarget.path"
    :slug="unlockTarget.slug"
    :title="unlockTarget.title"
    :path="unlockTarget.path"
    @close="unlockTarget = null"
  />
  <LazyClipboardCopyDialog
    v-if="clipboardFallback !== null"
    :text="clipboardFallback"
    @close="clipboardFallback = null"
  />
</template>

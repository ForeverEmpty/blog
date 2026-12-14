<script setup lang="ts">
import { searchFilterExpression, useListQuery } from "~/composables/useListQuery";
import { toSelectOptions } from "~/utils/selectOptions";
import type { PublicArticleListItem } from "~~/server/utils/publicArticles";

const appConfig = useAppConfig();
const { searchContentItems } = useArticleSearch();
const route = useRoute();
const router = useRouter();
const { categories: selectedCategories, tags: selectedTags, search: freeSearchQuery, clearFilters, paginate } = useListQuery(["locked"]);
const searchInput = ref(freeSearchQuery.value);
watch(freeSearchQuery, value => { searchInput.value = value; });
const lockOptions = [
  { value: "", label: "全部状态" },
  { value: "false", label: "公开" },
  { value: "true", label: "已上锁" },
];
const lockFilter = computed(() => lockOptions.find(option => option.value === route.query.locked)?.value || "");

const applyFilter = (key: "category" | "tag" | "locked" | "q", value: string) => {
  const query = { ...route.query };
  delete query.page;
  if (key === "tag") delete query.tags;
  if (key === "q") delete query.search;
  if (value) query[key] = value;
  else delete query[key];
  return router.push({ query });
};
const resetFilters = () => {
  searchInput.value = "";
  return clearFilters();
};
const articleListPath = computed(() => freeSearchQuery.value ? "/api/blog?search=1" : "/api/blog");

const { data: articles } = await useAsyncData(() => `blog-list:${articleListPath.value}`, () =>
  $fetch<PublicArticleListItem[]>(articleListPath.value),
  {
    default: () => [],
  },
);

const publicArticles = computed(() => sortArticles(articles.value).filter(isPublicArticle));
const unlockTarget = useArticleUnlock();
onMounted(async () => {
  const path = route.query.unlock;
  if (typeof path !== "string" || !/^\/blog\/[a-z0-9-]+\/?(?:[?#]|$)/i.test(path)) return;

  const destination = router.resolve(path);
  const article = publicArticles.value.find(item => item.slug === destination.params.slug);
  const query = { ...route.query };
  delete query.unlock;
  const targetPath = destination.fullPath + (destination.hash ? "" : route.hash);
  await router.replace({ path: "/blog", query });
  if (article?.locked && router.currentRoute.value.path === "/blog") {
    unlockTarget.value = { slug: article.slug, title: article.title, path: targetPath };
  }
});
const filterOptions = (label: string, values: string[]) => [
  { value: "", label },
  ...toSelectOptions([...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "zh-CN"))),
];
const categoryOptions = computed(() => filterOptions("全部分类", publicArticles.value.map(item => item.category)));
const tagOptions = computed(() => filterOptions("全部标签", publicArticles.value.flatMap(item => item.tags)));
const structuredSearchQuery = computed(() => [
  freeSearchQuery.value,
  lockFilter.value && `locked=${lockFilter.value}`,
  ...selectedCategories.value.map((category) => searchFilterExpression("category", category)),
  ...selectedTags.value.map((tag) => searchFilterExpression("tag", tag)),
].filter(Boolean).join(" "));
const filteredArticles = computed(() => {
  const categories = selectedCategories.value;
  const tags = selectedTags.value;
  const candidates = publicArticles.value.filter(article =>
    (!categories.length || categories.includes(article.category)) &&
    (!tags.length || article.tags.some(tag => tags.includes(tag))) &&
    (!lockFilter.value || article.locked === (lockFilter.value === "true"))
  );
  return freeSearchQuery.value ? searchContentItems(candidates, freeSearchQuery.value) : candidates;
});
const isFiltered = computed(() => structuredSearchQuery.value.length > 0);
const pageSize = computed(() => appConfig.blogList.pageSize);
const { count: articleCount, currentPage, pageCount, startIndex, pageItems: paginatedArticles, setPage } = paginate(filteredArticles, pageSize);

useSiteSeo({
  title: appConfig.blogList.title,
  description: appConfig.blogList.description,
  path: '/blog',
  jsonLd: {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: appConfig.blogList.title,
    description: appConfig.blogList.description,
    url: useAbsoluteSiteUrl('/blog')
  },
});
</script>

<template>
  <section
    class="grid min-h-[calc(100vh-93px)] grid-cols-[minmax(112px,16vw)_minmax(0,1fr)] border-b border-line bg-paper max-[760px]:grid-cols-1"
    aria-labelledby="blog-list-title"
  >
      <aside
        class="border-r border-line px-(--space-3) py-(--space-6) text-muted max-[760px]:border-r-0 max-[760px]:border-b max-[760px]:px-(--space-2) max-[760px]:py-(--space-3)"
        aria-label="文章列表状态"
      >
        <div class="sticky top-32 grid gap-(--space-4) max-[760px]:static max-[760px]:grid-cols-[auto_1fr] max-[760px]:items-end">
          <p class="m-0 text-[13px] font-bold uppercase tracking-normal">
            {{ appConfig.blogList.eyebrow }}
          </p>
          <p class="m-0 font-display text-[88px] leading-none text-ink max-[760px]:justify-self-end max-[760px]:text-[56px]">
            {{ articleCount.toString().padStart(2, "0") }}
          </p>
        </div>
      </aside>

      <div class="px-[clamp(var(--space-3),6vw,var(--space-12))] py-(--space-8) max-[760px]:px-(--space-2) max-[760px]:py-(--space-6)">
        <div class="grid max-w-300 gap-(--space-8)">
          <div class="grid gap-(--space-3)">
            <h1
              id="blog-list-title"
              class="m-0 max-w-260 font-display text-[132px] font-normal leading-[0.95] tracking-normal text-ink text-pretty max-[1100px]:text-[88px] max-[520px]:text-[56px]"
            >
              {{ appConfig.blogList.title }}
            </h1>
            <p class="m-0 max-w-190 text-[22px] leading-[1.55] text-muted text-pretty max-[520px]:text-lg">
              {{ appConfig.blogList.description }}
            </p>
          </div>

          <form
            role="search"
            aria-label="文章筛选"
            class="grid gap-(--space-2) border-y border-line py-(--space-2)"
            @submit.prevent="applyFilter('q', searchInput.trim())"
          >
            <div class="grid grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))] items-end gap-(--space-2) max-[1200px]:grid-cols-2 max-[520px]:grid-cols-1">
              <div class="flex min-w-0 items-end gap-2">
                <label class="grid min-w-0 flex-1 gap-1 text-sm font-bold text-muted">
                  关键词
                  <input v-model="searchInput" type="search" placeholder="搜索文章" class="min-h-11 min-w-0 border border-line bg-paper px-3 text-ink outline-none focus:border-ink">
                </label>
                <AppButton type="submit" variant="solid" class="rounded-none" aria-label="搜索文章">
                  <Icon name="lucide:search" mode="svg" class="size-4" aria-hidden="true" />
                </AppButton>
              </div>
              <AppSelect
                label="分类" size="md" searchable search-placeholder="搜索分类"
                :options="categoryOptions" :model-value="selectedCategories.join('、')"
                @update:model-value="applyFilter('category', $event)"
              />
              <AppSelect
                label="标签" size="md" searchable search-placeholder="搜索标签"
                :options="tagOptions" :model-value="selectedTags.join('、')"
                @update:model-value="applyFilter('tag', $event)"
              />
              <AppSelect
                label="访问状态" size="md" :options="lockOptions" :model-value="lockFilter"
                @update:model-value="applyFilter('locked', $event)"
              />
            </div>
            <div v-if="isFiltered" class="flex items-center justify-between gap-2 text-sm font-bold text-muted">
              <span>找到 {{ articleCount }} 篇文章</span>
              <AppButton size="sm" class="rounded-none" @click="resetFilters">清除筛选</AppButton>
            </div>
          </form>

          <ArticleList
            v-if="filteredArticles.length > 0"
            :articles="paginatedArticles"
            label="文章列表"
            :start-index="startIndex"
            :search-query="structuredSearchQuery"
          />

          <AppPagination
            v-if="filteredArticles.length > 0"
            :page="currentPage"
            :page-count="pageCount"
            :total="articleCount"
            :page-size="pageSize"
            label="文章分页"
            @change="setPage"
          />

          <p v-else-if="isFiltered" role="status" class="m-0 py-(--space-4) text-muted">没有符合条件的文章，请调整筛选条件。</p>
          <div v-else class="grid border-t border-line" aria-label="文章列表空状态">
            <div
              class="group grid min-h-76 grid-cols-[minmax(0,1fr)_auto] items-end gap-(--space-4) border-b border-line px-(--space-2) py-(--space-6) transition-colors duration-300 ease-[cubic-bezier(.16,1,.3,1)] hover:bg-ink hover:text-paper max-[760px]:grid-cols-1"
            >
              <div class="grid max-w-190 gap-(--space-2)">
                <p class="m-0 text-[13px] font-bold uppercase tracking-normal text-muted transition-colors duration-200 group-hover:text-paper">
                  {{ appConfig.blogList.emptyKicker }}
                </p>
                <h2 class="m-0 font-display text-[72px] font-normal leading-[0.95] tracking-normal text-pretty max-[1100px]:text-[56px] max-[520px]:text-[36px]">
                  {{ appConfig.blogList.emptyTitle }}
                </h2>
                <p class="m-0 text-lg leading-[1.6] text-muted text-pretty transition-colors duration-200 group-hover:text-paper">
                  {{ appConfig.blogList.emptyDescription }}
                </p>
              </div>

              <AppLinkButton :href="appConfig.blogList.homeAction.href" variant="outline">
                {{ appConfig.blogList.homeAction.label }}
              </AppLinkButton>
            </div>
          </div>

          <div class="grid grid-cols-[minmax(0,1fr)_minmax(240px,360px)] gap-(--space-4) max-[900px]:grid-cols-1">
            <p class="m-0 max-w-170 text-lg leading-[1.6] text-muted text-pretty">
              {{ appConfig.blogList.integrationDescription }}
            </p>
            <ul class="m-0 grid list-none gap-(--space-1) p-0 text-sm font-bold uppercase tracking-normal text-muted">
              <li
                v-for="item in appConfig.blogList.integrationItems"
                :key="item"
                class="border-b border-line py-(--space-1)"
              >
                {{ item }}
              </li>
            </ul>
          </div>
        </div>
      </div>
  </section>
</template>

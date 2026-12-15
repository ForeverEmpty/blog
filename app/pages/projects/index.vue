<script setup lang="ts">
import ProjectListItem from "~/components/ProjectListItem.vue";
import { queryValueList, searchFilterExpression, useListQuery } from "~/composables/useListQuery";
import type { ProjectListEntry } from "~/types/project";
import { toListFilterOptions, type ListFilterField } from "~/utils/selectOptions";

const appConfig = useAppConfig();
const route = useRoute();
const { getSearchHighlightTerms, searchContentItems } = useArticleSearch();
const { categories: selectedCategories, tags: selectedTags, search: freeSearchQuery, setFilter, matchesTaxonomy, clearFilters, paginate } = useListQuery(["status"]);
const { data: projectItems } = await useAsyncData("projects-list", () =>
  $fetch<ProjectListEntry[]>("/api/projects"),
  {
    default: () => (appConfig.projects.items ?? []) as ProjectListEntry[],
  },
);
const projects = computed(() => projectItems.value);
const selectedStatuses = computed(() => queryValueList(route.query.status));
const filters = computed<ListFilterField<"category" | "tag" | "status">[]>(() => [
  { key: "category", label: "分类", value: selectedCategories.value.join("、"), searchable: true,
    options: toListFilterOptions("全部分类", projects.value.map(item => item.category)) },
  { key: "tag", label: "标签", value: selectedTags.value.join("、"), searchable: true,
    options: toListFilterOptions("全部标签", projects.value.flatMap(item => item.tags)) },
  { key: "status", label: "项目状态", value: selectedStatuses.value.join("、"),
    options: toListFilterOptions("全部状态", projects.value.map(item => item.status)) },
]);
const structuredSearchQuery = computed(() => [
  freeSearchQuery.value,
  ...selectedCategories.value.map((category) => searchFilterExpression("category", category)),
  ...selectedTags.value.map((tag) => searchFilterExpression("tag", tag)),
  ...selectedStatuses.value.map((status) => searchFilterExpression("status", status)),
].filter(Boolean).join(" "));
const filteredProjects = computed(() => {
  const statuses = selectedStatuses.value;
  const candidates = projects.value.filter(project => matchesTaxonomy(project) &&
    (!statuses.length || statuses.includes(project.status)));

  return freeSearchQuery.value
    ? searchContentItems(candidates.map((project) => ({
      ...project,
      type: "project" as const,
      pinned: project.featured,
      published: !project.hidden,
    })), freeSearchQuery.value)
    : candidates;
});
const isFiltered = computed(() => structuredSearchQuery.value.length > 0);
const highlightTerms = computed(() => getSearchHighlightTerms(structuredSearchQuery.value));
const pageSize = computed(() => appConfig.projects.pageSize);
const { count: projectCount, currentPage, pageCount, startIndex: projectStartIndex, pageItems: paginatedProjects, setPage } = paginate(filteredProjects, pageSize);

useSiteSeo({
  title: appConfig.projects.title,
  description: appConfig.projects.description,
  path: '/projects',
  jsonLd: {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: appConfig.projects.title,
    description: appConfig.projects.description,
    url: useAbsoluteSiteUrl('/projects')
  },
});
</script>

<template>
  <section
    class="grid min-h-[calc(100vh-93px)] grid-cols-[minmax(112px,16vw)_minmax(0,1fr)] border-b border-line bg-paper max-[760px]:grid-cols-1"
    aria-labelledby="projects-title"
  >
      <aside
        class="border-r border-line px-(--space-3) py-(--space-6) text-muted max-[760px]:border-r-0 max-[760px]:border-b max-[760px]:px-(--space-2) max-[760px]:py-(--space-3)"
        aria-label="项目状态"
      >
        <div class="sticky top-32 grid gap-(--space-4) max-[760px]:static max-[760px]:grid-cols-[auto_1fr] max-[760px]:items-end">
          <p class="m-0 text-[13px] font-bold uppercase tracking-normal">
            {{ appConfig.projects.eyebrow }}
          </p>
          <p class="m-0 font-display text-[88px] leading-none text-ink max-[760px]:justify-self-end max-[760px]:text-[56px]">
            {{ projectCount.toString().padStart(2, "0") }}
          </p>
        </div>
      </aside>

      <div class="px-[clamp(var(--space-3),6vw,var(--space-12))] py-(--space-8) max-[760px]:px-(--space-2) max-[760px]:py-(--space-6)">
        <div class="grid max-w-300 gap-(--space-8)">
          <div class="grid gap-(--space-3)">
            <h1
              id="projects-title"
              class="m-0 max-w-260 font-display text-[132px] font-normal leading-[0.95] tracking-normal text-ink text-pretty max-[1100px]:text-[88px] max-[520px]:text-[56px]"
            >
              {{ appConfig.projects.title }}
            </h1>
            <p class="m-0 max-w-190 text-[22px] leading-[1.55] text-muted text-pretty max-[520px]:text-lg">
              {{ appConfig.projects.description }}
            </p>
          </div>

          <ListFilterBar
            label="项目筛选"
            search-label="搜索项目"
            :search="freeSearchQuery"
            :filters="filters"
            :result-text="isFiltered ? `找到 ${projectCount} 个项目` : undefined"
            @search="setFilter('q', $event)"
            @filter="setFilter"
            @clear="clearFilters"
          />

          <div
            v-if="filteredProjects.length > 0"
            class="grid border-t border-line px-(--space-2)"
            aria-label="项目列表"
          >
            <ProjectListItem
              v-for="(project, index) in paginatedProjects"
              :key="project.name"
              :project="project"
              :position="projectStartIndex + index + 1"
              :highlight-terms="highlightTerms"
              @filter="setFilter"
            />
          </div>

          <AppPagination
            v-if="filteredProjects.length > 0"
            :page="currentPage"
            :page-count="pageCount"
            :total="projectCount"
            :page-size="pageSize"
            label="项目分页"
            @change="setPage"
          />

          <p v-else-if="isFiltered" role="status" class="m-0 py-(--space-4) text-muted">没有符合条件的项目，请调整筛选条件。</p>
          <div
            v-else
            class="grid border-t border-line"
            aria-label="项目列表空状态"
          >
            <div class="group grid min-h-76 grid-cols-[minmax(0,1fr)_auto] items-end gap-(--space-4) border-b border-line px-(--space-2) py-(--space-6) transition-colors duration-300 ease-[cubic-bezier(.16,1,.3,1)] hover:bg-ink hover:text-paper max-[760px]:grid-cols-1">
              <div class="grid max-w-190 gap-(--space-2)">
                <p class="m-0 text-[13px] font-bold uppercase tracking-normal text-muted transition-colors duration-200 group-hover:text-paper">
                  {{ appConfig.projects.emptyKicker }}
                </p>
                <h2 class="m-0 font-display text-[72px] font-normal leading-[0.95] tracking-normal text-pretty max-[1100px]:text-[56px] max-[520px]:text-[36px]">
                  {{ appConfig.projects.emptyTitle }}
                </h2>
                <p class="m-0 text-lg leading-[1.6] text-muted text-pretty transition-colors duration-200 group-hover:text-paper">
                  {{ appConfig.projects.emptyDescription }}
                </p>
              </div>

              <AppLinkButton :href="appConfig.projects.primaryAction.href" variant="outline">
                {{ appConfig.projects.primaryAction.label }}
              </AppLinkButton>
            </div>
          </div>

          <div class="grid grid-cols-[minmax(0,1fr)_minmax(240px,360px)] gap-(--space-4) max-[900px]:grid-cols-1">
            <p class="m-0 max-w-170 text-lg leading-[1.6] text-muted text-pretty">
              {{ appConfig.projects.integrationDescription }}
            </p>
            <ul class="m-0 grid list-none gap-(--space-1) p-0 text-sm font-bold uppercase tracking-normal text-muted">
              <li
                v-for="item in appConfig.projects.integrationItems"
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

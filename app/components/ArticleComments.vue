<script setup lang="ts">
import { getHttpErrorStatus } from "~~/shared/utils/httpError";
import type { WalineInitOptions, WalineInstance } from "@waline/client";
import { enhanceWalineEditors } from "~/utils/walineEditors";
import { commentImageFormats, commentImageTypes, maxCommentImageBytes, maxCommentImageMiB, maxCommentLength } from "~~/shared/utils/commentLimits";

const props = defineProps<{
  slug: string;
}>();

type CommentConfig = {
  enabled?: boolean;
  provider?: string;
  waline?: {
    serverURL?: string;
    lang?: string;
    pageSize?: number;
    wordLimit?: number | [number, number];
    login?: WalineInitOptions["login"];
    commentSorting?: WalineInitOptions["commentSorting"];
    meta?: WalineInitOptions["meta"];
    requiredMeta?: WalineInitOptions["requiredMeta"];
  };
};

const appConfig = useAppConfig() as unknown as {
  comments?: CommentConfig;
};
const runtimeConfig = useRuntimeConfig();

const walineRoot = ref<HTMLElement | null>(null);
const nearViewport = useNearViewport(walineRoot);
const isLoading = ref(false);
const loadError = ref("");
const uploadingImages = ref(0);
const editorId = useId();

const commentsConfig = computed(() => appConfig.comments || {});
const walineConfig = computed(() => commentsConfig.value.waline || {});
const serverURL = computed(() => (
  String(runtimeConfig.public.walineServerURL || walineConfig.value.serverURL || "").trim()
));
const isWalineEnabled = computed(() => (
  commentsConfig.value.enabled !== false &&
  commentsConfig.value.provider === "waline" &&
  serverURL.value.length > 0
));

const uploadImage = async (file: File, slug: string, signal: AbortSignal) => {
  if (!file.size) throw new Error("图片文件为空。");
  if (file.size > maxCommentImageBytes) throw new Error(`单张图片不能超过 ${maxCommentImageMiB} MB。`);
  if (file.type && !commentImageTypes.some(type => type === file.type)) {
    throw new Error(`请选择 ${commentImageFormats} 图片。`);
  }

  uploadingImages.value += 1;
  try {
    const { url } = await $fetch<{ url: string }>(`/api/blog/${encodeURIComponent(slug)}/comment-images`, {
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body: file,
      signal,
      timeout: 30_000,
      retry: 0,
    });
    return new URL(url, window.location.origin).href;
  } catch (error) {
    // The old Waline editor is being removed during navigation.
    if (signal.aborted) return "";
    const response = error as { data?: { data?: { message?: string } } } | null;
    throw new Error(response?.data?.data?.message || (getHttpErrorStatus(error) === 413
      ? "图片超过服务器允许的上传大小。"
      : "图片上传失败，请稍后重试。"));
  } finally {
    if (!signal.aborted) uploadingImages.value -= 1;
  }
};

watch([walineRoot, serverURL, () => props.slug, isWalineEnabled, nearViewport], async ([root, url, slug, enabled, visible], _, onCleanup) => {
  if (!import.meta.client || !root || !enabled || !visible) return;

  const uploads = new AbortController();
  let widget: WalineInstance | null = null;
  let cleanupEditors: (() => void) | undefined;
  onCleanup(() => {
    uploads.abort();
    cleanupEditors?.();
    widget?.destroy();
  });

  isLoading.value = true;
  loadError.value = "";
  uploadingImages.value = 0;

  try {
    const [{ init }] = await Promise.all([
      import("@waline/client"),
      import("@waline/client/waline.css"),
    ]);
    if (uploads.signal.aborted) return;
    widget = init({
      el: root,
      serverURL: url,
      path: `/blog/${slug}`,
      lang: walineConfig.value.lang || "zh-CN",
      pageSize: walineConfig.value.pageSize || 10,
      wordLimit: walineConfig.value.wordLimit ?? maxCommentLength,
      login: walineConfig.value.login || "enable",
      commentSorting: walineConfig.value.commentSorting || "latest",
      meta: walineConfig.value.meta || ["nick", "mail", "link"],
      requiredMeta: walineConfig.value.requiredMeta || ["nick", "mail"],
      dark: "html[data-theme='dark']",
      comment: true,
      pageview: false,
      search: false,
      imageUploader: (file) => uploadImage(file, slug, uploads.signal),
      locale: {
        placeholder: "写下你的想法",
        sofa: "还没有评论。",
        submit: "发布评论",
        uploadImage: "上传图片",
      },
    });
    if (!widget) throw new Error("Waline did not mount");
    cleanupEditors = enhanceWalineEditors(root, editorId);
  } catch {
    if (!uploads.signal.aborted) loadError.value = "Waline 评论加载失败，请确认本地评论服务已经启动。";
  } finally {
    if (!uploads.signal.aborted) isLoading.value = false;
  }
}, { flush: "post" });
</script>

<template>
  <section
    class="article-comments grid min-w-0 max-w-190 gap-(--space-4) border-y border-line py-(--space-4)"
    aria-labelledby="article-comments-title"
  >
    <header class="grid gap-(--space-1)">
      <p class="m-0 text-[13px] font-bold uppercase tracking-normal text-muted">
        Comments / Waline
      </p>
      <h2
        id="article-comments-title"
        class="m-0 font-display text-[56px] font-normal leading-none text-ink max-[520px]:text-[38px]"
      >
        评论
      </h2>
    </header>

    <div
      v-if="!isWalineEnabled"
      class="grid min-h-28 place-items-center border border-line bg-code-surface p-(--space-3) text-center text-muted"
    >
      <p class="m-0 text-sm font-bold">
        评论系统未启用，请配置 Waline 服务地址。
      </p>
    </div>

    <div
      v-else
      class="grid min-w-0 gap-(--space-2)"
    >
      <p v-if="nearViewport && !isLoading && !loadError" class="m-0 text-sm leading-relaxed text-muted">
        可选取、粘贴或拖入图片，单张最多 {{ maxCommentImageMiB }} MB。
      </p>
      <p v-if="uploadingImages > 0" class="m-0 text-sm text-muted" role="status">正在上传图片…</p>
      <div
        ref="walineRoot"
        class="article-comments__waline"
        :class="{ 'min-h-28': !nearViewport || isLoading }"
      />
      <p
        v-if="isLoading"
        class="m-0 text-sm font-bold text-muted"
        role="status"
      >
        评论加载中
      </p>
      <p
        v-if="loadError"
        class="m-0 border border-line bg-code-surface p-(--space-2) text-sm font-bold text-muted"
        role="alert"
      >
        {{ loadError }}
      </p>
    </div>
  </section>
</template>

<style>
.article-comments {
  --waline-font-size: 16px;
  --waline-theme-color: var(--ink);
  --waline-active-color: color-mix(in oklch, var(--ink), var(--paper) 18%);
  --waline-color: var(--ink);
  --waline-info-color: var(--muted);
  --waline-placeholder-color: var(--quiet);
  --waline-bg-color: var(--paper);
  --waline-bg-color-light: var(--code-surface);
  --waline-bg-color-hover: color-mix(in oklch, var(--paper), var(--ink) 7%);
  --waline-border-color: var(--line);
  --waline-avatar-size: 38px;
  --waline-disable-bg-color: var(--code-surface);
  --waline-disable-color: var(--quiet);
  --waline-info-bg-color: var(--code-surface);
  --waline-dark-grey: var(--muted);
  --waline-light-grey: var(--quiet);
  --waline-badge-color: var(--muted);
  --waline-bq-color: var(--line);
  --waline-avatar-radius: var(--radius-sm);
  --waline-box-shadow: none;
  container-type: inline-size;
  isolation: isolate;
}

.article-comments__waline {
  min-width: 0;
  font-family: inherit;
  color: var(--ink);
}

.article-comments__waline [data-waline] {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-3);
}

.article-comments__waline .wl-panel {
  position: relative;
  z-index: 2;
  min-inline-size: 0;
  margin: 0;
  overflow: visible;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--paper);
  box-shadow: none;
}

.article-comments__waline .wl-header {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  border-bottom: 1px solid var(--line);
  background: var(--code-surface);
}

.article-comments__waline .wl-header-item {
  inline-size: auto;
  min-width: 0;
}

.article-comments__waline .wl-header-item:not(:last-child) {
  border-inline-end: 1px solid var(--line);
}

.article-comments__waline .wl-input {
  min-inline-size: 0;
  height: 44px;
  padding: 0 14px;
  border: 0;
  background: transparent;
  color: var(--ink);
  font-family: inherit;
  font-size: 14px;
  font-weight: 700;
}

.article-comments__waline .wl-input:focus {
  background: color-mix(in oklch, var(--paper), var(--ink) 4%);
  box-shadow: inset 0 0 0 1px var(--ink);
}

.article-comments__waline .wl-editor {
  display: block;
  inline-size: calc(100% - 1rem);
  min-inline-size: 0;
  min-height: 150px;
  max-height: clamp(180px, 42dvh, 340px);
  field-sizing: content;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  resize: none;
  scrollbar-width: thin;
  scrollbar-color: var(--muted) var(--paper);
  scrollbar-gutter: stable;
  margin-inline: .5rem;
  padding: 16px;
  border: 0;
  background: var(--paper);
  color: var(--ink);
  font-family: inherit;
  font-size: 16px;
  line-height: 1.75;
  transition-property: background-color, box-shadow;
}

.article-comments__waline .wl-editor:focus {
  box-shadow: inset 0 0 0 1px var(--ink);
}

.article-comments__waline [data-comment-upload]:focus-visible {
  outline: 2px solid var(--ink);
  outline-offset: 3px;
}

.article-comments__waline .wl-editor::placeholder,
.article-comments__waline .wl-input::placeholder {
  color: var(--quiet);
}

.article-comments__waline .wl-footer {
  position: relative;
  z-index: 3;
  border-top: 1px solid var(--line);
  background: var(--code-surface);
}

.article-comments__waline .wl-actions,
.article-comments__waline .wl-preview,
.article-comments__waline .wl-gif-popup,
.article-comments__waline .wl-emoji-popup {
  color: var(--muted);
}

.article-comments__waline .wl-gif-popup,
.article-comments__waline .wl-emoji-popup {
  z-index: 40;
  max-width: min(526px, calc(100vw - var(--space-4)));
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--paper);
  box-shadow: 0 18px 48px color-mix(in oklch, var(--ink), transparent 78%);
}

.article-comments__waline .wl-info {
  color: var(--muted);
  font-size: 13px;
  font-weight: 700;
}

.article-comments__waline .wl-btn {
  min-height: 34px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--paper);
  color: var(--ink);
  font-family: inherit;
  font-weight: 700;
  transition-duration: 160ms;
  transition-property: background-color, border-color, color;
  transition-timing-function: cubic-bezier(.2, .8, .2, 1);
}

.article-comments__waline .wl-btn:hover,
.article-comments__waline .wl-btn:active {
  background: var(--ink);
  border-color: var(--ink);
  color: var(--paper);
}

.article-comments__waline .wl-btn.primary {
  background: var(--ink);
  border-color: var(--ink);
  color: var(--paper);
}

.article-comments__waline .wl-btn.primary:hover,
.article-comments__waline .wl-btn.primary:active {
  background: var(--button-active);
  border-color: var(--button-active);
  color: var(--button-active-text);
}

.article-comments__waline .wl-meta-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  margin: 0;
  padding-block: 0;
  border-bottom: 1px solid var(--line);
}

.article-comments__waline .wl-count {
  color: var(--ink);
  font-family: var(--font-code);
  font-size: 13px;
  font-weight: 700;
  text-transform: uppercase;
}

.article-comments__waline .wl-num {
  color: var(--ink);
}

.article-comments__waline .wl-sort {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.article-comments__waline .wl-sort li {
  margin: 0;
  padding: 5px 9px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
}

.article-comments__waline .wl-sort li:hover,
.article-comments__waline .wl-sort li.active {
  background: var(--ink);
  border-color: var(--ink);
  color: var(--paper);
}

.article-comments__waline .wl-cards {
  display: grid;
  gap: var(--space-2);
}

.article-comments__waline .wl-card {
  min-width: 0;
  margin: 0;
  padding: var(--space-2) 0;
  border-bottom: 1px solid var(--line);
}

.article-comments__waline .wl-card:last-child {
  border-bottom: 0;
}

.article-comments__waline .wl-card-item {
  gap: 12px;
}

.article-comments__waline .wl-user img,
.article-comments__waline .wl-user .wl-avatar {
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--code-surface);
}

.article-comments__waline .wl-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  overflow-wrap: anywhere;
}

.article-comments__waline .wl-nick {
  color: var(--ink);
  font-weight: 800;
  text-decoration: none;
}

.article-comments__waline .wl-time,
.article-comments__waline .wl-meta {
  color: var(--muted);
  font-family: var(--font-code);
  font-size: 12px;
}

.article-comments__waline .wl-badge {
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--code-surface);
  color: var(--muted);
  font-size: 11px;
  font-weight: 700;
}

.article-comments__waline .wl-comment-actions button,
.article-comments__waline .wl-delete,
.article-comments__waline .wl-edit,
.article-comments__waline .wl-like,
.article-comments__waline .wl-reply {
  color: var(--muted);
}

.article-comments__waline .wl-comment-actions button:hover,
.article-comments__waline .wl-delete:hover,
.article-comments__waline .wl-edit:hover,
.article-comments__waline .wl-like:hover,
.article-comments__waline .wl-reply:hover,
.article-comments__waline .wl-reply.active {
  color: var(--ink);
}

.article-comments__waline .wl-content {
  min-width: 0;
  color: var(--ink);
  font-size: 16px;
  line-height: 1.75;
  overflow-wrap: anywhere;
}

.article-comments__waline .wl-content p {
  margin: 8px 0;
}

.article-comments__waline .wl-content a {
  color: var(--ink);
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 4px;
}

.article-comments__waline .wl-content code {
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--code-surface);
  color: var(--code-text);
  font-family: var(--font-code);
  font-size: .9em;
}

.article-comments__waline .wl-content pre,
.article-comments__waline .wl-quote {
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--code-surface);
}

.article-comments__waline .wl-content img:not(.wl-emoji) {
  max-inline-size: 100%;
  max-block-size: min(68vh, 540px);
  object-fit: contain;
}

.article-comments__waline .wl-empty,
.article-comments__waline .wl-loading,
.article-comments__waline .wl-operation,
.article-comments__waline .wl-power {
  color: var(--muted);
  font-size: 13px;
  font-weight: 700;
}

.article-comments__waline .wl-power a {
  color: var(--ink);
  text-decoration: underline;
  text-underline-offset: 4px;
}

.article-comments__waline [data-waline] ol {
  list-style: decimal;
  padding-left: var(--space-3);
}

.article-comments__waline [data-waline] ul {
  list-style: disc;
  padding-left: var(--space-3);
}

@media (max-width: 580px) {
  .article-comments__waline .wl-header {
    grid-template-columns: 1fr;
  }

  .article-comments__waline .wl-header-item:not(:last-child) {
    border-inline-end: 0;
    border-bottom: 1px solid var(--line);
  }

  .article-comments__waline .wl-meta-head {
    align-items: flex-start;
    flex-direction: column;
  }

  .article-comments__waline .wl-editor {
    min-height: 132px;
  }
}
</style>

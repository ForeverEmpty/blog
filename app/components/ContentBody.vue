<script setup lang="ts">
import {
  LazyCodeGroup, LazyColorText, LazyContentMusic, LazyContentVideo, LazyDanger, LazyDocCallout, LazyLinkCard, LazyNormal,
  LazyProseCode, LazyProseH1, LazyProseH2, LazyProseH3, LazyProseH4, LazyProseH5, LazyProseH6,
  LazyProseImg, LazyProsePre, LazyProseTable, LazySensitiveImage, LazySpoilerText, LazySuccess, LazyTextTooltip, LazyTip, LazyWarning
} from '#components'

defineProps<{
  value: Record<string, any>
}>()

const contentComponents = {
  pre: LazyProsePre,
  table: LazyProseTable,
  code: LazyProseCode,
  h1: LazyProseH1,
  h2: LazyProseH2,
  h3: LazyProseH3,
  h4: LazyProseH4,
  h5: LazyProseH5,
  h6: LazyProseH6,
  img: LazyProseImg,
  'code-group': LazyCodeGroup,
  'color-text': LazyColorText,
  'content-music': LazyContentMusic,
  'content-video': LazyContentVideo,
  'doc-callout': LazyDocCallout,
  'link-card': LazyLinkCard,
  'sensitive-image': LazySensitiveImage,
  'spoiler-text': LazySpoilerText,
  'text-tooltip': LazyTextTooltip,
  danger: LazyDanger,
  normal: LazyNormal,
  success: LazySuccess,
  tip: LazyTip,
  warning: LazyWarning
}
</script>

<template>
  <ContentRenderer
    :value="value"
    :components="contentComponents"
    data-content-body
    class="relative min-h-0 min-w-0 max-w-190 border-t border-line pt-(--space-6) text-[19px] leading-[1.8] text-ink text-pretty [&_a]:font-bold [&_a]:underline [&_a]:underline-offset-4 [&_blockquote]:my-(--space-4) [&_blockquote]:border-l-2 [&_blockquote]:border-line [&_blockquote]:pl-(--space-3) [&_blockquote]:text-muted [&_del]:text-muted [&_hr]:my-(--space-6) [&_hr]:border-0 [&_hr]:border-t [&_hr]:border-line [&_img]:my-(--space-4) [&_img]:max-w-full [&_img]:border [&_img]:border-line [&_li]:my-(--space-1) [&_ol]:list-decimal [&_ol]:pl-(--space-3) [&_p]:my-(--space-2) [&_strong]:font-bold [&_ul]:list-disc [&_ul]:pl-(--space-3) max-[520px]:text-lg"
  />
</template>

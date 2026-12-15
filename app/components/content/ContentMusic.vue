<script setup lang="ts">
import { normalizeMediaUrl } from '~~/shared/utils/mediaUrl'
import { musicProviders, parseMusicSource } from '~~/shared/utils/musicSource'

const props = defineProps<{ src?: string, title?: string, cover?: string }>()

const figure = ref<HTMLElement | null>(null)
const details = shallowRef<{ title: string, cover?: string }>()
const failedCover = ref<string>()
const source = computed(() => parseMusicSource(props.src ?? ''))
const provider = computed(() => {
  const current = source.value
  if (current?.kind === 'short') return musicProviders[current.provider]
  if (current?.kind === 'qq' || current?.kind === 'netease') return musicProviders[current.kind]
})
const customTitle = computed(() => props.title?.trim())
const customCover = computed(() => normalizeMediaUrl(props.cover))
const label = computed(() => customTitle.value || details.value?.title || provider.value || '音乐')
const coverUrl = computed(() => customCover.value || details.value?.cover)
const needsDetails = computed(() => Boolean(provider.value && (!customTitle.value || !customCover.value)))
const canPlay = computed(() => source.value && source.value.kind !== 'link')
const audio = ref<HTMLAudioElement | null>(null)
const playing = ref(false)
const loading = ref(false)
const duration = ref(0)
const position = ref(0)
const volume = ref(1)
const muted = ref(false)
const progress = computed(() => duration.value ? position.value / duration.value : 0)
const message = ref('')
let pending: AbortController | undefined

const formatTime = (seconds: number) => {
  const whole = Math.floor(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

const syncPlayback = () => {
  const player = audio.value
  if (!player) return

  playing.value = !player.paused && !player.ended
  duration.value = Number.isFinite(player.duration) ? player.duration : 0
  position.value = player.currentTime
}

const syncVolume = () => {
  if (!audio.value) return
  volume.value = audio.value.volume
  muted.value = audio.value.muted
}

const setPosition = (event: Event) => {
  if (audio.value && duration.value) audio.value.currentTime = (event.target as HTMLInputElement).valueAsNumber
}

const setVolume = (event: Event) => {
  if (!audio.value) return
  audio.value.volume = (event.target as HTMLInputElement).valueAsNumber
  audio.value.muted = false
  syncVolume()
}

const toggleMute = () => {
  if (!audio.value) return
  if (audio.value.volume === 0) {
    audio.value.volume = 1
    audio.value.muted = false
  } else {
    audio.value.muted = !audio.value.muted
  }
  syncVolume()
}

const playbackFailed = () => {
  if (!audio.value?.error) return
  playing.value = false
  message.value = '音频暂时无法播放。'
}

const togglePlayback = async () => {
  const player = audio.value
  const track = source.value
  if (!player || !track || track.kind === 'link' || loading.value) return
  if (!player.paused) {
    player.pause()
    return
  }

  const controller = new AbortController()
  pending = controller
  loading.value = true
  message.value = ''
  try {
    if (!player.getAttribute('src') || player.error) {
      if (track.kind === 'audio') {
        player.src = track.url
      } else {
        const stream = await $fetch('/api/music/resolve', { method: 'POST', body: { url: track.url }, signal: controller.signal })
        if (controller.signal.aborted) return
        if (!('url' in stream) || !stream.url) throw new Error('Missing music stream')
        player.src = stream.url
      }
    }
    await player.play()
  } catch (error) {
    if (controller.signal.aborted) return
    message.value = error instanceof DOMException && error.name === 'NotAllowedError'
      ? '音频已加载，请再点击一次播放。'
      : '暂时无法播放此音频。'
  } finally {
    if (pending === controller) {
      pending = undefined
      loading.value = false
    }
  }
}

const resetPlayback = () => {
  pending?.abort()
  pending = undefined
  loading.value = false
  playing.value = false
  duration.value = 0
  position.value = 0
  message.value = ''
  const player = audio.value
  if (player?.hasAttribute('src')) {
    player.pause()
    player.removeAttribute('src')
    player.load()
  }
}

watch(() => props.src, () => {
  details.value = undefined
  failedCover.value = undefined
  resetPlayback()
})

watch([figure, () => source.value?.url, needsDetails], ([element, url, needed], _, onCleanup) => {
  if (!element || !url || !needed) return

  const controller = new AbortController()
  const { signal } = controller
  const loadDetails = async () => {
    try {
      const result = await $fetch('/api/music/resolve', { method: 'POST', body: { url, details: true }, signal })
      if (signal.aborted || !('title' in result) || typeof result.title !== 'string') return
      details.value = { title: result.title, cover: 'cover' in result ? result.cover : undefined }
    } catch {
      // The player remains usable when a provider does not return metadata.
    }
  }
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting) return
    observer.disconnect()
    void loadDetails()
  })
  observer.observe(element)
  onCleanup(() => {
    observer.disconnect()
    controller.abort()
  })
}, { flush: 'post' })
onBeforeUnmount(resetPlayback)
</script>

<template>
  <figure ref="figure" class="my-(--space-4) min-w-0 border border-line bg-code-surface p-(--space-2) text-sm" :aria-label="label">
    <figcaption class="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div class="flex min-w-36 flex-1 items-center gap-3">
        <span class="grid size-14 shrink-0 place-items-center overflow-hidden border border-line bg-paper text-muted">
          <img
            v-if="coverUrl && coverUrl !== failedCover"
            :key="coverUrl"
            :src="coverUrl"
            alt=""
            loading="lazy"
            decoding="async"
            referrerpolicy="no-referrer"
            class="m-0! size-full border-0! object-cover"
            @error="failedCover = coverUrl"
          >
          <Icon v-else name="lucide:music-2" mode="svg" class="size-5" aria-hidden="true" />
        </span>
        <div class="min-w-0">
          <strong class="block wrap-anywhere text-base leading-snug text-ink">{{ label }}</strong>
          <span v-if="provider && label !== provider" class="block text-xs text-muted">{{ provider }}</span>
        </div>
      </div>
      <AppButton
        v-if="source"
        :href="source.url"
        variant="text"
        size="xs"
        class="ms-auto rounded-none"
        target="_blank"
        rel="noopener noreferrer"
      >打开原链接<Icon name="lucide:arrow-up-right" mode="svg" class="size-3.5" aria-hidden="true" /></AppButton>
    </figcaption>

    <div v-if="canPlay" class="mt-3 flex flex-wrap items-center gap-2">
      <AppButton
        variant="outline"
        size="sm"
        class="w-9 shrink-0 rounded-none"
        :aria-label="playing ? '暂停' : '播放'"
        :loading="loading"
        @click="togglePlayback"
      >
        <Icon v-if="!loading" :name="playing ? 'lucide:pause' : 'lucide:play'" mode="svg" class="size-4" aria-hidden="true" />
      </AppButton>
      <span class="font-mono text-xs tabular-nums text-muted">{{ formatTime(position) }}</span>
      <input
        type="range"
        class="music-range min-w-12 flex-1"
        min="0"
        :max="duration || 1"
        step="any"
        :value="position"
        :disabled="!duration"
        :style="{ '--range-fill': `${progress * 100}%` }"
        aria-label="播放进度"
        :aria-valuetext="formatTime(position)"
        @input="setPosition"
      >
      <span class="font-mono text-xs tabular-nums text-muted">{{ formatTime(duration) }}</span>
      <div class="flex items-center gap-2">
        <AppButton
          variant="text"
          size="xs"
          class="rounded-none"
          :aria-label="muted || !volume ? '恢复声音' : '静音'"
          @click="toggleMute"
        >
          <Icon :name="muted || !volume ? 'lucide:volume-x' : 'lucide:volume-2'" mode="svg" class="size-4" aria-hidden="true" />
        </AppButton>
        <input
          type="range"
          class="music-range w-14"
          min="0"
          max="1"
          step="0.05"
          :value="muted ? 0 : volume"
          :style="{ '--range-fill': `${(muted ? 0 : volume) * 100}%` }"
          aria-label="音量"
          @input="setVolume"
        >
      </div>
    </div>

    <p v-if="message || !canPlay" role="status" class="text-muted">
      {{ message || (source ? '此链接暂不支持站内播放。' : '请输入有效的音乐链接。') }}
    </p>

    <audio
      ref="audio"
      preload="none"
      class="hidden"
      @play="syncPlayback"
      @pause="syncPlayback"
      @ended="syncPlayback"
      @durationchange="syncPlayback"
      @timeupdate="syncPlayback"
      @volumechange="syncVolume"
      @error="playbackFailed"
    />
  </figure>
</template>

<style scoped>
.music-range {
  --range-track: linear-gradient(to right, currentColor var(--range-fill, 0%), var(--line) var(--range-fill, 0%));
  appearance: none;
  height: 1.5rem;
  cursor: pointer;
  color: var(--ink);
}

.music-range:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}

.music-range:disabled {
  cursor: default;
  color: var(--muted);
}

.music-range::-webkit-slider-runnable-track {
  height: 0.25rem;
  background: var(--range-track);
}

.music-range::-moz-range-track {
  height: 0.25rem;
  background: var(--range-track);
}

.music-range::-webkit-slider-thumb {
  appearance: none;
  width: 0.625rem;
  height: 0.75rem;
  margin-top: -0.25rem;
  background: currentColor;
}

.music-range::-moz-range-thumb {
  width: 0.625rem;
  height: 0.75rem;
  border: 0;
  border-radius: 0;
  background: currentColor;
}
</style>

import type { InjectionKey, Ref } from 'vue'

export const dialogPortalKey: InjectionKey<Readonly<Ref<HTMLElement | null>>> = Symbol('dialog-portal')

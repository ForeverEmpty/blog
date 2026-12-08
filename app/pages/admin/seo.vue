<script setup lang="ts">
import AdminSeoPanel from '~/components/admin/AdminSeoPanel.vue'
import { useAdminPageContext, useAdminPageLoad } from '~/composables/admin/useAdminPageContext'
import type { ManagedAboutPage, ManagedArticle, ManagedFriend, ManagedProject } from '~/types/admin'

const { adminFetch } = useAdminPageContext()
const articles = shallowRef<ManagedArticle[]>([])
const projects = shallowRef<ManagedProject[]>([])
const friends = shallowRef<ManagedFriend[]>([])
const about = shallowRef<ManagedAboutPage>({ title: '关于', description: '', markdown: '' })

useAdminPageLoad('seo', async () => {
  const [nextArticles, nextProjects, nextFriends, nextAbout] = await Promise.all([
    adminFetch<ManagedArticle[]>('/api/admin/articles'),
    adminFetch<ManagedProject[]>('/api/admin/projects'),
    adminFetch<ManagedFriend[]>('/api/admin/friends'),
    adminFetch<ManagedAboutPage>('/api/admin/about')
  ])
  articles.value = nextArticles
  projects.value = nextProjects
  friends.value = nextFriends
  about.value = nextAbout
})
</script>

<template>
  <AdminSeoPanel :articles="articles" :projects="projects" :friends="friends" :about="about" />
</template>

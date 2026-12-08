<script setup lang="ts">
definePageMeta({ layout: 'admin' })

const route = useRoute()
const editorCache = {
  include: ['AdminArticlesPage', 'AdminProjectsPage', 'AdminFriendsPage', 'AdminAboutPage', 'AdminNotificationsPage']
}
</script>

<template>
  <NuxtPage :keepalive="route.meta.layout === false ? false : editorCache" />
</template>

<script setup lang="ts">
import AdminFriendsPanel from '~/components/admin/AdminFriendsPanel.vue'
import { useAdminFriends } from '~/composables/admin/useAdminFriends'
import { useAdminPageContext, useAdminPageLoad } from '~/composables/admin/useAdminPageContext'

defineOptions({ name: 'AdminFriendsPage' })

const page = useAdminPageContext()
const { saving, exportBackup } = page
const {
  friendInspecting,
  friendInspectingIds,
  selectedFriendId,
  friendName,
  friendUrl,
  friendIcon,
  friendIntro,
  friendDescription,
  friendCategory,
  friendTags,
  friendContact,
  friendBacklinkUrl,
  friendReviewNote,
  friendFeatured,
  friendOrder,
  friendStatus,
  friendSearchQuery,
  friendStatusFilter,
  friendStats,
  filteredManagedFriends,
  refreshFriendsContent,
  selectFriend,
  createFriend,
  saveFriend,
  setFriendStatus,
  toggleFriendFeatured,
  inspectFriend,
  inspectFriends,
  deleteFriend
} = useAdminFriends(page)

useAdminPageLoad('friends', refreshFriendsContent)
</script>

<template>
  <AdminFriendsPanel
    v-model:friend-search-query="friendSearchQuery"
    v-model:friend-status-filter="friendStatusFilter"
    v-model:friend-name="friendName"
    v-model:friend-url="friendUrl"
    v-model:friend-icon="friendIcon"
    v-model:friend-intro="friendIntro"
    v-model:friend-description="friendDescription"
    v-model:friend-category="friendCategory"
    v-model:friend-tags="friendTags"
    v-model:friend-contact="friendContact"
    v-model:friend-backlink-url="friendBacklinkUrl"
    v-model:friend-review-note="friendReviewNote"
    v-model:friend-featured="friendFeatured"
    v-model:friend-order="friendOrder"
    v-model:friend-status="friendStatus"
    :friends="filteredManagedFriends"
    :stats="friendStats"
    :selected-friend-id="selectedFriendId"
    :saving="saving"
    :inspecting="friendInspecting"
    :inspecting-friend-ids="friendInspectingIds"
    @create-friend="createFriend"
    @select-friend="selectFriend"
    @save-friend="saveFriend"
    @set-friend-status="setFriendStatus"
    @toggle-friend-featured="toggleFriendFeatured"
    @inspect-friend="inspectFriend"
    @inspect-friends="inspectFriends"
    @delete-friend="deleteFriend"
    @export-backup="exportBackup('friends')"
  />
</template>

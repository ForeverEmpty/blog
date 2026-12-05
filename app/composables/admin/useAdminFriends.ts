import type { ManagedFriend } from '~/types/admin'
import type { AdminEditContext } from './types'

export const useAdminFriends = ({
  adminFetch, saving, setAdminNotice, refreshLogs, requestAdminConfirmation, pushUndoAction, openPanel
}: AdminEditContext & { openPanel: () => Promise<void> }) => {
  const { data: sourceFriends, refresh: refreshFriends } = useAsyncData('admin-api-friends', () =>
    adminFetch<ManagedFriend[]>('/api/admin/friends'),
    {
      server: false,
      immediate: false,
      default: () => []
    }
  )

  const friendInspecting = ref(false)
  const friendInspectingIds = ref<string[]>([])
  const managedFriends = ref<ManagedFriend[]>(sourceFriends.value)
  const selectedFriendId = ref(managedFriends.value[0]?.id || 'new')
  const friendName = ref(managedFriends.value[0]?.name || 'New Friend')
  const friendUrl = ref(managedFriends.value[0]?.url || 'https://example.com')
  const friendIcon = ref(managedFriends.value[0]?.icon || 'lucide:globe-2')
  const friendIntro = ref(managedFriends.value[0]?.intro || '长期更新的个人站点')
  const friendDescription = ref(managedFriends.value[0]?.description || '新的友链申请，默认进入待审核状态。')
  const friendCategory = ref(managedFriends.value[0]?.category || '个人站点')
  const friendTags = ref((managedFriends.value[0]?.tags || ['Review']).join(', '))
  const friendContact = ref(managedFriends.value[0]?.contact || '')
  const friendBacklinkUrl = ref(managedFriends.value[0]?.backlinkUrl || '')
  const friendReviewNote = ref(managedFriends.value[0]?.reviewNote || '')
  const friendFeatured = ref(managedFriends.value[0]?.featured ?? false)
  const friendOrder = ref(managedFriends.value[0]?.order ?? 10)
  const friendStatus = ref<ManagedFriend['status']>(managedFriends.value[0]?.status || '待审核')
  const friendSearchQuery = ref('')
  const friendStatusFilter = ref('all')

  const friendsLoaded = ref(false)

  const friendStats = computed(() => ({
    total: managedFriends.value.length,
    pending: managedFriends.value.filter((friend) => friend.status === '待审核').length,
    approved: managedFriends.value.filter((friend) => friend.status === '已通过').length,
    rejected: managedFriends.value.filter((friend) => friend.status === '已拒绝').length,
    unchecked: managedFriends.value.filter((friend) => friend.checkStatus === 'unchecked').length,
    ok: managedFriends.value.filter((friend) => friend.checkStatus === 'ok').length,
    warning: managedFriends.value.filter((friend) => friend.checkStatus === 'warning').length,
    error: managedFriends.value.filter((friend) => friend.checkStatus === 'error').length
  }))

  const filteredManagedFriends = computed(() => {
    const query = friendSearchQuery.value.trim().toLowerCase()

    return managedFriends.value.filter((friend) => (
      (friendStatusFilter.value === 'all' || friend.status === friendStatusFilter.value) &&
      (
        !query ||
        friend.name.toLowerCase().includes(query) ||
        friend.url.toLowerCase().includes(query) ||
        friend.description.toLowerCase().includes(query) ||
        friend.category.toLowerCase().includes(query) ||
        String(friend.intro || '').toLowerCase().includes(query) ||
        friend.contact.toLowerCase().includes(query) ||
        friend.backlinkUrl.toLowerCase().includes(query) ||
        friend.reviewNote.toLowerCase().includes(query) ||
        friend.checkStatus.toLowerCase().includes(query) ||
        friend.checkMessage.toLowerCase().includes(query) ||
        friend.tags.some((tag) => tag.toLowerCase().includes(query))
      )
    ))
  })

  const refreshFriendsContent = async () => {
    await refreshFriends()
    const friends = sourceFriends.value || []

    managedFriends.value = friends
    friendsLoaded.value = true

    if (!friends.some((friend) => friend.id === selectedFriendId.value)) {
      if (friends[0]) {
        selectFriend(friends[0])
      } else {
        selectedFriendId.value = 'new'
      }
    }
  }

  const selectFriend = (friend: ManagedFriend) => {
    selectedFriendId.value = friend.id
    friendName.value = friend.name
    friendUrl.value = friend.url
    friendIcon.value = friend.icon || ''
    friendIntro.value = friend.intro || ''
    friendDescription.value = friend.description
    friendCategory.value = friend.category
    friendTags.value = friend.tags.join(', ')
    friendContact.value = friend.contact
    friendBacklinkUrl.value = friend.backlinkUrl
    friendReviewNote.value = friend.reviewNote
    friendFeatured.value = friend.featured
    friendOrder.value = friend.order
    friendStatus.value = friend.status
  }

  const createFriend = () => {
    selectedFriendId.value = 'new'
    friendName.value = 'New Friend'
    friendUrl.value = 'https://example.com'
    friendIcon.value = 'lucide:globe-2'
    friendIntro.value = '长期更新的个人站点'
    friendDescription.value = '新的友链申请，默认进入待审核状态。'
    friendCategory.value = '个人站点'
    friendTags.value = 'Review'
    friendContact.value = ''
    friendBacklinkUrl.value = ''
    friendReviewNote.value = ''
    friendFeatured.value = false
    friendOrder.value = ((managedFriends.value.at(-1)?.order || managedFriends.value.length * 10) + 10)
    friendStatus.value = '待审核'
    void openPanel()
  }

  const replaceFriend = (friend: ManagedFriend) => {
    const index = managedFriends.value.findIndex((item) => item.id === friend.id)

    if (index >= 0) {
      managedFriends.value[index] = friend
    } else {
      managedFriends.value.unshift(friend)
    }
  }

  const friendTagList = computed(() => (
    friendTags.value
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean)
  ))

  const saveFriend = async () => {
    saving.value = true

    try {
      const current = managedFriends.value.find((friend) => friend.id === selectedFriendId.value)
      const friend = await adminFetch<ManagedFriend>('/api/admin/friends', {
        method: 'POST',
        body: {
          id: current?.id,
          name: friendName.value,
          url: friendUrl.value,
          icon: friendIcon.value,
          intro: friendIntro.value,
          description: friendDescription.value,
          category: friendCategory.value,
          status: friendStatus.value,
          tags: friendTagList.value,
          contact: friendContact.value,
          backlinkUrl: friendBacklinkUrl.value,
          reviewNote: friendReviewNote.value,
          featured: friendFeatured.value,
          order: Number(friendOrder.value) || 0
        }
      })

      replaceFriend(friend)
      selectFriend(friend)
      await refreshFriendsContent()
      void refreshLogs()
      setAdminNotice(current ? '友链已更新。' : '友链申请已写入 data/friends.json。')
    } catch {
      setAdminNotice('友链保存失败。')
    } finally {
      saving.value = false
    }
  }

  const setFriendStatus = async (friend: ManagedFriend, status: ManagedFriend['status']) => {
    saving.value = true

    try {
      const updated = await adminFetch<ManagedFriend>(`/api/admin/friends/${encodeURIComponent(friend.id)}`, {
        method: 'PATCH',
        body: {
          status
        }
      })
      replaceFriend(updated)

      if (selectedFriendId.value === updated.id) {
        selectFriend(updated)
      }

      await refreshFriendsContent()
      void refreshLogs()
      setAdminNotice(`友链状态已更新为：${status}。`)
    } catch {
      setAdminNotice('友链审核状态更新失败。')
    } finally {
      saving.value = false
    }
  }

  const toggleFriendFeatured = async (friend: ManagedFriend) => {
    saving.value = true

    try {
      const updated = await adminFetch<ManagedFriend>(`/api/admin/friends/${encodeURIComponent(friend.id)}`, {
        method: 'PATCH',
        body: {
          featured: !friend.featured
        }
      })

      replaceFriend(updated)

      if (selectedFriendId.value === updated.id) {
        selectFriend(updated)
      }

      await refreshFriendsContent()
      void refreshLogs()
      setAdminNotice(updated.featured ? '友链已置顶展示。' : '友链已取消置顶。')
    } catch {
      setAdminNotice('友链置顶状态更新失败。')
    } finally {
      saving.value = false
    }
  }

  const inspectFriend = async (friend: ManagedFriend) => {
    friendInspectingIds.value = [...new Set([...friendInspectingIds.value, friend.id])]

    try {
      const updated = await adminFetch<ManagedFriend>(`/api/admin/friends/${encodeURIComponent(friend.id)}/inspect`, {
        method: 'POST'
      })

      replaceFriend(updated)

      if (selectedFriendId.value === updated.id) {
        selectFriend(updated)
      }

      await refreshFriendsContent()
      void refreshLogs()
      setAdminNotice(`友链巡检完成：${updated.name} / ${updated.checkStatus}。`)
    } catch {
      setAdminNotice('友链巡检失败，请检查链接或服务端日志。')
    } finally {
      friendInspectingIds.value = friendInspectingIds.value.filter((id) => id !== friend.id)
    }
  }

  const inspectFriends = async (friends: ManagedFriend[]) => {
    const ids = friends.map((friend) => friend.id)

    if (ids.length === 0) {
      setAdminNotice('当前列表没有可巡检的友链。')
      return
    }

    friendInspecting.value = true
    friendInspectingIds.value = ids

    try {
      const result = await adminFetch<{
        friends: ManagedFriend[]
        checkedCount: number
        warningCount: number
        errorCount: number
      }>('/api/admin/friends/inspect', {
        method: 'POST',
        body: {
          ids
        }
      })

      managedFriends.value = result.friends
      const selected = result.friends.find((friend) => friend.id === selectedFriendId.value)

      if (selected) {
        selectFriend(selected)
      }

      await refreshFriendsContent()
      void refreshLogs()
      setAdminNotice(`已巡检 ${result.checkedCount} 个友链，${result.warningCount} 个提醒，${result.errorCount} 个异常。`)
    } catch {
      setAdminNotice('批量巡检失败，请检查网络或服务端日志。')
    } finally {
      friendInspecting.value = false
      friendInspectingIds.value = []
    }
  }

  const deleteFriend = async (friend: ManagedFriend) => {
    const confirmed = await requestAdminConfirmation({
      title: '删除友链',
      message: `确定删除友链「${friend.name}」？\n删除后 10 秒内可从当前页面撤销。`,
      confirmLabel: '删除友链'
    })

    if (!confirmed) {
      return
    }

    saving.value = true

    try {
      await adminFetch(`/api/admin/friends/${encodeURIComponent(friend.id)}`, {
        method: 'DELETE'
      })
      managedFriends.value = managedFriends.value.filter((item) => item.id !== friend.id)

      if (selectedFriendId.value === friend.id) {
        const next = managedFriends.value[0]

        if (next) {
          selectFriend(next)
        } else {
          createFriend()
        }
      }

      await refreshFriendsContent()
      void refreshLogs()
      setAdminNotice('友链已删除。')
      pushUndoAction({
        title: '撤销删除友链',
        message: `恢复「${friend.name}」`,
        run: async () => {
          const restored = await adminFetch<ManagedFriend>('/api/admin/friends', {
            method: 'POST',
            body: friend
          })

          replaceFriend(restored)
          selectFriend(restored)
          await refreshFriendsContent()
          void refreshLogs()
          setAdminNotice('已撤销友链删除。')
        }
      })
    } catch {
      setAdminNotice('友链删除失败。')
    } finally {
      saving.value = false
    }
  }

  return {
    friendInspecting,
    friendInspectingIds,
    managedFriends,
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
    friendsLoaded,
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
  }
}

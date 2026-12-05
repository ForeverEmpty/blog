import type { ManagedProject } from '~/types/admin'
import { getErrorStatusCode } from '../useAdminApi'
import type { AdminEditContext } from './types'

export const useAdminProjects = ({
  adminFetch, saving, setAdminNotice, refreshLogs, requestAdminConfirmation, pushUndoAction, openPanel
}: AdminEditContext & { openPanel: () => Promise<void> }) => {
  const { searchContentItems } = useArticleSearch()

  const { data: sourceProjects, refresh: refreshProjects } = useAsyncData('admin-api-projects', () =>
    adminFetch<ManagedProject[]>('/api/admin/projects'),
    {
      server: false,
      immediate: false,
      default: () => []
    }
  )

  const projectInspecting = ref(false)
  const projectInspectingIds = ref<string[]>([])
  const managedProjects = ref<ManagedProject[]>(sourceProjects.value)
  const selectedProjectId = ref(managedProjects.value[0]?.id || 'new')
  const projectName = ref(managedProjects.value[0]?.name || 'New Project')
  const projectDescription = ref(managedProjects.value[0]?.description || '项目简介会展示在首页和项目页。')
  const projectStatus = ref(managedProjects.value[0]?.status || '草稿')
  const projectCategory = ref(managedProjects.value[0]?.category || '项目')
  const projectSourceUrl = ref(managedProjects.value[0]?.sourceUrl || 'https://github.com/')
  const projectLaunchUrl = ref(managedProjects.value[0]?.launchUrl || 'https://example.com')
  const projectTags = ref((managedProjects.value[0]?.tags || ['Admin']).join(', '))
  const projectFeatured = ref(managedProjects.value[0]?.featured ?? false)
  const projectHidden = ref(managedProjects.value[0]?.hidden ?? false)
  const projectOrder = ref(managedProjects.value[0]?.order ?? 10)
  const projectCoverUrl = ref(managedProjects.value[0]?.coverUrl || '')
  const projectSearchQuery = ref('')
  const projectStatusFilter = ref('all')
  const projectCategoryFilter = ref('all')
  const projectVisibilityFilter = ref('all')
  const projectFeaturedFilter = ref('all')

  const projectsLoaded = ref(false)

  const projectStats = computed(() => ({
    total: managedProjects.value.length,
    visible: managedProjects.value.filter((project) => !project.hidden).length,
    hidden: managedProjects.value.filter((project) => project.hidden).length,
    featured: managedProjects.value.filter((project) => project.featured).length,
    unchecked: managedProjects.value.filter((project) => project.checkStatus === 'unchecked').length,
    ok: managedProjects.value.filter((project) => project.checkStatus === 'ok').length,
    warning: managedProjects.value.filter((project) => project.checkStatus === 'warning').length,
    error: managedProjects.value.filter((project) => project.checkStatus === 'error').length
  }))

  const projectStatuses = computed(() => (
    Array.from(new Set(managedProjects.value.map((project) => project.status).filter(Boolean))).sort()
  ))
  const projectCategories = computed(() => (
    Array.from(new Set(managedProjects.value.map((project) => project.category).filter(Boolean))).sort()
  ))
  const projectTagList = computed(() => (
    projectTags.value
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean)
  ))
  const filteredManagedProjects = computed(() => {
    const searchedProjects = projectSearchQuery.value.trim()
      ? searchContentItems(managedProjects.value.map((project) => ({
        ...project,
        type: 'project' as const,
        pinned: project.featured,
        published: !project.hidden,
        check: project.checkStatus,
        content: `${project.description} ${project.checkStatus} ${project.checkMessage}`
      })), projectSearchQuery.value)
      : managedProjects.value

    return searchedProjects.filter((project) => (
      (projectStatusFilter.value === 'all' || project.status === projectStatusFilter.value) &&
      (projectCategoryFilter.value === 'all' || project.category === projectCategoryFilter.value) &&
      (
        projectVisibilityFilter.value === 'all' ||
        (projectVisibilityFilter.value === 'visible' && !project.hidden) ||
        (projectVisibilityFilter.value === 'hidden' && project.hidden)
      ) &&
      (
        projectFeaturedFilter.value === 'all' ||
        (projectFeaturedFilter.value === 'featured' && project.featured) ||
        (projectFeaturedFilter.value === 'normal' && !project.featured)
      )
    ))
  })

  const refreshProjectsContent = async () => {
    await refreshProjects()
    const projects = sourceProjects.value || []

    managedProjects.value = projects
    projectsLoaded.value = true

    if (!projects.some((project) => project.id === selectedProjectId.value)) {
      if (projects[0]) {
        selectProject(projects[0])
      } else {
        selectedProjectId.value = 'new'
      }
    }
  }

  const selectProject = (project: ManagedProject) => {
    selectedProjectId.value = project.id
    projectName.value = project.name
    projectDescription.value = project.description
    projectStatus.value = project.status
    projectCategory.value = project.category
    projectSourceUrl.value = project.sourceUrl
    projectLaunchUrl.value = project.launchUrl
    projectTags.value = project.tags.join(', ')
    projectFeatured.value = project.featured
    projectHidden.value = project.hidden
    projectOrder.value = project.order
    projectCoverUrl.value = project.coverUrl
  }

  const createProject = () => {
    selectedProjectId.value = 'new'
    projectName.value = 'New Project'
    projectDescription.value = '项目简介会展示在首页和项目页。'
    projectStatus.value = '草稿'
    projectCategory.value = '项目'
    projectSourceUrl.value = 'https://github.com/'
    projectLaunchUrl.value = 'https://example.com'
    projectTags.value = 'Admin'
    projectFeatured.value = false
    projectHidden.value = true
    projectOrder.value = ((managedProjects.value.at(-1)?.order || managedProjects.value.length * 10) + 10)
    projectCoverUrl.value = ''
    void openPanel()
  }

  const replaceProject = (project: ManagedProject) => {
    const index = managedProjects.value.findIndex((item) => item.id === project.id)

    if (index >= 0) {
      managedProjects.value[index] = project
    } else {
      managedProjects.value.unshift(project)
    }
  }

  const saveProject = async () => {
    saving.value = true

    try {
      const current = managedProjects.value.find((project) => project.id === selectedProjectId.value)
      const project = await adminFetch<ManagedProject>('/api/admin/projects', {
        method: 'POST',
        body: {
          id: current?.id,
          name: projectName.value,
          description: projectDescription.value,
          status: projectStatus.value,
          category: projectCategory.value,
          sourceUrl: projectSourceUrl.value,
          launchUrl: projectLaunchUrl.value,
          tags: projectTagList.value,
          featured: projectFeatured.value,
          hidden: projectHidden.value,
          order: Number(projectOrder.value) || 0,
          coverUrl: projectCoverUrl.value
        }
      })

      replaceProject(project)
      selectProject(project)
      selectedProjectId.value = project.id
      await refreshProjectsContent()
      void refreshLogs()
      setAdminNotice(current ? '项目已更新。' : '项目已写入 data/projects.json。')
    } catch (error) {
      setAdminNotice(getErrorStatusCode(error) === 409 ? '项目名称已存在。' : '项目保存失败。')
    } finally {
      saving.value = false
    }
  }

  const patchProject = async (project: ManagedProject, payload: Partial<ManagedProject>, notice: string) => {
    saving.value = true

    try {
      const updated = await adminFetch<ManagedProject>(`/api/admin/projects/${encodeURIComponent(project.id)}`, {
        method: 'PATCH',
        body: {
          ...project,
          ...payload
        }
      })

      replaceProject(updated)

      if (selectedProjectId.value === updated.id) {
        selectProject(updated)
      }

      await refreshProjectsContent()
      void refreshLogs()
      setAdminNotice(notice)
    } catch {
      setAdminNotice('项目更新失败。')
    } finally {
      saving.value = false
    }
  }

  const toggleProjectFeatured = (project: ManagedProject) => (
    patchProject(project, { featured: !project.featured }, project.featured ? '项目已取消精选。' : '项目已设为精选。')
  )

  const toggleProjectHidden = (project: ManagedProject) => (
    patchProject(project, { hidden: !project.hidden }, project.hidden ? '项目已设为公开。' : '项目已隐藏。')
  )

  const inspectProject = async (project: ManagedProject) => {
    projectInspectingIds.value = [...new Set([...projectInspectingIds.value, project.id])]

    try {
      const updated = await adminFetch<ManagedProject>(`/api/admin/projects/${encodeURIComponent(project.id)}/inspect`, {
        method: 'POST'
      })

      replaceProject(updated)

      if (selectedProjectId.value === updated.id) {
        selectProject(updated)
      }

      await refreshProjectsContent()
      void refreshLogs()
      setAdminNotice(`项目巡检完成：${updated.name} / ${updated.checkStatus}。`)
    } catch {
      setAdminNotice('项目巡检失败，请检查链接或服务端日志。')
    } finally {
      projectInspectingIds.value = projectInspectingIds.value.filter((id) => id !== project.id)
    }
  }

  const inspectProjects = async (projects: ManagedProject[]) => {
    const ids = projects.map((project) => project.id)

    if (ids.length === 0) {
      setAdminNotice('当前列表没有可巡检的项目。')
      return
    }

    projectInspecting.value = true
    projectInspectingIds.value = ids

    try {
      const result = await adminFetch<{
        projects: ManagedProject[]
        checkedCount: number
        warningCount: number
        errorCount: number
      }>('/api/admin/projects/inspect', {
        method: 'POST',
        body: {
          ids
        }
      })

      managedProjects.value = result.projects
      const selected = result.projects.find((project) => project.id === selectedProjectId.value)

      if (selected) {
        selectProject(selected)
      }

      await refreshProjectsContent()
      void refreshLogs()
      setAdminNotice(`已巡检 ${result.checkedCount} 个项目，${result.warningCount} 个提醒，${result.errorCount} 个异常。`)
    } catch {
      setAdminNotice('批量项目巡检失败，请检查网络或服务端日志。')
    } finally {
      projectInspecting.value = false
      projectInspectingIds.value = []
    }
  }

  const moveProject = (project: ManagedProject, direction: 'up' | 'down') => {
    const visibleProjects = filteredManagedProjects.value
    const index = visibleProjects.findIndex((item) => item.id === project.id)
    const target = visibleProjects[index + (direction === 'up' ? -1 : 1)]

    if (!target) {
      return
    }

    const nextProjectOrder = target.order
    const nextTargetOrder = project.order

    saving.value = true

    Promise.all([
      adminFetch<ManagedProject>(`/api/admin/projects/${encodeURIComponent(project.id)}`, {
        method: 'PATCH',
        body: {
          ...project,
          order: nextProjectOrder
        }
      }),
      adminFetch<ManagedProject>(`/api/admin/projects/${encodeURIComponent(target.id)}`, {
        method: 'PATCH',
        body: {
          ...target,
          order: nextTargetOrder
        }
      })
    ])
      .then(([updatedProject, updatedTarget]) => {
        replaceProject(updatedProject)
        replaceProject(updatedTarget)

        if (selectedProjectId.value === updatedProject.id) {
          selectProject(updatedProject)
        } else if (selectedProjectId.value === updatedTarget.id) {
          selectProject(updatedTarget)
        }

        void refreshProjectsContent()
        void refreshLogs()
        setAdminNotice('项目排序已更新。')
      })
      .catch(() => {
        setAdminNotice('项目排序更新失败。')
      })
      .finally(() => {
        saving.value = false
      })
  }

  const deleteProject = async (project: ManagedProject) => {
    const confirmed = await requestAdminConfirmation({
      title: '删除项目',
      message: `确定删除项目「${project.name}」？\n删除后 10 秒内可从当前页面撤销。`,
      confirmLabel: '删除项目'
    })

    if (!confirmed) {
      return
    }

    saving.value = true

    try {
      await adminFetch(`/api/admin/projects/${encodeURIComponent(project.id)}`, {
        method: 'DELETE'
      })
      managedProjects.value = managedProjects.value.filter((item) => item.id !== project.id)

      if (selectedProjectId.value === project.id) {
        const next = managedProjects.value[0]

        if (next) {
          selectProject(next)
        } else {
          createProject()
        }
      }

      await refreshProjectsContent()
      void refreshLogs()
      setAdminNotice('项目已删除。')
      pushUndoAction({
        title: '撤销删除项目',
        message: `恢复「${project.name}」`,
        run: async () => {
          const restored = await adminFetch<ManagedProject>('/api/admin/projects', {
            method: 'POST',
            body: project
          })

          replaceProject(restored)
          selectProject(restored)
          await refreshProjectsContent()
          void refreshLogs()
          setAdminNotice('已撤销项目删除。')
        }
      })
    } catch {
      setAdminNotice('项目删除失败。')
    } finally {
      saving.value = false
    }
  }

  return {
    projectInspecting,
    projectInspectingIds,
    managedProjects,
    selectedProjectId,
    projectName,
    projectDescription,
    projectStatus,
    projectCategory,
    projectSourceUrl,
    projectLaunchUrl,
    projectTags,
    projectFeatured,
    projectHidden,
    projectOrder,
    projectCoverUrl,
    projectSearchQuery,
    projectStatusFilter,
    projectCategoryFilter,
    projectVisibilityFilter,
    projectFeaturedFilter,
    projectsLoaded,
    projectStats,
    projectStatuses,
    projectCategories,
    filteredManagedProjects,
    refreshProjectsContent,
    selectProject,
    createProject,
    saveProject,
    toggleProjectFeatured,
    toggleProjectHidden,
    inspectProject,
    inspectProjects,
    moveProject,
    deleteProject
  }
}

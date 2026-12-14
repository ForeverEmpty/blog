export type MarkdownTemplate = {
  label: string
  icon?: string
  content: string
  placeholder?: string
  block?: boolean
}

export type MarkdownTemplateGroup = {
  group: string
  templates: MarkdownTemplate[]
}

export type MarkdownToolbarAction = {
  label: string
  icon?: string
  ariaLabel?: string
  run: () => void | Promise<void>
}

export type MarkdownToolbarMenu = {
  label: string
  icon?: string
  ariaLabel?: string
  actions: MarkdownToolbarAction[]
}

export type MarkdownToolbarItem = MarkdownToolbarAction | MarkdownToolbarMenu

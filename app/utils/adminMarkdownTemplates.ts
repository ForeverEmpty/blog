import type { MarkdownTemplate, MarkdownTemplateGroup } from '~/types/adminMarkdown'

const normalizeMarkdownTemplate = (value: unknown): MarkdownTemplate | null => {
  if (!value || typeof value !== 'object') {
    return null
  }

  const template = value as Record<string, unknown>
  const label = typeof template.label === 'string' ? template.label.trim() : ''
  const content = typeof template.content === 'string' ? template.content : ''

  if (!label || !content) {
    return null
  }

  return {
    label,
    icon: typeof template.icon === 'string' && template.icon.trim() ? template.icon.trim() : undefined,
    content,
    placeholder: typeof template.placeholder === 'string' ? template.placeholder : undefined,
    block: template.block === true
  }
}

const parseMarkdownTemplates = (source: unknown): MarkdownTemplate[] => {
  if (!Array.isArray(source)) {
    return []
  }

  return source
    .map((template) => normalizeMarkdownTemplate(template))
    .filter((template): template is MarkdownTemplate => Boolean(template))
}

const normalizeMarkdownTemplateGroup = (value: unknown, fallbackGroup = '模板'): MarkdownTemplateGroup | null => {
  if (!value || typeof value !== 'object') {
    return null
  }

  const group = value as Record<string, unknown>
  const label = typeof group.group === 'string' && group.group.trim() ? group.group.trim() : fallbackGroup
  const templates = parseMarkdownTemplates(group.templates)

  if (templates.length === 0) {
    return null
  }

  return {
    group: label,
    templates
  }
}

export const parseMarkdownTemplateGroups = (source: unknown, fallbackGroup = '模板'): MarkdownTemplateGroup[] => {
  if (!Array.isArray(source)) {
    return []
  }

  const directTemplates = parseMarkdownTemplates(source)

  if (directTemplates.length > 0) {
    return [
      {
        group: fallbackGroup,
        templates: directTemplates
      }
    ]
  }

  return source
    .map((group) => normalizeMarkdownTemplateGroup(group, fallbackGroup))
    .filter((group): group is MarkdownTemplateGroup => Boolean(group))
}

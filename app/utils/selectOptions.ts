export type SelectOption<Value extends string = string> = {
  value: Value
  label: string
}

export type ListFilterField<Key extends string = string> = {
  key: Key
  label: string
  value: string
  options: readonly SelectOption[]
  searchable?: boolean
}

export const toSelectOptions = <Value extends string>(values: readonly Value[]): SelectOption<Value>[] => (
  values.map(value => ({ value, label: value }))
)

export const toListFilterOptions = (allLabel: string, values: readonly string[]): SelectOption[] => [
  { value: '', label: allLabel },
  ...toSelectOptions([...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN')))
]

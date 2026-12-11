export type SelectOption<Value extends string = string> = {
  value: Value
  label: string
}

export const toSelectOptions = <Value extends string>(values: readonly Value[]): SelectOption<Value>[] => (
  values.map(value => ({ value, label: value }))
)

export const isEditableShortcutTarget = (target: EventTarget | null) => (
  target instanceof Element && (
    Boolean(target.closest('input, textarea, select, [role="textbox"]')) ||
    (target instanceof HTMLElement && target.isContentEditable)
  )
)

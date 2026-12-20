import { useEffect, useRef } from 'react'

function restoreFocus(element: Element | null) {
  if (element instanceof HTMLElement && element.isConnected) element.focus({ preventScroll: true })
}

/** Opens a mounted <dialog> as a modal and returns focus to its opener when it unmounts. */
export function useModalDialog() {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const opener = document.activeElement
    dialog.showModal()
    // Both dialogs lead with their close button; the browser would pick the scrolling panel instead.
    dialog.querySelector('button')?.focus()
    return () => {
      dialog.close()
      restoreFocus(opener)
    }
  }, [])

  return ref
}

/**
 * Makes an in-page element behave as a modal sheet until the returned function runs:
 * everything outside it is inert, Escape closes it and focus goes back to the opener.
 */
export function holdFocusIn(panel: HTMLElement, onClose: () => void) {
  const opener = document.activeElement
  const inerted: HTMLElement[] = []
  for (let node = panel; node !== document.body && node.parentElement; node = node.parentElement) {
    for (const sibling of node.parentElement.children) {
      if (sibling === node || !(sibling instanceof HTMLElement) || sibling.inert) continue
      sibling.inert = true
      inerted.push(sibling)
    }
  }

  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key === 'Escape') onClose()
  }
  document.addEventListener('keydown', closeOnEscape)
  panel.querySelector<HTMLElement>('button, select, input')?.focus()

  return () => {
    document.removeEventListener('keydown', closeOnEscape)
    for (const element of inerted) element.inert = false
    restoreFocus(opener)
  }
}

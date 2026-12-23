import { describe, it, expect, vi } from 'vitest'
import { renderHook, fireEvent } from '@testing-library/react'
import useKeyboardShortcutsTimeline from '../useKeyboardShortcutsTimeline'

describe('useKeyboardShortcutsTimeline', () => {
  it('opens help on ? without letting the character reach the search field', () => {
    const onShowShortcuts = vi.fn()
    renderHook(() => useKeyboardShortcutsTimeline({ onShowShortcuts }))
    // fireEvent returns false when the default action was prevented
    const allowed = fireEvent.keyDown(document, { key: '?', code: 'Slash', shiftKey: true })
    expect(onShowShortcuts).toHaveBeenCalledTimes(1)
    expect(allowed).toBe(false)
  })
})

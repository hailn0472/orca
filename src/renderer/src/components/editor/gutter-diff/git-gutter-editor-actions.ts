import type { editor, IDisposable } from 'monaco-editor'
import { translate } from '@/i18n/i18n'

// monaco KeyMod.Shift | KeyMod.Alt and KeyCode.F3 / F5 / Escape; components import Monaco types only.
const KEY_SHIFT = 1 << 10
const KEY_ALT = 1 << 9
const KEY_F3 = 61
const KEY_F5 = 63
const KEY_ESCAPE = 9

export const GIT_GUTTER_PEEK_OPEN_CONTEXT_KEY = 'orcaGitGutterPeekOpen'

export type GitGutterActionHandlers = {
  showAdjacent: (direction: 'next' | 'previous', withPeek: boolean) => void
  stageAtCursor: () => void
  revertAtCursor: () => void
  closePeek: () => void
}

/** VS Code's change navigation keys: Alt+F3 peeks the next change, Alt+F5 jumps to it. */
export function registerGitGutterActions(
  ed: editor.IStandaloneCodeEditor,
  handlers: GitGutterActionHandlers
): IDisposable[] {
  return [
    ed.addAction({
      id: 'orca.gitGutter.showNextChange',
      label: translate('editor.gitGutter.showNextChange', 'Show Next Change'),
      keybindings: [KEY_ALT | KEY_F3],
      run: () => handlers.showAdjacent('next', true)
    }),
    ed.addAction({
      id: 'orca.gitGutter.showPreviousChange',
      label: translate('editor.gitGutter.showPreviousChange', 'Show Previous Change'),
      keybindings: [KEY_SHIFT | KEY_ALT | KEY_F3],
      run: () => handlers.showAdjacent('previous', true)
    }),
    ed.addAction({
      id: 'orca.gitGutter.goToNextChange',
      label: translate('editor.gitGutter.goToNextChange', 'Go to Next Change'),
      keybindings: [KEY_ALT | KEY_F5],
      run: () => handlers.showAdjacent('next', false)
    }),
    ed.addAction({
      id: 'orca.gitGutter.goToPreviousChange',
      label: translate('editor.gitGutter.goToPreviousChange', 'Go to Previous Change'),
      keybindings: [KEY_SHIFT | KEY_ALT | KEY_F5],
      run: () => handlers.showAdjacent('previous', false)
    }),
    ed.addAction({
      id: 'orca.gitGutter.stageChangeAtCursor',
      label: translate('editor.gitGutter.stageChangeAtCursor', 'Stage Change at Cursor'),
      run: handlers.stageAtCursor
    }),
    ed.addAction({
      id: 'orca.gitGutter.revertChangeAtCursor',
      label: translate('editor.gitGutter.revertChangeAtCursor', 'Revert Change at Cursor'),
      run: handlers.revertAtCursor
    }),
    ed.addAction({
      id: 'orca.gitGutter.closePeek',
      label: translate('editor.gitGutter.closePeek', 'Close Change Peek'),
      keybindings: [KEY_ESCAPE],
      precondition: GIT_GUTTER_PEEK_OPEN_CONTEXT_KEY,
      run: handlers.closePeek
    })
  ]
}

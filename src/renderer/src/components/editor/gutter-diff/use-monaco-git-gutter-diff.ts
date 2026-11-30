import { useEffect } from 'react'
import type { editor, IDisposable } from 'monaco-editor'
import { toast } from 'sonner'
import { useAppStore } from '@/store/index'
import { translate } from '@/i18n/i18n'
import { getRuntimeGitDiff } from '@/runtime/source-control/git/runtime-git-diff-client'
import { stageRuntimeGitContent } from '@/runtime/source-control/git/runtime-git-working-tree-client'
import { canUseChangesModeForFile } from '../view-mode/editor-panel-file-mode'
import { splitBlameLines } from '../blame/blame-line-mapping'
import { openFileById, resolveGitBlameTarget, type GitBlameTarget } from '../blame/git-blame-target'
import {
  applyHunkToBaseline,
  computeGitGutterHunks,
  findAdjacentHunk,
  findHunkAtLine,
  hunkBufferLineCount,
  type GitGutterHunk
} from './git-gutter-diff-hunks'
import {
  buildGitGutterDecoration,
  gitGutterHunkAnchorLine,
  readGitGutterColors
} from './git-gutter-decorations'
import { buildGitGutterRevertEdit } from './git-gutter-buffer-edits'
import { createGitGutterPeekZone } from './git-gutter-peek-zone'
import { gitGutterStatusSignature, isGitGutterFileUntracked } from './git-gutter-file-status'
import {
  GIT_GUTTER_PEEK_OPEN_CONTEXT_KEY,
  registerGitGutterActions
} from './git-gutter-editor-actions'

const RECOMPUTE_DELAY_MS = 150
// monaco.editor.MouseTargetType.GUTTER_LINE_DECORATIONS
const MOUSE_TARGET_GUTTER_LINE_DECORATIONS = 4

type Baseline = { lines: string[]; eol: string; target: GitBlameTarget }

/**
 * VS Code-style quick diff: gutter, ruler and minimap marks for changes since the index, a peek
 * under a clicked mark to stage or revert it, and Alt+F3 / Alt+F5 change navigation.
 */
export function useMonacoGitGutterDiff(params: {
  mountedEditor: editor.IStandaloneCodeEditor | null
  fileId: string
  passiveMirror: boolean | undefined
  enabled: boolean
}): void {
  const { mountedEditor, fileId, passiveMirror } = params
  const eligible = useAppStore((state) => {
    const file = openFileById(state.openFiles, fileId)
    return !!file && canUseChangesModeForFile(file)
  })
  const enabled = params.enabled && eligible && !passiveMirror

  useEffect(() => {
    if (!mountedEditor || !enabled) {
      return
    }
    // A non-null binding the hoisted handlers below can close over.
    const ed = mountedEditor
    const decorations = ed.createDecorationsCollection()
    const peek = createGitGutterPeekZone(ed)
    const peekOpenKey = ed.createContextKey<boolean>(GIT_GUTTER_PEEK_OPEN_CONTEXT_KEY, false)
    let baseline: Baseline | null = null
    let hunks: GitGutterHunk[] = []
    let peekLine: number | null = null
    let busy = false
    let headKey: string | null = null
    let loadedTarget: GitBlameTarget | null = null
    let statusKey = ''
    let disposed = false
    let generation = 0
    let timer: ReturnType<typeof setTimeout> | null = null

    const canEdit = (): boolean => ed.getRawOptions().readOnly !== true

    const closePeek = (): void => {
      peekLine = null
      peekOpenKey.set(false)
      peek.hide()
    }

    const renderPeek = (): void => {
      const model = ed.getModel()
      const hunk = peekLine === null ? null : findHunkAtLine(hunks, peekLine)
      if (!model || !baseline || !hunk) {
        closePeek()
        return
      }
      const viewLines = ed.getDomNode()?.querySelector('.view-lines')
      const font = viewLines ? getComputedStyle(viewLines) : null
      const fileName = baseline.target.relativePath.split('/').at(-1) ?? ''
      peekOpenKey.set(true)
      peek.show(hunk.kind === 'deleted' ? hunk.startLine : hunk.endLine, {
        kind: hunk.kind,
        fileName,
        index: hunks.indexOf(hunk) + 1,
        total: hunks.length,
        removedLines: baseline.lines.slice(
          hunk.originalStart,
          hunk.originalStart + hunk.originalCount
        ),
        addedLines: model
          .getLinesContent()
          .slice(hunk.startLine - 1, hunk.startLine - 1 + hunkBufferLineCount(hunk)),
        lineHeight: Number.parseFloat(font?.lineHeight ?? '') || 19,
        fontFamily: font?.fontFamily ?? 'monospace',
        fontSize: Number.parseFloat(font?.fontSize ?? '') || 13,
        busy,
        canStage: true,
        onStage: () => void stageHunk(hunk),
        onRevert: () => revertHunk(hunk),
        onPrevious: () => showAdjacent('previous', true),
        onNext: () => showAdjacent('next', true),
        onClose: () => {
          closePeek()
          ed.focus()
        }
      })
    }

    const render = (): void => {
      const model = ed.getModel()
      const computed =
        baseline && model ? computeGitGutterHunks(baseline.lines, model.getLinesContent()) : null
      hunks = computed ?? []
      const colors = readGitGutterColors(ed.getDomNode() ?? document.documentElement)
      decorations.set(hunks.map((hunk) => buildGitGutterDecoration(hunk, colors)))
      if (peekLine !== null) {
        renderPeek()
      }
    }

    const scheduleRender = (): void => {
      if (timer) {
        clearTimeout(timer)
      }
      timer = setTimeout(() => {
        timer = null
        render()
      }, RECOMPUTE_DELAY_MS)
    }

    const load = (): void => {
      generation += 1
      const current = generation
      const state = useAppStore.getState()
      const file = openFileById(state.openFiles, fileId)
      const target = file ? resolveGitBlameTarget(state, file) : null
      loadedTarget = target
      headKey = target?.git.worktreeId ?? null
      statusKey = gitGutterStatusSignature(state, target)
      // Like VS Code, an untracked file has no baseline to compare with.
      if (!target || isGitGutterFileUntracked(state, target)) {
        baseline = null
        render()
        return
      }
      // Unstaged diff: the left side is the index, falling back to HEAD.
      getRuntimeGitDiff(target.git, { filePath: target.relativePath, staged: false })
        .then((result) => {
          if (disposed || current !== generation) {
            return
          }
          baseline =
            result.kind === 'text'
              ? {
                  lines: splitBlameLines(result.originalContent),
                  eol: result.originalContent.includes('\r\n') ? '\r\n' : '\n',
                  target
                }
              : null
          render()
        })
        .catch(() => {
          // Not a repo, offline remote, or unreadable blob: show nothing rather than stale marks.
          if (!disposed && current === generation) {
            baseline = null
            render()
          }
        })
    }

    async function stageHunk(hunk: GitGutterHunk): Promise<void> {
      const model = ed.getModel()
      const base = baseline
      if (!model || !base || busy) {
        return
      }
      const content = applyHunkToBaseline(base.lines, model.getLinesContent(), hunk).join(base.eol)
      busy = true
      renderPeek()
      try {
        await stageRuntimeGitContent(base.target.git, base.target.relativePath, content)
        if (!disposed) {
          closePeek()
          load()
        }
      } catch (error) {
        toast.error(translate('editor.gitGutter.stageFailed', 'Could not stage the change'), {
          description: error instanceof Error ? error.message : String(error)
        })
      } finally {
        busy = false
        if (!disposed && peekLine !== null) {
          renderPeek()
        }
      }
    }

    function revertHunk(hunk: GitGutterHunk): void {
      const model = ed.getModel()
      if (!model || !baseline || !canEdit()) {
        return
      }
      closePeek()
      ed.pushUndoStop()
      ed.executeEdits('orca.gitGutter.revert', [
        buildGitGutterRevertEdit(model, baseline.lines, hunk)
      ])
      ed.pushUndoStop()
      ed.focus()
      render()
    }

    function revealHunk(hunk: GitGutterHunk): void {
      const line = gitGutterHunkAnchorLine(hunk)
      ed.setPosition({ lineNumber: line, column: 1 })
      ed.revealLineInCenterIfOutsideViewport(line)
    }

    function showAdjacent(direction: 'next' | 'previous', withPeek: boolean): void {
      const from = peekLine ?? ed.getPosition()?.lineNumber ?? 1
      const hunk = findAdjacentHunk(hunks, from, direction)
      if (!hunk) {
        return
      }
      revealHunk(hunk)
      if (withPeek) {
        peekLine = gitGutterHunkAnchorLine(hunk)
        renderPeek()
      } else {
        closePeek()
      }
    }

    const hunkAtCursor = (): GitGutterHunk | null =>
      findHunkAtLine(hunks, ed.getPosition()?.lineNumber ?? 0)

    const disposables: IDisposable[] = [
      ed.onDidChangeModelContent(scheduleRender),
      ed.onDidChangeModel(() => {
        closePeek()
        load()
      }),
      // Commits and staging done in a terminal surface when the user returns to the editor.
      ed.onDidFocusEditorText(load),
      ed.onMouseDown((event) => {
        const target = event.target
        if (
          target.type !== MOUSE_TARGET_GUTTER_LINE_DECORATIONS ||
          !target.element?.classList.contains('orca-git-gutter') ||
          !target.position
        ) {
          return
        }
        const hunk = findHunkAtLine(hunks, target.position.lineNumber)
        if (!hunk) {
          return
        }
        const anchor = gitGutterHunkAnchorLine(hunk)
        if (peekLine !== null && findHunkAtLine(hunks, peekLine) === hunk) {
          closePeek()
          return
        }
        peekLine = anchor
        renderPeek()
      }),
      ...registerGitGutterActions(ed, {
        showAdjacent,
        stageAtCursor: () => {
          const hunk = hunkAtCursor()
          if (hunk) {
            void stageHunk(hunk)
          }
        },
        revertAtCursor: () => {
          const hunk = hunkAtCursor()
          if (hunk) {
            revertHunk(hunk)
          }
        },
        closePeek
      })
    ]
    const unsubscribe = useAppStore.subscribe((state, previous) => {
      const headMoved =
        headKey !== null &&
        state.gitStatusHeadByWorktree[headKey] !== previous.gitStatusHeadByWorktree[headKey]
      const statusChanged =
        state.gitStatusByWorktree !== previous.gitStatusByWorktree &&
        gitGutterStatusSignature(state, loadedTarget) !== statusKey
      if (headMoved || statusChanged) {
        load()
      }
    })
    load()
    return () => {
      disposed = true
      if (timer) {
        clearTimeout(timer)
      }
      for (const disposable of disposables) {
        disposable.dispose()
      }
      unsubscribe()
      peek.hide()
      decorations.clear()
    }
  }, [mountedEditor, enabled, fileId])
}

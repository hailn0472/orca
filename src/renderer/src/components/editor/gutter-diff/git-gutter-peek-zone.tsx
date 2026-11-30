import type { editor } from 'monaco-editor'
import { createRoot, type Root } from 'react-dom/client'
import { TooltipProvider } from '@/components/ui/tooltip'
import { TranslationScopeProvider } from '@/i18n/translation-scope-provider'
import { installDiffCommentZoneMouseDownStopper } from '@/components/diff-comments/diff-comment-zone-mouse-events'
import {
  GIT_GUTTER_PEEK_HEADER_PX,
  GIT_GUTTER_PEEK_MAX_BODY_LINES,
  GitGutterPeekCard,
  type GitGutterPeekCardProps
} from './GitGutterPeekCard'

// Card borders (2px top, 1px bottom) plus the zone's vertical padding (see .orca-git-gutter-peek-zone).
const PEEK_CHROME_PX = 3 + 8

type OpenZone = {
  zoneId: string
  afterLineNumber: number
  heightInPx: number
  root: Root
  disposeMouseDownStopper: () => void
}

export type GitGutterPeekZone = {
  show: (afterLineNumber: number, props: GitGutterPeekCardProps) => void
  hide: () => void
  isOpen: () => boolean
}

/** One peek per editor: a view zone under the change, holding its own React root. */
export function createGitGutterPeekZone(ed: editor.ICodeEditor): GitGutterPeekZone {
  let open: OpenZone | null = null

  const hide = (): void => {
    const current = open
    if (!current) {
      return
    }
    open = null
    if (ed.getModel()) {
      ed.changeViewZones((accessor) => accessor.removeZone(current.zoneId))
    }
    current.disposeMouseDownStopper()
    // Unmounting inside Monaco's zone batch races its bookkeeping; let the batch finish first.
    queueMicrotask(() => current.root.unmount())
  }

  const show = (afterLineNumber: number, props: GitGutterPeekCardProps): void => {
    const bodyLines = Math.min(
      props.removedLines.length + props.addedLines.length,
      GIT_GUTTER_PEEK_MAX_BODY_LINES
    )
    const heightInPx = GIT_GUTTER_PEEK_HEADER_PX + bodyLines * props.lineHeight + PEEK_CHROME_PX
    if (open && (open.afterLineNumber !== afterLineNumber || open.heightInPx !== heightInPx)) {
      hide()
    }
    if (!open) {
      const domNode = document.createElement('div')
      domNode.className = 'orca-git-gutter-peek-zone'
      const root = createRoot(domNode)
      const disposeMouseDownStopper = installDiffCommentZoneMouseDownStopper(domNode)
      let zoneId = ''
      ed.changeViewZones((accessor) => {
        zoneId = accessor.addZone({
          afterLineNumber,
          heightInPx,
          domNode,
          suppressMouseDown: false
        })
      })
      open = { zoneId, afterLineNumber, heightInPx, root, disposeMouseDownStopper }
    }
    // View zones are separate React roots, so App-level providers don't reach them.
    open.root.render(
      <TranslationScopeProvider>
        <TooltipProvider>
          <GitGutterPeekCard {...props} />
        </TooltipProvider>
      </TranslationScopeProvider>
    )
  }

  return { show, hide, isOpen: () => open !== null }
}

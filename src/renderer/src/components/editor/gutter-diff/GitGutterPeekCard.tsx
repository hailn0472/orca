import type React from 'react'
import { ChevronDown, ChevronUp, Plus, Undo2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { GitGutterHunkKind } from './git-gutter-diff-hunks'

export const GIT_GUTTER_PEEK_HEADER_PX = 30
export const GIT_GUTTER_PEEK_MAX_BODY_LINES = 14

export type GitGutterPeekCardProps = {
  kind: GitGutterHunkKind
  fileName: string
  index: number
  total: number
  removedLines: readonly string[]
  addedLines: readonly string[]
  lineHeight: number
  fontFamily: string
  fontSize: number
  busy: boolean
  canStage: boolean
  onStage: () => void
  onRevert: () => void
  onPrevious: () => void
  onNext: () => void
  onClose: () => void
}

function PeekAction(props: {
  label: string
  shortcut?: string
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={props.label}
          disabled={props.disabled}
          onClick={props.onClick}
        >
          {props.children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {props.shortcut ? `${props.label} (${props.shortcut})` : props.label}
      </TooltipContent>
    </Tooltip>
  )
}

/** Inline review of one change below its lines, like VS Code's dirty-diff peek. */
export function GitGutterPeekCard(props: GitGutterPeekCardProps): React.JSX.Element {
  const t = useTranslate()
  const lineStyle: React.CSSProperties = {
    height: props.lineHeight,
    lineHeight: `${props.lineHeight}px`,
    fontFamily: props.fontFamily,
    fontSize: props.fontSize
  }
  const renderLine = (line: string, kind: 'removed' | 'added', key: number): React.JSX.Element => (
    <div
      key={`${kind}-${key}`}
      className={`orca-git-gutter-peek-line orca-git-gutter-peek-${kind}`}
      style={lineStyle}
    >
      <span className="orca-git-gutter-peek-sign">{kind === 'removed' ? '-' : '+'}</span>
      <span className="whitespace-pre">{line}</span>
    </div>
  )
  return (
    <div
      className={`orca-git-gutter-peek orca-git-gutter-peek-kind-${props.kind}`}
      onKeyDown={(e) => e.key === 'Escape' && props.onClose()}
    >
      <div
        className="flex items-center gap-1 border-b border-border px-2"
        style={{ height: GIT_GUTTER_PEEK_HEADER_PX }}
      >
        <span className="truncate text-xs font-medium text-foreground">{props.fileName}</span>
        <span className="shrink-0 text-xs text-muted-foreground">
          {t('editor.gitGutter.changeCount', '{{index}} of {{total}} changes', {
            index: props.index,
            total: props.total
          })}
        </span>
        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          {props.canStage ? (
            <PeekAction
              label={t('editor.gitGutter.stageChange', 'Stage change')}
              disabled={props.busy}
              onClick={props.onStage}
            >
              <Plus />
            </PeekAction>
          ) : null}
          <PeekAction
            label={t('editor.gitGutter.revertChange', 'Revert change')}
            disabled={props.busy}
            onClick={props.onRevert}
          >
            <Undo2 />
          </PeekAction>
          <PeekAction
            label={t('editor.gitGutter.previousChange', 'Previous change')}
            shortcut="Shift+Alt+F3"
            onClick={props.onPrevious}
          >
            <ChevronUp />
          </PeekAction>
          <PeekAction
            label={t('editor.gitGutter.nextChange', 'Next change')}
            shortcut="Alt+F3"
            onClick={props.onNext}
          >
            <ChevronDown />
          </PeekAction>
          <PeekAction
            label={t('editor.gitGutter.close', 'Close')}
            shortcut="Esc"
            onClick={props.onClose}
          >
            <X />
          </PeekAction>
        </div>
      </div>
      <div
        className="orca-git-gutter-peek-body"
        style={{ maxHeight: props.lineHeight * GIT_GUTTER_PEEK_MAX_BODY_LINES }}
      >
        {props.removedLines.map((line, i) => renderLine(line, 'removed', i))}
        {props.addedLines.map((line, i) => renderLine(line, 'added', i))}
      </div>
    </div>
  )
}

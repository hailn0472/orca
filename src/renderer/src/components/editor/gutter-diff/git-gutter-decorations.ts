import type { editor, IRange } from 'monaco-editor'
import type { GitGutterHunk, GitGutterHunkKind } from './git-gutter-diff-hunks'

// monaco.editor.OverviewRulerLane.Left and MinimapPosition.Gutter; components import Monaco types only.
const OVERVIEW_RULER_LANE_LEFT = 1
const MINIMAP_POSITION_GUTTER = 2

const COLOR_TOKENS: Record<GitGutterHunkKind, string> = {
  added: '--git-decoration-added',
  modified: '--git-decoration-modified',
  deleted: '--git-decoration-deleted'
}

export type GitGutterColors = Record<GitGutterHunkKind, string>

/** The ruler and minimap paint on canvas, so they need resolved colors rather than CSS variables. */
export function readGitGutterColors(element: Element): GitGutterColors {
  const style = getComputedStyle(element)
  const read = (kind: GitGutterHunkKind): string =>
    style.getPropertyValue(COLOR_TOKENS[kind]).trim()
  return { added: read('added'), modified: read('modified'), deleted: read('deleted') }
}

export function gitGutterHunkAnchorLine(hunk: GitGutterHunk): number {
  return Math.max(hunk.startLine, 1)
}

function hunkRange(hunk: GitGutterHunk): IRange {
  const start = gitGutterHunkAnchorLine(hunk)
  const end = hunk.kind === 'deleted' ? start : hunk.endLine
  return { startLineNumber: start, startColumn: 1, endLineNumber: end, endColumn: 1 }
}

export function buildGitGutterDecoration(
  hunk: GitGutterHunk,
  colors: GitGutterColors
): editor.IModelDeltaDecoration {
  const color = colors[hunk.kind]
  const className =
    hunk.kind === 'deleted' && hunk.startLine === 0
      ? 'orca-git-gutter orca-git-gutter-deleted orca-git-gutter-deleted-top'
      : `orca-git-gutter orca-git-gutter-${hunk.kind}`
  return {
    range: hunkRange(hunk),
    options: {
      isWholeLine: true,
      linesDecorationsClassName: className,
      ...(color
        ? {
            overviewRuler: { color, position: OVERVIEW_RULER_LANE_LEFT },
            minimap: { color, position: MINIMAP_POSITION_GUTTER }
          }
        : {})
    }
  }
}

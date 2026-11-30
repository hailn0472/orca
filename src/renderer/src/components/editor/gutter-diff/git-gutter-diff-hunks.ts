import { diffArrays } from 'diff'

/** Pathological diffs give up rather than stall typing; the gutter then clears until the next edit. */
const DIFF_TIMEOUT_MS = 50

export type GitGutterHunkKind = 'added' | 'modified' | 'deleted'

/**
 * One change against the baseline. Buffer lines are 1-based; a `deleted` hunk has no buffer lines and
 * sits after `startLine` (0 = top of file). Baseline lines are a 0-based slice.
 */
export type GitGutterHunk = {
  kind: GitGutterHunkKind
  startLine: number
  endLine: number
  originalStart: number
  originalCount: number
}

/** Changed regions of the buffer against the baseline text, or null when the diff gave up. */
export function computeGitGutterHunks(
  baseLines: string[],
  bufferLines: string[]
): GitGutterHunk[] | null {
  const changes = diffArrays(baseLines, bufferLines, { timeout: DIFF_TIMEOUT_MS })
  if (!changes) {
    return null
  }
  const hunks: GitGutterHunk[] = []
  let bufferLine = 0
  let baseLine = 0
  let pendingRemoved = 0
  const flushRemoved = (): void => {
    if (pendingRemoved > 0) {
      hunks.push({
        kind: 'deleted',
        startLine: bufferLine,
        endLine: bufferLine,
        originalStart: baseLine - pendingRemoved,
        originalCount: pendingRemoved
      })
      pendingRemoved = 0
    }
  }
  for (const change of changes) {
    const count = change.count
    if (change.removed) {
      pendingRemoved += count
      baseLine += count
    } else if (change.added) {
      hunks.push({
        kind: pendingRemoved > 0 ? 'modified' : 'added',
        startLine: bufferLine + 1,
        endLine: bufferLine + count,
        originalStart: baseLine - pendingRemoved,
        originalCount: pendingRemoved
      })
      pendingRemoved = 0
      bufferLine += count
    } else {
      flushRemoved()
      bufferLine += count
      baseLine += count
    }
  }
  flushRemoved()
  return hunks
}

export function hunkBufferLineCount(hunk: GitGutterHunk): number {
  return hunk.kind === 'deleted' ? 0 : hunk.endLine - hunk.startLine + 1
}

/** The baseline with just this hunk taken from the buffer: what staging the hunk writes to the index. */
export function applyHunkToBaseline(
  baseLines: readonly string[],
  bufferLines: readonly string[],
  hunk: GitGutterHunk
): string[] {
  const taken = bufferLines.slice(
    hunk.startLine - 1,
    hunk.startLine - 1 + hunkBufferLineCount(hunk)
  )
  return [
    ...baseLines.slice(0, hunk.originalStart),
    ...taken,
    ...baseLines.slice(hunk.originalStart + hunk.originalCount)
  ]
}

/** The hunk whose lines (or deletion marker) cover `lineNumber`. */
export function findHunkAtLine(
  hunks: readonly GitGutterHunk[],
  lineNumber: number
): GitGutterHunk | null {
  return (
    hunks.find((hunk) =>
      hunk.kind === 'deleted'
        ? Math.max(hunk.startLine, 1) === lineNumber
        : lineNumber >= hunk.startLine && lineNumber <= hunk.endLine
    ) ?? null
  )
}

/** Next (or previous) hunk from `lineNumber`, wrapping around like VS Code. */
export function findAdjacentHunk(
  hunks: readonly GitGutterHunk[],
  lineNumber: number,
  direction: 'next' | 'previous'
): GitGutterHunk | null {
  if (hunks.length === 0) {
    return null
  }
  const anchor = (hunk: GitGutterHunk): number => Math.max(hunk.startLine, 1)
  if (direction === 'next') {
    return hunks.find((hunk) => anchor(hunk) > lineNumber) ?? hunks[0]
  }
  for (let i = hunks.length - 1; i >= 0; i--) {
    const hunk = hunks[i]
    if (hunk.kind === 'deleted' ? anchor(hunk) < lineNumber : hunk.endLine < lineNumber) {
      return hunk
    }
  }
  return hunks.at(-1) ?? null
}

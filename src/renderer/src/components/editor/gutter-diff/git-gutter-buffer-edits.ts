import type { editor, IRange } from 'monaco-editor'
import { hunkBufferLineCount, type GitGutterHunk } from './git-gutter-diff-hunks'

/**
 * The smallest edit that puts one hunk back to its baseline lines, so undo, cursors and other
 * hunks stay where they are. Lines are replaced together with their line breaks.
 */
export type GitGutterEditModel = Pick<
  editor.ITextModel,
  'getEOL' | 'getLineCount' | 'getLineMaxColumn'
>

export function buildGitGutterRevertEdit(
  model: GitGutterEditModel,
  baseLines: readonly string[],
  hunk: GitGutterHunk
): editor.IIdentifiedSingleEditOperation {
  const eol = model.getEOL()
  const lineCount = model.getLineCount()
  const restored = baseLines.slice(hunk.originalStart, hunk.originalStart + hunk.originalCount)
  // 0-based buffer slice [start, end) that the restored lines replace.
  const start = hunk.kind === 'deleted' ? hunk.startLine : hunk.startLine - 1
  const end = start + hunkBufferLineCount(hunk)
  let range: IRange
  let text: string
  if (end < lineCount) {
    range = { startLineNumber: start + 1, startColumn: 1, endLineNumber: end + 1, endColumn: 1 }
    text = restored.map((line) => line + eol).join('')
  } else if (start > 0) {
    // The hunk runs to the last line: take the break before it instead of the one after.
    range = {
      startLineNumber: start,
      startColumn: model.getLineMaxColumn(start),
      endLineNumber: lineCount,
      endColumn: model.getLineMaxColumn(lineCount)
    }
    text = restored.map((line) => eol + line).join('')
  } else {
    range = {
      startLineNumber: 1,
      startColumn: 1,
      endLineNumber: lineCount,
      endColumn: model.getLineMaxColumn(lineCount)
    }
    text = restored.join(eol)
  }
  return { range, text, forceMoveMarkers: true }
}

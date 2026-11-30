import { describe, expect, it } from 'vitest'
import type { IRange } from 'monaco-editor'
import { applyHunkToBaseline, computeGitGutterHunks } from './git-gutter-diff-hunks'
import { buildGitGutterRevertEdit, type GitGutterEditModel } from './git-gutter-buffer-edits'

function fakeModel(lines: string[]): GitGutterEditModel {
  return {
    getEOL: () => '\n',
    getLineCount: () => lines.length,
    getLineMaxColumn: (line: number) => lines[line - 1].length + 1
  }
}

function applyEdit(lines: string[], range: IRange, text: string): string[] {
  const offset = (line: number, column: number): number =>
    lines.slice(0, line - 1).reduce((sum, l) => sum + l.length + 1, 0) + column - 1
  const joined = lines.join('\n')
  return (
    joined.slice(0, offset(range.startLineNumber, range.startColumn)) +
    text +
    joined.slice(offset(range.endLineNumber, range.endColumn))
  ).split('\n')
}

// Baseline/buffer pairs covering changes at the top, middle and end of a file, and emptied files.
const CASES: [string[], string[]][] = [
  [
    ['a', 'b', 'c', 'd', 'e', 'f', ''],
    ['x', 'a', 'B', 'c', 'e', 'f', 'g', '']
  ],
  [
    ['a', 'b', 'c'],
    ['a', 'b']
  ],
  [
    ['a', 'b'],
    ['a', 'b', 'c']
  ],
  [['a'], ['z']],
  [['a', 'b', ''], ['']],
  [[''], ['n', '']],
  [
    ['a', 'b', 'c'],
    ['b', 'c']
  ]
]

describe('git gutter hunk stage and revert', () => {
  it('stages or reverts exactly one hunk and leaves the others', () => {
    for (const [base, buffer] of CASES) {
      const hunks = computeGitGutterHunks(base, buffer)!
      expect(hunks.length).toBeGreaterThan(0)
      for (const hunk of hunks) {
        const staged = applyHunkToBaseline(base, buffer, hunk)
        expect(computeGitGutterHunks(staged, buffer)).toHaveLength(hunks.length - 1)

        const edit = buildGitGutterRevertEdit(fakeModel(buffer), base, hunk)
        const reverted = applyEdit(buffer, edit.range, edit.text!)
        expect(computeGitGutterHunks(base, reverted)).toHaveLength(hunks.length - 1)
      }
    }
  })

  it('reverting every hunk restores the baseline and staging every hunk yields the buffer', () => {
    for (const [base, buffer] of CASES) {
      let reverted = buffer
      let hunks = computeGitGutterHunks(base, reverted)!
      // Each step must remove a hunk; a bounded loop fails instead of hanging when one doesn't.
      for (let step = 0; step < 20 && hunks.length > 0; step++) {
        const edit = buildGitGutterRevertEdit(fakeModel(reverted), base, hunks[0])
        reverted = applyEdit(reverted, edit.range, edit.text!)
        hunks = computeGitGutterHunks(base, reverted)!
      }
      expect(reverted).toEqual(base)

      let staged = base
      hunks = computeGitGutterHunks(staged, buffer)!
      for (let step = 0; step < 20 && hunks.length > 0; step++) {
        staged = applyHunkToBaseline(staged, buffer, hunks[0])
        hunks = computeGitGutterHunks(staged, buffer)!
      }
      expect(staged).toEqual(buffer)
    }
  })
})

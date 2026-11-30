import type { AppState } from '@/store/types'
import type { GitBlameTarget } from '../blame/git-blame-target'

/** The status rows for this path; staging or committing elsewhere changes them and the index. */
export function gitGutterStatusSignature(state: AppState, target: GitBlameTarget | null): string {
  if (!target?.git.worktreeId) {
    return ''
  }
  return (state.gitStatusByWorktree[target.git.worktreeId] ?? [])
    .filter((entry) => entry.path === target.relativePath)
    .map((entry) => `${entry.area}:${entry.status}`)
    .join(',')
}

export function isGitGutterFileUntracked(state: AppState, target: GitBlameTarget): boolean {
  return (state.gitStatusByWorktree[target.git.worktreeId ?? ''] ?? []).some(
    (entry) => entry.path === target.relativePath && entry.area === 'untracked'
  )
}

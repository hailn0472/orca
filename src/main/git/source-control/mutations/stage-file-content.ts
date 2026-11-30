import {
  type GitRuntimeOptions,
  gitOptionsForWorktree
} from '../../command-runner/git-runtime-options'
import { gitExecFileAsync } from '../../command-runner/git-exec-file'
import { invalidateGitReadCaches } from '../git-read-cache-invalidation'
import { gitReportedPath, literalPathspec } from '../git-pathspec'

const REGULAR_FILE_MODE = '100644'

/**
 * Write `content` as the file's index entry without touching the working tree, the way an editor
 * stages one hunk: hash it through the path's clean filters, then point the index entry at it.
 */
export async function stageFileContent(
  worktreePath: string,
  filePath: string,
  content: string,
  options: GitRuntimeOptions = {}
): Promise<void> {
  const gitOptions = gitOptionsForWorktree(worktreePath, options)
  const indexPath = gitReportedPath(filePath, worktreePath, options)
  invalidateGitReadCaches()
  try {
    const { stdout: entries } = await gitExecFileAsync(
      ['ls-files', '--stage', '-z', '--', literalPathspec(filePath, worktreePath, options)],
      gitOptions
    )
    const entry = entries.split('\0').find((line) => line.endsWith(`\t${indexPath}`))
    const [mode, , stage] = entry ? entry.slice(0, entry.indexOf('\t')).split(' ') : []
    if (stage !== undefined && stage !== '0') {
      throw new Error(`${filePath} has unresolved conflicts; resolve them before staging a change.`)
    }
    if (mode !== undefined && mode !== REGULAR_FILE_MODE && mode !== '100755') {
      throw new Error(`${filePath} is not a regular file; stage it as a whole instead.`)
    }
    const { stdout: oid } = await gitExecFileAsync(
      ['hash-object', '-w', '--stdin', `--path=${indexPath}`],
      { ...gitOptions, stdin: content }
    )
    await gitExecFileAsync(
      [
        'update-index',
        '--add',
        '--cacheinfo',
        `${mode ?? REGULAR_FILE_MODE},${oid.trim()},${indexPath}`
      ],
      gitOptions
    )
  } finally {
    invalidateGitReadCaches()
  }
}

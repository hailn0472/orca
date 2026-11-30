import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { stageRuntimeGitContent } from '@/runtime/source-control/git/runtime-git-working-tree-client'
import type { GitBlameTarget } from '../blame/git-blame-target'

/** Writes `content` as the file's index entry; a failure is shown as a toast and reported as false. */
export function stageGitGutterContent(target: GitBlameTarget, content: string): Promise<boolean> {
  return stageRuntimeGitContent(target.git, target.relativePath, content).then(
    () => true,
    (error: unknown) => {
      toast.error(translate('editor.gitGutter.stageFailed', 'Could not stage the change'), {
        description: error instanceof Error ? error.message : String(error)
      })
      return false
    }
  )
}

import { defineFixture } from '../../../component-fixtures/component-fixture'
import { GitGutterPeekCard, GIT_GUTTER_PEEK_HEADER_PX } from './GitGutterPeekCard'
import type { GitGutterHunkKind } from './git-gutter-diff-hunks'

const noop = (): void => {}
const LINE_HEIGHT = 19

function Peek(props: {
  kind: GitGutterHunkKind
  removed: string[]
  added: string[]
}): React.JSX.Element {
  const lines = props.removed.length + props.added.length
  return (
    <div style={{ height: GIT_GUTTER_PEEK_HEADER_PX + lines * LINE_HEIGHT + 11 }}>
      <div className="orca-git-gutter-peek-zone h-full">
        <GitGutterPeekCard
          kind={props.kind}
          fileName="session-store.ts"
          index={2}
          total={5}
          removedLines={props.removed}
          addedLines={props.added}
          lineHeight={LINE_HEIGHT}
          fontFamily="ui-monospace, monospace"
          fontSize={13}
          busy={false}
          canStage
          onStage={noop}
          onRevert={noop}
          onPrevious={noop}
          onNext={noop}
          onClose={noop}
        />
      </div>
    </div>
  )
}

export const modified = defineFixture({
  width: 720,
  render: () => (
    <Peek
      kind="modified"
      removed={['  const timeout = 3000', '  retry(request)']}
      added={['  const timeout = config.timeoutMs ?? 3000', '  await retry(request, { timeout })']}
    />
  )
})

export const deleted = defineFixture({
  width: 720,
  render: () => (
    <Peek
      kind="deleted"
      removed={['  // TODO: remove once the v2 API ships', '  legacyFallback()']}
      added={[]}
    />
  )
})

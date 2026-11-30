import { GENERAL_SETTING_ANCHORS } from '../general/general-setting-anchors'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { useTranslate } from '@/i18n/use-translate'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsSwitchRow } from '../form-controls/SettingsFormControls'

type EditorGitGutterSettingProps = {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}

export function EditorGitGutterSetting({
  settings,
  updateSettings
}: EditorGitGutterSettingProps): React.JSX.Element {
  const t = useTranslate()
  const title = t('settings.general.gitGutterTitle', 'Git change markers')
  const description = t(
    'settings.general.gitGutterDescription',
    'Mark added, changed and deleted lines in the gutter. Click a marker to review, stage or revert the change.'
  )
  return (
    <SearchableSetting
      id={GENERAL_SETTING_ANCHORS.gitGutter}
      title={title}
      description={description}
      keywords={['gutter', 'diff', 'changes', 'git']}
    >
      <SettingsSwitchRow
        label={title}
        description={description}
        checked={settings.editorGitGutter}
        onChange={() => updateSettings({ editorGitGutter: !settings.editorGitGutter })}
      />
    </SearchableSetting>
  )
}

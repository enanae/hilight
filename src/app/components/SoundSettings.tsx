/** Settings → Sounds: the app's few sounds (off by default) and vibration (on, where the device has it). See src/sound/feedback.ts. */
import { soundsOn, vibrationOn } from '../../sound/settings';
import { turnSoundsOn } from '../../sound/feedback';
import { canVibrate } from '../../sound/vibration';
import { SettingsSection, SwitchRow } from './SettingsModal';

export function SoundSettings() {
  return (
    <SettingsSection title="Sounds">
      {/* Placeholder text, for the writer. */}
      <SwitchRow
        label="Sounds"
        checked={soundsOn.value}
        onChange={(on) => (on ? turnSoundsOn() : (soundsOn.value = false))}
        hint="A soft pen stroke when you set a word's level or save a phrase, and a pencil tick in practice. Reading itself stays silent. On an iPhone, follows the silent switch."
      />
      {canVibrate() && (
        <SwitchRow
          label="Vibration"
          checked={vibrationOn.value}
          onChange={(on) => (vibrationOn.value = on)}
          hint="A short tick when holding a word opens its levels, and a small one when you finish a practice session."
        />
      )}
    </SettingsSection>
  );
}

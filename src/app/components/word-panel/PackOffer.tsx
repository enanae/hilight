/**
 * Under "No definition was found.", for a reader who started a Korean, Japanese or Chinese book without its language
 * pack: what the pack does about it, and the button that downloads it. A reader who refused the download met "No
 * definition was found" at every other verb and looked for the pack in Settings in vain (interviews, 24 Dec 2026).
 */
import type { JSX } from 'preact';
import { analyserFor } from '../../../text/analysers/index';
import { setAnalyserEnabled } from '../../analysers';
import { analyserDownloaded, analyserStates, languageName } from '../../state';

/** Whether the language has a pack that is not in use, also after a download that failed: the offer is then the way to try again. */
export function packWouldHelp(lang: string): boolean {
  const kind = analyserStates.value[lang]?.kind ?? 'off';
  return analyserFor(lang) !== null && analyserFor(lang) !== undefined && kind !== 'on';
}

export function PackOffer({ lang }: { lang: string }): JSX.Element {
  const loading = analyserStates.value[lang]?.kind === 'loading';
  const kept = analyserDownloaded.value[lang] === true;
  const size = Math.round(analyserFor(lang)?.sizeMb ?? 0);
  return (
    <div class="word-panel-hanja-question">
      <p>{loading ? 'Downloading the language pack…' : `More words have a definition with the ${languageName(lang)} language pack.`}</p>
      {!loading && (
        <button
          type="button"
          class="panel-button"
          onClick={(event) => {
            event.stopPropagation();
            setAnalyserEnabled(lang, true);
          }}
        >
          {kept ? 'Turn it on' : `Download (${size} MB)`}
        </button>
      )}
    </div>
  );
}

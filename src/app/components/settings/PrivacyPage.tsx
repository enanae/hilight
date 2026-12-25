/**
 * Privacy (one step in from Settings' Data tab): what leaves the device, drawn with each outside service and its control
 * (WhereDataGoes, story GT7), "More about each" in full, whether Listen and translation work here or online, and the
 * usage statistics' switch. What is downloaded is listed on the Storage page.
 */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { deviceNoun } from '../../../device-kind';
import { canSpeak, listenVoice } from '../../../sound/speech';
import { targetLanguage, translationSupport, type TranslationSupport } from '../../../translate/translator';
import { builtInVoice, ENGINE_NAMES } from '../../../voice/voice-table';
import { usesBuiltIn } from '../../listen';
import { language, languageName } from '../../state';
import { deleteUseRecord, downloadUseRecord, hasUseRecord, setUseRecord, useRecordOn, useRecordVersion } from '../../use-record';
import { Icon } from '../Icon';
import { wifiHint } from './DictionaryChoices';
import { BookSection, SmallAction, TickRow } from './parts';
import { WhereDataGoes } from './WhereDataGoes';

export function PrivacyPage(): JSX.Element {
  return (
    <div class="book-page-body">
      <WhereDataGoes controls />
      <MoreAboutEach />
      <ListenAndTranslate />
      <BookSection title="Usage statistics">
        <UseRecord />
      </BookSection>
    </div>
  );
}

/** Two small line drawings (shared parts icon family, 1.6 stroke). */
const SMALL = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;

function DeviceSmall(): JSX.Element {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" {...SMALL}>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.2" />
      <path d="M10.5 18.5h3" />
    </svg>
  );
}

function GlobeSmall(): JSX.Element {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" {...SMALL}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.4 2.4 3.6 5.2 3.6 8.5s-1.2 6.1-3.6 8.5c-2.4-2.4-3.6-5.2-3.6-8.5s1.2-6.1 3.6-8.5z" />
    </svg>
  );
}

/** A part of HiLight that works on this device or online, depending on the language and the browser. */
interface Service {
  name: string;
  /** What does it here. */
  by: string;
  /** Null when nothing does. */
  where: 'device' | 'online' | null;
}

/** Translation, where only a link to Google Translate is left for the language, and Listen with the voice it uses. */
function servicesFor(code: string, support: TranslationSupport | null, voices: readonly SpeechSynthesisVoice[]): Service[] {
  const name = languageName(code);
  const services: Service[] = [];
  if (support === 'none') services.push({ name: `Translation of ${name} sentences`, by: 'A link to Google Translate', where: 'online' });
  const own = usesBuiltIn(code) ? builtInVoice(code) : null;
  if (own) return [...services, { name: 'Listen', by: `${ENGINE_NAMES[own.engine]} ${name} voice`, where: 'device' }];
  if (!canSpeak()) return services;
  const voice = listenVoice(code, voices);
  if (!voice) return [...services, { name: 'Listen', by: `No ${name} voice on this ${deviceNoun()}`, where: null }];
  const by = voice.localService ? `${voice.name}, a voice on this ${deviceNoun()}` : `${voice.name}, an online voice`;
  return [...services, { name: 'Listen', by, where: voice.localService ? 'device' : 'online' }];
}

/** The browser's voices; browsers list them late (Chrome after "voiceschanged"). */
function useBrowserVoices(): readonly SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState<readonly SpeechSynthesisVoice[]>(() => (canSpeak() ? window.speechSynthesis.getVoices() : []));
  useEffect(() => {
    if (!canSpeak()) return;
    const listVoices = () => setVoices(window.speechSynthesis.getVoices());
    window.speechSynthesis.addEventListener?.('voiceschanged', listVoices);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', listVoices);
  }, []);
  return voices;
}

function ListenAndTranslate(): JSX.Element | null {
  const [support, setSupport] = useState<TranslationSupport | null>(null);
  const voices = useBrowserVoices();
  const code = language.value;
  useEffect(() => {
    void translationSupport(code, targetLanguage(code)).then(setSupport, () => setSupport('none'));
  }, [code]);
  const services = servicesFor(code, support, voices);
  if (services.length === 0) return null;
  return (
    <BookSection title="Listening and translation">
      <ul class="space-parts">
        {services.map((service) => (
          <li key={service.name} class="space-part">
            <span class="space-part-text">
              <span class="space-part-name">{service.name}</span>
              <span class="settings-row-hint">{service.by}</span>
            </span>
            <WhereIcon where={service.where} />
          </li>
        ))}
      </ul>
    </BookSection>
  );
}

/** A row's phone or globe: whether that part works on this device or online. */
function WhereIcon({ where }: { where: Service['where'] }): JSX.Element {
  if (!where) return <span class="storage-where" />;
  const label = where === 'device' ? `Works on this ${deviceNoun()}` : 'Works online';
  return (
    <span class="storage-where" role="img" aria-label={label} title={label}>
      {where === 'device' ? <DeviceSmall /> : <GlobeSmall />}
    </span>
  );
}

/**
 * "More about each" (story GT7): the full wording about each outside service, opened on purpose, so in ink at body
 * size. It was the separate Privacy window, which this page replaces (story DD8). Keep it true with the cards above.
 */
function MoreAboutEach(): JSX.Element {
  return (
    <details class="data-sources data-more">
      <summary>
        More about each service
        <Icon name="chevron-down" class="fold-chevron" />
      </summary>
      <p>
        Wiktionary is run by the Wikimedia Foundation. It sees the word and your internet address, as any website you visit would (
        <a href="https://foundation.wikimedia.org/wiki/Policy:Privacy_policy" target="_blank" rel="noopener noreferrer">
          Wikimedia's privacy policy
        </a>
        ). With your own dictionary, the word goes to that address instead.
      </p>
      <p>{`Looking words up ahead of time sends the dictionary the new words on the page you are reading, a few at a time${wifiHint()}`}</p>
      <p>
        When Share anonymous usage data is on, HiLight tells{' '}
        <a href="https://www.goatcounter.com/" target="_blank" rel="noopener noreferrer">
          GoatCounter
        </a>{' '}
        once a day that it was opened, so that HiLight’s maker can see whether anyone uses it. That is all HiLight sends: not who you are,
        what you read, your words, settings, screen or the page that linked here. GoatCounter does not keep your internet address. Nothing
        is sent when your browser asks sites not to track you.
      </p>
      <p>
        {`Listen uses a voice on this ${deviceNoun()} when there is one. Where the browser only has an online voice, as Chrome has on some computers, the word goes to the company that runs that voice. The list below shows which voice is used.`}
      </p>
      <p>HiLight itself, its font and its language packs come from GitHub Pages, where the app is published. GitHub sees that your device downloaded them, not what you read.</p>
      <p>
        {`HiLight translates sentences and phrases on this ${deviceNoun()} when it can. When it can’t, it shows a link to Google Translate, and nothing goes to Google unless you follow the link.`}
      </p>
    </details>
  );
}

function UseRecord(): JSX.Element {
  const [confirming, setConfirming] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  void useRecordVersion.value;
  const kept = hasUseRecord();
  return (
    <>
      <TickRow
        label="Keep usage statistics"
        hint="Counts how you use HiLight, on this device only. To see the counts, save them as a file."
        checked={useRecordOn.value}
        onChange={(on) => {
          setUseRecord(on);
          setConfirming(false);
        }}
      />
      <p class="try-actions" role="status">
        {confirming ? (
          <>
            Delete all your usage statistics? This can't be undone.{' '}
            <SmallAction
              danger
              onClick={() => {
                deleteUseRecord();
                setConfirming(false);
                setSaved(null);
              }}
            >
              Delete
            </SmallAction>{' '}
            <SmallAction onClick={() => setConfirming(false)}>Keep it</SmallAction>
          </>
        ) : (
          kept && (
            <>
              {saved !== null && `Your statistics are in the file ${saved}. `}
              <SmallAction onClick={() => setSaved(downloadUseRecord())}>Save as a file</SmallAction> <SmallAction onClick={() => setConfirming(true)}>Delete the statistics</SmallAction>
            </>
          )
        )}
      </p>
    </>
  );
}

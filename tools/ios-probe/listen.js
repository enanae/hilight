// Listen in the iPhone's own Safari, with a real finger (Ane, 27 Dec 2026: a downloaded voice that was not used, and two
// voices at once). Safari lists its voices in its own way, and lets a page make sound only from a press. Run with the
// iphone-probe workflow: `pack` es walks the device's voice, words and a phrase read aloud as they are opened, and
// HiLight's own voice from the question to the download and after; `pack` ar the same on an iPhone for a language whose voice from HiLight
// needs too much memory there, so that the device's must read. A new device for every part. A report's `faults` must be
// empty: the workflow fails otherwise. One part alone: es-device, es-words, es-phrase or es-voice.
// `heard` is what was read since the report before.
(() => {
  const STEP_KEY = 'hilight-probe-listen';
  const { sleep, post, until, report, openTheBook, take, closeWhatsNew, emptyTheDevice, answerForWiktionary } = window.walk;
  const { hand } = window;
  const [lang, onlyPart] = (new URLSearchParams(location.search).get('pack') ?? 'es').split('-');
  const BOOK = { ar: 'arabic', es: 'spanish' }[lang];
  const LONGEST_WAIT_FOR_A_VOICE_MS = 90000;
  const LONGEST_DOWNLOAD_MS = 600000;
  /** HiLight ends its own voice after 30 seconds without a word. */
  const UNTIL_THE_VOICE_SLEEPS_MS = 35000;

  /** Every word begun or ended by either kind of voice, and those that were read over another. */
  let heard = [];
  let overlaps = [];
  const speaking = new Map();
  const note = (what) => heard.push({ ...what, at: Math.round(performance.now()) });

  function begins(key, by, what) {
    if (speaking.size > 0) overlaps.push(`${by} began while ${[...speaking.values()].join(' and ')} was reading`);
    speaking.set(key, by);
    note({ by, ...what, event: 'start' });
  }
  function ends(key, by, event) {
    if (speaking.delete(key)) note({ by, event });
    else if (event === 'error') note({ by, event });
  }

  function hearTheDevice() {
    const speak = speechSynthesis.speak.bind(speechSynthesis);
    speechSynthesis.speak = (utterance) => {
      // Nothing to read: HiLight readies the page's sound with it (readySoundInFirstPress in src/app/listen.ts).
      if (utterance.text === '') return speak(utterance);
      note({ by: 'device', event: 'asked', text: utterance.text, voice: utterance.voice?.name ?? null, address: utterance.voice?.voiceURI ?? null });
      utterance.addEventListener('start', () => begins(utterance, 'device', { text: utterance.text }));
      utterance.addEventListener('end', () => ends(utterance, 'device', 'end'));
      utterance.addEventListener('error', (event) => {
        ends(utterance, 'device', 'error');
        note({ by: 'device', event: `error: ${event.error}` });
      });
      speak(utterance);
    };
    const cancel = speechSynthesis.cancel.bind(speechSynthesis);
    speechSynthesis.cancel = () => {
      cancel();
      for (const [key, by] of speaking) if (by === 'device') ends(key, by, 'stopped');
    };
  }

  /** HiLight's voice is played as sound files in Safari (src/voice/play-sound.ts); the silent one that readies the page's sound is no word. */
  const SHORTEST_WORD_S = 0.05;
  function hearHiLight() {
    const { play } = HTMLMediaElement.prototype;
    const heardFrom = new WeakSet();
    HTMLMediaElement.prototype.play = function () {
      const asked = performance.now();
      this.dataset.asked = String(asked);
      if (!heardFrom.has(this)) {
        heardFrom.add(this);
        this.addEventListener('playing', () => {
          if (this.duration < SHORTEST_WORD_S) return;
          begins(this, 'hilight', { seconds: Math.round(this.duration * 100) / 100, waitedMs: Math.round(performance.now() - Number(this.dataset.asked)) });
          // The clock of the sound stands still when Safari has not let the page play.
          setTimeout(() => note({ by: 'hilight', event: 'clock', moved: Math.round(this.currentTime * 100) / 100 }), 300);
        });
        this.addEventListener('ended', () => ends(this, 'hilight', 'end'));
        this.addEventListener('pause', () => ends(this, 'hilight', 'stopped'));
      }
      return play.call(this);
    };
  }

  /** What Safari's list of voices is at the first question of a page, and whether it grows later. */
  let firstList = null;
  const names = () => speechSynthesis.getVoices().filter((voice) => voice.lang.startsWith(lang)).map(({ name, voiceURI, localService, default: usual, lang: tag }) => `${name} ${tag} ${voiceURI}${localService ? '' : ' online'}${usual ? ' default' : ''}`);
  function askForTheList() {
    firstList = speechSynthesis.getVoices().length;
    speechSynthesis.addEventListener?.('voiceschanged', () => note({ event: 'voiceschanged', voices: speechSynthesis.getVoices().length }));
  }

  const messages = () => [...document.querySelectorAll('.message-line')].map((line) => line.textContent.replace(/\s+/g, ' ').trim());
  const button = (name, within) => until(() => window.__e2e.button(name, within), name);
  const pressListen = async () => hand.tap(await button('Listen', '.hl-popup'));
  const pressListenTwice = async () => (await pressListen(), pressListen());
  const openAWord = async () => {
    const { words, popup } = window.__e2e;
    await hand.tap(words().find((word) => word.textContent.trim().length > 3));
    await until(popup, 'the word panel');
    await sleep(1000);
  };
  const slideOverTwoWords = async () => {
    const { words, popup, rect, inView } = window.__e2e;
    const onOneLine = (word, next) => next && inView(word) && inView(next) && Math.abs(rect(word).y - rect(next).y) < 2;
    // Waited for: the first look found none in the run of 27 Dec 2026.
    const pair = await until(() => {
      const all = words();
      const first = all.findIndex((word, at) => word.textContent.trim().length > 3 && onOneLine(word, all[at + 1]));
      return first >= 0 && all.slice(first, first + 2);
    }, 'two words on one line');
    await hand.drag(...pair.map(rect));
    await until(popup, "the phrase's panel");
    await sleep(1000);
  };
  const nextWord = async () => {
    await hand.tap(await until(() => document.querySelector('.panel-nav-next'), 'Next word'));
    await sleep(1000);
  };

  /** Says what was read since the last report; `faults` when another voice, none or two of them read. */
  async function say(step, by, more = {}) {
    const begun = () => heard.filter(({ event }) => event === 'start');
    await until(() => begun().length > 0, 'a voice', LONGEST_WAIT_FOR_A_VOICE_MS).catch(() => {});
    await until(() => speaking.size === 0, 'the end of the word', 15000).catch(() => {});
    await sleep(1500);
    const readers = [...new Set(begun().map((one) => one.by))];
    await report(step, {
      heard,
      messages: messages(),
      ...more,
      faults: [
        ...(readers.length === 1 && readers[0] === by ? [] : [`read by ${readers.join(' and ') || 'no voice'}, not by ${by}`]),
        ...overlaps,
        ...heard.filter(({ event, moved }) => event === 'clock' && moved <= 0).map(() => 'the sound of the page did not play'),
        ...(more.faults ?? []),
      ],
    });
    heard = [];
    overlaps = [];
  }

  async function leaveAndComeBack() {
    await hand.leaveAndComeBack();
    await sleep(3000);
  }

  /** What Ane did before the voice went silent on an iPhone (27 Dec 2026). */
  async function visitSettingsAndAnotherApp() {
    const open = () => document.querySelector('dialog[open]');
    await take({ place: 'Settings' });
    await until(open, 'Settings');
    await hand.leaveAndComeBack(60);
    await sleep(3000);
    await take({ press: 'Close', within: 'dialog[open]', partial: true });
    await until(() => !open(), 'Settings closed', 5000);
    await sleep(1000);
  }

  async function theDevicesVoiceReads(from) {
    await pressListen();
    await say(`${from}: Listen`, 'device', { faults: messages().length > 0 ? [`a message: ${messages().join(' | ')}`] : [] });
    await nextWord();
    await pressListenTwice();
    await say(`${from}: Listen pressed twice on the next word`, 'device');
    await leaveAndComeBack();
    await pressListen();
    await say(`${from}: Listen after another app`, 'device');
  }

  async function downloadTheVoice() {
    await pressListen();
    const offered = () => document.querySelector('.action-toast');
    await until(offered, 'the question about the download');
    await post('/probe/shot?name=voice-offered');
    await report('the download is offered', { messages: messages() });
    await hand.tap(offered().querySelector('.message-line-close'));
    await say('No to the download', 'device');
    await pressListen();
    await until(offered, 'the question asked again');
    await hand.tap(await button('Download', '.action-toast'));
    await until(() => /Downloading|Starting/.test(messages().join()), 'the download shown', 5000);
    await report('the download is shown', { messages: messages() });
    await until(() => /is ready/.test(messages().join()), 'the voice ready', LONGEST_DOWNLOAD_MS);
    await say('the first word in the downloaded voice', 'hilight');
    await post('/probe/shot?name=voice-ready');
  }

  async function theDownloadedVoiceReads() {
    await downloadTheVoice();
    await nextWord();
    await pressListen();
    await say('the next word', 'hilight');
    await pressListenTwice();
    await say('Listen pressed twice', 'hilight');
    await leaveAndComeBack();
    await pressListen();
    await say('Listen after another app', 'hilight');
    await visitSettingsAndAnotherApp();
    await openAWord();
    await pressListen();
    await say('Listen after Settings and a minute in another app', 'hilight');
    await sleep(UNTIL_THE_VOICE_SLEEPS_MS);
    await nextWord();
    await pressListen();
    await say('Listen after the voice was ended', 'hilight');
  }

  const ALL_PARTS = [
    { id: 'device', name: "the device's voice", settings: {}, walk: async () => (await openAWord(), theDevicesVoiceReads("the device's voice")) },
    {
      id: 'words',
      name: 'words read aloud when opened',
      settings: { 'hilight-read-aloud': 'on' },
      async walk() {
        await openAWord();
        await say('a word opened', 'device');
        await nextWord();
        await say('the next word opened', 'device');
      },
    },
    {
      id: 'phrase',
      name: 'a phrase read aloud when the finger is lifted',
      settings: { 'hilight-read-aloud': 'on' },
      async walk() {
        // The reader's first press in a new book, and one that opens no word: Safari lets a page speak only after a press.
        const start = () => window.__e2e.root().querySelector('.hl-lead-row')?.shadowRoot?.querySelector('.hl-title-page-start');
        await closeWhatsNew();
        await hand.tap(await until(start, 'Start reading'));
        await until(() => !start(), 'the title page gone');
        await sleep(1000);
        await slideOverTwoWords();
        const phrase = window.__e2e.popupLabel();
        await say('a phrase picked', 'device', { phrase, faults: phrase?.startsWith('Phrase: ') ? [] : [`not a phrase: ${phrase}`] });
      },
    },
    {
      id: 'voice',
      name: "HiLight's voice chosen",
      settings: { 'hilight-listen-voice': 'hilight' },
      walk: async () => (await openAWord(), lang === 'ar' ? theDevicesVoiceReads("HiLight's voice chosen") : theDownloadedVoiceReads()),
    },
  ];
  const PARTS = ALL_PARTS.filter(({ id }) => !onlyPart || id === onlyPart);

  async function walkPart({ name, walk }) {
    await hand.closeTips();
    await openTheBook(BOOK);
    await hand.findThePage();
    await report(`${name}: begun`, { firstList, voices: names(), messages: messages() });
    heard = [];
    await walk();
  }

  async function run() {
    const [number, stage] = (localStorage.getItem(STEP_KEY) ?? '0 empty').split(' ');
    const part = PARTS[Number(number)];
    if (!part) return;
    if (stage === 'empty') {
      await emptyTheDevice();
      localStorage.setItem('hilight-first-hint', 'seen');
      for (const [key, value] of Object.entries(part.settings)) localStorage.setItem(key, value);
      localStorage.setItem(STEP_KEY, `${number} walk`);
      return location.reload();
    }
    localStorage.setItem(STEP_KEY, `${Number(number) + 1} empty`);
    answerForWiktionary();
    if (number === '0') await post('/probe/report', { step: 'start', ua: navigator.userAgent });
    try {
      await walkPart(part);
    } catch (error) {
      await post(`/probe/shot?name=stopped-${number}`);
      await post('/probe/report', { step: `${part.name}: stopped`, heard, messages: messages(), faults: [`not reached: ${error.message}`] });
    }
    if (PARTS[Number(number) + 1]) return location.reload();
    await hand.end();
    await post('/probe/report', { step: 'done' });
  }

  hearTheDevice();
  hearHiLight();
  askForTheList();
  addEventListener('load', () => run().catch((error) => post('/probe/report', { step: 'error', error: `${error} ${error?.stack ?? ''}` })));
})();

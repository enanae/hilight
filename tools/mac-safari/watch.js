// In the page, before the app: notes every sound the page plays, so that the check can compare it with what the Mac plays.
(() => {
  const played = [];
  const note = (by, seconds, more = {}) => played.push({ by, seconds, at: Date.now(), ...more });
  const contexts = [];
  window.AudioContext = class extends window.AudioContext {
    constructor(...options) {
      super(...options);
      contexts.push(this);
    }
  };
  const { start } = AudioBufferSourceNode.prototype;
  AudioBufferSourceNode.prototype.start = function (...args) {
    const samples = this.buffer.getChannelData(0);
    const loudness = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
    note('samples', this.buffer.duration, { loudness, state: this.context.state, session: navigator.audioSession?.type });
    window.__sounds.last = { samples: samples.slice(), rate: this.buffer.sampleRate };
    return start.apply(this, args);
  };
  const { play } = HTMLMediaElement.prototype;
  HTMLMediaElement.prototype.play = function (...args) {
    this.addEventListener('playing', () => note('file', this.duration), { once: true });
    return play.apply(this, args);
  };
  const speak = speechSynthesis.speak.bind(speechSynthesis);
  speechSynthesis.speak = (utterance) => {
    utterance.addEventListener('start', () => note('device', 1.5, { voice: utterance.voice?.name }));
    speak(utterance);
  };
  /** The last word again from its samples, in a new AudioContext. To be called within a press. */
  const afresh = () => {
    const context = new contexts[0].constructor();
    const source = context.createBufferSource();
    const { samples, rate } = window.__sounds.last;
    source.buffer = context.createBuffer(1, samples.length, rate);
    source.buffer.copyToChannel(samples, 0);
    source.connect(context.destination);
    void context.resume();
    source.start();
  };
  /** The last word again as a sound file. To be called within a press. */
  const asFile = async () => {
    const { samples, rate } = window.__sounds.last;
    const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
    const write = (at, letters) => [...letters].forEach((letter, i) => view.setUint8(at + i, letter.charCodeAt(0)));
    write(0, 'RIFF'), view.setUint32(4, 36 + samples.length * 2, true), write(8, 'WAVEfmt '), view.setUint32(16, 16, true);
    view.setUint16(20, 1, true), view.setUint16(22, 1, true), view.setUint32(24, rate, true), view.setUint32(28, rate * 2, true);
    view.setUint16(32, 2, true), view.setUint16(34, 16, true), write(36, 'data'), view.setUint32(40, samples.length * 2, true);
    samples.forEach((x, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
    await new Audio(URL.createObjectURL(new Blob([view], { type: 'audio/wav' }))).play();
  };
  /** As a file, once every AudioContext of the page is closed. To be called within a press. */
  const asFileAlone = () => {
    for (const context of contexts) if (context.state !== 'closed') void context.close();
    return asFile();
  };
  window.__sounds = { played, last: null, afresh, asFile, asFileAlone, states: () => contexts.map((context) => `${context.state} ${context.currentTime.toFixed(1)}`) };
})();

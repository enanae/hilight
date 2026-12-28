// The Privacy page: the same picture as the app's own (src/app/components/settings/WhereDataGoes.tsx). Keep the two
// in step: every request the app makes is one of the services below.
export function privacyPage({ icon, contactFoot }) {
  const kept = [
    [icon('open-book', 20), 'Your books'],
    ['<span class="book" style="font-weight:600">Aa</span>', 'Your words and their levels'],
    [icon('note', 20), 'Your notes'],
    [icon('translate-sentence', 20), 'Sentence translations'],
  ];
  const service = (name, what, line, onlyIfAsked = false) =>
    `<div class="service${onlyIfAsked ? ' maybe' : ''}"><h3>${name} <span>· ${what}</span></h3><p>${line}</p></div>`;

  return {
    title: 'Privacy: no account, no cookies, no ads | HiLight',
    description: 'HiLight stores your books and words on your device. No account, cookies or ads. Which services it connects to, and what they receive.',
    body: `
<h1>Privacy</h1>
<p class="lead">HiLight runs in your browser. Your books and words are stored on your device, and you don’t need an account.</p>

<section class="device" aria-label="Stored on your device">
  <p class="device-head">${icon('check')}<b>Stored only on your device</b></p>
  <ul>${kept.map(([ic, what]) => `<li>${ic}${what}</li>`).join('')}</ul>
  <p class="stays">${icon('close', 20)}No account, no cookies and no ads. The only count is that the app was opened, once a day, and you can turn it off.</p>
</section>

<h2>Services HiLight connects to</h2>
<div class="services">
  ${service('Wiktionary', 'dictionary', 'HiLight sends words from your book to Wiktionary to look up definitions: each word you look up, and, if “Download definitions ahead” is on in Settings, a few of the new words on your page. You can choose a different dictionary in Settings.')}
  ${service('GoatCounter', 'visitor count', 'Once a day, HiLight tells GoatCounter that it was opened, so I can see how many people use it. No personal details are sent. You can turn this off in Settings, and nothing is sent if your browser is set to “Do Not Track”.')}
  ${service('GitHub', 'website hosting', 'The app is hosted on GitHub. Your browser downloads HiLight from there, like any website, together with the language packs, translation files and voices for reading aloud.')}
  ${service('Google Translate', 'only if you ask', 'Only when you use a Google Translate link. HiLight then opens the sentence or phrase on Google’s website.', true)}
  ${service('Online voices', 'only if you ask', 'HiLight uses a voice on your device whenever there is one. If your browser has none for the language, as in Chrome on some computers, pressing Listen sends the word to the company that runs the online voice.', true)}
  ${service('An app you choose', 'only if you ask', 'Only when you send a backup from a phone or tablet, or share a phrase or sentence with another app. You then pick an app, and only that app gets the file or the sentence.', true)}
</div>

<section class="block">
  <div class="section-ic"><div class="ic">${icon('back-up')}</div><h2>Backups</h2></div>
  <p>Your words and books are kept in your browser on this device. If you clear your browser data for this site, they are deleted. Save a backup file to keep a copy, or to move your words to another device. <a href="../help/#backup">How to make a backup</a></p>
</section>

${contactFoot('Questions about privacy?', false)}
`,
  };
}

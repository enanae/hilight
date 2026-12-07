// The Privacy page: the same picture as the app's own (src/app/components/settings/WhereDataGoes.tsx). Keep the two
// in step: every request the app makes is one of the services below.
export function privacyPage({ icon, contactFoot }) {
  const kept = [
    [icon('open-book', 20), 'Books'],
    ['<span class="book" style="font-weight:600">Aa</span>', 'Words and levels'],
    [icon('note', 20), 'Notes'],
    [icon('text', 20), 'Translating sentences'],
  ];
  const service = (dir, name, kind, line, maybe = false) =>
    `<div class="service${maybe ? ' maybe' : ''}"><span class="dir" aria-hidden="true">${dir}</span><h3>${name}${kind ? ` <span>· ${kind}</span>` : ''}</h3><p>${line}</p></div>`;

  return {
    title: 'Privacy: no account, no cookies, no trackers | HiLight',
    description: 'HiLight keeps your books and words on your device. No account, cookies, ads or trackers. What goes to Wiktionary, GoatCounter and GitHub, and why.',
    body: `
<h1>Privacy</h1>
<p class="lead">HiLight runs in your browser. Your books and words stay on your device, and there is no account to make.</p>

<section class="device" aria-label="On your device">
  <p class="device-head">${icon('add-square')}<b>On your device</b><span>· HiLight runs here</span></p>
  <ul>${kept.map(([ic, what]) => `<li>${ic}${what}</li>`).join('')}</ul>
  <p class="stays">${icon('check', 20)}These never leave your device.</p>
  <p class="stays">${icon('close', 20)}HiLight has no account, cookies, ads or trackers.</p>
</section>

<p class="edge"><span aria-hidden="true">↓</span> goes out to the internet · <span aria-hidden="true">↑</span> comes in</p>

<div class="services">
  ${service('↓', 'Wiktionary', 'dictionary', 'Gets <span class="book">casa</span>, each word you look up. You can choose another dictionary in Settings.')}
  ${service('↓', 'GoatCounter', 'visit counter', 'Gets “opened”, once a day, if Count my visit is on. Nothing is sent if your browser asks sites not to track you.')}
  ${service('↑', 'GitHub', 'hosts HiLight’s files', 'Sends you the app, language packs and translation models; sees only the download.')}
  ${service('↓', 'Google Translate', '', 'Gets a sentence only if you tap “Open in Google Translate”.', true)}
</div>

<section class="block">
  <div class="section-ic"><div class="ic">${icon('back-up')}</div><h2>Your words are yours</h2></div>
  <p>Everything is kept in your browser's storage on this device. Save a backup file to keep a copy, or to move your words to another device. Clearing the browser's data for this site deletes them.</p>
</section>

${contactFoot('Questions about privacy?', false)}
`,
  };
}

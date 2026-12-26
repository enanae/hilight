// Closes one of two tabs of HiLight by hand, in each of the two ways Safari has, and starts the other tab again: that
// start must not say "HiLight closed unexpectedly" (src/app/crash-guard.ts). A tab closed by a script while it was on
// screen was taken for a crash (thread "Keep memory low across several tabs", 26 Dec 2026). Run with the iphone-probe
// workflow and `pack` es. The first tab stays; the second only asks for its own end.
(() => {
  const STEP_KEY = 'hilight-probe-close-tab';
  const IN_USE_KEY = 'hilight-in-use';
  const WAYS = ['menu', 'overview'];
  const { sleep, post, until, emptyTheDevice } = window.walk;
  const { hand } = window;
  /** Held by the second tab as long as it lives, so the first one knows when it is gone. */
  const SECOND_LIVES = 'hilight-probe-second-tab';
  const second = new URLSearchParams(location.search).get('tab');

  /** What the app has kept about the tabs open. */
  const kept = () => JSON.parse(localStorage.getItem(IN_USE_KEY) ?? 'null');
  const saysItCrashed = () => document.body.textContent.includes('closed unexpectedly');

  /** In the second tab: what Safari tells the page as it is closed is kept for the first one. */
  async function beClosed(way) {
    void navigator.locks.request(SECOND_LIVES, () => new Promise(() => {}));
    localStorage.setItem(`${STEP_KEY}-open`, 'yes');
    const told = [];
    const note = (event) => {
      told.push(`${event.type} ${document.visibilityState}`);
      localStorage.setItem(`${STEP_KEY}-told`, told.join(', '));
    };
    document.addEventListener('visibilitychange', note);
    addEventListener('pagehide', note);
    await sleep(6000);
    await post('/probe/report', { step: `${way}: second tab open`, kept: kept() });
    await hand.closeTab(way);
  }

  function openSecondTab(way) {
    const link = document.createElement('a');
    link.href = `?pack=es&tab=${way}`;
    link.target = '_blank';
    link.textContent = 'second tab';
    link.style.cssText = 'position:fixed;inset:30% 10%;z-index:99999;background:white';
    document.body.append(link);
    return hand.tap(link);
  }

  async function closeOneBy(way) {
    for (const key of ['told', 'open']) localStorage.removeItem(`${STEP_KEY}-${key}`);
    await hand.findThePage();
    await openSecondTab(way);
    await until(() => localStorage.getItem(`${STEP_KEY}-open`), 'the second tab', 120000);
    await navigator.locks.request(SECOND_LIVES, () => {});
    await until(() => document.visibilityState === 'visible', 'the first tab in front again', 60000);
    await sleep(3000);
    await post('/probe/report', { step: `${way}: second tab closed`, told: localStorage.getItem(`${STEP_KEY}-told`), kept: kept() });
  }

  async function run() {
    if (second) return beClosed(second);
    const stage = localStorage.getItem(STEP_KEY) ?? 'empty';
    if (stage === 'done') return;
    if (stage === 'empty') {
      await emptyTheDevice();
      localStorage.setItem(STEP_KEY, '0');
      return location.reload();
    }
    const round = Number(stage);
    if (round === 0) await post('/probe/report', { step: 'start', ua: navigator.userAgent });
    else {
      await sleep(8000);
      await post(`/probe/shot?name=after-${WAYS[round - 1]}`);
      await post('/probe/report', { step: `${WAYS[round - 1]}: the next start`, faults: saysItCrashed() ? ['the next start says that HiLight closed unexpectedly'] : [], kept: kept() });
    }
    if (round === WAYS.length) {
      localStorage.setItem(STEP_KEY, 'done');
      await hand.end();
      return post('/probe/report', { step: 'done' });
    }
    await hand.closeTips();
    localStorage.setItem(STEP_KEY, String(round + 1));
    await closeOneBy(WAYS[round]);
    location.reload();
  }

  addEventListener('load', () => run().catch((error) => post('/probe/shot?name=stopped').then(() => post('/probe/report', { step: 'error', error: `${error} ${error?.stack ?? ''}` }))));
})();

import { OPENING_STEP_ORDER, type Opening, type OpeningFrom, type OpeningStep } from '../opening';

/** The steps of opening a book, as the page names them (story O1). */
export const OPENING_STEPS: Record<OpeningStep, string> = {
  unpack: 'Book opened',
  start: 'Finding where the story starts',
  mark: 'Showing your marks',
};
/** How far the bar is along at each step. */
const OPENING_PROGRESS: Record<OpeningStep, number> = { unpack: 0.15, start: 0.45, mark: 0.75 };
const FROM: Record<OpeningFrom, string> = { files: 'from Files', device: 'kept on this device', starter: 'a free book from HiLight', pasted: 'the text you pasted' };

/**
 * Said under the steps once the page has been up a while (cover.ts, LONG_WAIT_MS): what makes opening slow. The packs
 * named are those of 40 MB or more (analysers/index.ts; tests/opening-note.test.ts keeps them in step). index.html's
 * loading page holds the same line, unseen, so that the page is the same height from its first frame.
 */
export const SLOW_OPENING_NOTE = 'Opening a long book, or using the Japanese or Korean language pack, takes longer.';

/** While the book waits for its language pack: the last step's words, and how far the pack has got (0 to 1). */
export interface PackStep {
  label: string;
  progress: number;
}

/** "1.4 MB", "640 KB": a file's size as the page says it. */
export function fileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  // A file under 1 KB was shown as "1 KB": an empty file of 4 bytes looked as if it held text (red team 21 Dec, F9).
  if (bytes < 1024) return bytes === 1 ? '1 byte' : `${bytes} bytes`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * In the page's place while a book opens with none on screen (story O1): the book's title (the file's name until the
 * title is read), where it came from and its size, a bar, and the three steps with the current one in bold. After a
 * while, a line under them says what makes opening slow.
 */
export function OpeningPage({ open, pack, long = false }: { open: Opening; pack?: PackStep; long?: boolean }) {
  const at = pack ? OPENING_STEP_ORDER.indexOf('mark') : OPENING_STEP_ORDER.indexOf(open.step);
  const name = open.title ?? open.file?.name ?? null;
  const { file } = open;
  // A book kept on this device says only that: its size is no news, and the page drawn before the script (index.html)
  // can't know it, so it would appear a moment later.
  const size = file && file.from !== 'device' && file.size > 0 ? fileSize(file.size) : null;
  const from = file ? [FROM[file.from], size].filter(Boolean).join(' · ') : null;
  // The last step, the marks, waits for the language pack: the bar goes on from there with the pack.
  const progress = pack ? OPENING_PROGRESS.mark + (1 - OPENING_PROGRESS.mark) * pack.progress : OPENING_PROGRESS[open.step];
  return (
    <>
      {name && <p class="hl-opening-title">{name}</p>}
      {from && <p class="hl-opening-from">{from}</p>}
      <div class="hl-opening-bar" aria-hidden="true">
        <b style={{ width: `${progress * 100}%` }} />
      </div>
      <ol class="hl-opening-steps">
        {OPENING_STEP_ORDER.map((step, i) => (
          <li key={step} class={i < at ? 'done' : i === at ? 'now' : undefined} aria-current={i === at ? 'step' : undefined}>
            {step === 'unpack' && i === at ? 'Opening the book' : step === 'mark' && pack ? pack.label : OPENING_STEPS[step]}
          </li>
        ))}
      </ol>
      {/* Its place is kept from the start, so that the page never moves when it shows. */}
      <p class={long ? 'hl-opening-note shown' : 'hl-opening-note'}>{SLOW_OPENING_NOTE}</p>
    </>
  );
}

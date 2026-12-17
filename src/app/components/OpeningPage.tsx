import { OPENING_STEP_ORDER, type Opening, type OpeningFrom, type OpeningStep } from '../opening';

/** The steps of opening a book, as the page names them (story O1). */
export const OPENING_STEPS: Record<OpeningStep, string> = {
  unpack: 'Book opened',
  start: 'Finding where the story starts',
  mark: 'Showing your marks',
};
/** How far the bar is along at each step. */
const OPENING_PROGRESS: Record<OpeningStep, number> = { unpack: 0.15, start: 0.45, mark: 0.75 };
const FROM: Record<OpeningFrom, string> = { files: 'from Files', device: 'kept on this device', starter: 'a free book from HiLight' };

/** "1.4 MB", "640 KB": a file's size as the page says it. */
export function fileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * In the page's place while a book opens with none on screen (story O1): the book's title (the file's name until the
 * title is read), where it came from and its size, a bar, and the three steps with the current one in bold.
 */
export function OpeningPage({ open }: { open: Opening }) {
  const at = OPENING_STEP_ORDER.indexOf(open.step);
  const name = open.title ?? open.file?.name ?? null;
  const { file } = open;
  const from = file ? [FROM[file.from], file.size > 0 ? fileSize(file.size) : null].filter(Boolean).join(' · ') : null;
  return (
    <>
      {name && <p class="hl-opening-title">{name}</p>}
      {from && <p class="hl-opening-from">{from}</p>}
      <div class="hl-opening-bar" aria-hidden="true">
        <b style={{ width: `${OPENING_PROGRESS[open.step] * 100}%` }} />
      </div>
      <ol class="hl-opening-steps">
        {OPENING_STEP_ORDER.map((step, i) => (
          <li key={step} class={i < at ? 'done' : i === at ? 'now' : undefined} aria-current={i === at ? 'step' : undefined}>
            {step === 'unpack' && i === at ? 'Opening the book' : OPENING_STEPS[step]}
          </li>
        ))}
      </ol>
    </>
  );
}

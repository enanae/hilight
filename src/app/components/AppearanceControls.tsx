/**
 * The controls for how the book looks that both Settings and the toolbar's
 * Aa sheet show: text size and line spacing (the colour scheme is
 * ThemeChoice). They read and write the same signals, so a change in one
 * shows in the other.
 */
import { useId, useLayoutEffect, useRef } from 'preact/hooks';
import { LiveRegion } from './LiveRegion';
import { createSectionView, type SectionView } from '../../reader/section-view';
import { FONT_SIZE, LINE_SPACINGS, fontSample, fontSize, language, lineSpacing, type LineSpacing } from '../state';
import { SegmentedChoice } from './ThemeChoice';

const LINE_SPACING_OPTIONS: { value: LineSpacing; label: string }[] = [
  { value: 'tight', label: 'Tight' },
  { value: 'normal', label: 'Normal' },
  { value: 'loose', label: 'Loose' },
];

/** Tight, Normal, Loose. */
export function LineSpacingChoice({ stacked = false }: { stacked?: boolean }) {
  return <SegmentedChoice label="Line spacing" options={LINE_SPACING_OPTIONS} value={lineSpacing.value} onChange={(v) => (lineSpacing.value = v)} stacked={stacked} />;
}

/** Says `text` through a live region when it changes, not when first drawn. */
function SaidOnChange({ text }: { text: string }) {
  const first = useRef(text);
  const changed = useRef(false);
  if (text !== first.current) changed.current = true;
  return <LiveRegion text={changed.current ? text : null} />;
}

/** "A−", the size, "A+", and, with `preview`, under them a sample sentence set as the book is. */
export function TextSize({ preview = true }: { preview?: boolean }) {
  const id = useId();
  const sample = fontSample(language.value);
  const size = fontSize.value;
  const step = (by: number) => (fontSize.value = Math.min(FONT_SIZE.max, Math.max(FONT_SIZE.min, size + by)));
  return (
    <div class="setting-row setting-text-size" role="group" aria-labelledby={`${id}-label`}>
      <span id={`${id}-label`} class="setting-label">
        Text size
      </span>
      <div class="settings-stepper">
        <button type="button" class="btn-secondary" aria-label="Smaller text" disabled={size <= FONT_SIZE.min} onClick={() => step(-1)}>
          A−
        </button>
        <output class="settings-stepper-value" aria-label={`Text size ${size}`}>
          {size}
        </output>
        {/* A change is said from a region there before it; opening the sheet says nothing extra. */}
        <SaidOnChange text={`Text size ${size}`} />
        <button type="button" class="btn-secondary settings-stepper-larger" aria-label="Larger text" disabled={size >= FONT_SIZE.max} onClick={() => step(1)}>
          A+
        </button>
      </div>
      {preview && <FontPreview text={sample.text} lang={sample.lang} dir={sample.dir} />}
    </div>
  );
}

/** The sample sentence set as the book is: the book's own stylesheet in a shadow root, with the reader's size and line spacing. */
function FontPreview({ text, lang, dir }: { text: string; lang: string; dir: 'ltr' | 'rtl' }) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<SectionView | null>(null);
  useLayoutEffect(() => {
    view.current ??= createSectionView(host.current!);
    const { content } = view.current;
    content.lang = lang;
    content.dir = dir;
    // One sentence, ragged: broken at spaces, never inside a word, and no wide gaps from justifying two lines.
    content.style.setProperty('hyphens', 'manual');
    content.style.setProperty('-webkit-hyphens', 'manual');
    content.style.setProperty('--book-align', 'start');
    const p = content.ownerDocument.createElement('p');
    p.textContent = text;
    content.replaceChildren(p);
  }, [text, lang, dir]);
  return (
    <div
      ref={host}
      class="font-preview"
      data-preview=""
      style={{ '--hl-font-size': `${fontSize.value}px`, '--hl-line-factor': String(LINE_SPACINGS[lineSpacing.value]) }}
    />
  );
}

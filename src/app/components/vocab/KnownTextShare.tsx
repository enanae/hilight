/**
 * How much of a book's text the reader has marked Known, drawn (story GT3): a big "54%" with "of this book's text you
 * marked Known" beside it, a bar of Known over the Unknown tint, a thin ink notch where it was before with its label
 * under it ("40% when you began", "48% before this round"), and a key: "● Known" and an underlined "Aa" for "not
 * marked yet". Vocabulary shows it, and so does the end of a Sort round (Ane, 8 Dec).
 */
import type { ComponentChildren, JSX } from 'preact';
import { KNOWN, UNKNOWN } from '../../../types';
import { percentText } from '../../../percent';
import { levels } from '../../state';
import { levelName } from '../LevelMark';
import { ChapterStrip } from '../ChapterStrip';
import type { Strip } from '../../chapter-strip';

interface Props {
  /** The share known now, 0 to 1. */
  known: number;
  /** The share known before, and what "before" is ("when you began"); none when unknown. */
  before: { share: number; when: string } | null;
  /** The open book's chapters, the whole strip under the lens (R21 B); none outside a book. */
  strip?: Strip | null;
  children?: ComponentChildren;
}

export function KnownTextShare({ known, before, strip = null, children }: Props): JSX.Element {
  const config = levels.value;
  return (
    <div class="vt-share">
      <p class="vt-share-line">
        <b>{percentText(known)}</b>
        <span>
          of the text in this book
          <br />
          you marked {levelName(config, KNOWN)}
        </span>
      </p>
      {strip && <ChapterStrip strip={strip} />}
      <div class="vt-share-track">
        <div class="vt-share-bar" aria-hidden="true">
          <i data-level={KNOWN} style={{ width: `${known * 100}%` }} />
        </div>
        {before && (
          <>
            <span class="vt-share-began" style={{ insetInlineStart: `${before.share * 100}%` }} aria-hidden="true" />
            <span class="vt-share-began-label" data-edge={labelEdge(before.share)} style={{ insetInlineStart: `${before.share * 100}%` }}>
              {percentText(before.share)} {before.when}
            </span>
          </>
        )}
      </div>
      <p class="vt-share-key">
        {([KNOWN, UNKNOWN] as const).map((level) => (
          <span key={level}>
            <span class="level-mark vt-share-aa" data-level={level} aria-hidden="true">
              Aa
            </span>
            {/* The pale part holds every word not Known yet, Learning ones too, not only Unknown (promise B-022). */}
            {level === KNOWN ? levelName(config, level) : `Not ${levelName(config, KNOWN)} yet`}
          </span>
        ))}
      </p>
      {children}
    </div>
  );
}

/** Near an end of the bar the label starts or ends at the notch, so it never runs off the panel. */
function labelEdge(share: number): 'start' | 'end' | undefined {
  return share < 0.2 ? 'start' : share > 0.8 ? 'end' : undefined;
}

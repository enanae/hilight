/**
 * The stylesheet that gives each level its mark. One rule per stored id
 * (0 to 5), keyed on data-level, that sets custom properties only; the rules
 * that draw the marks for each script, for vertical text, names, grammar
 * words, more contrast and forced colours read them (book-words.css in the
 * book, .level-mark in base.css outside it). An id the configuration does
 * not have gets the properties of the level it is shown as (displayLevel).
 *
 *   --level-text        the level's colour as text (counts, badges), whatever its style
 *   --level-band        the level's colour as its mark shows it: the tint, the line, or the text colour (the vocabulary band)
 *   --mark-decoration   underline when the level has a line, else none (the line as a text decoration)
 *   --mark-line         the line's colour
 *   --mark-line-image   the line as a background layer, for Chinese, Japanese and vertical text; none without one
 *   --mark-tint-image   the tint as a background layer; none without one
 *   --mark-cap-left-image, --mark-cap-right-image   the tint's round ends in running text, as background layers drawn
 *                       --mark-cap wide (the highlight's shape: a band with rounded ends, like a marker's); none without a tint
 *   --mark-cap-top-image, --mark-cap-bottom-image  the same round ends at the top and bottom of a vertical column
 *   --mark-edge-image   a line along the tint's lower edge, drawn --mark-edge-width tall (0 unless the marks are strong); none without a tint
 *   --mark-text         the word's text colour with the "coloured text" style; initial (the text colour) otherwise
 *   --mark-forced-*     forced colours: a text decoration whose style, colour and width depend on the level's place in the order
 */
import { CURATED_COLOURS, levelOf, levelRank, type LevelColour, type LevelConfig } from './config';
import type { Level } from '../types';

const IDS: Level[] = [0, 1, 2, 3, 4, 5];

/** How much of a custom colour its tint has, mixed with the page colour. */
const CUSTOM_TINT_PERCENT = 30;

/** Line styles in forced colours by place in the order; the default's unknown (solid) and learning (double) as before. Names have dots of their own. */
const FORCED_STYLES = ['solid', 'double', 'dashed', 'wavy', 'dotted', 'solid'] as const;

/** A colour's line, tint and text as CSS values: tokens for a curated colour, the hex (and a mix with the page) for a custom one. */
export function colourValues(color: LevelColour): { line: string; tint: string; text: string } {
  if ((CURATED_COLOURS as readonly string[]).includes(color)) {
    return { line: `var(--mark-${color}-line)`, tint: `var(--mark-${color}-tint)`, text: `var(--mark-${color}-text)` };
  }
  return { line: color, tint: `color-mix(in srgb, ${color} ${CUSTOM_TINT_PERCENT}%, var(--bg))`, text: color };
}

/** How much of a round end is solid colour; the rest fades out, so that the curve is not jagged. */
const SOLID_PERCENT = 90;
/** The half-ellipse is drawn this much of its layer long beside the band, so that its solid part is as tall as the band. */
const ALONG_THE_BAND_PERCENT = Number((50 / (SOLID_PERCENT / 100)).toFixed(2));

/**
 * One round end of a tint: half an ellipse filling its layer, centred on the edge that meets the band (centre given as
 * a background position), so a --mark-cap wide layer the height of the band rounds that end off. The solid part meets
 * the band at its full height: with a soft edge counted in pixels it stopped a little short of it, and a small step
 * showed at each corner on a sharp screen (Ane's iPhone, 25 Dec 2026).
 */
function roundEnd(tint: string, centre: string, lines: 'across' | 'down'): string {
  const size = lines === 'across' ? `100% ${ALONG_THE_BAND_PERCENT}%` : `${ALONG_THE_BAND_PERCENT}% 100%`;
  return `radial-gradient(${size} at ${centre}, ${tint} ${SOLID_PERCENT}%, transparent)`;
}

function rule(levels: LevelConfig, id: Level): string {
  const level = levelOf(levels, id);
  const rank = levelRank(levels, id);
  const { line, tint, text } = colourValues(level.color);
  const has = (style: string) => level.style === style;
  const props: [string, string][] = [
    ['--level-text', text],
    ['--level-band', has('highlight') ? tint : has('underline') ? line : text],
    ['--mark-decoration', has('underline') ? 'underline' : 'none'],
    ['--mark-line', has('underline') ? line : 'transparent'],
    ['--mark-line-image', has('underline') ? 'linear-gradient(var(--mark-line-paint, var(--mark-line)), var(--mark-line-paint, var(--mark-line)))' : 'none'],
    ['--mark-tint-image', has('highlight') ? `linear-gradient(${tint}, ${tint})` : 'none'],
    ['--mark-cap-left-image', has('highlight') ? roundEnd(tint, '100% 50%', 'across') : 'none'],
    ['--mark-cap-right-image', has('highlight') ? roundEnd(tint, '0 50%', 'across') : 'none'],
    ['--mark-cap-top-image', has('highlight') ? roundEnd(tint, '50% 100%', 'down') : 'none'],
    ['--mark-cap-bottom-image', has('highlight') ? roundEnd(tint, '50% 0', 'down') : 'none'],
    ['--mark-edge-image', has('highlight') ? `linear-gradient(${text}, ${text})` : 'none'],
    ['--mark-text', has('text') ? text : 'initial'],
    ['--mark-forced-line', has('none') ? 'none' : 'underline'],
    ['--mark-forced-style', FORCED_STYLES[rank] ?? 'solid'],
    ['--mark-forced-colour', rank % 2 === 1 ? 'Highlight' : 'CanvasText'],
    ['--mark-forced-width', rank % 2 === 1 ? '2px' : '1px'],
  ];
  return `[data-level='${id}'] {\n${props.map(([name, value]) => `  ${name}: ${value};`).join('\n')}\n}`;
}

/** How much of a level's colour its faint preview keeps (R21 design A): clearly fainter than the real mark. */
const PREVIEW_TINT_PERCENT = 55;
const PREVIEW_LINE_PERCENT = 50;
const PREVIEW_EDGE_PERCENT = 35;

/**
 * The faint look of a level, for the word under a laptop's pointer that a click would give it (data-next, set by the
 * reader; book-words.css and base.css draw it): a paler tint with a thin outline in the level's colour, a paler line,
 * or paler coloured text. A level with no mark has nothing to show but the pointer's wash.
 */
function previewRule(levels: LevelConfig, id: Level): string {
  const level = levelOf(levels, id);
  const { line, tint, text } = colourValues(level.color);
  const has = (style: string) => level.style === style;
  const faint = (colour: string, percent: number) => `color-mix(in srgb, ${colour} ${percent}%, transparent)`;
  const props: [string, string][] = [
    ['--next-decoration', has('underline') ? 'underline' : 'none'],
    ['--next-line', has('underline') ? faint(line, PREVIEW_LINE_PERCENT) : 'transparent'],
    ['--next-line-image', has('underline') ? `linear-gradient(${faint(line, PREVIEW_LINE_PERCENT)}, ${faint(line, PREVIEW_LINE_PERCENT)})` : 'none'],
    ['--next-tint-image', has('highlight') ? `linear-gradient(${faint(tint, PREVIEW_TINT_PERCENT)}, ${faint(tint, PREVIEW_TINT_PERCENT)})` : 'none'],
    ['--next-edge', has('highlight') ? faint(text, PREVIEW_EDGE_PERCENT) : 'transparent'],
    ['--next-text', has('text') ? `color-mix(in srgb, ${text} 60%, var(--text))` : 'var(--text)'],
  ];
  return `[data-next='${id}'] {\n${props.map(([name, value]) => `  ${name}: ${value};`).join('\n')}\n}`;
}

/** The rules for every stored id under a configuration. */
export function levelsCss(levels: LevelConfig): string {
  return `/* Word levels (generated from the reader's configuration, src/levels/marks.ts). */\n${IDS.map((id) => rule(levels, id)).join('\n')}\n${IDS.map((id) => previewRule(levels, id)).join('\n')}\n`;
}

// ─── Contrast of a custom colour used as text ────────────────────────

/** [r, g, b] of #rrggbb, rgb() or rgba() (alpha ignored); null for anything else. */
export function parseColour(value: string): [number, number, number] | null {
  const v = value.trim();
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(v);
  if (hex) return [parseInt(hex[1]!, 16), parseInt(hex[2]!, 16), parseInt(hex[3]!, 16)];
  const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(v);
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null;
}

function luminance([r, g, b]: [number, number, number]): number {
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio of two colours (1 to 21), or null when either cannot be read. */
export function contrastRatio(a: string, b: string): number | null {
  const x = parseColour(a);
  const y = parseColour(b);
  if (!x || !y) return null;
  const [light, dark] = [luminance(x), luminance(y)].sort((p, q) => q - p) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

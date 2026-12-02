/**
 * The word levels the reader works with: unknown, the reader's own levels,
 * known, in that order. Each has an id (what is stored with a word), a name,
 * a colour and a style of mark. Unknown is id 0 and known id 2 in every
 * configuration, so every saved word and every backup keeps its meaning; the
 * level that was "learning" before levels could be changed keeps id 1, and
 * further levels get 3, 4 and 5. One configuration for the whole app.
 *
 * A word can be stored with an id the configuration does not have (the level
 * was removed on another device, or a backup from a richer configuration was
 * restored). It keeps that id, and is shown, counted, filtered and cycled as
 * the nearest lower level that exists (see displayLevel).
 */
import { KNOWN, UNKNOWN, type Level } from '../types';

/** A line under the word, a tint over its lower part, coloured text; "none" leaves the word plain (any level). */
export const LEVEL_STYLES = ['underline', 'highlight', 'text', 'none'] as const;
export type LevelStyle = (typeof LEVEL_STYLES)[number];

/** How the start screen's caption describes each style ("Underlined: unknown"). */
export const STYLE_WORDS: Record<LevelStyle, string> = { underline: 'Underlined', highlight: 'Tinted', text: 'Coloured', none: 'Plain' };

/** The curated colours, each defined per colour scheme in theme-tokens.css (--mark-<name>-line, -tint, -text). */
export const CURATED_COLOURS = ['violet', 'blue', 'teal', 'green', 'amber', 'orange', 'red', 'grey'] as const;
export type CuratedColour = (typeof CURATED_COLOURS)[number];
/** A curated colour's name, or a custom colour as #rrggbb (lower case), used in every scheme. */
export type LevelColour = CuratedColour | `#${string}`;

export interface LevelDef {
  id: Level;
  name: string;
  color: LevelColour;
  style: LevelStyle;
}

/** Ordered: unknown first, known last, the reader's levels between. */
export type LevelConfig = readonly LevelDef[];

/** The ids a reader-defined level can have, in the order a new level takes them. */
export const READER_LEVEL_IDS = [1, 3, 4, 5] as const satisfies readonly Level[];
export const MAX_READER_LEVELS = READER_LEVEL_IDS.length;
export const NAME_MAX = 24;
export const LEVELS_KEY = 'hilight-levels';

/** The app as it was before levels could be changed: unknown underlined in violet, learning tinted amber, known plain. */
export const DEFAULT_LEVELS: LevelConfig = [
  { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
  { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
  { id: 2, name: 'Known', color: 'green', style: 'none' },
];

/** The name a level gets when its stored name is empty: the default name of unknown, learning and known. */
export function defaultName(id: Level): string {
  return DEFAULT_LEVELS.find((level) => level.id === id)?.name ?? 'Learning';
}

const HEX = /^#[0-9a-f]{6}$/i;

export function isLevelColour(value: unknown): value is LevelColour {
  return typeof value === 'string' && (CURATED_COLOURS.includes(value as CuratedColour) || HEX.test(value));
}

/** A name as stored: trimmed, at most NAME_MAX characters (whole code points); empty gives the level's default name. */
export function cleanName(name: string, id: Level): string {
  const trimmed = [...name.trim()].slice(0, NAME_MAX).join('').trim();
  return trimmed || defaultName(id);
}

function parseLevel(value: unknown, position: 'first' | 'middle' | 'last'): LevelDef | null {
  if (typeof value !== 'object' || value === null) return null;
  const { id, name, color, style } = value as Record<string, unknown>;
  const expected = position === 'first' ? id === UNKNOWN : position === 'last' ? id === KNOWN : READER_LEVEL_IDS.includes(id as never);
  if (!expected || typeof name !== 'string' || !isLevelColour(color)) return null;
  if (!LEVEL_STYLES.includes(style as LevelStyle)) return null;
  return { id: id as Level, name: cleanName(name, id as Level), color: (color.startsWith('#') ? color.toLowerCase() : color) as LevelColour, style: style as LevelStyle };
}

/**
 * A stored or restored configuration, validated strictly: anything but a list
 * of 2 to 6 well-formed levels, unknown (id 0) first and known (id 2) last,
 * the others with distinct ids from 1, 3, 4, 5, gives the default. Names are
 * trimmed and cut to NAME_MAX characters; colours are a curated name or
 * #rrggbb; styles one of underline, highlight, text or none.
 */
export function parseLevels(value: unknown): LevelConfig {
  return validLevels(value) ?? DEFAULT_LEVELS;
}

/** As parseLevels, but null for a value that is not a configuration. */
export function validLevels(value: unknown): LevelConfig | null {
  if (!Array.isArray(value) || value.length < 2 || value.length > MAX_READER_LEVELS + 2) return null;
  const levels: LevelDef[] = [];
  for (const [i, entry] of value.entries()) {
    const level = parseLevel(entry, i === 0 ? 'first' : i === value.length - 1 ? 'last' : 'middle');
    if (!level || levels.some((l) => l.id === level.id)) return null;
    levels.push(level);
  }
  return levels;
}

/** Whether a configuration is the default one (names, colours and styles alike). */
export function isDefaultLevels(levels: LevelConfig): boolean {
  return JSON.stringify(levels) === JSON.stringify(DEFAULT_LEVELS);
}

/** The configured levels, in order, as id and name: for anything that picks words by level. */
export function configuredLevels(levels: LevelConfig): { id: Level; name: string }[] {
  return levels.map(({ id, name }) => ({ id, name }));
}

/**
 * The level a stored id is shown as: itself when configured; else the
 * nearest configured reader-defined level with a lower id (ids grow in the
 * order levels were added), else unknown. Known (2) is always configured.
 */
export function displayLevel(levels: LevelConfig, id: number): Level {
  if (levels.some((level) => level.id === id)) return id as Level;
  const lower = READER_LEVEL_IDS.filter((r) => r < id && levels.some((level) => level.id === r));
  return lower.at(-1) ?? UNKNOWN;
}

/** The definition of the level a stored id is shown as. */
export function levelOf(levels: LevelConfig, id: number): LevelDef {
  const shown = displayLevel(levels, id);
  return levels.find((level) => level.id === shown) ?? levels[0]!;
}

/** Where a stored id stands in the order: 0 for unknown, levels.length - 1 for known. */
export function levelRank(levels: LevelConfig, id: number): number {
  return levels.findIndex((level) => level.id === displayLevel(levels, id));
}

/** The level a tap moves a word on to: the next in the order, from known back to unknown. */
export function nextLevel(levels: LevelConfig, id: number): Level {
  return levels[(levelRank(levels, id) + 1) % levels.length]!.id;
}

/** The reader-defined levels (between unknown and known). */
export function readerLevels(levels: LevelConfig): LevelDef[] {
  return levels.slice(1, -1);
}

/**
 * A level's name where the interface writes a status in lower case ("3
 * learning kept"): the default names as the interface has always written
 * them, a name the reader chose as they wrote it.
 */
export function lowerName(level: LevelDef): string {
  return DEFAULT_LEVELS.some((d) => d.name === level.name) ? level.name.toLowerCase() : level.name;
}

// ─── Changes made in Settings ────────────────────────────────────────

/**
 * A new level, added just before known: the first free id (preferring one
 * no saved word has, see `inUse`), the first curated colour no level uses, a
 * tint, and the name "New level" ("New level 2" and on when that is taken):
 * a name that says nothing about the levels around it, which may have been renamed.
 */
export function addLevel(levels: LevelConfig, inUse: ReadonlySet<Level> = new Set()): LevelConfig {
  const free = READER_LEVEL_IDS.filter((id) => !levels.some((level) => level.id === id));
  if (free.length === 0) return levels;
  const id = free.find((f) => !inUse.has(f)) ?? free[0]!;
  const color = CURATED_COLOURS.find((c) => !levels.some((level) => level.color === c)) ?? 'blue';
  const taken = (name: string) => levels.some((level) => level.name === name);
  let name = 'New level';
  for (let n = 2; taken(name); n++) name = `New level ${n}`;
  const level: LevelDef = { id, name, color, style: 'highlight' };
  return [...levels.slice(0, -1), level, levels.at(-1)!];
}

/** The configuration without a reader-defined level (unknown and known stay). */
export function removeLevel(levels: LevelConfig, id: Level): LevelConfig {
  if (id === UNKNOWN || id === KNOWN) return levels;
  return levels.filter((level) => level.id !== id);
}

/** Move a reader-defined level one place up (-1) or down (1) among the reader's levels; ids do not change. */
export function moveLevel(levels: LevelConfig, id: Level, by: -1 | 1): LevelConfig {
  const at = levels.findIndex((level) => level.id === id);
  const to = at + by;
  if (at <= 0 || at >= levels.length - 1 || to <= 0 || to >= levels.length - 1) return levels;
  const next = [...levels];
  [next[at], next[to]] = [next[to]!, next[at]!];
  return next;
}

/** The configuration with one level changed; unchanged when the result is not a valid configuration. */
export function updateLevel(levels: LevelConfig, id: Level, change: Partial<Omit<LevelDef, 'id'>>): LevelConfig {
  return validLevels(levels.map((level) => (level.id === id ? { ...level, ...change } : level))) ?? levels;
}

// ─── The switch "Underline unknown words", which the Unknown level's style replaced ───

/** What the reader's old switch is written as: 'on' while unknown words have a mark, 'off' while the Unknown level is "No mark". */
export const MARK_UNKNOWN_KEY = 'hilight-mark-unknown';

/** The style Unknown has when its mark is switched back on from "No mark" (the one it has by default). */
const UNKNOWN_MARKED_STYLE: LevelStyle = DEFAULT_LEVELS[0]!.style;

/** Whether unknown words wear a mark under a configuration: what the old switch meant. */
export function unknownIsMarked(levels: LevelConfig): boolean {
  return levels[0]?.style !== 'none';
}

/** The configuration with unknown words marked (in the style unknown has by default if it had none) or with no mark. */
export function withUnknownMark(levels: LevelConfig, marked: boolean): LevelConfig {
  if (marked === unknownIsMarked(levels)) return levels;
  return updateLevel(levels, UNKNOWN, { style: marked ? UNKNOWN_MARKED_STYLE : 'none' });
}

/**
 * Where a reader who had the old switch off gets "No mark" on Unknown: the
 * stored switch value ('off') applied to a configuration that still marks
 * unknown words. Nothing else changes (names, colours and the other levels
 * stay). Run on every load and after a restore; once applied the
 * configuration already says it, so it does nothing the second time.
 */
export function migrateUnderlineSwitch(levels: LevelConfig, storedSwitch: string | null | undefined): LevelConfig {
  return storedSwitch === 'off' ? withUnknownMark(levels, false) : levels;
}

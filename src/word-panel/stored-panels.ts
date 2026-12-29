/**
 * The word panels a reader keeps: the one in use for every book, those for the books in one language, and those saved with
 * a name. A panel that comes with HiLight or has a name is never changed by moving things on it: that makes the reader's
 * own panel. A panel is kept as it was arranged; what does not fit the screen or the letters gives way only when it is drawn.
 */
import type { Area, LetterSize, Panel, Placed } from './panel';
import { isIn } from './panel';
import { canBeInFull, canStandOnLine, canStandUnderMore, isPart, looksOf, type Look, type PartId } from './parts';
import { putBack } from './moves';
import { FIXED_PARTS, STARTING_NAMES, STARTING_PANELS, type StartingName } from './starting-panels';

export interface NamedPanel {
  name: string;
  panel: Panel;
}

interface Kept {
  now: Panel;
  /** The reader's own, while another one is in use. */
  own?: Panel;
  /** The own panel before this one, which a change to another panel took the place of. */
  earlier?: Panel;
}

export interface StoredPanels {
  all?: Kept;
  only?: Readonly<Record<string, Kept>>;
  saved?: readonly NamedPanel[];
}

export type PanelScope = 'all' | 'language';

const isSame = (one: Panel, other: Panel): boolean => JSON.stringify({ ...one, letters: 0 }) === JSON.stringify({ ...other, letters: 0 });

export const scopeIn = (stored: StoredPanels, language: string): PanelScope => (stored.only?.[language] ? 'language' : 'all');
const keptIn = (stored: StoredPanels, language: string): Kept | undefined => stored.only?.[language] ?? stored.all;

/** The panel in use for books in this language; null while the reader has chosen none. */
export const panelIn = (stored: StoredPanels, language: string): Panel | null => keptIn(stored, language)?.now ?? null;
/** The reader's own panel that waits while another is in use, and the one before it. */
export const ownIn = (stored: StoredPanels, language: string): { own: Panel | null; earlier: Panel | null } => {
  const { own = null, earlier = null } = keptIn(stored, language) ?? {};
  return { own, earlier };
};

/** Whether this is a panel the reader has arranged and not given a name, so that it would be lost if another took its place. */
export function isUnsaved(stored: StoredPanels, panel: Panel): boolean {
  return ![...Object.values(STARTING_PANELS), ...(stored.saved ?? []).map((one) => one.panel)].some((known) => isSame(known, panel));
}

/** One of the panels a reader can choose. Those that come with HiLight and those the reader has saved have a name. */
export interface Choice {
  from: StartingName | 'own' | 'earlier' | 'saved';
  name?: string;
  panel: Panel;
  isNow: boolean;
}

/** Every panel to choose between, in an order that stays the same whichever is in use. */
export function choicesIn(stored: StoredPanels, language: string): Choice[] {
  const { now = STARTING_PANELS.standard, own = now, earlier } = keptIn(stored, language) ?? {};
  const isOwn = (panel: Panel | undefined): panel is Panel => panel !== undefined && isUnsaved(stored, panel);
  const all: Omit<Choice, 'isNow'>[] = [
    ...STARTING_NAMES.map((from) => ({ from, panel: STARTING_PANELS[from] })),
    ...(isOwn(own) && !(earlier && isSame(own, earlier)) ? [{ from: 'own' as const, panel: own }] : []),
    ...(isOwn(earlier) ? [{ from: 'earlier' as const, panel: earlier }] : []),
    ...(stored.saved ?? []).map(({ name, panel }) => ({ from: 'saved' as const, name, panel })),
  ];
  const at = all.findIndex(({ panel }) => isSame(panel, now));
  return all.map((one, index) => ({ ...one, isNow: index === at }));
}

function withKept(stored: StoredPanels, language: string, kept: Kept): StoredPanels {
  return scopeIn(stored, language) === 'language' ? { ...stored, only: { ...stored.only, [language]: kept } } : { ...stored, all: kept };
}

/** The reader has changed the panel. A change to a panel with a name or one from HiLight begins a new own panel. */
export function withChange(stored: StoredPanels, language: string, panel: Panel): StoredPanels {
  const { now, own, earlier } = keptIn(stored, language) ?? {};
  const isOwn = now && isUnsaved(stored, now) && !(earlier && isSame(now, earlier));
  const before = isOwn ? earlier : (own ?? (now && earlier && isSame(now, earlier) ? undefined : earlier));
  return withKept(stored, language, { now: panel, ...(before && { earlier: before }) });
}

/** The reader has chosen another panel. The letters keep their size, and an own panel waits. */
export function withChoice(stored: StoredPanels, language: string, chosen: Panel): StoredPanels {
  const kept = keptIn(stored, language);
  const isOwn = kept && isUnsaved(stored, kept.now) && !(kept.earlier && isSame(kept.now, kept.earlier));
  const own = isOwn ? kept.now : kept?.own;
  const now = { ...chosen, letters: kept?.now.letters ?? chosen.letters };
  return withKept(stored, language, { now, ...(own && !isSame(own, now) && { own }), ...(kept?.earlier && { earlier: kept.earlier }) });
}

export function withLetterSize(stored: StoredPanels, language: string, letters: LetterSize): StoredPanels {
  const kept = keptIn(stored, language) ?? { now: STARTING_PANELS.standard };
  return withKept(stored, language, { ...kept, now: { ...kept.now, letters } });
}

/** The panel in use is for the books in this language only, or for all books. A panel of the reader's own that it takes the place of there becomes the earlier one. */
export function withScope(stored: StoredPanels, language: string, scope: PanelScope): StoredPanels {
  if (scope === scopeIn(stored, language)) return stored;
  const { [language]: _dropped, ...only } = stored.only ?? {};
  const kept = keptIn(stored, language) ?? { now: STARTING_PANELS.standard };
  if (scope === 'language') return { ...stored, only: { ...only, [language]: kept } };
  const replaced = [stored.all?.now, stored.all?.own].find((panel) => panel && isUnsaved(stored, panel) && !isSame(panel, kept.now));
  return { ...stored, all: { ...kept, ...(replaced && { earlier: replaced }) }, only };
}

/** Save the panel in use with a name. One that has the name already is replaced, and with `instead` the panel gets its new name. */
export function withSaved(stored: StoredPanels, language: string, name: string, instead?: string): StoredPanels {
  const kept = keptIn(stored, language);
  if (!kept) return stored;
  const saved = [...(stored.saved ?? []).filter((one) => one.name !== name && one.name !== instead), { name, panel: kept.now }];
  return { ...stored, saved };
}

/** Delete a saved panel. Where it is in use it stays, as the reader's own, and an own panel that waits there becomes the earlier one. */
export function withoutSaved(stored: StoredPanels, name: string): StoredPanels {
  const deleted = stored.saved?.find((one) => one.name === name);
  if (!deleted) return stored;
  const released = ({ own, ...kept }: Kept): Kept => (own && !isSame(kept.now, deleted.panel) ? { ...kept, own } : { ...kept, ...(own && { earlier: own }) });
  const only = Object.fromEntries(Object.entries(stored.only ?? {}).map(([language, kept]) => [language, released(kept)]));
  return { ...stored, ...(stored.all && { all: released(stored.all) }), ...(stored.only && { only }), saved: stored.saved!.filter((one) => one !== deleted) };
}

/** What is stored after a backup is restored: its panels, and those made here that it has nothing in place of. */
export function mergePanels(stored: StoredPanels, restored: StoredPanels): StoredPanels {
  const only = { ...stored.only, ...restored.only };
  const names = new Set(restored.saved?.map(({ name }) => name));
  const saved = [...(stored.saved ?? []).filter(({ name }) => !names.has(name)), ...(restored.saved ?? [])];
  return { ...stored, ...restored, ...(Object.keys(only).length > 0 && { only }), ...(saved.length > 0 && { saved }) };
}

/** What was stored, without anything this version does not know, and with everything a panel must have. */
export function readPanels(stored: unknown): StoredPanels {
  if (!isRecord(stored)) return {};
  const all = readKept(stored.all);
  const only = Object.entries(isRecord(stored.only) ? stored.only : {}).flatMap(([language, value]) => {
    const kept = readKept(value);
    return kept ? [[language, kept] as const] : [];
  });
  const saved = (Array.isArray(stored.saved) ? stored.saved : []).flatMap((one: unknown): NamedPanel[] => {
    const panel = isRecord(one) ? readPanel(one.panel) : null;
    return panel && isRecord(one) && typeof one.name === 'string' && one.name !== '' ? [{ name: one.name, panel }] : [];
  });
  return { ...(all && { all }), ...(only.length > 0 && { only: Object.fromEntries(only) }), ...(saved.length > 0 && { saved }) };
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

function readKept(value: unknown): Kept | null {
  if (!isRecord(value)) return null;
  const now = readPanel(value.now);
  const own = readPanel(value.own);
  const earlier = readPanel(value.earlier);
  return now && { now, ...(own && { own }), ...(earlier && { earlier }) };
}

const WIDE_ENOUGH = Infinity;

function readPanel(value: unknown): Panel | null {
  if (!isRecord(value) || !Array.isArray(value.rows) || !isRecord(value.more)) return null;
  const seen = new Set<PartId>();
  const area = readArea(value, seen, () => true);
  const panel: Panel = { letters: isLetterSize(value.letters) ? value.letters : 1, ...area, more: readArea(value.more, seen, canStandUnderMore) };
  return FIXED_PARTS.filter((id) => !isIn(panel, id)).reduce((whole, id) => putBack(whole, id, STARTING_PANELS.standard, WIDE_ENOUGH), panel);
}

const isLetterSize = (value: unknown): value is LetterSize => value === 0 || value === 1 || value === 2 || value === 3;

/** Each part once, in a look it has, where it can stand. */
function readArea(value: Record<string, unknown>, seen: Set<PartId>, allowed: (id: PartId) => boolean): Area {
  const isNew = (id: unknown): id is PartId => {
    if (!isPart(id) || seen.has(id) || !allowed(id)) return false;
    seen.add(id);
    return true;
  };
  const read = (one: unknown): Placed[] => {
    if (!isRecord(one) || !isLookOf(one.id, one.look) || !isNew(one.id)) return [];
    return [{ id: one.id, look: one.look, ...((one.side === 'start' || one.side === 'end') && { side: one.side }) }];
  };
  return {
    line: listOf(value.line).filter((one) => isRecord(one) && isPart(one.id) && (one.id === 'word' || canStandOnLine(one.id))).flatMap(read),
    shown: listOf(value.shown).filter((id) => isPart(id) && canBeInFull(id)).filter(isNew),
    rows: listOf(value.rows).map((row) => listOf(row).flatMap(read)).filter((row) => row.length > 0),
  };
}

const isLookOf = (id: unknown, look: unknown): look is Look => isPart(id) && (id === 'word' ? look === 'line' : look === 'full' ? canBeInFull(id) : (looksOf(id) as readonly unknown[]).includes(look));

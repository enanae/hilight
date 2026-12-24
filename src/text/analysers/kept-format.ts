/**
 * How a part of a book's splits is written on the device (kept-splits.ts). The analyser says the same of a word at each
 * place it is met (its senses, its dictionary form, its class), and only the place differs. So each different thing said
 * is written once, and each place as its number and how far it is from the place before. Written whole at each place, a
 * Chinese novel of a million characters took 135 MB, and reading it back held its page for 6 seconds of a phone's time
 * (24 Dec 2026).
 */
import { everySlice } from './every-slice';
import type { KeptPart, ReadPart } from './kept-splits';

/** What is said of a word wherever it is met, and the names of its fields that are numbers, which are its place. */
type Said = [placeFields: string[], rest: unknown];

interface WrittenPart extends Omit<KeptPart<unknown>, 'pieces'> {
  said: Said[];
  /** For each text, its pieces one after another: the number of what is said, then each place field less that of the piece before. */
  places: number[][];
}

/** Written a little at a time, so that the page stays free: a part holds a thousand paragraphs. */
export async function writtenPart<Piece>({ pieces, ...part }: KeptPart<Piece>): Promise<string> {
  const numbers = new Map<string, number>();
  const said: Said[] = [];
  const numberOf = (piece: Piece, fields: string[]): number => {
    const rest = fields.length === 0 ? piece : Object.fromEntries(Object.entries(piece as object).filter(([name]) => !fields.includes(name)));
    const one: Said = [fields, rest];
    const written = JSON.stringify(one);
    let number = numbers.get(written);
    if (number === undefined) {
      number = said.push(one) - 1;
      numbers.set(written, number);
    }
    return number;
  };
  const placesIn = (ofText: readonly Piece[]): number[] => {
    const before: Record<string, number> = {};
    return ofText.flatMap((piece) => {
      const place = placeOf(piece);
      const steps = place.map(([name, value]) => value - (before[name] ?? 0));
      Object.assign(before, Object.fromEntries(place));
      return [numberOf(piece, place.map(([name]) => name)), ...steps];
    });
  };
  const places: number[][] = [];
  const pause = everySlice();
  for (const ofText of pieces) {
    places.push(placesIn(ofText));
    await pause();
  }
  return JSON.stringify({ ...part, said, places } satisfies WrittenPart);
}

const placeOf = (piece: unknown): [string, number][] =>
  Object.entries(typeof piece === 'object' && piece !== null ? piece : {}).filter((entry): entry is [string, number] => typeof entry[1] === 'number');

/** The pieces of a text are made only when it is asked for: those of a whole long novel take a phone 2 seconds. */
export function readPart<Piece>(written: string): ReadPart<Piece> {
  const { said, places, ...part } = JSON.parse(written) as WrittenPart;
  return { ...part, piecesOf: (index) => piecesAt(places[index] ?? [], said) as Piece[] };
}

function piecesAt(places: readonly number[], said: readonly Said[]): unknown[] {
  const before: Record<string, number> = {};
  const pieces: unknown[] = [];
  for (let at = 0; at < places.length; ) {
    const [fields, rest] = said[places[at++]!]!;
    const place: Record<string, number> = {};
    for (const name of fields) place[name] = before[name] = (before[name] ?? 0) + places[at++]!;
    pieces.push(fields.length === 0 ? rest : { ...(rest as object), ...place });
  }
  return pieces;
}

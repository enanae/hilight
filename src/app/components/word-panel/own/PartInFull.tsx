import type { JSX } from 'preact';
import type { AreaName } from '../../../../word-panel/panel';
import type { PartId } from '../../../../word-panel/parts';
import { drawnAs } from './on-panel';
import type { FacedPart } from './part-faces';
import type { Subject } from './subject';

/** Everything there is to read of a part: always shown, opened with its button (`asked`), or under More. `area`: where it has its own place, for one that is not open for now only. */
export function PartInFull({ id, subject, area, asked = false }: { id: PartId; subject: Subject; area?: AreaName | undefined; asked?: boolean }): JSX.Element | null {
  const inside = subject.inFull(id, asked);
  if (!inside) return null;
  return (
    <div {...(area && drawnAs(id, area))} class="own-panel-part">
      {NAMED.has(id) && <span class="own-panel-part-name">{subject.face(id as FacedPart).name}</span>}
      <div class="own-panel-part-text">{inside}</div>
    </div>
  );
}

/** Without the name beside it, a reader could not tell what these are. */
const NAMED: ReadonlySet<PartId> = new Set<PartId>(['sentence', 'definitions', 'forms', 'family', 'history', 'note', 'article', 'dictionaryForm', 'wordParts', 'examples', 'wordByWord', 'pattern']);

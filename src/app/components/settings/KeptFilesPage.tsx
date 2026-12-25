/**
 * "HiLight and your words" (one step in from Storage): what HiLight needs and the reader's own words, with their sizes,
 * so that the list adds up to the total. Only old sessions of the reading log can be removed here.
 */
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { sizeText } from '../../size-text';
import { FactRow } from './parts';
import { RemoveButtons } from './RemoveButtons';
import { keptFiles, measureStorage, removePart } from './storage-use';
import { useRemoval } from './use-removal';

export function KeptFilesPage(): JSX.Element {
  useEffect(() => {
    if (keptFiles.peek() === null) void measureStorage();
  }, []);
  const removal = useRemoval();
  return (
    <div class="book-page-body settings-rows">
      <p class="page-lead">HiLight needs these, so you cannot remove them one by one. HiLight deletes files from older versions by itself.</p>
      <div class="card-section-card">
        {keptFiles.value?.map((part) => (
          <div key={part.key} class="kept-file">
            <FactRow label={part.name} hint={part.hint} value={sizeText(part.bytes)} />
            {part.freeLabel && !removal.isGoing(part.key) && (
              <RemoveButtons label={part.freeLabel} asking={removal.asking === part.key} onAsk={() => removal.ask(part.key)} onKeep={removal.keep} onRemove={() => void removal.remove(part.key, () => removePart(part))}>
                {part.freeLabel}
              </RemoveButtons>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

import { reader } from '../actions';
import { panel } from '../state';
import type { TocItem } from '../../types';

/** The book's table of contents as a side panel; choosing an entry goes there and closes the panel. */
export function TocPanel() {
  const open = panel.value === 'toc';
  const toc = reader.book.value?.toc ?? [];

  return (
    <div id="toc-panel" class={open ? 'toc-panel open' : 'toc-panel'} inert={!open}>
      <div class="toc-header">
        <strong>Table of Contents</strong>
        <button type="button" class="toolbar-btn" aria-label="Close table of contents" onClick={() => (panel.value = null)}>
          ✕
        </button>
      </div>
      <TocList items={toc} depth={0} />
    </div>
  );
}

function TocList({ items, depth }: { items: TocItem[]; depth: number }) {
  return (
    <ul class={depth === 0 ? 'toc-list' : undefined}>
      {items.map((item, i) => {
        const { location } = item;
        return (
          <li key={i}>
            <button
              type="button"
              class="toc-link"
              style={depth > 0 ? { paddingLeft: `${16 + depth * 16}px` } : undefined}
              disabled={!location}
              onClick={() => {
                if (!location) return;
                panel.value = null;
                void reader.goTo(location);
              }}
            >
              {item.label.trim()}
            </button>
            {item.children.length > 0 && <TocList items={item.children} depth={depth + 1} />}
          </li>
        );
      })}
    </ul>
  );
}

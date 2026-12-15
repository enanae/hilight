import { describe, expect, it, vi } from 'vitest';
import { APP_CACHE_PREFIX, fillWorker } from '../offline-plugin';

// Typed by hand: the project has no @types/node.
const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');

/** The emergency worker written out in docs/recovery.md (safety epic, S14). */
const emergency = /```js\n([\s\S]*?)```/.exec(readFileSync('docs/recovery.md', 'utf8'))?.[1] ?? '';

describe('the emergency worker in the recovery note', () => {
  it('builds as the real worker does', () => {
    expect(() => fillWorker(emergency, `${APP_CACHE_PREFIX}0`, ['index.html'])).not.toThrow();
  });

  it('removes itself and the app\'s own caches only, and reloads the open pages', () => {
    expect(emergency).toContain('self.registration.unregister()');
    expect(emergency).toContain('name.startsWith(PREFIX)');
    expect(emergency).toContain('client.navigate(client.url)');
    // A page reloaded by it registers it again: the second time there is nothing to clear, and no reload, so no loop.
    expect(emergency).toContain('if (!cleared) return;');
    expect(emergency).not.toMatch(/indexedDB|localStorage/);
  });
});

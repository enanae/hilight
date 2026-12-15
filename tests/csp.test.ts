import { describe, expect, it, vi } from 'vitest';
import { contentSecurityPolicy, inlineScripts, scriptHash } from '../csp-plugin';

const { readFileSync } = await vi.importActual<{ readFileSync(path: string): Uint8Array }>('node:fs');

/** The policy as a map from directive to its sources. */
function directives(policy: string): Map<string, string[]> {
  return new Map(policy.split('; ').map((part) => {
    const [name = '', ...sources] = part.split(' ');
    return [name, sources];
  }));
}

describe('the Content Security Policy', () => {
  const policy = directives(contentSecurityPolicy(['sha256-abc=']));

  it('runs only the app’s own scripts and the inline scripts it names, never code made from text', () => {
    expect(policy.get('script-src')).toEqual(["'self'", "'wasm-unsafe-eval'", "'sha256-abc='"]);
    expect(policy.get('script-src')).not.toContain("'unsafe-inline'");
    expect(policy.get('script-src')).not.toContain("'unsafe-eval'");
    expect(policy.get('object-src')).toEqual(["'none'"]);
  });

  it('loads pictures, sounds and fonts only from the app and from the book itself (blob: and data:)', () => {
    for (const name of ['img-src', 'media-src']) expect(policy.get(name)).toEqual(["'self'", 'blob:', 'data:']);
    expect(policy.get('font-src')).toEqual(["'self'", 'data:']);
    expect(policy.get('default-src')).toEqual(["'self'"]);
  });

  it('allows each inline script of index.html by the hash of its exact text', async () => {
    const html = new TextDecoder().decode(readFileSync('index.html'));
    const scripts = inlineScripts(html);
    // The colour scheme before the first paint, the last book's title in the frame, and the safe start screen.
    expect(scripts.length).toBe(3);
    expect(scripts.every((script) => script.includes('localStorage'))).toBe(true);
    // The hash of "alert(1)", as browsers compute it.
    expect(await scriptHash('alert(1)')).toBe('sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI=');
  });
});

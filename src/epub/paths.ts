/** Percent-decode a string, leaving it unchanged when the escapes are malformed. */
function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** True for an href with a URL scheme ("http:", "mailto:", "data:" ...). */
export function hasScheme(href: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(href);
}

/** Split an href into its path and its decoded fragment (null when absent or empty). */
export function splitHref(href: string): { path: string; fragment: string | null } {
  const hash = href.indexOf('#');
  if (hash < 0) return { path: href, fragment: null };
  return { path: href.slice(0, hash), fragment: decode(href.slice(hash + 1)) || null };
}

/**
 * Resolve a relative, possibly percent-encoded path against the directory of
 * the zip path `base`. A leading "/" means the zip root.
 */
export function resolvePath(base: string, href: string): string {
  const parts = href.startsWith('/') ? [] : base.split('/').slice(0, -1);
  for (const segment of href.split('/')) {
    if (segment === '..') parts.pop();
    else if (segment !== '.' && segment !== '') parts.push(decode(segment));
  }
  return parts.join('/');
}

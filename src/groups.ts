/**
 * Add a value to its key's group, in place. Copying the group at each value instead (`[...group, value]`) takes time
 * that grows with the square of its size: a backup of 100,000 words in one language held the page for 16 s while it
 * was read, and 200,000 for 74 s (Ane, 20 Dec 2026).
 */
export function addToGroup<K, V>(groups: Map<K, V[]>, key: K, value: V): void {
  const group = groups.get(key);
  if (group) group.push(value);
  else groups.set(key, [value]);
}

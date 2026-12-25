import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpacePart } from '../src/app/space';

const spaceParts = vi.fn<() => Promise<SpacePart[]>>();
const freePart = vi.fn(async (): Promise<SpacePart | null> => null);
vi.mock('../src/app/space', async (original) => ({
  ...(await original<typeof import('../src/app/space')>()),
  spaceParts: () => spaceParts(),
  spaceUse: async () => null,
  freePart: () => freePart(),
}));

const { keptBooks, measureStorage, removePart } = await import('../src/app/components/settings/storage-use');

const book = (id: string): SpacePart => ({ key: `book:${id}`, name: id, hint: '', bytes: 1000 });
const shown = () => keptBooks.value?.map((part) => part.key);

describe('what Storage lists', () => {
  beforeEach(async () => {
    spaceParts.mockResolvedValue([book('emma'), book('dracula')]);
    await measureStorage();
  });

  it('does not list a removed book again when a measure begun before it was removed ends (25 Dec 2026)', async () => {
    let measured = (_parts: SpacePart[]) => {};
    spaceParts.mockReturnValueOnce(new Promise((resolve) => (measured = resolve)));
    const measuring = measureStorage();
    const before = [book('emma'), book('dracula')];
    spaceParts.mockResolvedValue([book('dracula')]);
    await removePart(book('emma'));
    expect(shown()).toEqual(['book:dracula']);
    measured(before);
    await measuring;
    expect(shown()).toEqual(['book:dracula']);
  });
});

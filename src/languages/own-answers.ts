/** What a language says of itself in one area: every answer that is not shared, and those of the shared ones where it differs. */
type OwnAnswers<Areas, Shared, Area extends keyof Areas> = Omit<Areas[Area], keyof Shared[Area & keyof Shared]> & Partial<Areas[Area]>;
/** The areas where every answer is shared: a language may leave them out. */
type SharedInFull<Areas, Shared> = { [Area in keyof Areas]: object extends OwnAnswers<Areas, Shared, Area> ? Area : never }[keyof Areas];

/** A language's own file: its code, and its answers where the language is not like most. */
export type OwnDescription<Areas, Shared> = { code: string } & {
  [Area in SharedInFull<Areas, Shared>]?: OwnAnswers<Areas, Shared, Area>;
} & {
  [Area in Exclude<keyof Areas, SharedInFull<Areas, Shared>>]: OwnAnswers<Areas, Shared, Area>;
};

/** A language's full description: its own answers, and those of most languages where it gives none. */
export function withSharedAnswers<Areas, Shared extends object>(shared: Shared, own: OwnDescription<Areas, Shared>): { code: string } & Areas {
  const answers = own as unknown as Readonly<Record<string, object | undefined>>;
  const areas = Object.entries(shared).map(([area, sharedAnswers]) => [area, { ...sharedAnswers, ...answers[area] }]);
  return { code: own.code, ...Object.fromEntries(areas) };
}

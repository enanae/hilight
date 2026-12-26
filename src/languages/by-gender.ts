import type { ArticleFor, Gender } from './shape';

/** The article of each gender, for a language where the noun's spelling does not change it; null for a gender without one. */
export const byGender = (articles: Partial<Record<Gender, string>>): ArticleFor => (gender) => articles[gender] ?? null;

/**
 * How long away counts as "time away", in one place: after it, Practice starts with a round of 5 and says how long
 * the oldest word has waited (practice/settings.ts), and a book reopened shows "Last time" (diary/sittings.ts). Both
 * were 14 days, written separately.
 */
export const TIME_AWAY_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * What the interface shows, as signals, and what the reader has set: everything is imported from here, and each job has
 * a file of its own. The operations that change several of them at once are in actions.ts.
 */
export {
  LANGUAGES,
  appLanguage,
  guessLearningLanguage,
  languageName,
  type LanguageSource,
  chooseBookLanguage,
} from './languages';
export {
  fontSample,
  sampleWords,
  type SamplePage,
  samplePage,
} from './sample-sentences';
export {
  language,
  learningLanguage,
  DEFAULT_BOOK_LANGUAGE_KEY,
  defaultBookLanguage,
  learningAsked,
  learningChosenAt,
  chooseLearningLanguage,
  markLearningAsked,
} from './language-settings';
export {
  FONT_SIZE,
  FONT_SIZE_KEY,
  LINE_SPACINGS,
  type LineSpacing,
  isLineSpacing,
  JUSTIFY_CHOICES,
  type Justify,
  isJustify,
  fontSize,
  lineSpacing,
  justify,
  levels,
  markUnknown,
  showLastSeen,
  COVER_LEARNING_KEY,
  coverLearning,
  referenceSplit,
  CHINESE_VARIANT_KEY,
  CHINESE_READING_KEY,
  chineseVariant,
  chineseReadingStyle,
  SHOW_HANJA_KEY,
  WORD_PARTS_KEY,
  showsWordParts,
  showsHanja,
  JAPANESE_WORD_DATA_KEY,
  japaneseWordData,
  THEMES,
  type Theme,
  THEME_KEY,
  isTheme,
  theme,
} from './reading-settings';
export {
  bookKey,
} from './book-key';
export {
  rememberedLanguage,
  rememberBookLanguage,
} from './remembered-language';
export {
  BOOK_POSITIONS_KEY,
  BOOK_POSITIONS_MAX,
  type ReadingPosition,
  type BookPosition,
  type PlaceAnchor,
  isBookPosition,
  rememberedPosition,
  positionsOf,
  rememberPosition,
} from './remembered-places';
export {
  textLengthsOf,
  textLengthStore,
} from './remembered-text-lengths';
export {
  panel,
  readingScreen,
  shownBook,
  verticalShown,
  rtlShown,
  wordsBeingMarked,
  modal,
  referenceOpen,
  practiceAnswerHidden,
  dialogStepBack,
  togglePanel,
  practiceSource,
  openPractice,
  practiceRoundWords,
  practiceRoundFrom,
  openPracticeRound,
  closePractice,
  type SettingsReturn,
  openSettingsAt,
  openDataPage,
  closeSettings,
  backOutOfSettings,
  escapeDialog,
  closeDialog,
  vocabFilter,
  openVocabulary,
  openVocabularyAt,
} from './what-is-open';
export {
  type CameFrom,
  type DefinitionPopup,
  definition,
  lastLooked,
  cardUsed,
  vocabularySeek,
  type NeighbourWord,
  type WordContext,
} from './definition-card';
export {
  type LevelChange,
  type ChangedWords,
  type Toast,
  toasts,
  dismissToast,
  showError,
  showAnswer,
  showNotice,
  showWordsChanged,
  changedList,
  type ActionToast,
  actionToast,
} from './toasts';
export {
  type UpdateChange,
  updateChanges,
  updateWork,
  updateChangesSettled,
  tellUpdateChange,
  UPDATE_WORK_WAIT_MS,
  asUpdateWork,
  whatChangedOnScreen,
  updateChangesReady,
  undoUpdateChange,
  updateChangesSeen,
} from './update-changes';
export {
  type MessagePlace,
  type PlacedMessage,
  placedMessage,
  sayInPlace,
  sayErrorInPlace,
  retryInPlace,
  undoInPlace,
  dismissPlaced,
  messageAt,
} from './placed-message';
export {
  undoTarget,
  showUndo,
  sayUndone,
  dismissUndo,
} from './offer-undo';
export {
  READ_BEFORE_STEP_MS,
  stepTaken,
  readOn,
} from './message-steps';
export {
  STORAGE_MESSAGES,
  unsavedMessage,
  type UnsavedWarning,
  unsavedWarning,
  putAwayUnsaved,
  backUpUnsaved,
  SAVED_AGAIN,
} from './storage-warnings';
export {
  type AnalyserState,
  analyserStates,
  languagePackLoading,
  shownBookSplitting,
  analyserDownloaded,
  analyserLeftovers,
  type AnalyserTiming,
  ANALYSER_TIMINGS_KEY,
  storedTimings,
  analyserTimes,
  analyserHeld,
  analyserQuestion,
  wordSplitting,
  bookSplitting,
} from './analyser-state';
export {
  vocabularyVersion,
  settledVocabularyVersion,
} from './vocabulary-version';

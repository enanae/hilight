import { wordSet } from '../word-set';
import { describeReading } from './describe';

export const ARABIC = describeReading({
  code: 'ar',
  phrases: {
    grammarWords: wordSet(`
      في من إلى الى على عن مع عند لدى منذ حتى بين نحو دون
      و ف ب ل ك أن ان إن أو او ثم بل لكن لأن إذا اذا لو كي
      لا ما لم لن قد سوف
      هو هي هم هن هما أنا انا أنت انت نحن أنتم
      هذا هذه ذلك تلك هؤلاء أولئك الذي التي الذين اللذان اللتان
      كل بعض غير
      كان كانت كانوا يكون تكون
    `),
    commonestWords: wordSet(`
      قال يقول كان يكون جاء ذهب رأى أخذ جعل
      شيء يوم سنة رجل امرأة حياة عالم كبير صغير جديد أول كثير
    `),
    verbs: 'not checked',
    expressionMatching: 'not checked',
  },
  wordPage: {
    prefixesAndEndings: 'not checked',
    besideTheWord: 'root',
  },
  practice: {
    chooseForm: 'not checked',
  },
});

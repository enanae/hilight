/**
 * What the evaluators ask of the screen. Every question can be answered both ways, and says what either answer looks
 * like, so that "it works" is as good an answer as "it does not". docs/heuristic-walkthrough.md says where they come from.
 */

/** The first pass: asked at every step of a task. The first three are answered before the press, the fourth after it. */
export const BEFORE_PRESS = {
  knowsWhatToDo: 'Will the users described know what they need to do next, from what is on the screen and what they know already?',
  seesControl: 'Will they notice that there is something here that does it?',
  understandsControl: 'Once they have found it, will they know how to use it, and that it does what they want?',
};
export const AFTER_PRESS = {
  seesProgress: 'If they did the right thing, will they see that it worked and that they are nearer their goal?',
};

/**
 * The second pass: Jakob Nielsen's ten heuristics by name, explained in our own words. `look` says where to look and what
 * to try, because language models that only look at pictures miss faults of undoing, waiting and moving between screens.
 */
export const HEURISTICS = [
  {
    id: 'status',
    name: 'Visibility of system status',
    holds: 'after every press, and during every wait, the screen says what is going on',
    fails: 'a user could not tell whether something happened, is still happening, or has finished',
    look: 'Press several different things. Read what the device tells you about how long the screen took, and look at what was shown meanwhile.',
  },
  {
    id: 'real-world',
    name: 'Match between the system and the real world',
    holds: 'the words, pictures and order are ones these users know from elsewhere',
    fails: 'a user would have to learn a word or a picture that only this product uses, or would take it for something else',
    look: 'Read the words and pictures on at least three screens, one by one, as someone who has never seen them.',
  },
  {
    id: 'control',
    name: 'User control and freedom',
    holds: 'every step can be left or taken back, and doing so leaves things as they were',
    fails: 'a user would be stuck, or something would not be as it was after they went back',
    look: 'Do three things and take each one back. Then look again, also on other screens, at whether everything is as it was before.',
  },
  {
    id: 'consistency',
    name: 'Consistency and standards',
    holds: 'the same thing has the same name, look, place and value on every screen, and works as in other products',
    fails: 'two screens disagree, or something works in another way than its look promises',
    look: 'Choose things that are shown on more than one screen, such as a name, a number or a button. Write down what each screen says, and compare.',
  },
  {
    id: 'prevention',
    name: 'Error prevention',
    holds: 'a slip is hard to make, or is asked about before it costs anything',
    fails: 'a likely slip does something the user did not mean',
    look: 'Think of slips these users would make, such as pressing beside a button, twice, or too early. Make them.',
  },
  {
    id: 'recognition',
    name: 'Recognition rather than recall',
    holds: 'what the user needs in order to choose is on the screen when they choose',
    fails: 'the user has to remember something from another screen, or how something is done',
    look: 'At three places where a choice is made, note what a user needs to know, and whether it is there to be seen.',
  },
  {
    id: 'flexibility',
    name: 'Flexibility and efficiency of use',
    holds: 'something done often takes few steps, and practised users have a quicker way that does not get in the way of new ones',
    fails: 'something done often takes needless steps each time',
    look: 'Do the most frequent thing five times in a row, and count the presses.',
  },
  {
    id: 'minimalist',
    name: 'Aesthetic and minimalist design',
    holds: 'what matters now is easy to see and whole, and nothing competes with it',
    fails: 'what the user needs cannot be seen whole, or is lost among other things',
    look: 'On at least three screens, find what the user needs there. Look at whether all of it can be seen and read, from edge to edge.',
  },
  {
    id: 'recovery',
    name: 'Help users recognise, diagnose and recover from errors',
    holds: 'when something goes wrong, plain words say what happened and what to do',
    fails: 'something goes wrong without a word, or the words do not help',
    look: 'Make something go wrong, for example with an answer, a search or a file that does not fit. Read what you are told, and follow it.',
  },
  {
    id: 'help',
    name: 'Help and documentation',
    holds: 'a user with a question finds a short answer about what they are doing',
    fails: 'the answer is missing, hard to find, or does not agree with what the product does',
    look: 'Take two questions a user could have after the tasks. Look for the answers in the product, and compare them with what it does.',
  },
];

export const SEVERITIES = {
  0: 'I do not agree that this is a problem for these users',
  1: 'looks only: change it if there is time',
  2: 'minor: slows some users a little',
  3: 'major: many users are held up, or misled about something that matters',
  4: 'must be changed: users cannot do what they came for, or lose something',
};

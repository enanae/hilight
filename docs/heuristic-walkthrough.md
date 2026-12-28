# Heuristic walkthrough

A way to find out what in HiLight would get in a reader's way, before readers meet it. Several Claude agents inspect the app, each alone. They first do real tasks and answer the same questions at every step. Then they look round freely, with one general principle at a time. Others repeat what they found, and others again say how serious it is.

The tool is `tools/heuristic-walkthrough.mjs`. It works on the app, and on a drawing that can be pressed.

## When to use it

| Question | Use |
|---|---|
| What would get in the way in this version or this drawing? | a heuristic walkthrough |
| How does it go for one particular person, and do they come back? | [simulated readers](simulated-readers.md) |
| Which of these designs do we choose? | a design session |
| What do real people do? | real people. No method with agents answers this |

## Run one

You are the one who runs it. You know the project, so you must not inspect, repeat or rate anything yourself.

1. **Build the version**, and record the dictionary for its book, as in [simulated-readers.md](simulated-readers.md) (steps 1 and 2).
2. **Write the plan** (below), and check it:
   ```bash
   node tools/heuristic-walkthrough.mjs plan plan.json
   ```
3. **The evaluators walk.** The tool starts a device for each and prints a text. Give each text, with nothing added, to a new agent of the type Explore.
   ```bash
   node tools/heuristic-walkthrough.mjs walk plan.json --record /tmp/walk-1
   ```
4. **Put the same findings together.** This lists them all and makes `groups.json`, with each by itself:
   ```bash
   node tools/heuristic-walkthrough.mjs group --record /tmp/walk-1
   ```
   Findings belong together when they are about the same place and one change would settle them all. If you doubt it, leave them apart. Put the one with the clearest steps first. Write in `decided` when Ane has already chosen it that way, and in `leftOut` why something is not taken further. Never change what an evaluator wrote. On a drawing, look first whether a finding is about the design or about a mistake in the drawing, such as an empty box. Leave the second kind out, with that as the reason, and correct the drawing.
5. **Others repeat them**, on new devices. **Others again rate them.** Use new agents both times:
   ```bash
   node tools/heuristic-walkthrough.mjs check --record /tmp/walk-1
   node tools/heuristic-walkthrough.mjs rate --record /tmp/walk-1
   ```
6. **Write the report**, and read it against the record before you pass it on:
   ```bash
   node tools/heuristic-walkthrough.mjs report --record /tmp/walk-1
   ```

`walk`, `check` and `rate` stop by themselves when all agents are finished. In the trial, an evaluator took 35 to 60 minutes and about 250,000 tokens.

## The plan

```json
{
  "product": "HiLight, a web app for reading books in a language you are learning.",
  "users": "Who they are, what they know already, and what they do not know.",
  "situation": "Where, when, with which hand, for how long.",
  "tasks": [{ "goal": "You want ... ", "matters": "They do this on every page." }],
  "evaluators": 4,
  "device": { "version": "/tmp/one", "setup": "iphone-15", "language": "es", "dictionary": "/tmp/es.json.gz" }
}
```

- **Tasks** stand in order, the most important first. Choose them by how often readers do something and what it costs them if it goes wrong, before you think about where faults may be. Four to eight are enough. A task that is left out is a place where little will be found.
- **A goal is what the reader wants**, never the way there. Write "find out what a word means", not "open the word panel". The command `plan` points at words that stand on a button, and at words such as "confusing" or "new".
- **Users** are described the same way for all evaluators. They judge for these users, and do not play them.
- **`device`** takes the options of `e2e/simulated-reader.mjs`, such as `storage` for a reader with months of words. For a drawing, write `"command": ["node", "device.mjs", "{port}", "{record}"]` and, in `guide`, which commands it takes. The command must print a line with "ready".
- **`heuristics`** can be given to use other principles than the ten in `questions.mjs`.
- **How many:** three evaluators at least. For a set that represents the app, run it once for each kind of device or reader that matters, with the same tasks inside each run. More runs are better than more evaluators in one. The tool does not put findings from several runs together. Take each one further in one run, write "repeated in run 1" in `leftOut` in the others, and count by hand how many found it.

## What the method is

The heuristic walkthrough was published by [Andrew Sears in 1997](https://doi.org/10.1207/s15327590ijhc0903_2). It joins two older methods:

- **First pass, from the cognitive walkthrough:** the evaluators do tasks, listed by importance, and ask at each step whether users will know what to do next, notice the control, know how to use it, and see that they are getting nearer their goal.
- **Second pass, from heuristic evaluation:** they look round freely with a list of principles. We use the names of Jakob Nielsen's ten.

Compared with the older methods, it is described as more thorough than the first alone and as giving fewer false alarms than the second alone ([Smith and others 2020](https://www.usenix.org/system/files/soups2020-smith.pdf)). The rest is the usual way to do a careful heuristic evaluation: three to five evaluators who work apart, findings put together afterwards, and severity judged last, for the whole list, by several people.

## What is different for agents

| What goes wrong | What the tool does |
|---|---|
| They are led by the question: asked for problems, they find problems | Every question has answers in both directions and "cannot tell", and each principle says what it looks like when it holds. No number of findings is asked for. |
| The list of principles steers what they see in the tasks | A card is shown only when the one before it is answered. |
| They explain afterwards that they knew what would happen | What they expect must be handed in before the press, and what happened after it. |
| They judge from general knowledge of apps, or from one picture | They must use the device for every principle, and say what they did. In [one study](https://arxiv.org/abs/2506.16345), 27 of 111 findings from pictures alone were false. |
| They miss what spans several screens, taking things back, and recovering from mistakes | Each principle comes with something to try, such as "do three things and take each one back". |
| They repeat one another, because they are the same model | They work apart, and get the principles in different orders. This helps, but does not make them independent. |
| Asked for a reason and a solution, they turn down more that is right | Nobody is asked how to change it. In [a study of code reviews](https://arxiv.org/abs/2611.39209), wrong rejections rose from about 11 to 16 of 100 when explanations and corrections were asked for. |
| They agree with what they are told | A checker does the steps and writes down what they see. Only then do they get the claim. |
| They make much of what they found themselves | Others rate it. They get the reasons for and against, and do not hear how many found it. |
| The person who writes the tasks gives away the answer | `plan` looks for such words. |

## What it cannot do

- **Keep the project's messages out.** An agent started from a project thread is given some of the owner's messages, whatever its type. An agent of the type Explore at least does not get `CLAUDE.md`. The first and the last card ask what the agent knew, and the report shows the answers. Read them, and say in your report what they knew. An agent started outside the project would be better: `claude -p --safe-mode` in an empty folder on a computer that is signed in to Claude. That has not been tried yet.
- **Stand in for users.** "Found by 3 of 3" says that the finding is steady, not that three in three readers would meet it.
- **Find everything.** Two people who do the same inspection share only 5 to 65 of 100 findings ([Hertzum and Jacobsen](https://doi.org/10.1207/S15327590IJHC1501_14)), so a finding from one evaluator counts too, once it has been repeated.
- **Settle taste, or a choice Ane has made.** Name such a finding all the same. Ane wants to know what was not understood.
- **Tell whether HiLight or the device did it.** The device is Chromium. A checker uses the same one, so look at the app yourself before you correct something that could come from the device.

## Does it work?

We tried it once, on 28 December 2026, on a phone-sized copy of HiLight with six known faults and three evaluators.

- **They found 5 of the 6.** Two of the faults were met by all three evaluators, two by two of them, and one by only one. The sixth, a small wrong count, was missed. In [their own test](simulated-readers.md), simulated readers found 4 of these same six, but on an older version and in more visits, so this does not show which method is better.
- **They also found nine problems that nobody had put in**, which others saw again. They were seen on the version with the faults, so look at each in a clean one first.
- **The checkers turned down both findings we had invented**, and one from an evaluator that was wrong. They saw the other 15 again, four of them only in part.
- **The raters agreed almost too well.** All three gave the same number to 10 of the 14 problems, as copies of one model do. Use their numbers to put the list in order, and not as proof of how serious something is.
- **All three evaluators knew something beforehand**, from the owner's messages and the project's instructions. None of it named a fault, but one line said that the app had been slow. The heuristics had also been written by someone who had read the list of faults.
- **One evaluator stopped at card 15 of 19** when the device froze. Since then an agent can ask for a new device.
- Asked whether a principle holds, they said "no" all 26 times, because one bad place was enough. The answers now say how far it holds. That has not been tried yet.

The second time was on the same day, on a pressable drawing of the word panel's settings: three runs with nine evaluators, about 13 minutes each. Two invented findings were turned down again. Most of the evaluators had some project messages beforehand, and some said "Nothing" on the first card and corrected it on the last.

To try it again, build a version with [known faults](../e2e/known-faults/README.md), and put one or two invented findings into the list before `group`, to see whether the checkers turn them down. Write them in `evaluator-9/answers.jsonl` in the record, in the same form as the others. The report does not count that folder as an evaluator. Never let an agent see which these are.

## Where this comes from

Sears's own article could not be opened. What is said about it here comes from Smith and others, who used the method and quote its questions, and from the [Usability Body of Knowledge](https://mail.usabilitybok.org/heuristic-walkthrough). The studies were read as automatic summaries of the full text, and Hertzum and Jacobsen as a summary of the abstract, so check a number against the paper before you use it elsewhere. None of them is about a walkthrough by agents that use a live app, so they are reasons to try something and not proof that it works here.

/**
 * After an answer in Practice, the message line's Undo never lands where the answer just pressed was (R22 hana-6: a
 * quick second tap on "Knew it" undid the answer). The answer band keeps its place from the first card on, with or
 * without the message line under it, so a second tap there falls on the next card's button, not on Undo.
 */
import assert from "node:assert/strict";

/** Written for the settings tests started with before 7 Dec 2026 (a tap changes the level), as practice.e2e.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const rectOf = (page, selector, text) =>
  page.evaluate(
    (sel, t) => {
      const el = [...document.querySelectorAll(sel)].find(
        (e) => !t || e.textContent.includes(t),
      );
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        left: Math.round(r.left),
        right: Math.round(r.right),
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
      };
    },
    selector,
    text,
  );

/** Where Undo is offered after an answer, and where the answer band is then. */
async function afterTheAnswer(page) {
  const undo = await page.waitFor(
    () => {
      const b = [...document.querySelectorAll(".message-line button")].find(
        (e) => e.textContent.startsWith("Undo"),
      );
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return {
        left: Math.round(r.left),
        right: Math.round(r.right),
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
      };
    },
    { message: "Undo offered" },
  );
  const after = await rectOf(page, ".practice-actions button");
  // The next card's first answer, once its choices or its Show button are there.
  await page.waitFor(
    () =>
      document.querySelector(".practice-actions button.practice-choice:not(:disabled), .practice-actions .practice-show"),
    { message: "the next card's answers" },
  );
  const first = await rectOf(page, ".practice-actions button.practice-choice, .practice-actions .practice-show");
  // Measured again, as the line places itself once the next card's band is laid out.
  await new Promise((resolve) => setTimeout(resolve, 100));
  const undoNow = await rectOf(page, ".message-line button", "Undo");
  return { undo, after, first, undoNow };
}

/** The named Undo keeps a finger's width (44 px) clear of the next card's first answer (R23 sam-1, leif-9). */
function assertClearOfAnswers(undo, first) {
  assert.ok(undo && first, "Undo and the next answer are both on screen");
  assert.ok(
    first.top - undo.bottom >= 44 - 1,
    `Undo ${JSON.stringify(undo)} keeps 44 px above the first answer ${JSON.stringify(first)}: ${first.top - undo.bottom} px`,
  );
}

const overlaps = (a, b) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

async function startPractice(page, ctx) {
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  for (const word of ["casa", "hablaba", "río"]) {
    const rect = await page.wordRect(word, 0, { scroll: true });
    await page.click(rect.x, rect.y);
    await page.waitFor(
      (w) => window.__e2e.levelsOf(w)[0] === "1",
      { message: `"${word}" saved` },
      word,
    );
  }
  await page.key("l").catch(() => {});
  await page.evaluate(() => {
    if (!document.querySelector(".practice-content"))
      document.querySelector("#btn-practice")?.click();
  });
  await page.waitFor(
    () =>
      document.querySelector(
        ".practice-content:is([open], .practice-column) .practice-sources",
      ),
    { message: "the start screen" },
  );
  await page.clickButton("Words due today", {
    within: ".practice",
    partial: true,
  });
  await page.clickButton("Start with", { within: ".practice", partial: true });
  await page.waitFor(() => document.querySelector(".practice-dots"), {
    message: "a session",
  });
  // The marks' message line has gone by the time a session starts, as after a reader's break (Hana's case).
  await page.evaluate(() => {
    for (const close of document.querySelectorAll(
      '.message-line [aria-label="Dismiss"], .message-line .message-line-close',
    ))
      close.click();
  });
  await page.waitFor(() => !document.querySelector(".message-line"), {
    message: "no message line before the first answer",
  });
}

/** Answers the card shown with Knew it (or the right choice), and returns where that answer's button was. */
async function answer(page) {
  // A Recognise card waits for its choices without a button that says Show (R23 tomas-4a): wait for one or the other.
  await page.waitFor(
    () =>
      document.querySelectorAll("button.practice-choice").length === 3 ||
      [...document.querySelectorAll(".practice-actions button")].some((b) =>
        b.textContent.startsWith("Show the"),
      ),
    { message: "the card's choices or its Show button" },
  );
  if (
    await page.evaluate(
      () => document.querySelectorAll(".practice-choice").length === 3,
    )
  ) {
    await page.key("1");
    await page.waitFor(() => document.querySelector(".practice-choice.right"), {
      message: "picked",
    });
    const at = await rectOf(page, ".practice-actions button");
    await page.key("Enter");
    return at;
  }
  await page.clickButton("Show the", { within: ".practice", partial: true });
  const at = await rectOf(page, ".practice-actions button", "Knew it");
  await page.clickButton("Knew it", { within: ".practice", partial: true });
  return at;
}

export async function undoNeverLandsWhereTheAnswerWas(ctx) {
  const page = await ctx.newPage({ newReaderDefaults: true, gestures: "ring" });
  await startPractice(page, ctx);
  const before = await rectOf(page, ".practice-actions button");
  const knew = await answer(page);
  const { undo, after, first, undoNow } = await afterTheAnswer(page);
  assertClearOfAnswers(undoNow, first);
  assert.ok(
    !overlaps(knew, undo),
    `Undo ${JSON.stringify(undo)} is not where Knew it was ${JSON.stringify(knew)}`,
  );
  assert.equal(
    after.bottom,
    before.bottom,
    `the answer band stays put when the message line comes: ${before.bottom} -> ${after.bottom}`,
  );
}

export async function undoNeverLandsWhereTheAnswerWasOnASmallPhone(ctx) {
  const page = await ctx.newPage({
    width: 320,
    height: 568,
    newReaderDefaults: true,
    gestures: "ring",
  });
  await startPractice(page, ctx);
  const before = await rectOf(page, ".practice-actions button");
  const knew = await answer(page);
  const { undo, after, first, undoNow } = await afterTheAnswer(page);
  assertClearOfAnswers(undoNow, first);
  assert.ok(
    !overlaps(knew, undo),
    `Undo ${JSON.stringify(undo)} is not where Knew it was ${JSON.stringify(knew)}`,
  );
  assert.equal(
    after.bottom,
    before.bottom,
    `the answer band stays put: ${before.bottom} -> ${after.bottom}`,
  );
}

/** Practice opened from the start page, with no book open (Hana's way in, on an Android phone's 412 x 839 screen). */
export async function undoNeverLandsWhereTheAnswerWasFromTheStartPage(ctx) {
  const page = await ctx.newPage({
    width: 412,
    height: 839,
    newReaderDefaults: true,
    gestures: "ring",
  });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  for (const word of ["casa", "hablaba", "río"]) {
    const rect = await page.wordRect(word, 0, { scroll: true });
    await page.click(rect.x, rect.y);
    await page.waitFor(
      (w) => window.__e2e.levelsOf(w)[0] === "1",
      { message: `"${word}" saved` },
      word,
    );
  }
  // Read on a little, so that the start page is about this book's language.
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight / 3;
  });
  await page.settled({ atLeast: 800 });
  await page.moreBooks();
  await page.waitFor(
    () =>
      document.querySelector("#upload-area:not(.hidden) .start-recent-book") ||
      null,
    { message: "the start page" },
  );
  await page.evaluate(() => {
    for (const close of document.querySelectorAll(
      ".message-line .message-line-close",
    ))
      close.click();
  });
  await page.clickButton("Practice", { within: "#upload-area" });
  await page.waitFor(
    () =>
      document.querySelector(
        ".practice-content:is([open], .practice-column) .practice-sources",
      ),
    { message: "Practice" },
  );
  await page.clickButton("Words due today", {
    within: ".practice",
    partial: true,
  });
  await page.clickButton("Start with", { within: ".practice", partial: true });
  await page.waitFor(() => document.querySelector(".practice-dots"), {
    message: "a session",
  });
  await page.waitFor(() => !document.querySelector(".message-line"), {
    message: "no message line before the first answer",
  });
  const before = await rectOf(page, ".practice-actions button");
  const knew = await answer(page);
  const { undo, after, first, undoNow } = await afterTheAnswer(page);
  assertClearOfAnswers(undoNow, first);
  assert.ok(
    !overlaps(knew, undo),
    `Undo ${JSON.stringify(undo)} is not where Knew it was ${JSON.stringify(knew)}`,
  );
  assert.equal(
    after.bottom,
    before.bottom,
    `the answer band stays put: ${before.bottom} -> ${after.bottom}`,
  );
}

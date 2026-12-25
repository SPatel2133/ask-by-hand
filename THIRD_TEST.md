# The third test: rules written before any question was collected

Two tests failed, so the search was changed. This is the only test of the changed search. There will be no fourth.

1. **Lock.** The search is finished first and tagged `search-2`. Nothing in `src/`, `data/videos.json` or `data/words/` that
   changes the order may change after that.
2. **Collect.** Then `tools/collect-third.py` draws 500 questions: 400 that people typed into Google (GooAQ) and 100 of the
   newest from Stack Exchange. It prints counts only. The builder doesn't read them.
3. **Label.** Two helpers, who don't see the search or each other, choose the one video that answers each question, or none, from
   the 70 that people can watch.
   Only questions where both chose the same video count. At most 6 for one video, the first ones in the file, so that one
   popular subject can't decide the result. Then at most 100, in file order. Under 60, and the test is called too small.
4. **Sign.** Sign-Speak's avatar signs each one, and `iris.5.gaze`, the model the page uses, reads it. If a clip fails, it is
   tried twice more. A clip that never works counts as a miss.
5. **Score once:** is the right video among the first three?

**It passes if both are true for the signed questions:**

- the right video is in the first three for at least 77% (the same share as the second test asked for);
- it beats the same search when it only knows the titles, which is all that IRS.gov shows, with p < 0.05 in an exact paired
  test.

The old search is scored on the same clips. The page ships whichever of the two does better. The result goes in the README
next to the two failures, whatever it is, with typed questions and the two sources shown apart. All signing is by a computer
avatar, so the result says nothing certain about a person's signing.

## One extension, before anything was signed or scored

The 500 questions gave 39 that both helpers matched to the same video, under the 60 this test needs. Real questions about
taxes rarely have one of these videos as their answer. So 1,000 more are drawn in the same random order, with the same
filters, helpers and cap. Only the counts were known when this was decided. There is no second extension.

## Result

Scored once on December 24, 2026: 49 of 61, with 47 needed. Titles only got 34 (p = 0.0015). It passed. The whole output comes
from `node tools/third-test.mjs`.

## Corrections, after an independent review

- **The source.** The rules above say that people typed the GooAQ questions into Google. Its authors collected them from Google's
  auto-complete suggestions. Those come from what people search for, but nobody has to have typed exactly these words.
- **The order of events.** Commit times show that the search was locked before the questions were drawn. From outside, GitHub's
  [activity log](https://github.com/SPatel2133/ask-by-hand/activity) confirms less: the locked search and the closed set of
  questions were public at 22:07 on December 24 (Eastern time), before the first clip was signed.
- **Alike questions.** The 61 are not 61 separate subjects. They are about 21 videos, and some ask nearly the same thing.
  `node tools/cheat-third.mjs` counts each video once, among other stricter ways.

## A check with two other signers, written before any of their clips was made

One avatar signed everything so far. So two others, `default-male` and `v2-subject-1`, sign the same 61 questions. The search,
the reader and the scoring stay the same. A clip that fails three times counts as a miss. No avatar is swapped after a result.
Both numbers are published next to the 49, whatever they are. **The result holds up only if both reach 47.** Nothing is tuned
afterwards. This is a check of the third test and not a fourth one: it can make the claim smaller, not larger. All of them are
computers.

**Result: it does not hold up.** `default-male` reached 48, `v2-subject-1` only 44. Both beat the titles by far (33 and 29). The
search stays as it is, and the claim gets smaller: about three times out of four, 141 of 183 over all three signers.

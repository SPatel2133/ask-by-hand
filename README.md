# Ask by Hand

**Deaf people can go from a tax question to the IRS's own answer in ASL: by topic, by the person who signs it, by typing, or by
signing the question.** Every answer is a video by a real person. The titles and buttons are still in English. Signing a
question is experimental, and off on the public page.

![The first screen: Tax help, signed by people. Seven people from the IRS, each signing about one topic](media/first-screen.jpg)

**[Open the page](https://spatel2133.github.io/ask-by-hand/)**, or run it with `npm start` (Node 22, nothing to install).

The IRS has published 75 tax videos in American Sign Language. To find one on IRS.gov, you read
[a table of English titles](https://www.irs.gov/newsroom/videos-american-sign-language-asl). That is an odd thing to ask
of someone who wants ASL. In August 2026, Janell Blazovich argued in
[Tax Notes](https://www.linkedin.com/posts/taxnotes_available-doesnt-mean-accessible-irs-asl-activity-7494397747228221440-BPgH)
that these videos are not accessible, because finding one takes several steps and searching by hand.

Ask by Hand puts them on one page:

- **Browse by picture.** 70 videos in seven topics, each picture showing the person who signs. No account, camera or typing.
- **Type a question,** in English, if you prefer.
- **Sign your question (experimental).** Sign-Speak's IRIS 5 reads your ASL, and the closest videos come to the
  front. The page shows what it read, so you can see when it misread you. Nothing is hidden and nothing is
  called "the answer".
- **Reach a person.** The relay and TTY numbers are always on the page, with the IRS's own signed explanation.

The AI never signs an answer and never gives tax advice. It only changes the order of videos made by people.

**Why not just type?** You can, and in our test typing did slightly better. But ASL is a language of its own, and
[the primary language of many deaf North Americans](https://www.nidcd.nih.gov/health/american-sign-language). For people who sign,
written text is [often a second language](https://www.w3.org/WAI/WCAG22/Understanding/sign-language-prerecorded.html). So you can
ask in either one, and a person answers in ASL.

Studies point both ways. In [a survey of 60 Deaf signers](https://arxiv.org/abs/2008.05691), most preferred to sign, yet on social
media they mostly wrote English, because it is quick. In [a trial with 23 deaf people](https://arxiv.org/abs/2404.14605) and a smart
speaker, signing was liked slightly more than two kinds of touch control. We found no study about looking up tax help, and no Deaf
person has tried this page.

## Does the signing work?

About three times out of four, when there is a video and a computer signs. That is not enough to depend on, so the page also
works without it.

Each test had a pass mark that was set first, and questions that the search had never seen. **It failed two and passed the
third, after the search was rebuilt.**

| Test, with signed questions | Needed | Got | |
|---|---|---|---|
| 1. Play the right video, or rightly say there is none | 27 of 38 | 25 of 38 | failed |
| 2. Have the right video among the first three | 23 of 30 | 17 of 30 | failed |
| 3. The same, with a new search and new questions | 47 of 61 | **49 of 61** | **passed** |

On the 61 questions of the third test:

| | Signed | Typed |
|---|---|---|
| This search | **49** | **52** |
| The old search | 40 | 45 |
| This search, given only the titles that IRS.gov lists | 34 | |

The third row is our own search with less to go on. It is not a person reading the IRS's table, which nobody has timed.
Luck alone would rarely make a gap to it this large (exact paired test, p = 0.0015).

**How the third test was made.** The [rules](THIRD_TEST.md) were written, and the search was locked, before any question was
collected. The commit times show that. From outside, GitHub's log confirms less: the locked search was public after the questions
were labelled, and before the first one was signed. 1,500 questions were drawn at random, most of them from Google's auto-complete suggestions and some from forums. (It
was 500 at first. That gave too few, so 1,000 more were drawn once, before anything was signed.) Two AI helpers found a video for
141. With at most 6 for the same video, 61 were left, one more than the smallest number the rules allow. There won't be a
fourth test.

**With other signers it does not fully hold up.** Two more of Sign-Speak's avatars signed the same 61 questions afterwards. The
rule, published first, was that both had to reach 47. One did not, so this check failed:

| Signer | Right video in the first three | Only titles |
|---|---|---|
| `default-female`, the one in the test | 49 of 61 | 34 |
| `default-male` | 48 of 61 | 33 |
| `v2-subject-1` | **44 of 61** | 29 |

So the pass depended a little on who signed. Over all three it is 141 of 183. Nothing was changed after this.

**Harder ways to look at it** (`node tools/cheat-third.mjs`):

| | This search | Only titles | Old search |
|---|---|---|---|
| Right video first, not only in the first three | 34 of 61 | 23 | 29 |
| Each of the 21 videos counted once | 83% | 60% | 72% |
| Always the same three videos, picked after seeing the answers | 18 of 61 | | |
| Each question answered with the reading of another one | 5 of 61 | | |
| Without the 13 questions that look most like our sample questions | 37 of 48 | | |

Counted by video, it finds more than the titles alone for 12 videos and less for 1. Against the old search that is 5 and 1, which
could be luck.

**What got worse:**

- The new search misses 2 signed questions that the old one got. It gets 11 that the old one missed.
- The page no longer says when there is no video. The first version did, and was right for 14 of 19 such questions. Now it
  always shows the closest ones, and most tax questions don't have one: 1,359 of the 1,500.

**What changed between the second and the third:** the search now compares whole sentences, not only words. Its word table was
trained on 3,769 sample questions, written by a helper who never saw a test. It is half as big as before.

**What these numbers can't tell you:**

- **No person signed.** Sign-Speak's computer avatar signed each English question, and Sign-Speak's recogniser read it back.
  That is one company's system reading itself. 9 of the 61 readings are word for word what was typed, which real ASL would not
  give.
  A person's signing could go better or worse.
- **No Deaf person has tested this yet.** That is the biggest gap in the project.
- 61 questions is still few, and some ask nearly the same thing. The true share could be anywhere from 69% to 88%, or even
  further off.
- **Outside the tests,** the live path has run about 15 times, always with an avatar's clip in place of a camera. No person has
  used it, and the example on the public page replays one of those runs.
- Only questions that have a video count in the second and third test.

The questions of the first two tests come from the IRS's own FAQ, usa.gov, and people on Money Stack Exchange. In the second and
third test, two helpers (AI models) labelled the questions separately, without seeing the search. They agreed on 143 of 150
and on 1,470 of 1,500.

## Try it

You need Node 22 or newer. There is nothing to install.

```
git clone https://github.com/SPatel2133/ask-by-hand
cd ask-by-hand
npm start
```

Open http://localhost:4173. Browsing works straight away. To sign live, start it with a
[Sign-Speak API key](https://client.sign-speak.com): `SIGN_SPEAK_API_KEY=... npm start`, or keep that line in
`~/.config/sign-speak/env`, where the local server looks for it. "Watch an example" then sends a clip of a computer signer
through the same live path as your camera, so you can try it without knowing ASL.

On the public copy, live signing is off, because Sign-Speak's API terms ask for its approval of the page first. There, the
example replays a real run and says so.

| Command | What it does |
|---|---|
| `npm test` | Checks the rules the page relies on, with a mock camera and a mock Sign-Speak, so nothing is sent |
| `npm run check` | Asks YouTube whether every video still plays |
| `npm run speed` | Times a first visit on a slow phone connection (needs Chrome) |
| `node tools/first-test.mjs --misses` | Scores the first test again, with every miss |
| `node tools/second-test.mjs --misses` | Scores the second test again, with every miss |
| `node tools/third-test.mjs --misses` | Scores the third test again, with every miss |
| `node tools/cheat-third.mjs` | Tries to pass the third test by cheating, and looks at it in stricter ways |
| `node tools/ask.mjs "I messed up on my tax return"` | Prints the three closest videos |
| `node tools/page.mjs new-8 page.png` | Uses the page in Chrome with one signed question from that test, and takes a picture. `new-4` shows a miss |
| `node tools/attack.mjs 7` | Throws odd text and random clicks at the page. The number is the seed |

## Why it looks like this

The only loud thing on the page should be a person signing. So everything else is quiet: one typeface, warm greys, and one
colour for what you can do next. That is turquoise, the colour of sign language on the
[Deaf flag](https://en.wikipedia.org/wiki/Deaf_flag).

The restraint, the scale and the stepped panels are modelled on [ramp.com](https://ramp.com). The code, typefaces, pictures
and words are not theirs. From [DeafSpace](https://pinelandsalliance.org/wp-content/uploads/2023/09/Gallaudet-University-DeafSpace-Design-Guidelines.pdf),
Gallaudet University's guidelines for places where people sign, come two rules: every picture is cropped to the person, with
all faces at the same height, and nothing ever covers anybody's hands. All text has a contrast of at least 7 to 1.

## How it works

```
camera ──WebRTC──▶ Sign-Speak IRIS 5 ──text──▶ ranking in your browser ──▶ all videos, closest first
```

- **[src/listen.js](src/listen.js)** opens a live session. Sign activity detection starts and stops the reading, so hands
  stay free. `iris.5.gaze` gives the text. Closing the panel always ends the session and turns the camera off.
- **[api/session.js](api/session.js)** keeps the API key on the server. The page gets a secret that works once, for a minute. There is a
  limit for each visitor and one for everybody together. Behind a proxy, set `CLIENT_IP_HEADER` to the header your host sets.
- **[src/search.js](src/search.js)** looks in two ways and adds them up. One compares single words, so a form number counts.
  The other compares whole sentences by meaning, so "I messed up my tax return" finds the video about correcting one. It
  compares your question with each video's official script, its title and about 50 questions it answers.
- **[src/meaning.js](src/meaning.js)** is the word table behind that: 4 MB, half a byte per number, loaded in small parts as a
  question needs them. [tools/train-words.py](tools/train-words.py) trained it, with a much bigger model as the teacher. It
  runs in the browser, with no libraries and no second AI service.
- **[src/plain.js](src/plain.js)** knows plain ways to sign tax words. It starts from the IRS's own advice to interpreters:
  sign "refund" as "get money back from the government".

Two of the 75 videos on the IRS's list no longer play, so the page leaves them out. Three more teach interpreters how to
sign tax terms. One plays only on YouTube. Three are about past tax years, and say so.

## Limits: who it still leaves out

If ASL is your first language and you read little English, this page is still not good enough. The buttons, topics, titles
and the consent text are in English, and there are no signed instructions. Those should be signed by a Deaf person, not by
an avatar, and we don't have one yet.

Not tested: a person signing, a phone in the hand, Safari, Firefox, and a screen reader by ear.

## Privacy

- Your camera is on from when you press the button until your question has been read, or until you close the panel. That
  includes the seconds it takes to connect. The video goes straight from your browser to Sign-Speak. This site never
  receives or saves it.
- Pictures and videos come from YouTube, so YouTube sees that you opened the page. Videos play in its no-cookie player.
- The IRS's videos were not copied or sent to any AI.

## Credits

- Videos and scripts: Internal Revenue Service. This project is not connected to the IRS.
- Sign language recognition, and the computer signer in the example: [Sign-Speak](https://www.sign-speak.com).
- Typefaces: [Hanken Grotesk](https://github.com/marcologous/hanken-grotesk) and
  [Geist Mono](https://github.com/vercel/geist-font), both under the Open Font License.
- Word meanings: trained from [potion-base-8M](https://huggingface.co/minishlab/potion-base-8M) by Minish (MIT), with
  [bge-base-en-v1.5](https://huggingface.co/BAAI/bge-base-en-v1.5) by BAAI (MIT) as the teacher.
- Test questions in `data/fresh_labels.json` and `data/third_labels.json`: usa.gov, [GooAQ](https://github.com/allenai/gooaq)
  (Apache 2.0), and Stack Exchange users
  ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)), with links to each one.
- Built in December 2026 for Sign-Speak's IRIS 5 Hackathon, with Claude (Anthropic) writing most of the code, tests and text.

Code: [MIT](LICENSE).

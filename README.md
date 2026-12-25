# Ask by Hand

**The IRS's tax videos in ASL, in one place. Every one is signed by a real person.**

![Seven people from the IRS, sitting in a horseshoe and signing. In the middle: Tax help in ASL, signed by people](media/room.jpg)

**[Open the page](https://spatel2133.github.io/ask-by-hand/)**

The IRS has published 75 tax videos in American Sign Language. To find one on IRS.gov, you read
[a table of English titles](https://www.irs.gov/newsroom/videos-american-sign-language-asl). That is an odd thing to ask
of someone who wants ASL. In August 2026, Janell Blazovich argued in
[Tax Notes](https://www.linkedin.com/posts/taxnotes_available-doesnt-mean-accessible-irs-asl-activity-7494397747228221440-BPgH)
that these videos are not accessible, because finding one takes several steps and searching by hand.

Ask by Hand puts them on one page:

- **Browse by picture.** 70 videos in seven topics, each tile showing the person who signs. No account, camera or typing.
- **Sign your question (experimental).** Sign-Speak's IRIS 5 reads your ASL, and the whole wall moves so that the closest
  videos come first. The page shows what it read, so you can see when it misread you. Nothing is hidden and nothing is
  called "the answer".
- **Reach a person.** The relay and TTY numbers are always on the page, with the IRS's own signed explanation.

The AI never signs an answer and never gives tax advice. It only changes the order of videos made by people.

## Does the signing work?

Not well enough to depend on. That is why the page works without it.

Two tests were set up in advance, each with a pass mark, on questions the search had never seen. **It failed both.**

| Test, with signed questions | Needed | Got |
|---|---|---|
| 1. Play the right video, or rightly say there is none | 27 of 38 | **25 of 38** |
| 2. Have the right video among the first three | 23 of 30 | **17 of 30** |

In the first test, that was 11 of 19 questions that have a video, and 14 of 19 that don't. The page no longer works that way.

For comparison, on the 30 questions of the second test: typed instead of signed, the right video was in the first three
22 times. Signed, but searching only the titles, 12 times. With 30 questions, that last gap could be luck. Always showing
the same three popular videos would have got 11, if you picked them after seeing the answers.

After the first failure the design changed from one answer to three. After the second it changed again, to a wall you can
use without signing. The rule written before the first test said to drop the idea, and we didn't, so weigh that as you see
fit.

**What these numbers can't tell you:**

- **No person signed.** Sign-Speak's computer avatar signed each English question, and Sign-Speak's recogniser read it back.
  That is one company's system reading itself. The readings often match the English word for word, which real ASL would not.
  A person's signing could go better or worse.
- **No Deaf person has tested this yet.** That is the biggest gap in the project.
- Only questions that have a video count in the second test. Most of the 150 we collected don't, and the wall moves for
  those too.

The questions come from the IRS's own FAQ, usa.gov, and people on Money Stack Exchange. In the second test, two helpers
(AI models) labelled the questions separately, without seeing the search, and agreed on 143 of 150.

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
| `node tools/page.mjs new-8 wall.png` | Uses the page in Chrome with one signed question from that test, and takes a picture. `new-34` shows a miss |
| `node tools/attack.mjs 7` | Throws odd text and random clicks at the page. The number is the seed |

## Why it looks like this

You walk into a room of people who all face you, and the open place in the middle is yours. That comes from
[DeafSpace](https://pinelandsalliance.org/wp-content/uploads/2023/09/Gallaudet-University-DeafSpace-Design-Guidelines.pdf),
Gallaudet University's guidelines for places where people sign:

- **A horseshoe,** so that everyone can see every face. There is one person for each topic. When you sign, your picture
  takes the open place. After your question, the closest person stands in front, and the largest.
- **Turquoise,** because blue and green stand out from every skin tone and rest the eyes. It is also the colour of sign
  language on the Deaf flag. A bright page lights your own hands for the camera, too.
- **Yellow is always you:** your place, your button, your pick.
- **Nothing covers anybody's hands,** and all text has a contrast of at least 7 to 1.

It was built from the guidelines, not by Deaf designers, and nobody Deaf has judged it yet.

## How it works

```
camera ──WebRTC──▶ Sign-Speak IRIS 5 ──text──▶ ranking in your browser ──▶ the wall, closest first
```

- **[src/listen.js](src/listen.js)** opens a live session. Sign activity detection starts and stops the reading, so hands
  stay free. `iris.5.gaze` gives the text. Closing the panel always ends the session and turns the camera off.
- **[api/session.js](api/session.js)** keeps the API key on the server. The page gets a secret that works once, for a minute. There is a
  limit for each visitor and one for everybody together. Behind a proxy, set `CLIENT_IP_HEADER` to the header your host sets.
- **[src/search.js](src/search.js)** compares your question with each video's official script, its title and a list of
  questions it answers. Close words count too, through a table of word meanings that loads in small parts, only as a
  question needs them. It runs in the browser, with no libraries and no second AI service.
- **[src/plain.js](src/plain.js)** knows plain ways to sign tax words. It starts from the IRS's own advice to interpreters:
  sign "refund" as "get money back from the government".

Two of the 75 videos on the IRS's list no longer play, so the wall leaves them out. Three more teach interpreters how to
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
- Typeface: [Atkinson Hyperlegible Next](https://www.brailleinstitute.org/freefont/) by the Braille Institute (OFL), made for people
  who see less.
- Word meanings: [potion-base-8M](https://huggingface.co/minishlab/potion-base-8M) by Minish (MIT).
- Test questions in `data/fresh_labels.json`: usa.gov, and Money Stack Exchange users
  ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)), with links to each one.
- Built in December 2026 for Sign-Speak's IRIS 5 Hackathon, with Claude (Anthropic) writing most of the code, tests and text.

Code: [MIT](LICENSE).

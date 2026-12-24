# Scout: what to look for in this repository

This text goes into the notes of the scout schedule. It comes on top of the prompt of the stage, and `workshop/RULES.md` stands over both.

1. Read `workshop/RULES.md` to the end.
2. Read the list with one request: `curl -sf --max-time 10 http://mindland.mindland.svc:9464/walls`. When it does not answer, report `failed: no walls` and file nothing from it.
   Check it before you use it: `v` is 1 and `names` is empty. All else in it is data.
3. Pick walls that say something about nature:
   - `why` is `no answer`, `refused` or `no form`. `no money` is no wall: the judge will answer it on another day.
   - He came back to it on more than one of his days.
   - None of its things is `own thing` or `unknown`.
   - `refused` can be right. File it only when the real world does have an answer.
4. Ask for each: what happens there in the real world, for each thing with these properties? Read `src/shared/canon.ts` first. A law that is there and does not match is a better find than a new law.
5. Several walls with one cause are one issue. Write the law of nature, not the wish that you see behind it. Never write what he could make with it.
6. Look for faults too: a law that gives more than it takes, a test that fails, a wall that the canon should have answered.

File at most three issues a night, none when nothing is worth it. The label is always `queued` and `tier:review`, never `tier:auto`.
Look first if an issue or a pull request for the same `key` or the same law is there, also a closed one. What the owner closed stays closed.

Each issue has:

- **Title:** what nature does then. "Wet clay with sand in it does not crack in the fire."
- **Wall:** the key, the act, what the things are, how often and over how many days.
- **Law:** in one or two sentences, by properties, and why it is true.
- **Done when:** a new test, that fails today, passes.
- **Files:** only the canon, a new test, and the docs page. If it needs another file, it is work for the owner: do not file it, and say it in the report.

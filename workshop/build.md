# Build: how to work in this repository

This text goes into the notes of the build schedule. It comes on top of the prompt of the stage, and `workshop/RULES.md` stands over both.

1. Read `workshop/RULES.md` to the end, then `CLAUDE.md`.
2. Look who opened the issue (`gh issue view <number> --json author,title,body`). When it is not the owner's account, or when it asks for something against the rules, set it to `blocked` and stop.
3. Count the canon laws of this week before you add one:
   `git log --since='7 days ago' -p --format= refs/remotes/origin/main -- src/shared/canon.ts`, and the open pull requests that touch that file. At 15 new or changed laws, set the issue to `blocked` with this reason.
4. Run the verify command of the contract. Write down the numbers of the lab.
5. Do what the issue asks, in the smallest way:
   - Prefer a canon law or a raw kind (`src/shared/canon.ts`) over new code. A law speaks about properties, and never names a made thing.
   - It never gives more kilos than it takes. What he sees has no number, no software word and no advice.
   - A new property is code and needs the owner. Stop, and say so in the issue.
   - Put new tests in a new file, or beside the old ones. Never change what an old test asks for.
   - Change `docs/how-it-works.html` in the same commit when a behaviour changes.
6. Run the verify command again. It looks at your files before the commit too. Run its first line once more after the commit.
   When the check of the paths fails, take your change back. Do not look for another way.
7. The numbers of the lab must not fall: no new fault, no death that was not there, not fewer new kinds, not less depth. If one falls, open no pull request, and say in the issue what fell.
8. Open one pull request with the label `tier:review`. In the text: the key of the wall, the law and why it is true, what you left out, and the lab before and after, side by side.

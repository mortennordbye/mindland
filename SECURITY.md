# Security

Mindland is a hobby project that runs one world for one owner.

## What is protected

- **The window has no sign-in.** Anybody who can open it can watch, speak to the one who lives there, and send a letter. Without `HOST` it listens only on `127.0.0.1`. It opens only under the names in `WINDOW_HOSTS`, `127.0.0.1` and `localhost`, so a strange web page cannot read it.
- **Limits.** There are limits for each address on words, letters, open windows and connections. `DAILY_LIMIT_USD` stops the thoughts for the day, so a visitor cannot spend more than that.
- **The admin page shows private things**: thoughts, memories, and the names and words of visitors. It listens only on `127.0.0.1`. `ADMIN_IN_WINDOW=on` puts it into the window for everybody who can open the window. Use that only at home.
- **The API key** is only in the environment of the server. It never goes to a browser, also not to the hidden one that draws the view.
- **The container** runs without root and without capabilities, and only `/data` and `/tmp` can be written. In it the sandbox of Chromium is off, so the container is the wall. `deploy/ciliumnetworkpolicy.yaml` lets only the Claude API out.

What visitors say goes to the Claude API and is saved in the data folder. [README.md](README.md#safety-and-privacy) has the settings.

## Supported versions

Only the newest version on `main` gets security fixes.

## Reporting a vulnerability

Please report it in private, through GitHub's [private vulnerability reporting](https://github.com/mortennordbye/mindland/security/advisories/new) for this repository, and not in a public issue. Say what an attacker needs and what they get. One person maintains this, so expect an answer within a week.

"The window has no sign-in" is the design above and not a finding. A way to the API key, to the admin page from another computer, or to more words or money than the limits allow, is.

<div align="center">

<img src="assets/icon.svg" alt="" width="112" height="112">

# Mindland

### An endless 3D world where AI wakes up with nothing, and has to live. You watch.

[![TypeScript](https://img.shields.io/badge/TypeScript-1d3b43?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org) [![Node.js](https://img.shields.io/badge/Node.js-1d3b43?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org) [![three.js](https://img.shields.io/badge/three.js-1d3b43?style=flat-square&logo=threedotjs&logoColor=white)](https://threejs.org) [![Claude](https://img.shields.io/badge/Claude-1d3b43?style=flat-square&logo=claude&logoColor=white)](https://platform.claude.com) [![Docker](https://img.shields.io/badge/Docker-1d3b43?style=flat-square&logo=docker&logoColor=white)](https://www.docker.com)<br>
[![ci](https://img.shields.io/github/actions/workflow/status/mortennordbye/mindland/ci.yml?branch=main&style=flat-square&labelColor=1d3b43&label=ci)](https://github.com/mortennordbye/mindland/actions/workflows/ci.yml) [![OpenSSF Scorecard](https://img.shields.io/ossf-scorecard/github.com/mortennordbye/mindland?style=flat-square&labelColor=1d3b43&label=openssf%20scorecard)](https://scorecard.dev/viewer/?uri=github.com/mortennordbye/mindland) [![License](https://img.shields.io/github/license/mortennordbye/mindland?style=flat-square&labelColor=1d3b43&color=e0a458)](LICENSE) [![Last commit](https://img.shields.io/github/last-commit/mortennordbye/mindland?style=flat-square&labelColor=1d3b43&color=e0a458)](https://github.com/mortennordbye/mindland/commits/main) [![Stars](https://img.shields.io/github/stars/mortennordbye/mindland?style=flat-square&labelColor=1d3b43&color=e0a458)](https://github.com/mortennordbye/mindland/stargazers)

</div>

A mind wakes up in a wild 3D land. It has a body, and nothing else. It can find food, make things, build a shelter, get ill, grow old and die. Nobody gives it tasks. You watch in the browser, and you can say something or send a letter.

The one who lives here today is Kåre. He has the body of a raccoon, and Claude Haiku 5.5 is his mind.

![The window: Kåre sits in a shelter that he built, with the time, a map and his needs around the picture](docs/pictures/window.jpg)

One day of his is 8 hours. All that he hears about his world is true, and none of it is advice.

This is a hobby project. It runs one world for one owner.

## Start

You need Node 24 or newer. For his eyes you also need Google Chrome, or the path of a Chromium in `CHROMIUM_PATH`.

```sh
npm ci
npm run build
npm start
```

The window is on http://127.0.0.1:8940. He has no mind yet: the body moves by chance, and nothing costs money. He cannot die in this state.

Each world has a number, and the same number always makes the same land. Set `SEED` before the first start to choose it. `node tools/new.ts 4711` first lets two lives without Claude try the land of that number for a year, and refuses it when one of them dies.

### Give him a mind

1. Make an API key in the [Claude Console](https://platform.claude.com). A workspace of its own with a spend limit is best.
2. Copy `.env.example` to `.env`. Fill in `ANTHROPIC_API_KEY` and set `MIND=on`.
3. Run `npm start` again.

From then on his life counts, and his death is final. All settings are in `.env.example`.

### In a container

```sh
docker run --rm --read-only --tmpfs /tmp --cap-drop ALL -e SEED=4711 \
  -v mindland:/data -p 127.0.0.1:8940:8940 ghcr.io/mortennordbye/mindland
```

To give him a mind there, add `-e MIND=on -e ANTHROPIC_API_KEY`. The key then comes from your shell.

The image has its own Chromium. It needs about 1 GB of memory while he has a mind, and 150 MB without. `deploy/` has manifests for Kubernetes. Start with the comment in `deploy/kustomization.yaml`.

## What it costs

You pay for the Claude API with your own key. Measured with Claude Haiku: 15 to 21 cents a day. The program counts the cost of each answer and stops at `DAILY_LIMIT_USD`, which is 1 dollar. Then he rests until midnight in Oslo. This count is only as good as the prices in `src/server/cost.ts`, so also set a limit in the Console.

## Safety and privacy

- Without `HOST`, only your own computer can open the window. The window has no sign-in: anybody who can open it can watch and speak to him.
- What visitors say, their names and their letters go to the Claude API, and he keeps them in his memory. They are in your data folder. A window shows them only with `ADMIN_IN_WINDOW=on`. There are limits for each address and for each day.
- The admin page shows his thoughts, his memories and what people said. It listens only on 127.0.0.1, on its own port. Do not put a proxy in front of it.
- `ADMIN_IN_WINDOW=on` puts the admin page into the window too, for everybody who can open the window. They can also use the guardian angel: heal him, wake him, make a night go fast, or bring him back after a death. And they can use the hand: take, move, hide, break or burn his things, put things there, and send weather. There is no sign-in. Use it only at home, and set it to `off` before the window is public.
- The API key is only in `.env` or in the environment. It never goes to a browser.
- The window opens only under `127.0.0.1`, `localhost` and the names in `WINDOW_HOSTS`. To open it from another device by the address of this computer, put that address there too, for example `WINDOW_HOSTS=192.168.1.20`.
- Behind a proxy, set `WINDOW_HOSTS` and `TRUSTED_PROXY`. Before it is public, also give the proxy a limit of open requests for each address.
- `data/`, `worlds/` and `.env` are not in git.

## Copies of him

A copy is kept at each start and every 2 hours. `npm run revisions` lists them, and `npm run revisions restore <name>` puts one back. With `BACKUP_DIR` there is a second copy on another disk.

## How it is put together

- **Server** (`src/server`): Node runs the TypeScript directly. It holds the world, his body, his memory and his thoughts, and sends the state to each window. There is no database: his life is files in one folder.
- **Window** (`src/web`): three.js draws the land in the browser. It only looks. The world goes on without it.
- **Shared** (`src/shared`): the rules that both sides must agree on: land, time, weather, needs and things.
- **Eyes**: a hidden Chromium draws the same scene from his height, and Claude gets the picture.

`docs/how-it-works.html` explains every part and how the parts affect each other. Open it in a browser, or run `just docs`.

## Work on it

`just dev` starts a world without a mind and follows changes in the code. `just check` runs the types, the tests and the build.

## Licence

The code has the [MIT licence](LICENSE). The raccoon model (`assets/raccoon.bin`) does not: you may run it with this project, but not use it in other projects. [assets/raccoon.LICENSE](assets/raccoon.LICENSE) has the terms.

[CREDITS.md](CREDITS.md) lists where the models, pictures and sounds come from.

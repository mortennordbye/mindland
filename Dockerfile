# The world with everything it needs: the program, the built page and a small Chromium that draws what he sees.
# Settings: .env.example. His life is in the volume /data, and /tmp must be writable. All the rest can be read-only.
#
#   docker build -t mindland .
#   docker run --rm --read-only --tmpfs /tmp --cap-drop ALL -v mindland:/data -p 127.0.0.1:8940:8940 mindland

# Tag and digest move together (Dependabot).
FROM node:26-trixie-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS base
WORKDIR /app
ENV npm_config_update_notifier=false npm_config_fund=false npm_config_audit=false

# The page is the same for each kind of processor, so it is built only once.
FROM --platform=$BUILDPLATFORM base AS page
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY src src
COPY assets assets
COPY tools/pack-garden.ts tools/
RUN npm run build

# playwright-core in package-lock.json says which Chromium belongs to it.
FROM base AS parts
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
RUN PLAYWRIGHT_BROWSERS_PATH=/browser node node_modules/playwright-core/cli.js install --only-shell chromium \
 && mv /browser/chromium_headless_shell-*/*/ /chromium \
 && ln -s "$(find /chromium -maxdepth 1 \( -name chrome-headless-shell -o -name headless_shell \) -printf '%f')" /chromium/chromium

FROM base
# The base image names the day of its Debian packages. The rest comes from the same day, so that the same file gives the same image.
# http is safe here: apt checks the signature, and an old day is valid on purpose.
# Chromium draws with its own SwiftShader, so the graphics drivers behind libgbm (180 MB) go away again.
RUN sed -i -E '/^# http:\/\/snapshot/{s/^# /URIs: /;n;d}' /etc/apt/sources.list.d/debian.sources \
 && grep -q '^URIs: http://snapshot' /etc/apt/sources.list.d/debian.sources \
 && apt-get -o Acquire::Check-Valid-Until=false -o Acquire::Retries=5 update \
 && apt-get -o Acquire::Retries=5 install -y --no-install-recommends \
      tini fonts-dejavu-core libasound2t64 libatk-bridge2.0-0t64 libatk1.0-0t64 libatspi2.0-0t64 libdbus-1-3 libexpat1 \
      libgbm1 libglib2.0-0t64 libnspr4 libnss3 libx11-6 libxcb1 libxcomposite1 libxdamage1 libxext6 libxfixes3 libxkbcommon0 libxrandr2 \
 && dpkg --purge --force-depends mesa-libgallium libllvm19 libz3-4 \
 && rm -rf /var/lib/apt/lists/* /var/log/* /var/cache/*
COPY --from=parts /chromium /opt/chromium
COPY --from=parts /app/node_modules node_modules
COPY package.json ./
COPY tools tools
COPY src/server src/server
COPY src/shared src/shared
COPY --from=page /app/dist dist
# A library that is missing must stop the build, and not his eyes later.
RUN "$(readlink -f /opt/chromium/chromium)" --version
# His folder is inside the volume, because the root of a disk can have things that are not his.
RUN install -d -o 10001 -g 10001 -m 700 /data
# The sandbox of Chromium needs rights that a container without capabilities does not have. Here the container itself is the wall.
ENV NODE_ENV=production HOME=/tmp CHROMIUM_PATH=/opt/chromium/chromium CHROMIUM_SANDBOX=off DATA_DIR=/data/life HOST=0.0.0.0 PORT=8940
USER 10001:10001
VOLUME /data
EXPOSE 8940
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.METRICS_PORT || process.env.PORT}/healthz`).then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# tini passes the signals on, and cleans up after the browser.
ENTRYPOINT ["tini", "--"]
CMD ["node", "src/server/index.ts"]

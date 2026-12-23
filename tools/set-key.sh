#!/bin/sh
# Copy the API key in the Claude Console, then run this. It moves the key from the clipboard to .env and never shows it.
cd "$(dirname "$0")/.." || exit 1
key=$(pbpaste | tr -d '[:space:]')
case "$key" in sk-ant-*) ;; *) echo "There is no Claude API key on the clipboard. Copy the key first."; exit 1;; esac
umask 077
touch .env
{ grep -v '^ANTHROPIC_API_KEY=' .env; echo "ANTHROPIC_API_KEY=$key"; } > .env.new && mv .env.new .env && chmod 600 .env
printf '' | pbcopy
echo "The key is in .env. The clipboard is empty now."

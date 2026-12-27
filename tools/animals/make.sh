#!/bin/sh
# Makes the files of assets/animals from the downloads: tools/animals/make.sh SOURCES [kind...]. Blender must be there. It runs no script of a download.
exec "${BLENDER:-blender}" --background --disable-autoexec --python-exit-code 1 --python "$(dirname "$0")/make.py" -- "$@"

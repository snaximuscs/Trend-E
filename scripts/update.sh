#!/usr/bin/env bash
# Update = deploy the source tree this script belongs to (unpack the new ZIP, then run this from it).
exec bash "$(dirname "$(readlink -f "$0")")/deploy.sh" "$@"

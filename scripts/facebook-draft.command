#!/bin/zsh
set -eu
cd "${0:A:h}/.."
if [[ -z ${FACEBOOK_PAGE_ACCESS_TOKEN:-} ]]; then
  read -rs 'FACEBOOK_PAGE_ACCESS_TOKEN?GridNova Page Access Token (hidden): '
  print
fi
export FACEBOOK_PAGE_ACCESS_TOKEN
exec node scripts/facebook-draft.mjs

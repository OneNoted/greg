#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p .logs
if [[ -f .env ]]; then set -a; source .env; set +a; fi
export BLOOD_TOOLCHAIN=${BLOOD_TOOLCHAIN:-$(grep -om1 'refs/tags/v[0-9.]*' package.lock | cut -dv -f2)}
began=$SECONDS

step() {
  local name=$1 from=$SECONDS
  shift
  if "$@" > ".logs/$name.log" 2>&1; then echo "ok   $name $((SECONDS - from)) s"; else
    echo "FAIL $name"
    tail -30 ".logs/$name.log"
    return 1
  fi
}

together() {
  local jobs=() job bad=0
  for job in "$@"; do step "$job" "run_$job" & jobs+=($!); done
  for job in "${jobs[@]}"; do wait "$job" || bad=1; done
  return $bad
}

run_check() { blood check && blood lint; }
run_build() { ./build.sh; }
run_checks() { blood --slot checks build checks.main --dev -o .blood/checks && .blood/checks; }
run_town() { bun test tests; }
run_deploy() { bunx wrangler deploy ${SECRETS:+--secrets-file "$SECRETS"} --durable-objects-code-update-mode 'deferred 30s'; }
run_gate() {
  local secrets
  secrets=$(mktemp -p "${XDG_RUNTIME_DIR:-/tmp}")
  trap "rm -f '$secrets'" EXIT
  jq -n --rawfile token "$HOME/.config/greg/discord-token" '{DISCORD_TOKEN: ($token | rtrimstr("\n"))}' > "$secrets"
  bunx wrangler deploy --config gate/wrangler.toml --secrets-file "$secrets" --durable-objects-code-update-mode immediate || { rm -f "$secrets"; return 1; }
  rm -f "$secrets"
}
run_lab() { lab/ship.sh; }
run_commands() { scripts/discord.sh; }

changed() { [[ $(cat "${@:2}" | sha1sum) != "$(cat ".logs/$1.sha" 2> /dev/null)" ]]; }
done_with() { cat "${@:2}" | sha1sum > ".logs/$1.sha"; }

together check build checks
together town
if [[ ${1:-} == --dry ]]; then exit; fi
if changed lab $(git ls-files -co --exclude-standard lab); then
  together lab
  done_with lab $(git ls-files -co --exclude-standard lab)
fi
together deploy
if changed gate gate/*; then
  together gate
  done_with gate gate/*
fi
if changed commands scripts/commands.json scripts/discord.sh; then
  together commands
  done_with commands scripts/commands.json scripts/discord.sh
fi
echo "live after $((SECONDS - began)) s, and he swaps over as soon as he is idle"
if [[ ${1:-} == --watch ]]; then
  timeout 130 bunx wrangler tail greg --format json --search UP 2> /dev/null | jq --unbuffered -r '.logs[]?.message | select(.[0] == "UP") | .[1]' | head -1 || true
fi

#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
registry=registry.cloudflare.com
work=$(mktemp -d -p "${XDG_RUNTIME_DIR:-/tmp}")
trap 'rm -rf "$work"' EXIT

bunx wrangler containers registries credentials $registry --push --pull --json --expiration-minutes 120 > "$work/login.json"
account=$(jq -r .account_id "$work/login.json")
jq -r .password "$work/login.json" | podman login --authfile "$work/auth.json" --username "$(jq -r .username "$work/login.json")" --password-stdin $registry
cp wrangler.toml .shipped.toml
mkdir -p ../.logs/images
for name in desk proof; do
  state=../.logs/images/$name
  now=$(cd "$name" && git ls-files -co --exclude-standard | sort | xargs cat | sha1sum | cut -d' ' -f1)
  if [[ $(cat "$state.sha" 2> /dev/null) != "$now" ]]; then
    podman build --platform linux/amd64 -t "greg-$name" "$name"
    podman push --authfile "$work/auth.json" --digestfile "$state.digest" "greg-$name" "docker://$registry/$account/greg-$name:latest"
    echo "$now" > "$state.sha"
  fi
  printf '\n[containers.images.%s]\nimage = "%s/%s/greg-%s@%s"\n' "$name" $registry "$account" "$name" "$(cat "$state.digest")" >> "$work/images"
done
sed -i "/^scheduling_policy/r $work/images" .shipped.toml
bunx wrangler deploy --config .shipped.toml
rm .shipped.toml

#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

token=${DISCORD_TOKEN:-$(cat "$HOME/.config/greg/discord-token")}
permissions=$((1 << 1 | 1 << 2 | 1 << 6 | 1 << 7 | 1 << 10 | 1 << 11 | 1 << 13 | 1 << 14 | 1 << 15 | 1 << 16 | 1 << 38 | 1 << 40 | 1 << 49))
message_content=$((1 << 19))

discord() {
  local method=$1 path=$2
  shift 2
  printf 'header = "Authorization: Bot %s"\n' "$token" |
    curl -sS --fail-with-body --config - -A 'DiscordBot (greg, 1.0)' -X "$method" "https://discord.com/api/v10/$path" "$@"
}

id=$(discord GET applications/@me | jq -er .id)
discord PATCH applications/@me --json "$(jq -n --arg permissions "$permissions" --argjson flags "$message_content" '{
  description: "Mention me and ask. I can sum up the chat, look things up, remember things and help moderators.\nNot affiliated with Wynncraft.",
  flags: $flags,
  install_params: { scopes: ["bot", "applications.commands"], permissions: $permissions },
  integration_types_config: { "0": { oauth2_install_params: { scopes: ["bot", "applications.commands"], permissions: $permissions } } }
}')" | jq -c '{name, flags, bot_public}'
discord PUT "applications/$id/commands" --json @commands.json | jq -r '.[].name'
if [[ ${1:-} == --icon ]]; then
  icon=$(printf 'data:image/png;base64,%s' "$(base64 -w0 ../assets/greg.png)")
  discord PATCH applications/@me --json @<(printf '{"icon":"%s"}' "$icon") | jq -c '{icon: (.icon != null)}'
  discord PATCH users/@me --json @<(printf '{"avatar":"%s"}' "$icon") | jq -c '{username, avatar: (.avatar != null)}'
fi
echo "https://discord.com/oauth2/authorize?client_id=$id"

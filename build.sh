#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

praxis=${PRAXIS:-../praxis}
commit=$(git -C "$praxis" rev-parse HEAD)
target="--emit cdylib --target wasm32-unknown-unknown"
work=.blood/praxis-$commit
jobs=()
mkdir -p build

if [[ $(cat build/.praxis 2>/dev/null) != "$commit" ]]; then
  if [[ ! -d $work ]]; then
    mkdir -p "$work"
    git -C "$praxis" archive "$commit" | tar -x -C "$work"
  fi
  (cd "$work" && blood pkg fetch)
  out=$PWD/build
  (cd "$work" && blood build praxis.durable.wasm $target --opt s -o "$out/core.wasm") & jobs+=($!)
  (cd "$work" && blood --slot scripts build praxis.durable.wasm.scripts $target --opt s -o "$out/scripts.wasm") & jobs+=($!)
  for file in agent conversation lend extension scripts files; do cp "$work/praxis-durable/wasm/$file.mjs" build/; done
fi
blood pkg fetch
blood --slot charts build charts $target --opt s -o build/charts.wasm & jobs+=($!)
blood --slot builds build builds $target --opt s -o build/builds.wasm & jobs+=($!)
BLOOD_WASM_LD="$PWD/worker/wasm-ld" blood build edge $target --opt z --lto full -o build/greg.wasm & jobs+=($!)
for job in "${jobs[@]}"; do wait "$job"; done
cp worker/*.js build/
echo "$commit" > build/.praxis

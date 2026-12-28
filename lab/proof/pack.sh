#!/bin/bash
set -euo pipefail
cd /mathlib
library=$PWD/.lake/build/lib/lean
folders=("$library" "$PWD"/.lake/packages/*/.lake/build/lib/lean /opt/lean/lib/lean)
printf 'import Lean\n%s\nopen Lean\nrun_cmd do\n  let env ← getEnv\n  IO.FS.writeFile "/tmp/modules" (String.intercalate "\\n" (env.header.moduleNames.toList.map toString) ++ "\\n")\n' "$(cat /src/Desk.lean)" > /tmp/All.lean
LEAN_PATH=$(IFS=:; echo "${folders[*]}")
export LEAN_PATH
(cd /src && lean -o "$library/Desk.olean" Desk.lean)
lean /tmp/All.lean
mkdir -p /out/lean/lib/lean /out/lean/bin
cp -a /opt/lean/bin/lean /out/lean/bin/
cp -a /opt/lean/lib/lean/*.so /out/lean/lib/lean/
cp -a /opt/lean/lib/*.so* /out/lean/lib/ 2> /dev/null || true
{ cat /tmp/modules; echo Desk; } | tr -d '«»' | tr . / | while read -r module; do
  for folder in "${folders[@]}"; do
    [[ -f $folder/$module.olean ]] || continue
    mkdir -p "/out/lean/lib/lean/$(dirname "$module")"
    for part in "$folder/$module".{olean,olean.server,olean.private,ir,ir.sig}; do if [[ -f $part ]]; then cp "$part" "/out/lean/lib/lean/$(dirname "$module")/"; fi; done
    break
  done
done

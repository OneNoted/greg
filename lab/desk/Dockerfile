FROM docker.io/oven/bun:1.4-slim AS web
WORKDIR /web
COPY web.json package.json
RUN bun install --production --ignore-scripts \
  && mkdir esm && for name in three d3 mermaid katex p5 roughjs gsap; do echo "export * from '$name'; import * as all from '$name'; export default all.default ?? all" > $name.entry.js && bun build $name.entry.js --target=browser --format=esm --minify --outfile=esm/$name.js || exit 1; done \
  && echo "export * from 'chart.js/auto'; export { default } from 'chart.js/auto'" > chart.entry.js && bun build chart.entry.js --target=browser --format=esm --minify --outfile=esm/chart.js.js \
  && echo "import * as all from 'three'; import { OrbitControls } from 'three/addons/controls/OrbitControls.js'; window.THREE = { ...all, OrbitControls }" > global.entry.js && bun build global.entry.js --target=browser --format=iife --minify --outfile=esm/three.global.js \
  && rm *.entry.js && cd node_modules && for name in *; do case $name in three|d3|chart.js|mermaid|katex|p5|roughjs|gsap) ;; *) rm -rf "$name" ;; esac; done \
  && rm -rf .cache .bin && find . -name '*.map' -delete

FROM docker.io/library/python:3.13-slim-trixie
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 MPLCONFIGDIR=/desk/matplotlib TYPST_PACKAGE_CACHE_PATH=/desk/packages PLAYWRIGHT_BROWSERS_PATH=/desk/browser
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl xz-utils poppler-utils librsvg2-bin stockfish ffmpeg dvisvgm fontconfig \
    fonts-inter fonts-jetbrains-mono fonts-noto-color-emoji libcairo2 libpango-1.0-0 libpangocairo-1.0-0 \
    texlive-latex-recommended texlive-latex-extra texlive-pictures texlive-science texlive-fonts-recommended lmodern \
  && rm -rf /var/lib/apt/lists/* /usr/share/doc /usr/share/man /usr/share/info && ln -s /usr/games/stockfish /usr/local/bin/stockfish
RUN apt-get update && apt-get install -y --no-install-recommends gcc g++ pkg-config libcairo2-dev libpango1.0-dev \
  && pip install --no-cache-dir numpy==2.5.5 scipy sympy matplotlib pandas pillow networkx mpmath chess opencv-python-headless imageio manim playwright \
  && apt-get purge -y --auto-remove gcc g++ pkg-config libcairo2-dev libpango1.0-dev \
  && playwright install --with-deps --only-shell chromium \
  && rm -rf /var/lib/apt/lists/* /desk/browser/ffmpeg* \
  && find /usr/local/lib/python3.13/site-packages -type d -name tests -prune -exec rm -r {} +
RUN curl -sSfL https://github.com/typst/typst/releases/download/v0.15.1/typst-x86_64-unknown-linux-musl.tar.xz | tar -xJ --strip-components=1 -C /usr/local/bin typst-x86_64-unknown-linux-musl/typst \
  && mkdir -p /desk/web /usr/local/share/fonts/web && curl -sSfL https://cdn.tailwindcss.com/3.4.17 -o /desk/web/tailwind.js \
  && for eco in a b c d e; do curl -sSfL "https://raw.githubusercontent.com/lichess-org/chess-openings/48a8c0e733facfdc9a3723fe882e51ec28014074/$eco.tsv"; done | awk 'NR == 1 || !/^eco\t/' > /desk/openings.tsv \
  && cd /usr/local/share/fonts/web && for font in 'spacegrotesk/SpaceGrotesk[wght]' 'playfairdisplay/PlayfairDisplay[wght]' bebasneue/BebasNeue-Regular pressstart2p/PressStart2P-Regular 'caveat/Caveat[wght]' 'orbitron/Orbitron[wght]' 'cinzel/Cinzel[wght]' instrumentserif/InstrumentSerif-Regular archivoblack/ArchivoBlack-Regular anton/Anton-Regular vt323/VT323-Regular lobster/Lobster-Regular 'fredoka/Fredoka[wdth,wght]' 'outfit/Outfit[wght]' poppins/Poppins-Regular poppins/Poppins-Bold 'montserrat/Montserrat[wght]' 'oswald/Oswald[wght]' dmserifdisplay/DMSerifDisplay-Regular 'syne/Syne[wght]' bangers/Bangers-Regular creepster/Creepster-Regular pacifico/Pacifico-Regular silkscreen/Silkscreen-Regular unifrakturmaguntia/UnifrakturMaguntia-Book; do \
    curl -sSfgLO "https://raw.githubusercontent.com/google/fonts/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/$font.ttf" || exit 1; done && fc-cache -f
RUN pip install --no-cache-dir schemdraw==0.23 && apt-get update && apt-get install -y --no-install-recommends espeak-ng && rm -rf /var/lib/apt/lists/*
COPY --from=web /web/node_modules /desk/web/node_modules
COPY --from=web /web/esm /desk/web/esm
WORKDIR /desk
COPY . .
RUN mkdir -p /root/.config/manim && mv manim.cfg /root/.config/manim/
RUN cat page.typ warm.typ > /tmp/warm.typ && typst compile /tmp/warm.typ /tmp/warm.pdf && python warm.py && rm -rf /tmp/* && mkdir -p /work
ENTRYPOINT ["sleep", "infinity"]

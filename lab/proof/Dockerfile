FROM docker.io/library/debian:trixie-slim AS whole
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl git zstd
RUN curl -sSfL https://github.com/leanprover/lean4/releases/download/v4.37.1/lean-4.37.1-linux.tar.zst | tar -x --zstd -C /opt && mv /opt/lean-4.37.1-linux /opt/lean
ENV PATH=/opt/lean/bin:/usr/bin:/bin
RUN git clone --depth 1 --branch v4.37.1 https://github.com/leanprover-community/mathlib4 /mathlib
COPY Desk.lean /src/
RUN cd /mathlib && lake exe cache get $(sed 's/^import //' /src/Desk.lean) 2>&1 | tail -n 3
COPY pack.sh /src/
RUN bash /src/pack.sh && du -sh /out

FROM docker.io/library/debian:trixie-slim
COPY --from=whole /out/lean /opt/lean
ENV PATH=/opt/lean/bin:/usr/bin:/bin
RUN echo 'example : (2 : ℝ) + 2 = 4 := by norm_num' | sed '1i import Desk' | lean --stdin
ENTRYPOINT ["sleep", "infinity"]

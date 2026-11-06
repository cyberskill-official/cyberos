# Isolated generation workspace of the slice proof (REQ-SRC-05; gen-draft-v1/v2). Holds the pinned dependencies and the
# coding CLI of one route; the declared inputs are mounted read-only at /work/inputs and the output at /work/out.
# No repository, no agent memory, rules, skills or MCP configuration: $HOME holds only what AGENT_INSTALL puts there, and
# observe.mjs hashes it before and after generation. BASE_IMAGE is the digest the contract names (.env from prepare.mjs).
ARG BASE_IMAGE=node:24-bookworm-slim
FROM ${BASE_IMAGE}
ARG AGENT_INSTALL
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git python3 python3-venv pipx \
 && rm -rf /var/lib/apt/lists/* && useradd -m -s /bin/bash gen && mkdir /work && chown gen /work
COPY observe.mjs /usr/local/bin/observe.mjs
WORKDIR /work
# The pinned dependencies are installed as root, so code the generator runs (its smoke check runs its output) cannot
# change them in place.
COPY package.json package-lock.json /work/
RUN npm ci --ignore-scripts --no-audit --no-fund && npm cache clean --force
USER gen
ENV HOME=/home/gen PATH=/home/gen/.local/bin:$PATH
RUN test -n "$AGENT_INSTALL" && sh -c "$AGENT_INSTALL"
# The generator's smoke check (contract r3), owned by root so the generator cannot change it
COPY smoke.mjs /usr/local/lib/slice-smoke/smoke.mjs

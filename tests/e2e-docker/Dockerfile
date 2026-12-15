FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    curl \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Install real agent CLIs to verify plugin installation end-to-end
RUN npm install -g \
    @anthropic-ai/claude-code \
    @openai/codex \
    @earendil-works/pi-coding-agent

# Run as a clean non-root user with a fresh HOME
RUN useradd -m -s /bin/bash tester
USER tester
WORKDIR /home/tester

COPY --chown=tester:tester run-e2e.sh /home/tester/run-e2e.sh
RUN chmod +x /home/tester/run-e2e.sh

ENV REPO_URL="https://github.com/assertumai/assertum-plugins"
ENV REPO_SLUG="assertumai/assertum-plugins"

ENTRYPOINT ["/home/tester/run-e2e.sh"]

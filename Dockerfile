FROM python:3.12-slim
# Node.js 22 for the Listen Together room-chat sidecar (node-nim SDK)
COPY --from=node:22-slim /usr/local/bin/node /usr/local/bin/node
COPY --from=node:22-slim /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s /usr/local/lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
 && apt-get update && apt-get install -y --no-install-recommends ca-certificates libstdc++6 \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY . .
RUN cd server/mcp-server/together/nim && npm install --omit=dev
WORKDIR /app/server/mcp-server
CMD ["python3", "server.py"]

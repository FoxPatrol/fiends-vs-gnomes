FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-slim AS local
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist-room ./dist-room
COPY maps ./maps
COPY src/shared ./src/shared
COPY src/sim ./src/sim
COPY src/server ./src/server
ENV HOST=0.0.0.0 PORT=5173
USER node
EXPOSE 5173
CMD ["node", "src/server/main.ts"]

FROM cloudflare/cloudflared:2026.12.2@sha256:1984c699f48667554b8249e4f4953bf3d217ec20a9f6974a3770fb79712087e4 AS connector
FROM local AS friends
COPY --from=connector /usr/local/bin/cloudflared /usr/local/bin/cloudflared
COPY --from=connector /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY tools/friends.mjs ./tools/friends.mjs
ENV CLOUDFLARED=/usr/local/bin/cloudflared
CMD ["node", "tools/friends.mjs", "--container"]

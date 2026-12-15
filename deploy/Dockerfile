FROM node:24.24.0-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm install --global --no-fund --no-audit pnpm@10.33.3
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY next.config.mjs postcss.config.mjs tsconfig.json ./
COPY public ./public
COPY src ./src
COPY world-lab/art.mjs world-lab/stage.mjs world-lab/keepsakes.mjs world-lab/player.mjs world-lab/player.css ./world-lab/
RUN pnpm build && rm -rf .next/cache

FROM node:24.24.0-bookworm-slim
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=build /app/package.json /app/next.config.mjs ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/public ./public
COPY --from=build --chown=node:node /app/.next ./.next
# The deployment checkout has umask 077. Only make bundled public files
# and the two runtime manifests readable, leaving host permissions intact.
RUN chmod -R a+rX public package.json next.config.mjs
USER node
RUN node -e "require('pg');require('sharp');require('fs').accessSync('public/fonts/ClashDisplay-Semibold.ttf',4);import('./next.config.mjs')"
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0", "--port", "3000"]

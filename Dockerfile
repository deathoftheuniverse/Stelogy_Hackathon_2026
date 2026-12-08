# Stelogy HR — image de production (Next.js + SQLite intégré à Node 22)
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# La base de build est jetable : elle ne doit pas finir dans l'image.
RUN DB_PATH=/tmp/build.db TEMPLATES_DIR=/tmp/templates npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 \
    DB_PATH=/data/stelogy.db TEMPLATES_DIR=/data/templates
COPY --from=build /app/package.json /app/next.config.mjs ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/data/forms ./data/forms
COPY --from=build /app/lib ./lib
COPY --from=build /app/scripts ./scripts
RUN mkdir -p /data/templates && chown -R node:node /data /app/.next
USER node
VOLUME /data
EXPOSE 3000
CMD ["npx", "next", "start"]

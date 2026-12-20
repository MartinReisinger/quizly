FROM node:24-alpine AS build
WORKDIR /app
RUN npm install -g pnpm@11.6.0
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY index.html heatmap-preview.html vite.config.js worker.js ./
COPY src ./src
COPY public ./public
COPY tools/quizlet-exporter/transfer.js ./tools/quizlet-exporter/transfer.js
RUN pnpm build && pnpm prune --prod
FROM node:24-alpine
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
COPY package.json library.js quizlet-import.js heatmap-preview.js server.js auth.js auth-db.js mail.js ./
COPY src/monitoring.js ./src/monitoring.js
USER node
ENV DB=/data/quizly.sqlite
CMD ["node","server.js"]

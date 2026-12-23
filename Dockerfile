# syntax=docker/dockerfile:1

# Build the static bundle.
FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV HUSKY=0
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm build

# Serve the bundle.
FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80

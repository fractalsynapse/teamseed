FROM node:24.23.0-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS build
WORKDIR /app
ENV ASTRO_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && cp package-lock.json /tmp/teamseed-reviewed-lock.json \
    && npm prune --omit=dev && mv /tmp/teamseed-reviewed-lock.json package-lock.json

FROM node:24.23.0-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f
WORKDIR /app
ENV NODE_ENV=production TREESEED_EXPORT_DIRECTORY=/var/lib/treeseed/exports
COPY --from=build --chown=node:node /app /app
RUN install -d -o node -g node /var/lib/treeseed/exports
USER node
CMD ["./node_modules/.bin/trsd", "serve"]

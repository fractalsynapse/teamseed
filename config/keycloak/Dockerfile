FROM node:24.23.0-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS theme
WORKDIR /app
COPY config/keycloak/themes/teamseed /theme
COPY config/keycloak/scripts config/keycloak/scripts
COPY scripts/build-keycloak-theme.ts scripts/build-keycloak-theme.ts
RUN node scripts/build-keycloak-theme.ts /theme/login/resources/js

FROM quay.io/keycloak/keycloak:26.7.2@sha256:9d1f1b2b7261ff53c66cb1092dfcdc34a5fb77e81f9e6a6e75b8b6a795de8067
COPY --from=theme --chown=1000:0 /theme /opt/keycloak/themes/teamseed
COPY --chown=1000:0 packages/ui/src/assets/teamseed-logo.png /opt/keycloak/themes/teamseed/login/resources/img/logo.png

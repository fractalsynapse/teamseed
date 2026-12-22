ARG CANDIDATE=teamseed-local:development
FROM ${CANDIDATE}
USER root
COPY --from=fixtures --chown=node:node identity-policy.ts /app/tests/fixtures/identity-policy.ts
COPY --from=fixtures --chown=node:node cordis.yml /app/profiles/cooperative-audit/cordis.yml
RUN chown node:node /app /app/profiles/cooperative-audit
USER node
ENV TREESEED_PROFILE=cooperative-audit
RUN ./node_modules/.bin/trsd plugin build && ./node_modules/.bin/trsd build

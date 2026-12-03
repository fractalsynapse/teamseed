# Linked documents increment

The implementation baseline is the [human-approved contract lock](../contract-lock.json).
Compare the same fixture through the public Astro site, the authenticated workspace,
the Hono API, and a protocol client. The fixture starts with supplier strategy v3 in
force, its public projection, a linked objective and bylaw, and a restricted team
record. An authorized editor can save v4 as a draft. History and direct citations
remain stable, while the governing and published versions stay at v3.

Build the shared store and visibility checks first. Wire the versioned HTTP
operations and the matching MCP tools to them. Exercise the workspace and public
routes through an assembled Astro build. Check Keycloak sign-in and a task return
with isolated identity data. Record what ran and retain production identity mappings
and later governance operations as their own delivery work.

## Run the local sandbox

Use Node.js 24, npm, and Docker Compose. Run these commands from the repository root.

```sh
npm ci
docker compose -f compose.sandbox.yaml up -d identity
npm run build
TEAMSEED_SANDBOX=1 npm start
```

Open [Fractal Synapse](http://127.0.0.1:4321/) or the [published supplier strategy](http://127.0.0.1:4321/record/supplier-onboarding).
The [workspace strategy](http://127.0.0.1:4321/work/knowledge/doc_supplier_onboarding)
returns to the same document after sign-in. Use **Use your Teamseed account** with
`editor` to draft or `member` to read. Use **Continue with Platfolio** with
`supplier` to exercise brokered sign-in through the sandbox upstream realm.
All three fixture accounts use the demonstration password `teamseed-sandbox`.

The Hono API is at `/api/v1` and MCP Streamable HTTP is at `/mcp`. The MCP
resource metadata is at `/.well-known/oauth-protected-resource/mcp`. The two
sandbox service clients act with separate audiences. Request an OAuth access
token at `http://127.0.0.1:18080/realms/teamseed/protocol/openid-connect/token`
using the client credentials grant for `teamseed-mcp-sandbox` or
`teamseed-api-sandbox`. Both use the same demonstration secret as the fixture
accounts. The MCP client needs protocol revision `2026-07-28`. The authenticated
MCP listing advertises the implemented knowledge tools and the exact document
version resource template.

The sandbox uses `.teamseed/sandbox.sqlite` by default. Set `TEAMSEED_DB_PATH`
to use another sandbox database. A regular run creates an empty knowledge store
and uses its own database mode. For deployment, configure the trusted
`TEAMSEED_ORIGIN` at build and run time, `TEAMSEED_OIDC_ISSUER`,
`TEAMSEED_OIDC_CLIENT`, and `TEAMSEED_OIDC_CLIENT_SECRET` when needed.
Configure the verified broker alias with `TEAMSEED_PLATFOLIO_ALIAS`.
`TEAMSEED_ACCESS_FILE` can reference a local JSON file of explicit participant
and agent grants. Use issuer and subject for each entry. People can have
`member`, `editor`, `memberClass`, and `teams`. Agents need
`sponsorId`, `scopes`, and `expiresAt`, with optional `clientId`,
`teamId`, `targetIds`, and `revoked`. The knowledge store reevaluates
that configured grant and verifies token audience at each request. Restart
the application after changing the access file.
Production relationship mapping and persistent grant administration have their
own later delivery work.

## Checks

Run `npm test` for bounded document and authorization regression checks.
`npm run build` also verifies the approved contract bytes. The linked-document
increment exposes document identity, effective and historical reads, private
drafts, citations, and seeded public projections. The sandbox fixture has
recorded provenance in its store. The proposal, voting, official publication
writes, and progress workflows remain governed by the lock for later increments.

The assembled local build was exercised with the bundled Keycloak sandbox, both
browser sign-in paths, the hydrated draft editor, and the MCP TypeScript client
pinned to the contract revision. The same draft read back through Hono and MCP
and remained available across restart. Anonymous reads continued to serve v3.

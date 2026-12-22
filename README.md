# Teamseed

Teamseed is a governance workspace for a multi-stakeholder cooperative. It gives members a shared record of what the cooperative has decided, which rules are in force, and how its strategies are performing. One installation serves one cooperative. A cooperative can use the built-in reader or link its own website through the public governance API. [Repository split](docs/split-review.md)

## What Teamseed does

- **Make governance readable.** Visitors can read, cite, or export published governance documents. A cooperative can open them in Teamseed’s built-in reader or direct visitors to a configured public website.
- **Develop and decide together.** Members draft linked, versioned documents, compare changes section by section, and discuss arguments for and against a proposal. The cooperative defines its chambers and admission rules. Eligible members vote under one cooperative-wide weighted or chamber-consent policy.
- **Track strategy with evidence.** Purpose and objectives guide goals with success criteria. Strategies support those goals and define measurable targets. Each observation preserves the target that applied when it was recorded.
- **Share approved knowledge.** Authorized members and agents can export the editions in force as a Markdown knowledge pack for people and AI to use. Agents can also read exact records, prepare drafts for human review, and submit progress reports within the scope of a grant.

[Service workflows](docs/workflows.md) · [Design index](docs/design-index.md)

## Run locally

With Docker and the Compose plugin installed, run these commands from the repository root. The bundled defaults work without an `.env` file.

```sh
npm ci
npm run deployment -- prepare
docker compose config --quiet
docker compose up --build --wait
```

Open Teamseed on port 4321. The default installation starts with an empty cooperative, Keycloak, PostgreSQL 18, and Mailpit. Guided setup takes the founding administrator through identity verification, the cooperative profile, chambers, and the ratified bylaws and voting policy. The opt-in Fractal Synapse demo exercises the supplier onboarding example and both bundled and Platfolio sign-in. [Local Teamseed](http://127.0.0.1:4321) · [Local development guide](docs/local-development.md#start-and-inspect-the-stack)

Use `docker compose down` to stop the stack and retain local records and exports. The HTTP API is under `/api/v1`, and the MCP endpoint is `/mcp` on the same origin. [Compose configuration](compose.yaml)

## Develop and verify

TeamSeed’s `cooperative` Cordis profile extends TreeSeed’s `publication` profile. The packaged `trsd` launcher runs the shared publishing services, Astro host, HTTP API and MCP gateway. TeamSeed contributes the approved catalogs, governance services, specialized pages and the direct `trsd setup credential` command. [Cooperative profile](profiles/cooperative/cordis.yml) · [Architecture](docs/architecture.md) · [Split handoff](docs/tree-seed-split.md)

For local checks and audits, use Node.js 24 and Linux `flock` from util-linux. Stop the development stack before running an audit. The runner creates and removes its own disposable Compose stack.

```sh
npm ci
npx playwright install chromium
npm test
npm run audit
npm run audit -- visual
```

`npm test` checks contracts, types, source size, unit behavior, and the visual gate itself. The live audit exercises HTTP, MCP, Playwright, and package integration. The visual audit checks indexed roles and states against the approved mockups. [Audit commands](docs/local-development.md#run-a-single-stack-audit) · [Visual acceptance guide](docs/local-development.md#verify-mockup-parity)

Use the [Platfolio handoff](docs/platfolio.md) to prepare an HTTPS installation while preserving its database, identity realm, and export volume.

## Project references

| Reference | Use it to |
| --- | --- |
| [Design index](docs/design-index.md) | Find workflow steps, pages, mockups, and their API and MCP operations. |
| [Design guide](docs/design.md) and [color palette](https://github.com/fractalsynapse/treeseed/blob/main/docs/color-palette.png) | Review the visual language and component states. |
| [Sitemap](docs/sitemap.yaml), [OpenAPI](docs/openapi.yaml), and [MCP catalog](docs/mcp.yaml) | Check the approved interface for each gateway. |
| [Contract lock](docs/contract-lock.json) | Identify the approved contract revision. Changes require maintainer approval. |
| [Implementation plan](docs/plan.md) and [checklist](docs/checklist.md) | Trace the delivery phases and their verification evidence. |
| [AGENTS.md](AGENTS.md) | Follow repository guidance when contributing with an agent. |

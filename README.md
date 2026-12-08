# Teamseed

Teamseed is a governance workspace for a multi-stakeholder cooperative. It gives members a shared record of what the cooperative has decided, which rules are in force, and how its strategies are performing. The repository includes a Fractal Synapse compatibility profile while its public website moves into a separate checkout. [Repository split](docs/split-review.md)

## What Teamseed does

- **Make governance readable.** Visitors can read, cite, or export published governance documents. A cooperative can open them in Teamseed’s built-in reader or direct visitors to a configured public website.
- **Develop and decide together.** Members draft linked, versioned documents, compare changes section by section, and discuss arguments for and against a proposal. Eligible members vote in the employee, customer, supplier, or investor chamber under one cooperative voting policy that defines chamber weights and decision rules.
- **Track strategy with evidence.** Purpose and objectives guide goals with success criteria. Strategies support those goals and define measurable targets. Each observation preserves the target that applied when it was recorded.
- **Share approved knowledge.** Authorized members and agents can export the editions in force as a Markdown knowledge pack for people and AI to use. Agents can also read exact records, prepare drafts for human review, and submit progress reports within the scope of a grant.

[Service workflows](docs/workflows.md) · [Design index](docs/design-index.md)

## Run locally

With Docker and the Compose plugin installed, run these commands from the repository root. The bundled defaults work without an `.env` file.

```sh
docker compose config --quiet
docker compose up --build --wait
```

Open Teamseed on port 4321. The default installation starts with an empty cooperative, Keycloak, PostgreSQL 18, and Mailpit. Use the opt-in Fractal Synapse demo to try the supplier onboarding example and bundled and Platfolio sign-in paths. Guided first-run setup is a later split phase. [Local Teamseed](http://127.0.0.1:4321) · [Local development guide](docs/local-development.md#start-and-inspect-the-stack)

Use `docker compose down` to stop the stack and retain local records and exports. The HTTP API is under `/api/v1`, and the MCP endpoint is `/mcp` on the same origin. [Compose configuration](compose.yaml)

## Develop and verify

Astro serves the web UI and React islands in `apps/web`. Hono serves the API in `apps/api`, and `apps/mcp` serves the MCP tools and resource templates. Cordis composes the shared TypeScript packages that implement governance, documents, publication, progress, and access. [Architecture](docs/architecture.md) · [UI architecture](docs/ui-architecture.md)

For local checks and audits, use Node.js 24 and Linux `flock` from util-linux. Stop the development stack before running an audit. The runner creates and removes its own disposable Compose stack.

```sh
npm ci
npx playwright install chromium
npm test
npm run audit
npm run audit -- visual
```

`npm test` checks contracts, types, source size, unit behavior, and the visual gate itself. The live audit exercises HTTP, MCP, Playwright, and package integration. The visual audit checks indexed roles and states against the approved mockups. [Audit commands](docs/local-development.md#run-a-single-stack-audit) · [Visual acceptance guide](docs/local-development.md#verify-mockup-parity)

## Project references

| Reference | Use it to |
| --- | --- |
| [Design index](docs/design-index.md) | Find workflow steps, pages, mockups, and their API and MCP operations. |
| [Design guide](docs/design.md) and [color palette](docs/color-palette.png) | Review the visual language and component states. |
| [Sitemap](docs/sitemap.yaml), [OpenAPI](docs/openapi.yaml), and [MCP catalog](docs/mcp.yaml) | Check the approved interface for each gateway. |
| [Contract lock](docs/contract-lock.json) | Identify the approved contract revision. Changes require maintainer approval. |
| [Implementation plan](docs/plan.md) and [checklist](docs/checklist.md) | Trace the delivery phases and their verification evidence. |
| [AGENTS.md](AGENTS.md) | Follow repository guidance when contributing with an agent. |

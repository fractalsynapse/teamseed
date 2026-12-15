# P7 contract review · Public knowledge export

The proposed contract binds **Export knowledge** on [Governance documents](design-index.md#public-record) to one anonymous HTTP download. Visitors choose shelves, then download a single Markdown file. The existing signed-in workspace export continues to provide a permanent, access-controlled pack and the full MCP resource. [Export workflow](workflows.md#export-current-approved-knowledge) · [Public export mockup](mockups/archive/record/export-knowledge-pack.png) · [Mobile mockup](mockups/archive/record/export-knowledge-pack-mobile.png)

| Contract | Proposed change | Acceptance |
| --- | --- | --- |
| [Sitemap](sitemap.yaml) | Bind `downloadPublicKnowledgeExport` to the existing `/record` library. Put the shelf choices and download on that page. | An anonymous visitor exports the whole public library or only selected shelves. Current search terms and pagination do not narrow the pack. |
| [OpenAPI](openapi.yaml) | Add `GET /api/v1/public/knowledge-export`. An omitted `shelves` query includes all current public books. A repeated `shelves` query selects whole books in those shelves. Stream a UTF-8 Markdown attachment with `Cache-Control: no-store` and no Teamseed file size limit. | Every book has its exact public permalink, edition ID, and publication date. A goal includes its saved success criterion. A strategy includes the measures and commitments present in its published text. Public related links are resolved at the same cutoff. |
| [MCP](mcp.yaml) | Document the anonymous HTTP route beside workspace export. The MCP tool and resource continue to use authorized workspace editions and stored bytes. | A saved workspace pack still opens with its original Markdown and checksum after publication or withdrawal. |

The current supplier onboarding example shows how the two cutoffs differ.

| Event | Public download | Newly created workspace pack |
| --- | --- | --- |
| v3 governs and is published | v3, 15 business days, exact public v3 citation | v3, 15 business days, exact workspace v3 citation |
| v4 takes effect before publication | v3 and its public citation | v4, 10 business days, exact workspace v4 citation |
| v4 is published | v4 and its public citation | v4 and its workspace citation |
| v4 is withdrawn | Supplier onboarding is absent from new public downloads. If independently published and still visible, exact v3 remains available directly. | v4 and its workspace citation remain eligible under current permissions. |

A public retry starts a new download at a new visibility cutoff. A download already begun reflects the visibility at its starting cutoff. Public packs contain current published document text and independently public references. Workspace drafts, private measures or observations, and decision bodies remain outside the public download. The service streams from one consistent view of publication records, then releases the read when the stream completes or ends. [PostgreSQL 18 repeatable read](https://www.postgresql.org/docs/18/transaction-iso.html#XACT-REPEATABLE-READ) · [HTTP no-store](https://www.rfc-editor.org/rfc/rfc9111.html#section-5.2.2.5) · [HTTP attachment header](https://www.rfc-editor.org/rfc/rfc6266.html#section-4.2)

The draft passed route and operation binding checks, all HTTP and MCP schema compilation, response-header checks, and positive and negative shelf-query validation. It has 55 routes, 107 HTTP operations, 26 MCP tools, and four MCP resource templates. Live download acceptance follows exact-revision approval.

The Teamseed maintainer approved `b412a53ae16dc117a84649de63bbd89555ab161f` on December 5, 2026. The new operation belongs in the design index under the [public library](design-index.md#public-record) and the [export bindings](design-index.md#export-and-observation-bindings). [Contract lock](contract-lock.json)

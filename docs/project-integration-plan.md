# Implement Teamseed project integration

Deliver one workspace project registry. Managers can link one project to multiple strategies, and scoped reporters can attribute updates to a project and an exact strategy edition. The project profile shows its external tracker, formatted overview, linked strategies, and readable reports. The tracker continues to own tasks. Approved editions, observations, and saved knowledge packs retain their existing records and citations.

Use the [workflow](workflows.md#link-projects-and-report-their-progress--proposed), [contract and artwork review](project-integration-review.md), and [design index](design-index.md#project-integration--proposed) as the implementation baseline after approval.

## 1. Approve the baseline and establish acceptance

- Review the candidate sitemap, OpenAPI and MCP revision alongside the PNGs. Record explicit approval of the exact contract SHA in the lock and run `npm run check:contracts` before implementation.
- Extend the package specifications alongside the locked gateway contracts. Use the existing progress [update plugin](../packages/progress/src/progress-updates-plugin.ts), [update operations](../packages/progress/src/updates.ts), and [package specifications](../packages/progress/specs/updates.yaml). Use the existing [browser progress tests](../tests/acceptance/browser/progress.spec.ts) and [live progress protocol tests](../tests/acceptance/progress.test.ts) as entry points.
- Define a Riverbend fixture with a workspace progress manager, a strategy-scoped manager, a member reader, a scoped reporting grant, and an unrelated account. Pin the strategy and edition identifiers, project and report fixtures, viewport, browser settings, and interaction for each PNG. Run each new acceptance scenario before building its slice and verify the expected missing behavior.

**Exit evidence** · The lock verifies, package boundaries are recorded, and each new scenario has an expected failure tied to an approved state.

## 2. Ship the registry and Markdown project profile

- In the Cordis progress package, add workspace-scoped projects, stable IDs, update revisions, optional team ownership and overview Markdown, audit events, and archived status. Use the existing PostgreSQL migration and idempotency facilities. Keep the migration additive and preserve legacy reports. Make stale revisions fail atomically and retain the browser’s pending input.
- Expose create, directory read, detail read, and edit through the shared HTTP operation registry. The matching MCP detail tool and resource return the same authorized Markdown source and stable path. Directory results use the short summary. Verify cursor binding, scope before pagination, revision conflicts, conditional controls, and protection against cross-workspace IDs.
- Extend the shared [Progress layout](../packages/ui/src/work/ProgressLayout.astro). Reuse the collection pager, workspace shell, forms, and status feedback. Use one create/edit form and mount MDXEditor in a React browser island. Pin and verify the editor version against Teamseed’s Astro, React, and Playwright versions. Reopen the saved Markdown in the editor. Render the project page server-side using the foundation Markdown renderer configured with raw HTML disabled. The browser should preserve Markdown through save errors and omit the overview panel after a successful clear. [MDXEditor initialization](https://mdxeditor.dev/editor/docs/getting-started) · [Toolbar controls](https://mdxeditor.dev/editor/docs/customizing-toolbar) · [Astro client-only directive](https://docs.astro.build/en/reference/directives-reference/#clientonly) · [Existing Markdown rendering](../packages/ui/src/work/book-sections.ts)

**Exit evidence** · A manager can create, reopen, edit and clear a project overview. Authorized readers see formatted HTML and exact profile paths. HTTP and MCP agree on Markdown and scope. Project data persists across restart.

## 3. Connect strategies to projects

- Add one versioned link record for each project and strategy pair. Store its contribution, current state, and audit evidence. Reuse the strategy edition and access checks from the progress package. Check the active project, current revision, and strategy authority on each mutation. Keep a saved project when a second save to link it needs a retry.
- Build the Strategy progress Projects view, searchable picker, create-and-return flow, link confirmation and management, and reverse links on the profile. Use the shared [NamedPicker](../packages/ui/src/work/NamedPicker.tsx) where its interaction matches the reviewed images. Verify an empty list, a failed search, filtering and paging, a second strategy link to the same project, and the effects of unlinking one strategy.
- Expose the same authorized current relationships through the HTTP and MCP project readers. Confirm a team-scoped manager can connect readable projects to a permitted strategy, and that a read-only member and a scoped agent cannot write through the browser-only bindings.

**Exit evidence** · Supplier onboarding shows two linked projects, Application intake automation shows two strategies, and an unlink leaves the other strategy’s link intact.

## 4. Attribute progress and preserve history

- Extend the existing progress update transaction to record the stable project ID and the project title at write time. Keep the exact strategy edition and existing evidence link. Serialize the permission and active-link checks with the write and the competing archive or unlink. An allowed replay returns the first recorded result, including its API or MCP channel.
- Render the saved caption, project filter, last visible report time, and exact citations. Supply reporting setup to eligible reporters. Keep historical reads available through the existing exact update path and resource after rename, unlink, or archive. Restore reopens attribution for eligible current links. Confirm that goals still accept regular updates and numeric observations retain the targets from their applicable strategy editions.

**Exit evidence** · Live HTTP and MCP writes reopen the same authorized records. Older reports still validate without project attribution. Hidden project filters and exact IDs respect record policy. Archive and restore interact correctly with duplicates, retries, and historical reads.

## 5. Close visual acceptance and release

- Run `npm test` for lock, type, source, unit and visual gate checks. Use `npm run audit` and the documented neutral single-stack runner for the live HTTP, live MCP, PostgreSQL integration, and sequential browser checks. Register the approved project PNGs from the [review matrix](project-integration-review.md#all-image-states) in the [visual catalog](../tests/visual/catalog.mts) and add their scenario dependencies to the [fixture plan](../tests/visual/plan.mts). Review each changed page and applicable role or state at both viewports against its PNG. Keep each page open until the interactions and image comparison pass or the maintainer approves a concrete exception. [Single-stack verification](local-development.md#run-a-single-stack-audit) · [Playwright visual comparisons](https://playwright.dev/docs/test-snapshots)
- Rehearse upgrading an existing disposable database, check legacy exact update links and saved export checksums, and rehearse restoring the pre-migration snapshot if rollback is needed. Verify that published routes and pack bytes remain intact. Record evidence in the design index and implementation checklist before proposing a staging release through the established process.

**Exit evidence** · Every new operation and relevant legacy path passes live acceptance, every indexed visual state is closed, and the migration and restore results are recorded.

# Project integration review

The Supplier onboarding example shows a strategy supported by Application intake automation and Supplier status dashboard. Application intake automation also supports Membership application quality. Riverbend is the fictional cooperative used for the review.

A project is a reusable workspace profile with its external tracker, purpose, optional owning team, and report history. A strategy link records how a project contributes to that strategy. The same project can support several strategies with a different contribution on each link. A human can change these operational links when work changes. To make a project part of the cooperative’s adopted commitments, propose a strategy revision. The tracker owns delivery work. Teamseed owns the adopted strategy, its measures, and versioned evidence.

The first slice accepts reports from a scoped API client or MCP agent. The reporter posts the project ID alongside one exact strategy edition. Teamseed shows the last visible report time from its own records. The project profile opens the external tracker directly. Public publications and saved knowledge packs retain their existing edition-based behavior.

## Walkthrough

1. **Open Supplier onboarding → Progress → Projects.** Read how each project contributes. Open a project for its tracker and recent reports. An authorized strategy manager can choose **Link project** beside the list.
2. **Search and link.** Choose Supplier guide refresh, describe its contribution, and save. A workspace-wide progress manager can create a missing project and return with it selected. Creating the profile and recording the link are separate saves. An authorized manager can edit a contribution or unlink one strategy without disrupting the project’s other strategy links.
3. **Open Application intake automation.** The shared profile presents the formatted overview above the linked strategies and recent reports. A reader sees the tracker and visible records. A project manager can edit the overview or archive the profile. A reporter can open **Reporting setup** and copy the project ID.
4. **Post and reopen a report.** A scoped reporter posts the workflow evidence to Supplier onboarding v4. The profile links to the exact report. **Updates** can filter by project and links the saved project caption, strategy edition, and measure evidence.
5. **Archive when work winds down.** The manager reviews the effect before archiving. The project keeps its stable link and previous reports. New project attribution closes until a manager restores it. An unlink closes new attribution only for that strategy.

## Mockups

All mockups are PNGs. The full-page captures use 1440 × 900 desktop and 390 × 844 mobile viewports. The workspace fixture is Riverbend under Jordan Rivera with the stated authority. The unavailable state uses an unrelated member role.

### Project page

The project page renders the saved Markdown as HTML, including headings, emphasis, lists, and links. The overview appears above linked strategies. If the overview is empty, the page starts with linked strategies. [Mobile project page](project-integration-mockups/work/progress/projects/project_application_intake/index-mobile.png)

![Project page with formatted overview, linked strategies, and recent updates](project-integration-mockups/work/progress/projects/project_application_intake/index.png)

### Create project

Enter a name, delivery summary, and tracker URL. Add an owning team or write a longer overview in the optional MDXEditor field. [Mobile creation form](project-integration-mockups/work/progress/projects/new/index-mobile.png) · [MDXEditor formatting controls](https://mdxeditor.dev/editor/docs/customizing-toolbar)

![New project form](project-integration-mockups/work/progress/projects/new/index.png)

### Edit project

The same fields open with the project’s saved values, including the overview in MDXEditor. **Save project** updates the profile while retaining its ID and existing strategy links. Clear the overview and save to remove it. [Mobile edit form](project-integration-mockups/work/progress/projects/project_application_intake/edit-mobile.png)

![Edit project form with saved values](project-integration-mockups/work/progress/projects/project_application_intake/edit.png)

### All image states

#### Progress navigation and directory

| Page and state | Role, fixture, and interaction | Desktop | Mobile |
| --- | --- | --- | --- |
| Progress Overview · /work/progress | Progress manager opens the Projects tab from Overview | [Desktop](project-integration-mockups/work/progress/overview-with-projects.png) | [Mobile](project-integration-mockups/work/progress/overview-with-projects-mobile.png) |
| Measures · /work/progress/measures | Progress manager opens Projects from the all-strategies view | [Desktop](project-integration-mockups/work/progress/measures/with-projects.png) | [Mobile](project-integration-mockups/work/progress/measures/with-projects-mobile.png) |
| Measures · Supplier onboarding filter | Progress manager opens Projects with a strategy filter applied | [Desktop](project-integration-mockups/work/progress/measures/supplier-onboarding-with-projects.png) | [Mobile](project-integration-mockups/work/progress/measures/supplier-onboarding-with-projects-mobile.png) |
| Projects · /work/progress/projects | Project manager opens the Active directory and can search or change status | [Desktop](project-integration-mockups/work/progress/projects/index.png) | [Mobile](project-integration-mockups/work/progress/projects/index-mobile.png) |
| Projects · Empty registry | Project manager opens Active on a fresh workspace and can create a project | [Desktop](project-integration-mockups/work/progress/projects/empty.png) | [Mobile](project-integration-mockups/work/progress/projects/empty-mobile.png) |
| Projects · No search results | Project manager searches warehouse and can clear the filters | [Desktop](project-integration-mockups/work/progress/projects/no-matches.png) | [Mobile](project-integration-mockups/work/progress/projects/no-matches-mobile.png) |
| Projects · Archived filter | Project manager selects Archived and can open Application intake automation | [Desktop](project-integration-mockups/work/progress/projects/archived.png) | [Mobile](project-integration-mockups/work/progress/projects/archived-mobile.png) |

#### Strategy projects and reports

| Page and state | Role, fixture, and interaction | Desktop | Mobile |
| --- | --- | --- | --- |
| Strategy progress · /work/knowledge/doc_supplier_onboarding/progress | Strategy manager opens the default commitments, measures, and updates view | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/with-projects.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/with-projects-mobile.png) |
| Strategy Progress · Projects | Strategy manager opens two projects linked to Supplier onboarding v4 | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/projects.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/projects-mobile.png) |
| Strategy Progress · Reader | Member opens the projects and reports within their read scope | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/projects-reader.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/projects-reader-mobile.png) |
| Strategy Progress · No links | Strategy manager opens the Projects view before linking any project | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/no-linked-projects.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/no-linked-projects-mobile.png) |
| Strategy Progress · Link project | Strategy manager searches and selects Supplier guide refresh | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/link-project.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/link-project-mobile.png) |
| Strategy Progress · No picker results | Strategy manager searches warehouse and sees no available projects | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/no-matching-projects.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/no-matching-projects-mobile.png) |
| Strategy Progress · New profile selected | Project manager creates Supplier guide refresh and returns to the picker with the new profile selected | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/created-project-selected.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/created-project-selected-mobile.png) |
| Strategy Progress · Project linked | Strategy manager saves the contribution and sees the project in the linked list | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/project-linked.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/project-linked-mobile.png) |
| Strategy Progress · Manage link | Strategy manager edits the saved contribution or starts unlink | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/manage-link.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/manage-link-mobile.png) |
| Strategy Progress · Review unlink | Strategy manager reviews what happens to existing reports | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/unlink-project.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/unlink-project-mobile.png) |
| Strategy Progress · Project unlinked | Strategy manager unlinks intake automation and can still open its exact report | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/project-unlinked.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/project-unlinked-mobile.png) |
| Strategy Progress · Empty project filter | Member filters Updates to Supplier guide refresh before its first report | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/no-project-updates.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/no-project-updates-mobile.png) |
| Strategy Progress · Exact update | Member filters to Application intake automation and opens the version-pinned report | [Desktop](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/project-update.png) | [Mobile](project-integration-mockups/work/knowledge/doc_supplier_onboarding/progress/project-update-mobile.png) |

#### Profile creation and management

| Page and state | Role, fixture, and interaction | Desktop | Mobile |
| --- | --- | --- | --- |
| New project · /work/progress/projects/new | Project manager enters a new profile with an empty Markdown editor | [Desktop](project-integration-mockups/work/progress/projects/new/index.png) | [Mobile](project-integration-mockups/work/progress/projects/new/index-mobile.png) |
| New project · Tracker validation | Project manager corrects a non-HTTPS tracker URL with the draft overview retained | [Desktop](project-integration-mockups/work/progress/projects/new/validation.png) | [Mobile](project-integration-mockups/work/progress/projects/new/validation-mobile.png) |
| Project created · /work/progress/projects/project_supplier_guide | Project manager opens the saved profile before its first link and report | [Desktop](project-integration-mockups/work/progress/projects/project_supplier_guide/created.png) | [Mobile](project-integration-mockups/work/progress/projects/project_supplier_guide/created-mobile.png) |
| Project detail · /work/progress/projects/project_application_intake | Project manager opens the formatted overview, tracker, related strategies, and reports | [Desktop](project-integration-mockups/work/progress/projects/project_application_intake/index.png) | [Mobile](project-integration-mockups/work/progress/projects/project_application_intake/index-mobile.png) |
| Project detail · Overview omitted | Project manager opens a profile with no saved overview | [Desktop](project-integration-mockups/work/progress/projects/project_application_intake/no-overview.png) | [Mobile](project-integration-mockups/work/progress/projects/project_application_intake/no-overview-mobile.png) |
| Project detail · Reader | Member opens the tracker and records inside their scope | [Desktop](project-integration-mockups/work/progress/projects/project_application_intake/reader.png) | [Mobile](project-integration-mockups/work/progress/projects/project_application_intake/reader-mobile.png) |
| Project detail · Reporting setup | Scoped reporter copies the project ID and reads the API and MCP write entries | [Desktop](project-integration-mockups/work/progress/projects/project_application_intake/reporting-setup.png) | [Mobile](project-integration-mockups/work/progress/projects/project_application_intake/reporting-setup-mobile.png) |
| Project detail · Edit | Project manager edits the saved profile and overview | [Desktop](project-integration-mockups/work/progress/projects/project_application_intake/edit.png) | [Mobile](project-integration-mockups/work/progress/projects/project_application_intake/edit-mobile.png) |
| Project detail · Stale edit | Project manager receives a revision conflict, keeps the unsaved overview, and can review the current profile | [Desktop](project-integration-mockups/work/progress/projects/project_application_intake/stale-edit.png) | [Mobile](project-integration-mockups/work/progress/projects/project_application_intake/stale-edit-mobile.png) |
| Project detail · Review archive | Project manager reviews how archiving affects reports and the stable link | [Desktop](project-integration-mockups/work/progress/projects/project_application_intake/archive.png) | [Mobile](project-integration-mockups/work/progress/projects/project_application_intake/archive-mobile.png) |
| Project detail · Archived | Project manager sees the saved receipt, past reports, and Restore project | [Desktop](project-integration-mockups/work/progress/projects/project_application_intake/archived.png) | [Mobile](project-integration-mockups/work/progress/projects/project_application_intake/archived-mobile.png) |
| Project detail · Restored | Manager with reporting authority sees the restored state and can reopen reporting setup | [Desktop](project-integration-mockups/work/progress/projects/project_application_intake/restored.png) | [Mobile](project-integration-mockups/work/progress/projects/project_application_intake/restored-mobile.png) |
| Project detail · Unavailable | An unrelated member opens a hidden or unknown project and can return to the directory | [Desktop](project-integration-mockups/work/progress/projects/project_application_intake/unavailable.png) | [Mobile](project-integration-mockups/work/progress/projects/project_application_intake/unavailable-mobile.png) |

## Contract review

The maintainer approved the initial project integration contract in commit `7c921cc04f3f70cc54bca409b80bf03dcb53f12d` and the parity update in `0c45df3686ab29e9a52d4e60c4c74f8186ffd322`. The [effective lock](contract-lock.json) records version `0.24.1-draft`. [Initial patch](https://github.com/fractalsynapse/teamseed/blob/d4851136262158493afbd28531ffed755308b414/docs/project-integration-contract.patch) · [Implementation plan](project-integration-plan.md)

| Surface | Proposed change |
| --- | --- |
| Sitemap | Add Projects, New project, and Project under Progress. Use MDXEditor on the create and edit forms and render the overview as HTML on project detail. Add linked projects and project-filtered updates to the existing strategy progress route. |
| OpenAPI | Add `GET /api/v1/projects`, `POST /api/v1/projects`, `GET /api/v1/projects/{projectId}`, `PATCH /api/v1/projects/{projectId}`, `GET /api/v1/projects/{projectId}/strategies`, and `PUT /api/v1/strategies/{strategyId}/projects/{projectId}`. Project writes and detail responses carry optional `overviewMarkdown`. Add optional project attribution to the existing strategy update write and optional project filtering to the list. |
| MCP | Add `teamseed_list_projects`, `teamseed_get_project`, `teamseed_list_project_strategies`, and `teamseed://projects/{projectId}` for the current authorized profile. The detail tool and resource return saved overview Markdown when present. Extend `teamseed_record_progress_update` and `teamseed_list_progress_updates` with optional `projectId`. Exact update URIs keep their existing binding. |

**Authority.** Workspace-wide human progress managers create, edit, archive and restore project profiles through the browser. Human strategy managers can link or unlink projects they may read. Scoped readers and agents see projects through a readable current strategy link or a readable historical update. On write, Teamseed checks the current project and link as well as the reporter’s strategy authority. The audit and idempotency records accompany the write.

**History and compatibility.** Each project-attributed update stores the project ID and its displayed title with the existing exact strategy edition. An authorized reader sees that recorded title after rename and can follow the link to the current profile. The optional source is omitted when the project is unavailable to that reader. Existing progress updates keep their current behavior and require no backfill. Numeric observations continue to use the strategy’s measure and can be read alongside a project update. Adopted documents and saved exports retain the commitments recorded in their exact editions.

**Approval and verification.** Run the neutral visual audit against the PNGs and the live API and MCP checks against the approved contract. Project and strategy-link audit writes are recorded in the database. Displaying them in the administration Audit page requires a contract revision that adds the project target kind. [Service workflow](workflows.md#link-projects-and-report-their-progress--proposed) · [Design index](design-index.md#project-integration--proposed)

## Implementation evidence

- The contract check verifies revision `7c921cc04f3f70cc54bca409b80bf03dcb53f12d`. The progress plugin registration test reproduced the absent operations before implementation and now passes.
- The single-stack progress audit passed three PostgreSQL tests, two live protocol tests, and 14 Playwright tests. Two existing progress scenarios create records on desktop only. The project journey verifies Markdown editing after a conflicting save, scoped reads, human-only project writes, linking, API/MCP replay, exact citations, archive, and restore in both viewports.
- The upgrade audit installed migration 056 over `2272e96a04b7c924b20befdf06fa517e3e1a7ada`, verified a project and its Markdown after restart, and restored a pre-migration snapshot. The legacy exact update, public editions, and saved knowledge pack bytes matched through upgrade and restore.
- The Riverbend audit covers 33 states across six pages. The maintainer approved the shared workspace header and **Public site** label on December 9, 2026. The project PNGs use that header and navigation label. The exact comparison of page bodies remains open in the local audit report.
- On December 10, 2026, the maintainer retained the checked-in page bodies as the reference. The implementation uses the warmer canvas for the collections and project profiles and the standard canvas for archive and focused strategy reviews. The Strategy updates panel now contains the project filter and exact-update notice. The approved image and contract hashes are unchanged.
- Run `761157` captured all 66 states with zero interaction failures. The exact comparison failed in all 66 states. The diff contained 8,216,981 changed pixels across the six pages, down from 30,892,067 against the same image hashes before the layout changes. The run records the capture and diff for each state.
- Panel geometry and text wrapping contributed to the differences. The audit also identified that the project relationships needed link order and that project profiles needed to resolve readable measure evidence. The approved changes below address both contract gaps. [Locked HTTP operations](openapi.yaml)
- Run `831638` captured all 66 states against those same references. All interaction checks passed, including the strategy adoption link and retention of the rich-text draft after a conflicting edit. The exact gate remained open on all six pages. The comparison found 7,278,224 changed pixels across the six pages. The measured Progress and Measures panel heights are within two pixels of their references in both viewports. All four New project states have the two panel heights within two pixels.

## Approved parity contract changes

Strategy progress and project profiles request `order=link_added` on their relationship lists. The directory and report filter retain title order. Project profiles resolve measure evidence through `getMeasure` under the viewer’s authority and use the saved reference when the title is unavailable. Both MCP list tools accept the same optional order as HTTP. Migration 057 recovers the start of each current link from its audit history when available. [Approved patch](https://github.com/fractalsynapse/teamseed/blob/d4851136262158493afbd28531ffed755308b414/docs/project-integration-parity-contract.patch)

The contract check verifies the approved revision `0c45df3686ab29e9a52d4e60c4c74f8186ffd322` through lock commit `f276933`. The original page-body PNGs remain the comparison references. The live single-stack integration passed the PostgreSQL project lifecycle test and both browser journeys with live HTTP and MCP reads. The separate migration rehearsal verified unchanged link times after a contribution edit and the new time after an unlink and relink.

Strict single-stack run `1199671` captured all 66 states with zero interaction failures. All 66 states remain open on the pixel comparison. The changed-pixel total fell from 7,278,224 to 5,168,114 against the same references. All three desktop Progress and Measures states had the same panel positions and heights as their mockups. The compact Strategy Manage and Review unlink captures still have a shorter page canvas, and the New project forms still differ in editor and panel rendering. The local [gate report](../.teamseed/visual/teamseed-audit-1199671/report.md) identifies each reference, capture, and diff.

### Focused visual acceptance

| Page | Strict single-stack evidence |
| --- | --- |
| Progress Overview | Both captures match exactly. [Run 1335271](../.teamseed/visual/teamseed-audit-1335271/report.md) |
| Measures | All four default and filtered captures match exactly. [Run 1355119](../.teamseed/visual/teamseed-audit-1355119/report.md) |
| Strategy progress | All 26 interactions pass. Nineteen captures match exactly and seven have a combined 45 changed edge pixels. The exact update comparison uses the operator shown in its reference. [Run 1444501](../.teamseed/visual/teamseed-audit-1444501/report.md) |
| Projects | All eight interactions pass. Six captures match exactly. The empty and no-results desktop captures each differ by four pixels. [Run 1477909](../.teamseed/visual/teamseed-audit-1477909/report.md) |
| New project | All four interactions pass. The blank forms differ at rounded edges. The validation references also show a freshly loaded toolbar, while the exercised editor retains Undo and the selected block after typing. [Run 1511112](../.teamseed/visual/teamseed-audit-1511112/report.md) |
| Project detail | All 22 interactions pass and seven capture states match exactly. The remaining differences are at rounded edges and in the stale-edit toolbar after editing. [Run 1560157](../.teamseed/visual/teamseed-audit-1560157/report.md) |

Combined strict run `1570957` captured all 66 states and passed all interactions. Thirty-eight captures match exactly and 28 remain open. Progress Overview and Measures are closed. The open states include 23 edge differences, four captures with the live editor toolbar after typing, and the compact exact-update filter. Chromium painted that filter's selected label one pixel lower in the combined run. A fresh browser context reproduced the same offset in a focused Strategy run. The original PNGs and contract lock verified against their approved revisions. [Combined gate](../.teamseed/visual/teamseed-audit-1570957/report.md) · [Focused renderer check](../.teamseed/visual/teamseed-audit-1592741/report.md)

### Visual acceptance closed

The compact exact-update filter now aligns the selected label. The gate opens the cited update in an independent browser context and checks that it receives focus. The Strategy progress gate disables Chromium partial rasterization so the Manage link state matches the reference.

The maintainer approved 27 exact captures on December 10, 2026. Twenty-three differ by 2–19 edge pixels. The other four show the MDXEditor toolbar after tracker validation or a stale edit, with Undo still available. The gate verifies Undo after capturing each error state. Each exception binds the exact PNG and captured pixels to the recorded role, fixture, state, and viewport. [Approved captures](../tests/visual/exceptions.json)

Single-stack run `1737081` closed all six pages. All 66 interactions passed, with 39 exact matches and 27 approved exceptions. The mockups and contract lock verified against their approved revisions. [Final gate](../.teamseed/visual/teamseed-audit-1737081/report.md)

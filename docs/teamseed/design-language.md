# Teamseed design language

[Design overview](README.md) · [Site map](site-map.md) · [HTTP and MCP contract](interface-contract.md)

**Review draft.** The public site should feel like an editorial introduction to Fractal Synapse. The workspace should feel like a durable record people can use every day. Both use the same typography, status language, links, and restrained color. The official document gets most of the available reading space. Voting and related records stay close to it.

## Mockups

All screens use a fictional supplier-strategy fixture. The [editable HTML mockup](mockups/screens.html) opens with the front door and links to the document and proposal. It renders locally without dependencies or a build. Forms and votes are illustrative.

| Screen | What to inspect |
| --- | --- |
| [Public front door](mockups/public.png) | Purpose, a clear **Get involved** action, the **Public record**, and sign-in. |
| [Sign-in](mockups/sign-in.png) | Entry through a Platfolio account or a Teamseed-managed account. |
| [Official strategy](mockups/document.png) | The effective version, related objective and governing policy, measure, version history, and proposed revision. |
| [Proposal and ballot entry](mockups/proposal.png) | The exact candidate, proposed edit, arguments for and against, and separate voting action. |
| [Mobile proposal](mockups/proposal-mobile.png) | Reading order, candidate status, navigation, and access to the ballot on a narrow screen. |

## Foundations

| Token | Value | Use |
| --- | --- | --- |
| Ink | `#182A23` | Primary type and inverted surfaces. |
| Secondary ink | `#4F6258` | Metadata and supporting descriptions. |
| Paper | `#F7F5EE` | Public and workspace canvas. |
| Surface | `#FFFEFA` | Document pages, arguments, and cards. |
| Pine | `#245843` | Links, primary actions, and positive status text. |
| Mint | `#E3F0E5` | Active navigation, in-force status, and support labels. |
| Ochre ink and tint | `#774509`, `#FBEDD4` | Opposition and attention states, paired with text. |
| Divider | `#D7DDD4` | Separators and card boundaries. Use stronger ink for control outlines. |
| Focus | `#2959A3` | Visible keyboard focus with an offset. |
| Display and reading type | Bitstream Charter or Georgia | Page titles and long-form content. Use the native serif fallback. |
| Interface type | system UI | Navigation, form controls, timestamps, and supporting states. |
| Space | 4, 8, 12, 16, 24, 32, 48, 64 px | Apply as spacing steps. Reading columns should stay near 68 characters. |

Public and workspace headings share the serif type. Prose uses 17–18 px with generous line height. Metadata and navigation use 13–14 px. Buttons and other primary controls target at least 44 px in height. Use meaningful text labels, visible keyboard focus, and descriptive link text. Each status and argument position is readable without color. Narrow screens keep the title, candidate version, next action, and argument headings in reading order without horizontal scrolling.

## Component contract

| Component | Display and behavior |
| --- | --- |
| Public header and introduction | Present the organization, major public destinations, sign-in, and a primary participation action. |
| Workspace navigation | Show the selected area and expose Knowledge, Governance, Progress, and Account. The compact layout uses a keyboard-operable menu. |
| Document header and version selector | Identify the document type, current version, and effective date. Keep a stable link for the displayed version, including historical editions. |
| Related-record panel | Group links by relationship, such as Objective, Governed by, Measure, and Action. Each entry links to its own record. |
| Version history | Label effective, historical, and proposed editions in words. Offer a way to read and compare accessible versions. |
| Proposal header and comparison | Identify the exact base and candidate, the proposal stage, and the change. Use explicit **Current** and **Proposed** labels even when a visual diff is available. |
| Argument card | Show **For** or **Against**, author, stakeholder class when authorized, and evidence links. Keep both positions adjacent on wider screens and sequential on mobile. |
| Ballot panel | Keep the candidate, closing time and time zone, eligibility, and applicable voting rules close to the action. Use a separate review and submit step and show a receipt afterwards. |
| Decision record | Show outcome, effective date, policy version, adopted version, and the tallies the current reader can see. |
| Public record link | Show the published edition. Reviewers can follow the internal edition and its decision if they have access. |

Use **In force** on the governing edition, **Proposed** on a candidate, **Voting open** for the participation window, and **Adopted** or the applicable outcome on the decision. A future effective date appears on an adopted change while the prior version remains in force. Show a next step for pending membership and stale versions. For an unavailable private record, use a generic message and a valid way back. Preserve typed drafts during recoverable submission errors.

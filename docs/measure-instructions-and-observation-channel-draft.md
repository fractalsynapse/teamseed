# Measurement instructions and observation channel for review

**Candidate `0.10.0-draft`** · Based on approved revision `d2b14eb1871e360cd5df62eee434cf27a5299c91`

This patch supplies the authored **How it’s measured** text and the **API** or **MCP** label in observation history. It uses the existing routes, operations, scopes, and exact observation URI. [Measure page and mockups](design-index.md#measure) · [Reporting workflow](workflows.md#report-measures-and-updates-from-connected-systems) · [Active lock](contract-lock.json)

| Change | Sitemap | OpenAPI | MCP |
| --- | --- | --- | --- |
| **How it’s measured** | Measure detail shows the registered instructions, including when the target is pending. If no instructions are available, it shows the unit and governing strategy link when available. | Optional `MeasureInput.measurementInstructions` on `createMeasure`, a plain-text string of 1–2,000 characters containing a non-whitespace character. The shared `Measure` response requires the field and allows null. | `teamseed_create_measure` accepts the same optional input. `teamseed_get_measure` and `teamseed_get_progress` return the shared measure shape. |
| **Recorded via** | Observation history and the exact cited observation label the saved channel **API**, **MCP**, or **Channel unavailable**. | The shared `Observation` response requires read-only `recordedVia` with values `api`, `mcp`, or null. Record, list, and exact reads use that shape. | `teamseed_record_observation` derives the channel from trusted MCP gateway context. The tool result, list results, and existing exact observation resource return the saved field. |

## How it’s measured

An actor with existing `progress:manage` authority can supply instructions when registering the measure. For supplier onboarding, the text could read “Count business days from receipt of a complete supplier application to the review decision.” Teamseed trims outer whitespace and normalizes line endings before saving and comparing retries. The reader renders the stored text as plain text.

The instructions belong to the immutable measure identity, alongside its unit. A new calculation method uses a new measure ID, so existing observations continue to refer to the method under which they were collected. A strategy revision still sets the target and comparison. Previously registered measures without authored instructions return null and retain their existing IDs and histories.

## Observation channel

The write gateway sets the channel on the first successful commit. An observation accepted by the HTTP reporting endpoint receives `api`, including an authorized browser request. An observation accepted by the MCP tool receives `mcp`. The existing reporting-source label names the designated reporting system, and `actorId` identifies the authenticated reporter.

If the same authorized principal records an observation through MCP and then retries the equivalent request through HTTP with the same idempotency key, the retry returns the original observation with `recordedVia: mcp`. A changed observation payload with the same key still conflicts. Reads preserve the saved channel across APIs, later strategy editions, and exact citations. A legacy observation whose channel was never recorded returns null.

| Review example | Expected result |
| --- | --- |
| Register a measure with instructions through one binding, then retry with equivalent whitespace through the other binding as the same authorized principal. | One measure ID and one normalized instruction string. |
| Register a measure without instructions or reopen a 0.9 measure. | `measurementInstructions: null` and the unit and governing strategy reference when available. |
| Submit the same observation concurrently through HTTP and MCP using the same authorized principal, payload, and key. | One observation and one saved channel matching the first committed write. |
| Open that exact observation through HTTP, its MCP resource, and the browser after a new strategy edition takes effect. | The same original channel, target, and historical result. |
| Send a client-provided `recordedVia` in the observation body or MCP tool arguments. | The input schema rejects the extra field. |

## Compatibility and approval

The two response fields are additive and required in `0.10.0-draft`. Strict 0.9 consumers may reject expanded responses. The proposed rollout updates the bundled local clients and gateways together. If independently released 0.9 clients need overlap, review a versioned surface or legacy alias before rollout. Migration preserves existing IDs, history, and saved exports. Rows without stored values project null. A local rollback uses a pre-upgrade data snapshot. [Contract compatibility policy](sitemap.yaml#L21)

Approve the patch to prepare the three-file candidate. The effective lock requires separate approval of the exact Git revision that contains it.

## Exact patch and validation

[Exact three-file patch](measure-instructions-and-observation-channel.patch) · SHA-256 `32a472fd7010d2bbf07a29143e16ed0c11c10c72cd1592f5f1ab5d026215614c`

| Contract | Candidate SHA-256 |
| --- | --- |
| `docs/sitemap.yaml` | `42d79c390489739e02b90bee03ec3137fe7d45a9a2cf35cd0dda93e07bbc8f06` |
| `docs/openapi.yaml` | `439915b75f7c93bb98da08dc11d8d450f4dbfd38548c6f27d246ca5054087ea8` |
| `docs/mcp.yaml` | `6fef560a17c5acf67dcb70466d379c5fc53fe3e0a1a6dcb2c12fd21e61e93ede` |

The patch applies against the locked baseline and recreates the reviewed files byte for byte in isolation. The repository loader and validators compiled 199 OpenAPI component schemas, 110 HTTP operations, 27 MCP tool input and output pairs, and five MCP resource schemas. Schema cases verified instruction length, nullable legacy projections, accepted channel values, and rejection of client-supplied channels. Idempotency and gateway attribution are live acceptance cases for implementation. [OpenAPI 3.1.1](https://spec.openapis.org/oas/v3.1.1.html) · [MCP tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools) · [MCP resources](https://modelcontextprotocol.io/specification/2026-07-28/server/resources)

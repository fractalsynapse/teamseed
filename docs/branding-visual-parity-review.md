# Branding visual parity follow-up

**Approved and applied.** The [exact patch](https://github.com/fractalsynapse/teamseed/blob/d4851136262158493afbd28531ffed755308b414/docs/branding-visual-parity-follow-up.patch) records the approved text and PNG bytes. It replaced 12 references and added two for the local broker summary. The Teamseed sitemap, OpenAPI, MCP catalog, and contract lock remain at the approved revision.

Both approved Riverbend sign-in captures match at 1440 × 900 and 390 × 844. The two approved Fractal Synapse sign-in captures also match. Keep those four images.

The disposable audits verified branding uploads and removals, the favicon fallback, sign-in copy, both settings and native login continuations, password visibility, the loopback broker summary, and the provisioned HTTPS broker save. The HTTPS fixture exercises the editor and its save response. The external provider proof remains a separate action after saving.

The table records the product and data differences reviewed for approval. The signed-in settings and Home artwork uses the authorized workspace shell. The bundled login artwork reflects the established Keycloak form controls.

| State | Approved change | Desktop review capture | Mobile review capture |
| --- | --- | --- | --- |
| Sign-in options | Show the shared workspace controls and the compact settings panels. | [153,710 px](branding-split-mockups/admin-sign-in.png) | [237,362 px](branding-split-mockups/admin-sign-in-mobile.png) |
| Provisioned HTTPS broker | Show the returned issuer, client ID, credential label, and current state. | [93,461 px](branding-split-mockups/admin-connection.png) | [147,156 px](branding-split-mockups/admin-connection-mobile.png) |
| Local HTTP broker | Add the verified demo summary and return link for an issuer without editable HTTPS options. | [new reference](branding-split-mockups/admin-connection-local.png) | [new reference](branding-split-mockups/admin-connection-local-mobile.png) |
| Bundled Keycloak | Show the saved wordmark, native heading, account guidance, password visibility, and password recovery. | [79,873 px](branding-split-mockups/provider.png) | [60,978 px](branding-split-mockups/provider-mobile.png) |
| Riverbend default branding | Show empty image slots and the built-in favicon in the shared workspace shell. | [75,370 px](branding-split-mockups/admin-default.png) | [127,991 px](branding-split-mockups/admin-default-mobile.png) |
| Riverbend pending logo | Show the pending logo in its slot and the independent saved wordmark alongside the logo in the header preview. | [124,196 px](branding-split-mockups/admin-custom.png) | [176,177 px](branding-split-mockups/admin-custom-mobile.png) |
| Riverbend Home | Show the one-line cooperative brand, authorized workspace controls, and the real empty drafts and teams panels. | [207,743 px](branding-split-mockups/workspace.png) | [98,689 px](branding-split-mockups/workspace-mobile.png) |

The pixel counts compare the review captures with the earlier references. The local HTTP editor has a separate reference for its summary state.

## Strict verification

All 18 desktop and compact captures matched exactly in the strict single-stack runs. Both runs passed their interaction checks and released their disposable stacks. The sitemap, OpenAPI, MCP catalog, and contract lock matched their pre-audit hashes.

The strict Fractal Synapse and Riverbend runs recorded their reports in the auditing checkout under `.teamseed/visual/teamseed-audit-1235203/` and `.teamseed/visual/teamseed-audit-1241541/`. The [design index](design-index.md#branding-and-sign-in-verification) pins the roles and viewports. The [local audit guide](local-development.md#run-a-single-stack-audit) describes how to reproduce the reports.

## Exact files

Patch SHA-256 `710b69a404b796b586b80cf8e8ec829ad483b5067082153e4976efa1bc0b72ed`.

| Approved image | PNG SHA-256 |
| --- | --- |
| `admin-sign-in.png` | `a5889a47543457e849bd443da4de7ddbafc9ba771dad5f823d3d499f71f723a2` |
| `admin-sign-in-mobile.png` | `98ed153288cfaf3c3ef037a3b5a6893bc84f7e6d67c0c29b71fefd9a00edcf38` |
| `admin-connection.png` | `00f8227d239b2109d2712c5ed1d9e4665cef159e9293687802367fb95987d4a8` |
| `admin-connection-mobile.png` | `f209c66c2fa2ed5de64900948d9a38aeb8289c51687183199366812a0f35138e` |
| `admin-connection-local.png` | `224387cfb7ebdd1a940f1b581df981f719f329af16e0d6df60e10dfe1cd9c0d4` |
| `admin-connection-local-mobile.png` | `f095ad90cfb64112ffd04f8a809dffd4820d37f2cae8d700b945d32df937d6f1` |
| `provider.png` | `5acdf3d8bf3f90a7c43429588e9b1bbb4e9e015ba91b48f75dca8aeff6353af2` |
| `provider-mobile.png` | `1fe887232a6b0c0bf41b3b5e06d0a8297a825b002c52f023a64510ba69cc4ce1` |
| `admin-default.png` | `f1054353d52efbdf3cb620ec82130f2e9a7f52537061e3cc13f445c540bdfb01` |
| `admin-default-mobile.png` | `d2cc2ef8cc852b15ed571684cf8403f84d76fd9473947f111ba62c0394ba6134` |
| `admin-custom.png` | `b89a1f4acdfed391431f960638083a4cada6f64b57bf66a9ef0611588a8b1af6` |
| `admin-custom-mobile.png` | `c3422e2e0504037e170d732b7666b1a6cfaad55e8b4d14ef94a25c88d8f5334b` |
| `workspace.png` | `53b715cf04d9e4624f40a80312d0fba958963f345f3e0311e1c4c28f3e8b5fb3` |
| `workspace-mobile.png` | `b9a6bee865b56462c83ba6263be62532896aeec165c1131885617355561efefb` |

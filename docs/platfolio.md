# TeamSeed on Platfolio

Import the reviewed TeamSeed version tag with [compose.platfolio.yaml](../compose.platfolio.yaml). Select the prebuilt `app` image from the tag’s release metadata. Give Platfolio read access to the GHCR image. The hosting defaults specify HTTPS on port 4321 and readiness at `/readyz`. Set the approved TeamSeed public origin and Keycloak issuer. Configure the external website and reader links if the installation uses them. The container supports the hosted profile with a public HTTPS application origin and issuer.

## Fresh installation and identity

- Map `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, and the Vault value `PGPASSWORD` to the newly provisioned TeamSeed database. Set its TLS settings and map an export disk to `/var/lib/treeseed/exports`.
- Provision the Keycloak realm, approved clients and audiences, broker aliases, and the browser callback `/auth/oidc/callback`. Map `TEAMSEED_OIDC_INTERNAL_ORIGIN` only when the realm has a separate backchannel. Retain the TeamSeed Keycloak theme and verify its recovery email and invite email settings.
- Supply `TEAMSEED_KEYCLOAK_ADMIN_CLIENT_ID` and the corresponding Vault secret for a confidential client in the configured realm. Enable service accounts and grant the smallest realm permissions that support user and invitation management, account self-service, and realm branding. Use `TEAMSEED_ACCOUNT_SMTP_URL` as a Vault secret with SMTPS or mandatory STARTTLS. Set the authorized `TEAMSEED_ACCOUNT_MAIL_FROM` sender and preserve the stable `TEAMSEED_ACCOUNT_CODE_SECRET` if codes are pending.
- Set the installation’s broker and service-client configuration, organization and reader mode, external reader URL and paths, knowledge export prefix, and retained workspace layout. Store credential-bearing values in Vault. Keep `TEAMSEED_NOTICE_DELIVERY=0` during rehearsal and restore the installation’s reviewed value when reopening writes and delivery. Retain the existing artifact format and filenames.

## Release and cutover review

Run `npm run audit -- hosted` to verify the production image through a local TLS proxy and a disposable Keycloak realm. The usual single-stack audits still cover existing Fractal Synapse and Riverbend workflows, including pinned citations, adoption and withdrawal, exports, and backups. Complete those checks before approving the TeamSeed release. The tag publishes a tested image and records its digest for Platfolio after a clean pull and another hosted check. The reusable metadata workflow comes from the TreeSeed `0.1.0-beta.10` release. Before a new tag, verify the TreeSeed npm pin and release image digest against the [runtime migration handoff](tree-seed-split.md).

Run `./node_modules/.bin/trsd migrate` from the reviewed TeamSeed image with the same deployment profile and database settings. Start SDK 2 with a fresh database. Use Historical knowledge recovery to restore an SDK 2 logical export into another fresh database. Once migrations and installation setup succeed, start the application with `trsd serve`. Verify readiness, sign-in, an exact private and public citation, an authorized write and an export before opening access.

After an installation begins accepting writes, capture a coordinated PostgreSQL, Keycloak and export snapshot before subsequent changes. Record the previous and candidate image and profile digests. Use the prior image digest on compatible storage if a rollout is unsuccessful. Reconcile writes made since the snapshot before restoring the database, realm and exports together. [Candidate verification](tree-seed-split.md)

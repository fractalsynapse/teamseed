import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool, PoolClient } from 'pg';
import type { Principal } from '../../../access/src/principal.ts';
import { scopedCapability } from '../../../access/src/authority.ts';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import { commitIntent, type Json } from '../../../runtime/src/idempotency.ts';
import { hasWorkspaceMarkdownLinks } from '../../../publication/src/projection.ts';
import { readPublicProfile } from '../../../runtime/src/installation.ts';
import type { LocalConfig } from '../../../runtime/src/local-config.ts';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import type { ArtifactStore } from '@fractalsynapse/treeseed/artifacts';
import { templateGraph, type TemplateInput } from './template-graph.ts';
import { fetchSeries, fetchSnapshot, insertSeries, seriesMetadata, snapshotMetadata, storeHead, xmlId, xmlTransaction,
  type XmlGraph, type XmlSeries, type XmlSnapshot } from './snapshots.ts';

type Executor = Pick<Pool, 'query'>;
type Template = { id: string; workspace_id: string; private_series_id: string; public_series_id: string; revision: number;
  draft: TemplateInput; graph: XmlGraph; state: 'private' | 'published' | 'withdrawn' };
type Review = { id: string; template_id: string; private_snapshot_id: string;
  public_snapshot_id: string; revision: number; expires_at: Date };
type Publish = { state: 'published'; expectedRevision: number; snapshotId: string; previewId: string; sha256: string };
type Withdraw = { state: 'withdrawn'; expectedRevision: number; snapshotId: string };
type Revision = { expectedRevision: number; snapshotId: string };
const cutoff = () => visualReferenceTime() ?? new Date();
function requireTemplateAdmin(actor: Principal, publishing = false) {
  if (actor.kind !== 'human' || !scopedCapability(actor, 'authority:admin', null) ||
    (publishing && !scopedCapability(actor, 'publication:manage', null))) throw unavailableRecord();
}
async function readTemplate(db: Executor, workspace: string, id: string, locked = false) {
  const { rows: [template] } = await db.query<Template>(
    'SELECT * FROM knowledge_xml_templates WHERE workspace_id=$1 AND id=$2' + (locked ? ' FOR UPDATE' : ''), [workspace, id]);
  if (!template) throw unavailableRecord();
  return template;
}
function requireRevision(template: Template, expected: number) {
  if (template.revision !== expected) throw new OperationProblem(409, 'version_conflict', 'Review the current template revision.');
}
function publicUrls(origin: string, templateId: string, snapshotId: string) {
  return {
    stable: new URL(`/api/v1/public/knowledge-xml/templates/${templateId}/file`, origin).href,
    exact: new URL(`/api/v1/public/knowledge-xml/snapshots/${snapshotId}/file`, origin).href,
  };
}

export function templatesXml(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'versions' | 'workspaces' | 'xml'>, pool: Pool, config: LocalConfig, artifacts: ArtifactStore) {
  async function readPublicSeries(db: Executor, template: Template) {
    const series = await fetchSeries(publishing, db, template.workspace_id, template.public_series_id);
    const row = series.head_id ? await fetchSnapshot(publishing, db, template.workspace_id, series.head_id) : null;
    if (template.state !== 'published' || !row) throw unavailableRecord();
    const { publicRecordOrigin } = await readPublicProfile(publishing, db, config);
    return seriesMetadata(series, row, new URL(publicRecordOrigin), publicUrls(publicRecordOrigin, template.id, row.id));
  }
  async function project(db: Executor, template: Template) {
    const series = await fetchSeries(publishing, db, template.workspace_id, template.private_series_id);
    const row = series.head_id ? await fetchSnapshot(publishing, db, template.workspace_id, series.head_id) : null;
    return { templateId: template.id, title: template.draft.title, revision: template.revision, draft: template.draft,
      privateSeries: seriesMetadata(series, row, config.origin), publicationState: template.state,
      publicSeries: template.state === 'published' ? await readPublicSeries(db, template) : null };
  }
  function write<T extends Json>(actor: Principal, operationId: string, id: string, key: string, input: Json,
    execute: (tx: PoolClient) => Promise<T>, publishingToPublic = false) {
    return commitIntent(publishing, pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId, targetId: id,
      idempotencyKey: key, normalizedInput: input }, { async authorize() { requireTemplateAdmin(actor, publishingToPublic); }, execute });
  }
  async function privateSeries(actor: Principal, series: XmlSeries) {
    requireTemplateAdmin(actor);
    if (series.profile !== 'template' || series.audience !== 'authenticated') throw unavailableRecord();
    return series.head_id ? await fetchSnapshot(publishing, pool, actor.workspaceId, series.head_id) : null;
  }
  return {
    privateSeries,
    async listPrivate(actor: Principal, cursor: string | undefined) {
      requireTemplateAdmin(actor);
      const { rows } = await pool.query<Template>(`SELECT * FROM knowledge_xml_templates
        WHERE workspace_id=$1 AND private_series_id>$2 ORDER BY private_series_id LIMIT 26`, [actor.workspaceId, cursor ?? '']);
      const items = await Promise.all(rows.slice(0, 25).map(async template => (await project(pool, template)).privateSeries));
      return { items, nextCursor: rows.length > 25 ? rows[24].private_series_id : null };
    },
    async history(actor: Principal, series: XmlSeries, cursor: string | undefined) {
      await privateSeries(actor, series);
      const after = cursor ? await fetchSnapshot(publishing, pool, actor.workspaceId, cursor) : null;
      if (after && after.series_id !== series.id) throw unavailableRecord();
      const rows = await publishing.xml.listSnapshots(pool, actor.workspaceId, series.id, cursor, 26);
      return { items: rows.slice(0, 25).map(row => snapshotMetadata(series, row, config.origin)),
        nextCursor: rows.length > 25 ? rows[24].id : null };
    },
    async get(actor: Principal, id: string) {
      requireTemplateAdmin(actor);
      return project(pool, await readTemplate(pool, actor.workspaceId, id));
    },
    create(actor: Principal, input: TemplateInput, key: string) {
      return write(actor, 'createKnowledgeXmlTemplate', actor.workspaceId, key, input, async db => {
        const graph = await templateGraph(publishing, db, actor, input, cutoff());
        const id = xmlId('template');
        const privateId = xmlId('series');
        const publicId = xmlId('series');
        for (const [seriesId, audience] of [[privateId, 'authenticated'], [publicId, 'public']] as const) {
          await insertSeries(publishing, db, { id: seriesId, workspace_id: actor.workspaceId, profile: 'template', audience,
            scope: { mode: 'template', templateId: id }, owner_id: actor.id, owner_kind: 'human' });
        }
        const { rows: [template] } = await db.query<Template>(`INSERT INTO knowledge_xml_templates
          (id,workspace_id,private_series_id,public_series_id,revision,draft,graph,state)
          VALUES($1,$2,$3,$4,1,$5,$6,'private') RETURNING *`, [id, actor.workspaceId, privateId, publicId, input, graph]);
        await storeHead(publishing, db, artifacts, await fetchSeries(publishing, db, actor.workspaceId, privateId), graph, cutoff());
        return project(db, template);
      });
    },
    revise(actor: Principal, id: string, input: TemplateInput & { expectedRevision: number }, key: string) {
      return write(actor, 'reviseKnowledgeXmlTemplate', id, key, input, async db => {
        const template = await readTemplate(db, actor.workspaceId, id, true);
        requireRevision(template, input.expectedRevision);
        const { expectedRevision: _, ...draft } = input;
        const graph = await templateGraph(publishing, db, actor, draft, cutoff());
        const { rows: [updated] } = await db.query<Template>(`UPDATE knowledge_xml_templates SET revision=revision+1,draft=$2,graph=$3
          WHERE id=$1 RETURNING *`, [id, draft, graph]);
        await storeHead(publishing, db, artifacts, await fetchSeries(publishing, db, actor.workspaceId, template.private_series_id), graph, cutoff());
        return project(db, updated);
      });
    },
    preview(actor: Principal, id: string, input: Revision, key: string) {
      return write(actor, 'previewKnowledgeXmlTemplatePublication', id, key, input, async db => {
        const template = await readTemplate(db, actor.workspaceId, id, true);
        requireRevision(template, input.expectedRevision);
        const privateScope = await fetchSeries(publishing, db, actor.workspaceId, template.private_series_id);
        if (privateScope.head_id !== input.snapshotId) throw new OperationProblem(409, 'version_conflict', 'Review the current private snapshot.');
        const profile = await readPublicProfile(publishing, db, config);
        const internalOrigins = [config.origin.origin, config.issuer.origin, profile.publicRecordOrigin];
        if (template.graph.records.some(({ markdown }) => markdown &&
          (hasWorkspaceMarkdownLinks(markdown) || internalOrigins.some(origin => markdown.includes(origin)) || markdown.includes('teamseed://')))) {
          throw new OperationProblem(422, 'invalid_input', 'Replace source-installation links before publishing this template.');
        }
        const at = cutoff();
        const publicScope = await fetchSeries(publishing, db, actor.workspaceId, template.public_series_id);
        const staged = await storeHead(publishing, db, artifacts, publicScope, template.graph, at, false);
        const previewId = xmlId('review');
        const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);
        await db.query(`INSERT INTO knowledge_xml_template_reviews
          (id,template_id,private_snapshot_id,public_snapshot_id,revision,expires_at) VALUES($1,$2,$3,$4,$5,$6)`,
        [previewId, id, input.snapshotId, staged.id, template.revision, expires]);
        return { previewId, templateId: id, privateSnapshotId: input.snapshotId, revision: template.revision,
          expiresAt: expires.toISOString(), proposedXmlUrl: publicUrls(profile.publicRecordOrigin, id, staged.id).stable,
          sha256: staged.sha256, counts: staged.counts };
      }, true);
    },
    publication(actor: Principal, id: string, input: Publish | Withdraw, key: string) {
      return write(actor, 'setKnowledgeXmlTemplatePublication', id, key, input, async db => {
        const template = await readTemplate(db, actor.workspaceId, id, true);
        requireRevision(template, input.expectedRevision);
        const publicScope = await fetchSeries(publishing, db, actor.workspaceId, template.public_series_id, true);
        if (input.state === 'withdrawn') {
          if (template.state !== 'published' || publicScope.head_id !== input.snapshotId) throw new OperationProblem(409, 'version_conflict', 'Review the current public snapshot.');
          await db.query('UPDATE knowledge_xml_template_releases SET withdrawn_at=$2 WHERE template_id=$1 AND withdrawn_at IS NULL', [id, cutoff()]);
          await publishing.xml.setSnapshotHead(db, publicScope.id, null);
        } else {
          const { rows: [review] } = await db.query<Review>(`SELECT * FROM knowledge_xml_template_reviews
            WHERE id=$1 AND template_id=$2 AND expires_at>clock_timestamp()`, [input.previewId, id]);
          if (!review || review.revision !== template.revision || review.private_snapshot_id !== input.snapshotId) {
            throw new OperationProblem(409, 'version_conflict', 'Review the exact public template again.');
          }
          const row = await fetchSnapshot(publishing, db, actor.workspaceId, review.public_snapshot_id);
          if (row.series_id !== publicScope.id || row.sha256 !== input.sha256) throw unavailableRecord();
          await db.query('INSERT INTO knowledge_xml_template_releases(snapshot_id,template_id,title,released_at) VALUES($1,$2,$3,$4)', [row.id, id, template.draft.title, cutoff()]);
          await publishing.xml.setSnapshotHead(db, publicScope.id, row.id);
        }
        const { rows: [result] } = await db.query<Template>(`UPDATE knowledge_xml_templates SET state=$2,revision=revision+1 WHERE id=$1 RETURNING *`, [id, input.state]);
        return project(db, result);
      }, true);
    },
    async listPublic(workspace: string, cursor: string | undefined) {
      return xmlTransaction(publishing, pool, async db => {
        const { rows } = await db.query<Template & { public_title: string }>(`SELECT t.*,r.title AS public_title
          FROM knowledge_xml_templates t JOIN ${publishing.readProjection('xmlSeries')} s ON s.id=t.public_series_id
          JOIN knowledge_xml_template_releases r ON r.snapshot_id=s.head_id AND r.withdrawn_at IS NULL
          WHERE t.workspace_id=$1 AND t.state='published' AND t.id>$2 ORDER BY t.id LIMIT 26`, [workspace, cursor ?? '']);
        const items = await Promise.all(rows.slice(0, 25).map(async template => ({ templateId: template.id,
          title: template.public_title, publicSeries: await readPublicSeries(db, template) })));
        return { items, nextCursor: rows.length > 25 ? rows[24].id : null };
      });
    },
    async publicDownload(workspace: string, id: string) {
      return xmlTransaction(publishing, pool, async db => {
        const template = await readTemplate(db, workspace, id);
        const scope = await fetchSeries(publishing, db, workspace, template.public_series_id);
        if (template.state !== 'published' || !scope.head_id) throw unavailableRecord();
        return fetchSnapshot(publishing, db, workspace, scope.head_id);
      });
    },
    async publicExact(workspace: string, id: string) {
      return xmlTransaction(publishing, pool, async db => {
        const { rowCount } = await db.query(`SELECT 1 FROM knowledge_xml_template_releases r JOIN knowledge_xml_templates t ON t.id=r.template_id
          WHERE r.snapshot_id=$1 AND r.withdrawn_at IS NULL AND t.workspace_id=$2`, [id, workspace]);
        if (!rowCount) throw unavailableRecord();
        return fetchSnapshot(publishing, db, workspace, id);
      });
    },
  };
}

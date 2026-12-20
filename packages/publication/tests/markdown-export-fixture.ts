import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { workspaceMarkdownExports } from '@fractalsynapse/treeseed/publishing/workspace-markdown';
import type { ArtifactStore } from '@fractalsynapse/treeseed/artifacts';
import type { Pool } from 'pg';
import { markdownPolicy, type ExportReceipt } from '../../knowledge/src/exports.ts';

export function createExports(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'exports' | 'versions' | 'workspaces'>, pool: Pool,
  artifacts: ArtifactStore, locations: (id: string) => Pick<ExportReceipt, 'downloadPath' | 'resourceUri'>, filenamePrefix = 'teamseed') {
  return workspaceMarkdownExports(publishing, pool, artifacts, markdownPolicy(publishing, locations), filenamePrefix);
}

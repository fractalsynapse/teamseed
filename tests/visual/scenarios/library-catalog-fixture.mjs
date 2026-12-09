import { publicEditions } from '../../fixtures/public-editions.ts';
const legacyEditions = publicEditions();
import { publicEditionPaths } from '../../../packages/publication/src/editions.ts';
import { assistedSetup, catalogGoals } from '../publication/catalog-goals.mjs';
import { clearPublications, seedPublications } from '../publication/seed-publications.mjs';

const prefix = 'visual_library_';
const strategies = [
  ['Guide teams through self-hosted deployment', 0], [assistedSetup, 0],
  ['Provide infrastructure ownership checks', 1], ['Publish a maintenance playbook', 2],
  ['Create a peer support rotation', 2], ['Pause idle workloads by default', 3],
  ['Profile the highest-energy workflows', 3], ['Test on refurbished hardware', 4],
  ['Start deployments with community partners', 5], ['Publish examples for common AI tasks', 6],
  ['Offer an accessible AI setup guide', 6], ['Pilot AI workflows that keep data local', 7],
];

function book(documentType, number, title, parent) {
  const slug = `catalog-${documentType}-${String(number + 1).padStart(2, '0')}`;
  const key = `${prefix}${slug.replaceAll('-', '_')}`;
  const versionId = `ver_${key}_1`;
  const source = { kind: 'document', documentId: `doc_${key}`, versionId };
  const target = { kind: 'document', id: source.documentId, versionId };
  const edition = { kind: 'document', slug, versionId, editionNumber: 1, title, summary: title, documentType,
    ...publicEditionPaths(slug, versionId), bodyMarkdown: `## ${title}`, ...(documentType === 'goal' && { successCriterion: title }) };
  return { slug, key, target, source, edition, parent };
}

const goalBooks = catalogGoals.map(([, title, objectiveIndex], index) => {
  const { versionId } = legacyEditions.objectives[objectiveIndex];
  return book('goal', index, title, { kind: 'document', id: versionId, versionId });
});
const publications = [book('bylaw', 0, 'Fractal Synapse bylaws'), ...goalBooks,
  ...strategies.map(([title, goalIndex], index) => book('strategy', index, title, goalBooks[goalIndex].target))];
const rows = publications.map(({ key, slug, source, edition, parent }) => ({
  id: key, slug, source_id: source.documentId, version_id: source.versionId,
  payload: { source, edition, targets: [], ...(parent && { parent }) },
}));

// This isolated fixture pins a searchable catalogue to the artwork. The export scenarios publish and withdraw through the API.
if (process.argv[2] === 'seed') seedPublications(rows);
else if (process.argv[2] === 'clear') clearPublications(rows);
else throw new Error('Choose seed or clear for the visual library catalogue.');

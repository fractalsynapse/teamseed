import type { ReleasePages } from '@fractalsynapse/treeseed/web/release-pages';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { csrfForRequest } from '../../../access/src/browser-sessions.ts';
import type { PublicWorkspaceProfile } from '../../../runtime/src/installation.ts';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import type { ExpiredPublicationPreview, PublicationListEntry, PublicationPreview, PublicationSource } from '../../../publication/src/editions.ts';
import type { PublicationPage } from '../../../publication/src/cooperative-publication.ts';
import { publicTypes } from '../public/public-record-labels.ts';
import { membershipDate, membershipDeadline } from '../work/membership-labels.ts';
import { apiEndpoint, fetchOperation } from './api-client.ts';
import { loadPublicationChoices, loadPublicationHistory, loadPublicationPriority, publicationSourcePath, publicationStart,
  readPublicationEdition, sourceFromSearch } from './publication-client.ts';
import { sitePath } from './routes.ts';

export type CooperativeReleasePages = ReleasePages<PublicationSource, PublicationListEntry>;

export function cooperativeReleasePages(profile: PublicWorkspaceProfile): CooperativeReleasePages {
  const externalOrigin = profile.publicReaderMode === 'external' ? profile.publicRecordOrigin : undefined;
  return {
    path: sitePath('admin-publications'), administration: sitePath('administration'), externalOrigin,
    previewPath: sitePath('publication-preview', { previewId: 'preview-placeholder' }),
    sourceTypes: [{ id: 'document', label: 'Document edition' }, { id: 'decision', label: 'Recorded decision' }],
    sourcePrompt: 'Select a document or decision', addressHelp: 'This follows /record/ on the public site.',
    publicViewHelp: 'Teamseed builds the visitor view from the approved source and public relationships.',
    publicPaths: { decision: sitePath('public-edition', { slug: 'slug-placeholder' }),
      document: sitePath('public-version', { slug: 'slug-placeholder', versionId: 'version-placeholder' }) },
    documentLabels: publicTypes, unnumberedLabel: 'Decision',
    allowed: account => account.capabilities.includes('publication:manage'),
    canWithdraw: account => account.capabilities.includes('publication:withdraw'),
    csrf: request => csrfForRequest(request) ?? '',
    createEndpoint: apiEndpoint('createPublicationPreview'),
    withdrawEndpoint: publicationId => expandPath(apiEndpoint('withdrawEdition'), { publicationId }),
    publishEndpoint: previewId => expandPath(apiEndpoint('publishEdition'), { previewId }),
    now: () => visualReferenceTime() ?? new Date(), date: membershipDate, deadline: membershipDeadline,
    sourceFromSearch, sourcePath: publicationSourcePath, start: publicationStart,
    hasCurrentAddress: source => source.kind === 'document',
    withdrawalAction: (source, number) => source.kind === 'document'
      ? `Open official edition${number == null ? '' : ` v${number}`}` : 'Open official decision',
    previewPresentation(preview, renewed) {
      const document = preview.source.kind === 'document';
      const effectiveAt = preview.sourceDetails.effectiveAt;
      const waitUntil = document && !preview.canPublish && effectiveAt && Date.parse(effectiveAt) > this.now().getTime() ? effectiveAt : undefined;
      const timingBlocker = (blocker: string) => blocker.startsWith('This edition takes effect at ');
      return {
        readyState: document ? 'In force' : 'Ready',
        readyTitle: document ? 'Ready to publish' : 'Ready to publish decision',
        publishLabel: document ? 'Publish edition' : 'Publish decision',
        reviewMessage: renewed || !document ? 'Review the exact text and links that visitors will see.'
          : `Version ${preview.edition.editionNumber} is in force. Review the exact text and links below before publishing.`,
        waitUntil,
        needsRefresh: document && !preview.canPublish && !waitUntil && preview.blockers.some(timingBlocker),
        blockers: preview.blockers.filter(blocker => !timingBlocker(blocker)),
      };
    },
    officialHeading: type => type === 'strategy' ? 'Official strategy' : externalOrigin && type === 'bylaw' ? 'Official bylaws' : 'Official document',
    caption: book => book.kind === 'decision' ? book.title.replace(/ v\d+ adoption$/, ' · Adoption decision') : book.title,
    async list(request, query) {
      const response = await fetchOperation(request, 'listPublications', {}, query);
      return response.ok ? response.json() as Promise<PublicationPage> : undefined;
    },
    history: loadPublicationHistory, choices: loadPublicationChoices, priority: loadPublicationPriority,
    readEdition: (request, source) => source.kind === 'document' ? readPublicationEdition(request, source) : Promise.resolve(undefined),
    async preview(request, previewId) {
      const result = await fetchOperation(request, 'getPublicationPreview', { previewId });
      return { status: result.status,
        preview: result.ok ? await result.json() as PublicationPreview : undefined,
        expired: result.status === 410 ? await result.json() as ExpiredPublicationPreview : undefined };
    },
  };
}

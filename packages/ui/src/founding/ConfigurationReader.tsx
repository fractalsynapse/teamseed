import type { Snapshot } from '../../../founding/src/draft-model.ts';
import type { ConfigurationSnapshot } from '../../../founding/src/redesign-model.ts';
import { DraftLink, DraftPill } from './DraftReader.tsx';
import { configurationUrl, foundingPath, readDraftUrl, type SetupEndpoints } from './draft-browser.ts';
import { SetupHeading } from './setup-controls.tsx';
import { useDraftResource } from './useDraftResource.ts';
import { VotingConfigurationFields, type VotingChamberLabel } from './VotingConfigurationFields.tsx';

export function ConfigurationReader({ id, endpoints, registry, back, backLabel, edit }: {
  id: string; endpoints: SetupEndpoints; registry?: { digest: string; chambers: VotingChamberLabel[] };
  back: () => void; backLabel: string; edit?: () => void;
}) {
  const result = useDraftResource<ConfigurationSnapshot>(configurationUrl(endpoints, id));
  const saved = result.data;
  const labels = registry?.digest === saved?.chamberRegistrySha256 ? registry?.chambers : undefined;
  const chambers = (saved?.configuration.chambers ?? []).map(({class:key}, index) => ({ class:key,
    name:labels?.find(chamber => chamber.class === key)?.name ?? `Chamber ${index + 1}` }));
  const citations = saved?.configuration.separateApprovalSections ?? [];
  const bylawId = citations[0]?.bylawsDraftId;
  const bylaws = useDraftResource<Snapshot>(bylawId ? readDraftUrl(endpoints,'bylaws',bylawId) : undefined);

  return <div className="setup-step setup-voting voting-reader">
    <SetupHeading title={saved ? `Voting configuration ${saved.number}` : 'Voting configuration'} lead="Review the exact saved voting rules.">
      {saved && <DraftPill tone="positive">Read-only</DraftPill>}
    </SetupHeading>
    <div className="local-nav">
      {edit && <DraftLink route={{step:'voting-policy'}} className="primary-action" visit={edit}>Edit voting policy</DraftLink>}
      <button type="button" className="link" onClick={back}>{backLabel}</button>
    </div>
    {result.error && <p role="alert">{result.error} <button type="button" className="link" onClick={result.retry}>Retry</button></p>}
    {saved && <>
      {!saved.rules && <p className="note">This configuration was saved while incomplete.</p>}
      {!labels && chambers.length > 0 && <p className="note">This configuration uses an earlier chamber registry. The rules are shown in saved chamber order.</p>}
      <fieldset disabled className="voting-snapshot" aria-label="Saved voting rules">
        <VotingConfigurationFields configuration={saved.configuration} registry={chambers}>
          {citations.length > 0 && <details className="fold"><summary>Separate member approvals</summary><div className="stack">
            <ul className="plain-list">{citations.map(link => {
              const label = link.bylawsDraftId === bylawId && bylaws.data?.document.sections.find(section => section.id === link.sectionId)?.label;
              return <li key={link.sectionId}><a className="link" href={foundingPath({view:'read',draft:link.bylawsDraftId,section:link.sectionId})}>
                {label ? label.replace(/^(\d+\.)/, '§$1') : 'Read exact bylaw section'}</a></li>;
            })}</ul>
          </div></details>}
        </VotingConfigurationFields>
      </fieldset>
    </>}
  </div>;
}

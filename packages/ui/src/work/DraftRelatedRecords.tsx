import { useState } from 'react';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import type { BookEdition } from '../../../knowledge/src/projection.ts';
import { NamedPicker } from '@fractalsynapse/treeseed/ui/workspace/NamedPicker';

type Related = BookEdition['links'][number];

export function DraftRelatedRecords({ records, update, endpoint, exactDocumentPath, recordId, limit }: {
  records: Related[]; update: (records: Related[]) => void; endpoint: string; exactDocumentPath: string; recordId?: string; limit: number;
}) {
  const [adding, setAdding] = useState(false);
  const [relation, setRelation] = useState('governed_by');
  const [issue, setIssue] = useState('');
  const [editionNumbers, setEditionNumbers] = useState<Record<string, number>>({});
  return <section className="draft-related" aria-label="Related records">
    <h3>Related records <span>(optional)</span></h3>
    {records.length > 0 && <ul>{records.map(({ relation, target, title, path }, index) => {
      const number = target.versionId ? editionNumbers[target.versionId] : undefined;
      return <li key={JSON.stringify([relation, target])}>
        <div><p>{relation === 'governed_by' ? 'Governed by' : relation === 'evidenced_by' ? 'Supported by' : 'Related book'}</p>
          <a href={path} target="_blank" rel="noreferrer">{number === undefined ? title : `${title} · v${number}`}</a>
        </div>
        <button type="button" className="add-draft-section" aria-label={`Remove ${title}`}
          onClick={() => update(records.filter((_, item) => index !== item))}>Remove</button>
      </li>;
    })}</ul>}
    {adding ? <>
      <label>Relationship <select value={relation} onChange={(event) => setRelation(event.target.value)}>
        <option value="governed_by">Governed by</option><option value="evidenced_by">Supported by</option>
      </select></label>
      <NamedPicker label="Related document" name="relatedDocument" placeholder="Choose a document" endpoint={endpoint}
        onSelect={(option) => {
          if (!option?.versionId || option.id === recordId) return setIssue('Choose an in-force edition of another document.');
          if (records.some((record) => record.relation === relation && record.target.id === option.id && record.target.versionId === option.versionId))
            return setIssue('This exact edition is already linked with the selected relationship.');
          const target = { type: 'document', id: option.id, versionId: option.versionId };
          update([...records, { relation, target, title: option.label,
            path: expandPath(exactDocumentPath, { documentId: target.id, versionId: target.versionId }) }]);
          if (option.editionNumber !== undefined) {
            const editionNumber = option.editionNumber;
            setEditionNumbers((current) => ({ ...current, [target.versionId]: editionNumber }));
          }
          setIssue('');
          setAdding(false);
        }} />
      {issue && <p role="alert">{issue}</p>}
      <button className="add-draft-section" type="button" onClick={() => { setAdding(false); setIssue(''); }}>Cancel</button>
    </> : <button className="add-draft-section" type="button" disabled={records.length >= limit}
      onClick={() => setAdding(true)}>Add related record</button>}
  </section>;
}

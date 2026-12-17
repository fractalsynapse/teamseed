import { useEffect, useState } from 'react';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import type { RecordedEdition, RecordedInputs } from '../../../founding/src/redesign-model.ts';
import type { BookEdition } from '../../../knowledge/src/projection.ts';
import { getDraftData } from './useDraftResource.ts';

type EditionText = Pick<BookEdition, 'id' | 'documentId' | 'title' | 'bodyMarkdown'>;
type PurposeRecords = { purposeMarkdown?: string; objectiveTitles: (string | undefined)[] };

export function useRecordedPurposes(endpoint: string, inputs?: RecordedInputs) {
  const [saved, setSaved] = useState<{ inputs: RecordedInputs; values: PurposeRecords }>();
  useEffect(() => {
    if (!inputs) return;
    const controller = new AbortController();
    async function read({ documentId, versionId }: RecordedEdition) {
      const url = expandPath(endpoint, { documentId, versionId });
      const edition = await getDraftData<EditionText>(url, controller.signal).catch(() => undefined);
      return edition?.id === versionId && edition.documentId === documentId ? edition : undefined;
    }
    Promise.all([read(inputs.purpose), ...inputs.objectives.map(({ edition }) => read(edition))]).then(([purpose, ...objectives]) => {
      if (!controller.signal.aborted) {
        setSaved({ inputs, values: { purposeMarkdown: purpose?.bodyMarkdown, objectiveTitles: objectives.map(edition => edition?.title) } });
      }
    });
    return () => controller.abort();
  }, [endpoint, inputs]);
  return saved?.inputs === inputs ? saved?.values : undefined;
}

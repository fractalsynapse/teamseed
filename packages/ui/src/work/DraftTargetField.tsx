import { useState } from 'react';
import { comparisonLabels, type MeasureTarget, type TargetComparison } from '../../../contracts/src/measure-target.ts';

export function DraftTargetField({ target, unit, apply, cancel }: {
  target: MeasureTarget; unit?: string; apply: (target: MeasureTarget) => void; cancel?: () => void;
}) {
  const [proposed, setProposed] = useState(target.target);
  const [comparison, setComparison] = useState<TargetComparison | ''>(target.comparison ?? '');
  const valid = (Boolean(comparison) || proposed === target.target) && /^-?(0|[1-9]\d{0,17})(\.\d{1,9})?$/.test(proposed);
  const applyValue = () => apply({ ...target, target: proposed, ...(comparison && { comparison }) });
  return <div className="target-field">
    <label>Proposed target{unit && ` in ${unit}`}<input inputMode="decimal" value={proposed} autoFocus={Boolean(cancel)}
      onChange={(event) => setProposed(event.target.value)} onKeyDown={(event) => {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
        event.preventDefault();
        if (valid) applyValue();
      }} /></label>
    <label>Target comparison<select aria-label="Target comparison" value={comparison} onChange={(event) => setComparison(event.target.value as TargetComparison | '')}>
      <option value="" disabled>Choose comparison</option>
      {Object.entries(comparisonLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></label>
    <div className="draft-stage-actions">
      <button type="button" className="primary-action editorial-button" disabled={!valid} onClick={applyValue}>Apply to draft</button>
      {cancel && <button className="add-draft-section" type="button" onClick={cancel}>Cancel</button>}
    </div>
  </div>;
}

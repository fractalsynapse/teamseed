const labels = { unconfigured: 'Admissions not set up', human_review: 'Human review', connection_required: 'Connection needed' };

export function AdmissionReceipt({ chambers, settingsPath }: {
  chambers: NonNullable<import('../../../founding/src/model.ts').FoundingReceipt['chamberAdmissions']>;
  settingsPath: string;
}) {
  return <section className="setup-panel receipt-admissions"><h2>Chamber admissions</h2>
    <dl>{chambers.map(chamber => <div key={chamber.chamberId}><dt>{chamber.name}</dt>
      <dd><span className={`admission-badge ${chamber.state === 'human_review' ? 'ready' : chamber.state === 'connection_required' ? 'waiting' : ''}`}>
        {labels[chamber.state]}</span></dd></div>)}</dl>
    <a href={settingsPath}>Manage chamber admissions</a>
  </section>;
}

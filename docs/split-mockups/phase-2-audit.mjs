const candidate = '/work/knowledge/doc_delivery_schedule/versions/ver_delivery_schedule_2';
const argument = '/work/governance/proposals/prop_delivery?tab=arguments&candidateVersionId=ver_delivery_schedule_2&argumentId=arg_delivery&argumentRevisionId=argrev_delivery_1';
const reason = 'Remove this argument from the member discussion while the proposed route details are verified.';

export function auditArtwork() {
  const fields = [
    ['Event ID', 'audit_delivery_restricted'], ['Actor', 'Jordan Rivera'],
    ['Candidate edition', `<a href="${candidate}">Delivery scheduling guide · Candidate v2</a>`],
    ['Argument', `<a href="${argument}">Delivery windows need local flexibility</a>`],
    ['Recorded chamber', 'Delivery partners'], ['Argument revision', 'argrev_delivery_1'],
    ['Change', 'Visible → Restricted'], ['Reason', reason],
  ];
  return `<div class="audit-artwork">
    <a class="back" href="/work/admin">← Administration</a>
    <h1>Audit</h1><p class="audit-caption">Moderation record</p>
    <section aria-label="Moderation events">
      <article class="panel audit-event">
        <header><div><h2>Argument visibility restricted</h2>
          <time datetime="2026-12-17T20:00:00.000Z">Dec 17, 2026 at 3:00 p.m. ET</time>
        </div><span class="status neutral">Recorded</span></header>
        <dl class="audit-facts">${fields.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
      </article>
    </section>
  </div>`;
}

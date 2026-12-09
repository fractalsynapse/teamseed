const proposal = '/work/governance/proposals/prop_delivery';
const list = `${proposal}?tab=arguments&candidateVersionId=ver_delivery_schedule_2`;
const title = 'Delivery windows need local flexibility';
const wording = 'Include routes that serve two markets on the same day.';
const byline = 'Maya Ortiz · Delivery partners member';

export function moderationArtwork(tabs) {
  return `<div class="moderation-artwork">
    <header class="proposal-heading">
      <a class="back" href="/work/governance/proposals">← Proposals</a>
      <div class="proposal-heading-line">
        <div><h1>Improve delivery scheduling</h1><p>Guide revision · Candidate v2</p></div>
        <span class="status neutral">In deliberation</span>
      </div>
    </header>
    ${tabs}
    <div class="proposal-discussion">
      <nav class="proposal-views" aria-label="Proposal views">
        <a href="${proposal}">Proposal overview</a><a href="${list}" aria-current="page">Arguments</a>
      </nav>
      <p class="revise-candidate"><a href="${proposal}/review?candidateVersionId=ver_delivery_schedule_2&tab=edit">Revise candidate</a></p>
      <section class="panel argument-list" aria-label="Arguments">
        <header><h2>Arguments on v2</h2></header>
        <p class="discussion-intro">Read the cases for and against the proposed version.</p>
        <form class="collection-filter" action="${proposal}" aria-label="Filter arguments">
          <label>Search arguments<input name="q" type="search" placeholder="Words, phrases, or author"></label>
          <label>Proposal section<select name="sectionId"><option>All sections</option><option>Schedule</option><option>Route changes</option></select></label>
          <button class="button secondary" type="submit">Search</button>
        </form>
        <div class="stance-row">
          <nav class="stance-filters" aria-label="Argument positions">
            <a href="${list}" aria-current="page">Both sides</a><a href="${list}&position=support">For (0)</a><a href="${list}&position=oppose">Against (1)</a>
          </nav>
          <p>Most upvoted within each side</p>
        </div>
        <ul class="argument-sides" aria-label="Ranked arguments">
          <li class="empty-side"><p>No arguments yet.</p></li>
          <li><p class="stance">Against v2</p><h3>${title}</h3><p class="argument-excerpt">${wording}</p><p class="byline">${byline}</p>
            <div class="argument-card-footer"><button type="button" data-read-argument>Read argument <span aria-hidden="true">→</span></button><span>0 upvotes</span></div>
          </li>
        </ul>
      </section>
    </div>
    <dialog class="argument-reader" aria-labelledby="argument-title" data-moderation-design>
      <div class="reader-panel">
        <header class="reader-heading">
          <div><p class="argument-context">Against proposal v2 · Argument revision 1</p>
            <h2 id="argument-title" tabindex="-1" autofocus>${title}</h2>
            <p><time datetime="2026-12-12T16:30:00.000Z">${byline} · Dec 12, 2026</time></p>
          </div>
          <div class="reader-actions">
            <button class="manage-visibility" type="button" hidden>Manage visibility</button>
            <button class="reader-fullscreen" type="button" aria-pressed="false">Full screen</button>
            <form method="dialog"><button class="button secondary reader-close">Close</button></form>
          </div>
        </header>
        <div class="reader-scroll">
          <div class="reader-column">
            <section class="visibility-review" aria-labelledby="restriction-title">
              <h3 id="restriction-title">Restrict visibility for this argument?</h3>
              <p>Hide this argument from the member list, search, and leading arguments. Authorized reviewers can access its text and discussion.</p>
              <form class="visibility-form">
                <div class="argument-field"><label for="mod-reason">Reason recorded in Audit</label><textarea id="mod-reason" name="reason" rows="2" required></textarea></div>
                <div class="command-actions"><button class="button destructive restrict-command" type="submit" disabled>Restrict visibility</button><button type="button" class="cancel-visibility">Keep visible</button></div>
              </form>
            </section>
            <article class="argument-prose"><p>${wording}</p></article>
            <div class="argument-end"><p>0 upvotes</p><a href="${list}&position=support">Browse arguments for v2 <span aria-hidden="true">→</span></a></div>
            <section class="argument-threads"><h3>Discussion</h3><p>No comments on this revision.</p></section>
          </div>
        </div>
      </div>
    </dialog>
  </div>`;
}

export function openModerationArtwork(dialog) {
  const design = dialog.closest('.moderation-artwork');
  const fullScreen = dialog.querySelector('.reader-fullscreen');
  const reason = dialog.querySelector('#mod-reason');
  const restriction = dialog.querySelector('.visibility-review');
  const read = design.querySelector('[data-read-argument]');
  const manage = dialog.querySelector('.manage-visibility');
  fullScreen.addEventListener('click', () => {
    const expanded = dialog.toggleAttribute('data-expanded');
    fullScreen.setAttribute('aria-pressed', String(expanded));
    fullScreen.textContent = expanded ? 'Exit full screen' : 'Full screen';
    dialog.querySelector('.reader-close').textContent = expanded ? 'Back to arguments' : 'Close';
  });
  reason.addEventListener('input', () => { dialog.querySelector('.restrict-command').disabled = !reason.value.trim(); });
  restriction.querySelector('form').addEventListener('submit', (event) => event.preventDefault());
  dialog.querySelector('.cancel-visibility').addEventListener('click', () => {
    restriction.hidden = true;
    manage.hidden = false;
    manage.focus();
  });
  manage.addEventListener('click', () => {
    manage.hidden = true;
    restriction.hidden = false;
    reason.focus();
  });
  dialog.addEventListener('close', () => read.focus({ preventScroll: true }));
  read.addEventListener('click', () => dialog.showModal());
  dialog.showModal();
}

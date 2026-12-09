import { moderationArtwork } from './phase-2-moderation.mjs';
import { auditArtwork } from './phase-2-audit.mjs';

const admin = '/work/admin';
const registry = admin + '/chambers';
const settings = registry + '/chamber_delivery-partners';
const memberships = admin + '/memberships';
const holding = memberships + '/mem_delivery_northline';
const governance = '/work/governance';
const directory = governance + '/chambers';
const chamber = directory + '/chamber_delivery-partners';
const account = '/work/account';
const member = account + '/membership';
const invitations = account + '/invitations';
const invitation = invitations + '/inv_delivery_northline';
const policy = admin + '/policies';
const policyVersion = '/work/knowledge/doc_riverbend_voting_policy/versions/ver_riverbend_policy_2';
const policyEdit = '/work/knowledge/doc_riverbend_voting_policy/revise';
const candidate = '/work/knowledge/doc_delivery_schedule/versions/ver_delivery_schedule_2';
const review = governance + '/proposals/prop_delivery_policy/review';
const ballot = governance + '/ballots/ballot_delivery';
const receipt = ballot + '/receipts/vote_delivery_maya';
const decision = governance + '/decisions/dec_delivery';
const proposal = governance + '/proposals/prop_delivery';
const audit = admin + '/audit';
const className = 'Delivery partners';
const renamed = 'Logistics partners';
const organization = 'Northline Logistics';
const guest = 'Maya Ortiz';
const operator = 'Jordan Rivera';

function link(label, href) { return '<a href="' + href + '">' + label + '</a>'; }
function control(label, href, kind = '') {
  if (!href) return '<button type="button" class="button ' + kind + '">' + label + '</button>';
  return '<a href="' + href + '" class="button ' + kind + '">' + label + '</a>';
}
function heading(title, subtitle, action = '') {
  return '<header class="page-head"><div><h1>' + title + '</h1>' +
    (subtitle ? '<p class="lede">' + subtitle + '</p>' : '') + '</div>' + action + '</header>';
}
function back(label, href) { return '<div class="back">' + link('← ' + label, href) + '</div>'; }
function actions(...items) { return '<div class="actions">' + items.join('') + '</div>'; }
export function sharedGovernanceTabs(active) {
  return '<nav class="ballot-tabs" aria-label="Governance">' + ['Overview', 'Proposals', 'Ballots', 'Decisions', 'Chambers'].map(label =>
    '<a href="' + governance + (label === 'Overview' ? '' : '/' + label.toLowerCase()) + '"' +
    (label === active ? ' aria-current="page"' : '') + '>' + label + '</a>').join('') + '</nav>';
}
function panel(title, children) { return '<section class="panel"><h2>' + title + '</h2>' + children + '</section>'; }
function grid(...panels) { return '<div class="grid">' + panels.join('') + '</div>'; }
function note(title, content, tone = '') {
  return '<section class="banner ' + tone + '"><h2>' + title + '</h2>' + content + '</section>';
}
function facts(entries) {
  return '<dl class="facts">' + entries.map(([label, value]) =>
    '<div><dt>' + label + '</dt><dd>' + value + '</dd></div>').join('') + '</dl>';
}
function rows(entries) {
  return '<div class="rows">' + entries.map(([label, note, action]) =>
    '<div class="row"><div><strong>' + label + '</strong><p>' + note + '</p></div>' + (action ?? '') + '</div>').join('') + '</div>';
}
function status(label, tone = '') { return '<span class="status ' + tone + '">' + label + '</span>'; }
function field(label, input) { return '<label class="field">' + label + input + '</label>'; }
function input(value = '', type = 'text', placeholder = '') {
  return '<input type="' + type + '" value="' + value + '" placeholder="' + placeholder + '">';
}
function choose(label, options, selected) {
  return field(label, '<select>' + options.map((option) =>
    '<option' + (option === selected ? ' selected' : '') + '>' + option + '</option>').join('') + '</select>');
}
function option(label, help, key, checked = false) {
  return '<label class="option"><input type="radio" name="' + key + '"' + (checked ? ' checked' : '') +
    '><span><strong>' + label + '</strong><small>' + help + '</small></span></label>';
}
function modeSelector(decisionRequired = true) {
  return '<fieldset><legend>Admission rule</legend>' +
    option('Administrator review', 'A membership administrator records the outcome.', 'admission', !decisionRequired) +
    option('Recorded governance decision', 'A membership administrator verifies the exact decision before applying it.', 'admission', decisionRequired) +
    '</fieldset>';
}
export function shell(content, { area = 'Administration', person = operator, limited = false, legacy = false, profileHeader = false } = {}) {
  const store = legacy ? 'Fractal Synapse' : 'Riverbend Cooperative';
  const initials = person.split(' ').map((bit) => bit[0]).join('');
  const controls = control('Export', '/work/knowledge?export=new');
  const items = limited ? [['Home', '/work']] : [['Home', '/work'], ['Knowledge', '/work/knowledge'],
    ['Governance', governance], ['Progress', '/work/progress'], ...(person === operator ? [['Administration', admin]] : [])];
  const rail = items.map(([label, href]) =>
    '<a href="' + href + '"' + (label === area ? ' aria-current="location"' : '') + '>' + label + '</a>').join('') +
    link('Public site', legacy ? '/what-we-do' : '/record');
  return '<header class="work-header"><a class="brand" href="/work"><span class="mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>Teamseed</a>' +
    '<span class="workspace-name">' + store + '</span><nav class="tools" aria-label="Workspace tools">' +
    (profileHeader && limited ? '' : '<a class="search" href="/work/search" aria-label="Search"><span class="search-icon" aria-hidden="true"></span><span class="search-label">Search</span></a>') +
    '<a href="/work/notices">Notices' + (legacy ? '<span class="notice-count">3</span>' : '') + '</a>' +
    '<a class="member' + (profileHeader ? ' profile-account' : '') + '" href="' + account + '"><span class="initial">' + initials +
    '</span><span class="member-name">' + person + '</span></a></nav>' + (limited ? '' : controls) + '</header>' +
    '<div class="compact-controls' + (profileHeader ? ' profile-controls' : '') + '">' +
    (profileHeader ? '<details><summary role="button" data-menu aria-expanded="false" aria-controls="workspace-menu">Menu</summary></details>' :
      '<button type="button" data-menu aria-expanded="false" aria-controls="workspace-menu">▸ Menu</button>') +
    (limited ? '' : controls) + '</div><div class="workspace"><nav id="workspace-menu" class="rail" aria-label="Workspace">' +
    rail + '</nav><main>' + content + '</main></div>';
}
function administration(legacy) {
  const destinations = [
    ['Memberships', 'Review membership sources, admission decisions, and representatives.', memberships],
    ['Authority', 'Review and delegate specific permissions for people and teams.', admin + '/authority'],
    ['Identity connections', 'Configure and verify how people sign in.', admin + '/identity'],
    ['Voting policy', 'Read the cooperative’s voting rules and test them with sample votes.', policy],
    ['Publications', 'Open and share the exact editions available to visitors.', admin + '/publications'],
    ['Audit', 'Trace administrative and governance actions to their records.', audit],
    ['Organization settings', 'Set the cooperative name and public reader.', admin + '/organization'],
    ['Chambers', 'Configure chamber names, admission rules, and archival.', registry],
  ];
  const pending = legacy ? guest : organization + ' · ' + className;
  const priority = '<section class="banner priority"><div><h2>' + (legacy ? 'Investor admission to review' : 'Admission to review') +
    '</h2><p>' + pending + ' · Pending admission</p></div>' +
    control('Review membership →', legacy ? memberships + '/mem_visual_admin_1' : holding) + '</section>';
  const display = '<div class="directory">' + destinations.map(([label, line, href]) =>
    '<section class="destination"><h3>' + link(label + ' →', href) + '</h3><p>' + line +
    '</p>' + (label === 'Publications' ? link('Manage publication records', href + '?manage=1') : '') + '</section>').join('') + '</div>';
  return shell(heading('Administration', 'Manage memberships, access, and governance operations.') + priority + display, { legacy, profileHeader: true });
}
function registryList() {
  const entries = [
    [link('Community members', registry + '/chamber_community'), 'Administrator review · Included in policy v2', status('Active')],
    [link('Contributors', registry + '/chamber_contributors'), 'Administrator review · Included in policy v2', status('Active')],
    [link(className, settings), 'Recorded governance decision · Included in policy v2', status('Active')],
    [link('Food producers', registry + '/chamber_food'), 'Administrator review · Included in policy v2', status('Active')],
    [link('Local shops', registry + '/chamber_shops'), 'Administrator review · Included in policy v2', status('Active')],
  ];
  return shell(back('Administration', admin) + heading('Chambers', 'Manage the chambers that hold membership and participate in governance.',
    control('New chamber', registry + '?new=1')) + panel('Active chambers', rows(entries)) + panel('Archived chambers',
    rows([[link('Launch partners', registry + '/chamber_launch'), 'Archived Dec 18, 2026', status('Archived', 'neutral')]])),
    { profileHeader: true });
}
function chamberForm(state) {
  const creating = state === 'create' || state === 'validation';
  const created = state === 'created';
  const stale = state === 'stale';
  const validation = state === 'validation';
  const saved = state === 'saved';
  const cached = creating ? '' : className;
  const draft = stale || saved ? renamed : cached;
  const context = creating ? 'An adopted voting policy must include the chamber before its members receive ballot slots.' :
    'The current label appears in the directory. Opened ballots and historical records keep their recorded name.';
  const form = '<form>' + field('Chamber name', input(draft, 'text', 'For example, Delivery partners')) + modeSelector() +
    actions(control(creating ? 'Create chamber' : 'Save changes'), link('Cancel', registry)) + '</form>';
  const current = creating ? panel('Voting eligibility', '<p>' + context + '</p>') : panel('Voting eligibility',
    facts([['Policy in force', link('Cooperative voting policy · v2', policyVersion)], ['Coverage', created ? 'Awaiting policy adoption' : 'Included in this edition'],
      ['Related membership', link('View holdings', memberships + '?class=delivery-partners')]]) +
    '<p>' + context + '</p>' + link('Review archive', settings + '?archive=review'));
  return shell(back('Chambers', registry) + heading(creating ? 'New chamber' : stale ? className : draft,
    creating ? 'Name the chamber and choose how its members are admitted.' : 'Manage this chamber’s current name and admission rule.') +
    (stale ? note('Chamber changed', '<p>Someone saved a newer revision. Your changes are still here.</p>' +
      actions(control('Review saved settings', settings, 'secondary')), 'attention') : '') +
    (validation ? note('Enter a chamber name', '<p>Keep the admission rule selected and enter the name before trying again.</p>', 'attention') : '') +
    (created ? note('Chamber created', '<p>You can now invite members. For voting eligibility, include this chamber in an adopted policy.</p>') : '') +
    (saved ? note('Chamber settings saved', '<p>Logistics partners is now the current name. The stable address still works.</p>') : '') +
    grid(panel('Chamber settings', form), current), { profileHeader: true });
}
function archival(state) {
  const blocked = state === 'archive-blocked';
  const archived = state === 'archived';
  const blockers = rows([
    ['Active holdings', '3 active memberships', link('Review holdings', memberships + '?class=delivery-partners&state=active')],
    ['Pending invitations', '1 unexpired invitation', link('Review invitations', memberships + '?invitations=1')],
    ['Policy in force', 'Cooperative voting policy · v2 · Effective <time datetime="2026-12-07T15:00:00.000Z">Dec 7, 2026 at 10:00 a.m. ET</time>',
      link('Read policy v2', policyVersion)],
    ['Future policy', 'Cooperative voting policy · v3 · Effective <time datetime="2027-01-08T15:00:00.000Z">Jan 8, 2027 at 10:00 a.m. ET</time>',
      link('Read policy v3', policyVersion.replace(/2$/, '3'))],
  ]);
  const message = archived ? note('Chamber archived', '<p>Existing records and addresses still work.</p>') :
    blocked ? note('Resolve these blockers before archiving', '<p>Return after all four blockers are resolved.</p>', 'attention') : '';
  return shell(back('Chambers', registry) + heading(archived ? 'Launch partners' : 'Review archive',
    archived ? 'Archived Dec 18, 2026' : blocked ? className : 'Launch partners') + message +
    (blocked ? panel('Archive blockers', blockers) : panel('Effect of archive',
      facts([['New invitations', 'Unavailable'], ['Voting policy editor', 'Unavailable in new policy rules'], ['Existing decisions and receipts', 'Still readable at their saved addresses']]) +
      actions(archived ? link('Read chamber history', directory + '/chamber_launch') :
        control('Archive Launch partners', null, 'destructive') + link('Keep active', registry + '/chamber_launch')))),
    { profileHeader: true });
}
function memberChambers(state) {
  const archived = state === 'member-archived';
  const isList = state === 'member-directory';
  const items = [
    [link('Community members', directory + '/chamber_community'), '', ''],
    [link('Contributors', directory + '/chamber_contributors'), '', ''],
    [link('Food producers', directory + '/chamber_food'), '', ''],
    [link('Local shops', directory + '/chamber_shops'), '', ''],
    [link(renamed, chamber), 'Northline Logistics · Authorized representative', status('Member')],
  ];
  if (isList) return shell(back('Governance', governance) + heading('Chambers', 'Find chambers, their activity, and your verified memberships.') +
    panel('Active chambers', rows(items)), {area:'Governance', person:guest, profileHeader:true});
  return shell(back('Chambers', directory) + heading(archived ? 'Launch partners' : renamed,
    archived ? 'Archived <time datetime="2026-12-18T15:00:00.000Z">Dec 18, 2026</time>' : 'Northline Logistics · Authorized representative') +
    panel('Visible activity', rows([
      [archived ? link('Pilot enrollment guide', governance + '/decisions/dec_launch_pilot') : link('Delivery scheduling guide', decision),
        'Adopted · Candidate v2 · ' + (archived ? 'Launch partners' : className) + ' at ballot opening', status('Adopted')],
    ])) + panel('Membership', '<p>' + (archived ? 'This chamber no longer accepts new members.' :
      'You act for Northline Logistics for this holding.') + '</p>' + link('View Membership', member)), {area:'Governance', person:guest, profileHeader:true});
}
function membershipList() {
  return shell(back('Administration', admin) + heading('Memberships', 'Review holdings, admission, and organization representation.',
    control('New invitation', memberships + '?view=invitations&new=1')) +
    panel('Membership records', '<form>' + choose('Chamber', ['All chambers', className, 'Food producers'], className) +
    '</form>' + rows([[link('Maya Ortiz', memberships + '/mem_delivery_maya'), className + ' · Individual member', status('Active')],
      [link(organization, holding), className + ' · Organization · Pending since Dec 8, 2026', status('Pending admission', 'attention')]])) +
    panel('Invitations', '<p>Review sent invitations and account setup.</p>' + link('Manage invitations', memberships + '?view=invitations')),
    { profileHeader: true });
}
function invitationForm(state) {
  const organizationFlow = state === 'invite-organization' || state === 'register-organization';
  const register = state === 'register-organization';
  const person = organizationFlow ? guest : 'Robin Shah';
  const email = organizationFlow ? 'maya@example.invalid' : 'robin@example.invalid';
  const picker = '<div class="membership-picker"><span>Organization</span><button type="button" aria-expanded="false">' +
    (register ? 'Search organizations' : organization) +
    '<svg aria-hidden="true" width="10" height="7" viewBox="0 0 10 7"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" /></svg>' +
    '</button></div>';
  const details = organizationFlow ? picker +
    (register ? '<div class="panel step"><h3>Register an organization</h3>' + field('Organization name', input(organization)) +
      actions(control('Save organization'), link('Choose an existing organization', memberships + '?invite=organization')) + '</div>' :
      link('Register an organization', memberships + '?invite=register-organization')) +
    field('Checked affiliation reference', input('Operations director confirmation · Dec 7, 2026')) : '';
  const form = '<form>' + choose('Chamber', ['Community members', className, 'Food producers'], className) +
    '<fieldset><legend>Membership holder</legend>' +
    option('Individual', 'The person holds this membership.', 'holder', !organizationFlow) +
    option('Organization', 'A person accepts for the organization. Representation is granted separately.', 'holder', organizationFlow) +
    '</fieldset>' + field('Recipient email', input(email, 'email')) + field('Recipient name (optional)', input(person)) +
    details + actions(register ? '<button type="button" class="button" disabled>Issue invitation</button>' : control('Issue invitation'),
      link('Cancel', memberships)) + '</form>';
  return shell(back('Memberships', memberships) + heading('New invitation', 'Invite a verified recipient to a specific chamber.') +
    grid(panel('Invitation details', form), panel('After issuance', '<p>A first-time recipient receives bundled account setup and email verification.</p>' +
      facts([['Admission rule', 'Recorded governance decision'], ['Expires', '7 days after issue']]))),
    { profileHeader: true });
}
function invitationReceipt(state) {
  const retry = state === 'invite-retry';
  const title = retry ? 'Account setup needs review' : 'Invitation created';
  const code = '<p>Copy the invitation link to share with the named recipient.</p>';
  return shell(back('Memberships', memberships) + heading('Invitation for Maya Ortiz', className + ' · ' + organization) +
    note(title, retry ? '<p>Delivery could not be confirmed. The existing invitation still expires on Dec 15, 2026.</p>' : code,
      retry ? 'attention' : '') + panel('Invitation details', facts([
        ['Chamber', className], ['Organization', organization],
        ['Expires', '<time datetime="2026-12-15T20:00:00.000Z">Dec 15, 2026 at 3:00 p.m. ET</time>'],
        ['Account setup', retry ? 'Needs review' : 'Verification email sent'],
      ]) + actions(retry ? control('Retry account setup') : control('Copy invitation link'),
        link('Back to membership records', memberships),
        link('Revoke invitation', memberships + '?view=invitations&revoke=' + (retry ? 'inv_delivery_retry' : 'inv_delivery_northline')))),
    { profileHeader: true });
}
function recipientFlow(state) {
  const accepted = state === 'invite-accepted';
  const expired = state === 'invite-expired';
  const unavailable = state === 'invite-unavailable';
  const title = accepted ? 'Invitation accepted' : expired ? 'Invitation expired' : unavailable ? 'Invitation unavailable' : 'Review invitation';
  const intro = accepted ? 'Open Membership to check the admission outcome.' :
    expired ? 'Contact the inviter to request a new link.' :
    unavailable ? 'Use the verified account that received the invitation or return to your account.' : className + ' · ' + organization;
  const detail = unavailable || expired ? panel('Next step', actions(control('Back to invitations', invitations),
    '<form class="invitation-switch" method="post" action="/sign-in?sign-out=1&amp;continue=' + encodeURIComponent(invitation) +
      '"><button type="submit">Switch account</button></form>')) :
    panel('Organization membership', facts([
      ['Signed in as', guest], ['Chamber', className], ['Holding', organization], ['Admission rule', 'Recorded governance decision'],
      ['Expires', '<time datetime="2026-12-15T20:00:00.000Z">Dec 15, 2026 at 3:00 p.m. ET</time>'],
    ]) + '<p>Representative authority is reviewed separately.</p>' +
    actions(accepted ? control('Open Membership', member) : control('Accept invitation'), link('Back to invitations', invitations)));
  return shell(back('Invitations', invitations) + heading(title, intro) + detail,
    { person: unavailable ? 'Robin Shah' : guest, limited:true, area:'Account', profileHeader:true });
}
function recipientInvitations() {
  return shell(back('Membership', member) + heading('Invitations', 'Find your invitations and return to a saved admission.') +
    panel('Your invitations', rows([
      [link(className, invitation), organization + ' · Expires Dec 15, 2026', status('Pending')],
      [link('Food producers', invitations + '/inv_food_maya'), 'Individual membership', status('Accepted', 'neutral')],
    ])), {person:guest, limited:true, area:'Account', profileHeader:true});
}
function recipientMembership(state) {
  const outcome = state === 'member-outcome';
  const tabs = '<nav class="membership-tabs" aria-label="Account">' + link('Overview', account) +
    '<a href="' + member + '" aria-current="page">Membership</a>' + (outcome ? link('Notices', '/work/notices') : '') + '</nav>';
  const review = outcome ? panel('Admission outcome', facts([
    ['Membership', organization + ' · ' + className], ['Outcome', 'Admitted'],
    ['Recorded', '<time datetime="2026-12-10T15:20:00.000Z">Dec 10, 2026 at 10:20 a.m. ET</time>'],
  ]) + '<p>The cooperative approved this holding for membership.</p><div class="membership-outcome-actions">' +
    '<div><button type="button">Copy exact outcome link</button><span role="status"></span></div>' +
    link('Back to membership <span aria-hidden="true">→</span>', member) + '</div>') :
    panel(organization, facts([['Chamber', className], ['Membership status', 'Pending admission'], ['Affiliation', 'Verified']]) +
      '<p>The membership administrator will record the cooperative’s decision. Your representative authority is reviewed separately.</p>');
  return shell(heading('Membership', 'Your holdings, organization affiliations, and outcomes.') + tabs + review +
    '<div class="membership-review-links">' + link('View invitations', invitations) + '</div>',
    { person: guest, limited: !outcome, area: 'Account', profileHeader: true });
}
function reviewAdmission(state) {
  const individual = state === 'admin-admission';
  const missing = state === 'governance-evidence';
  const saved = state === 'admission-saved';
  const name = individual ? 'Robin Shah' : organization;
  const rule = individual ? 'Administrator review' : 'Recorded governance decision';
  const exact = '<p>' + link('Admit Northline Logistics to Delivery partners', governance + '/decisions/dec_admit_northline') + '</p>' +
    facts([['Outcome authorized', 'Admit'], ['Effective', '<time datetime="2026-12-10T15:00:00.000Z">Dec 10, 2026 at 10:00 a.m. ET</time>']]);
  const recordEvidence = '<form>' + choose('Exact governing decision', ['Choose an effective decision', 'Admit Northline Logistics to Delivery partners'], 'Admit Northline Logistics to Delivery partners') +
    link('Read selected decision', governance + '/decisions/dec_admit_northline') +
    choose('Outcome authorized by this decision', ['Admit', 'Decline'], 'Admit') +
    field('How this decision applies', '<textarea rows="2"></textarea>') + actions(control('Record verified decision')) + '</form>';
  const form = '<form>' + (individual ? choose('Outcome', ['Admit', 'Decline'], 'Admit') : '') + field('Private reason', '<textarea rows="2">' +
    (individual ? 'Application and verified account meet the chamber requirements.' : 'Recorded decision authorizes this holding.') + '</textarea>') +
    field('Member-facing explanation (optional)', '<textarea rows="2">The cooperative approved this holding for membership.</textarea>') +
    actions(control('Record admission outcome')) + '</form>';
  return shell(back('Memberships', memberships) + heading(name, (individual ? 'Food producers' : className) + ' · ' + (saved ? 'Active' : 'Pending admission')) +
    (saved ? note('Admission recorded', '<p>The member can reopen this outcome from Membership.</p>') : '') +
    grid(panel(missing ? 'Verify the governing decision' : saved ? 'Recorded decision' : 'Admission outcome',
      missing ? '<p>Admission requires an effective decision for this exact holding.</p>' + recordEvidence : saved ? exact : form),
    panel('Admission rule', '<p>' + rule + '</p>' + (missing || individual || saved ? '' : exact) +
      '<p>A member-facing explanation is separate from the private reason.</p>')), { profileHeader:true });
}
function representation(state) {
  const granted = state === 'representative-granted';
  const verify = state === 'verify-affiliation';
  const person = granted || !verify ? guest : 'Robin Shah';
  const headingLabel = granted ? 'Representation granted' : verify ? 'Verify organization affiliation' : 'Grant representation';
  const form = verify ? field('Verified Teamseed email', input('robin@example.invalid', 'email')) +
    field('Checked evidence reference', input('Operations director confirmation · Dec 7, 2026')) :
    '<div class="membership-picker"><span>Verified person</span><button type="button">' + guest +
    '<svg aria-hidden="true" width="10" height="7" viewBox="0 0 10 7"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2"/></svg></button></div>' +
    field('Reason', '<textarea rows="2">Authorized contact for the Delivery partners holding.</textarea>');
  return shell(back(organization, holding) + heading(headingLabel, organization + ' · ' + className) +
    (granted ? note('Grant recorded', '<p>Maya Ortiz can act for this holding. Open ballots continue to use their opening eligibility.</p>') : '') +
    grid(panel(granted ? 'Current representative' : headingLabel, granted ?
      facts([['Person', person], ['Capacity', 'Authorized representative'], ['Verified affiliation', 'Dec 8, 2026']]) :
      '<p>' + (verify ? 'Verification records an affiliation. Grant representation separately from the holding.' :
        'Choose a person with a verified affiliation and grant authority for this holding.') + '</p>' +
      '<form>' + form + actions(control(verify ? 'Record affiliation' : 'Grant representation'), link('Cancel', holding)) + '</form>'),
    panel('Holding', facts([['Organization', organization], ['Chamber', className], ['Status', 'Active']]))), { profileHeader:true });
}

const ruleRows = [
  ['Community members', '35%', '12 eligible'],
  ['Contributors', '25%', '8 eligible'],
  [className, '10%', '2 eligible'],
  ['Food producers', '20%', '6 eligible'],
  ['Local shops', '10%', '4 eligible'],
];
function tallies(display) {
  return rows(ruleRows.map(([name, share, eligible]) => [name, display === 'weights' ? share : eligible,
    display === 'decision' ? status('Quorum met') : display === 'weights' ? status('Included', 'neutral') : '']));
}
function exactPolicyArtwork() {
  const policyTitle = 'Cooperative voting policy';
  const facts = [
    ['Approval threshold', 'At least 60% combined approval'],
    ['Quorum', 'At least 50% of eligible slots in every chamber'],
    ['Participation', 'One vote per ballot. Choose a chamber when eligible in more than one.'],
    ['Abstentions', 'Count for quorum. Approval uses approve and reject votes.'],
    ['Tally visibility', 'Members can read aggregate tallies after finalization.'],
    ['Effective timing', 'The ballot specifies the effective date if adopted.'],
  ];
  return shell('<article class="exact-policy-reference">' + back('Knowledge', '/work/knowledge') +
    heading(policyTitle, 'Exact edition · v2') +
    '<section class="exact-rule-panel"><header><div><h2>' + policyTitle + ' · v2</h2>' +
    '<p>Riverbend Cooperative’s single voting policy applies to every new ballot.</p></div>' + status('In force') + '</header>' +
    '<ul class="exact-shares">' + ruleRows.map(([name, share]) => '<li><span>' + name + '</span><strong>' + share + '</strong></li>').join('') + '</ul>' +
    '<dl class="exact-rule-facts">' + facts.map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + value + '</dd></div>').join('') + '</dl></section>' +
    '<details class="exact-policy-text"><summary>Full document</summary><button type="button">Copy citation</button>' +
    '<p>This policy defines participation and approval rules for each included chamber.</p>' +
    link('Version history', '/work/knowledge/doc_riverbend_voting_policy?tab=versions') + '</details></article>',
    {area:'Knowledge', person:guest, profileHeader:true});
}
function votingPolicy(state) {
  const sandbox = state === 'policy-sandbox';
  const consent = state === 'policy-consent';
  const current = state === 'policy-current';
  const disclosures = ['Voting settings', 'Selected chamber settings', 'Sections and document details', 'Review handoff']
    .map(label => '<details class="policy-disclosure"><summary>' + label + '</summary></details>').join('');
  const form = '<form class="policy-editor-form">' + choose('Decision rule', ['Weighted chamber shares', 'Chamber consent'], consent ? 'Chamber consent' : 'Weighted chamber shares') +
    choose('Add active chamber', ['Choose a chamber', 'Regional supporters'], 'Choose a chamber') +
    choose('Chamber to edit', ruleRows.map(([name]) => name), className) +
    field(consent ? 'Chambers required for consent' : 'Relative chamber weight', consent ?
      '<input value="Delivery partners" readonly>' : input('0.10')) +
    field('Policy document text', '<textarea rows="3">This policy defines participation and approval rules for each included chamber.</textarea>') +
    actions(control('Save draft'), '<button class="policy-sample-trigger" type="button">Test draft with sample votes</button>') + disclosures + '</form>';
  const rules = consent ? rows(ruleRows.map(([name]) => [name, 'Approval at least 60% · Quorum at least 50%',
    '<label><input type="checkbox" ' + (name === className ? 'checked' : '') + '> Required</label>'])) : tallies('weights');
  if (current) return shell(back('Administration', admin) + heading('Voting policy', 'Cooperative voting policy · v2 · In force',
    control('Propose revision', policyEdit)) + grid(panel('Chambers in this edition', rules),
    panel('Exact policy', link('Read cooperative voting policy v2', policyVersion) + '<p>The names shown in this edition were recorded with its rules.</p>' +
      '<a class="policy-sandbox-link" href="' + policy + '?test=1">Test with sample votes</a>')), { profileHeader: true });
  if (state === 'policy-exact') return exactPolicyArtwork();
  if (!sandbox) return shell(back('Voting policy', policy) + heading('Propose voting policy revision',
    'Cooperative voting policy · ' + link('Governing base v2', policyVersion)) +
    grid(panel('Draft voting rules', form), panel('Chambers in this draft', rules)), { area: 'Knowledge', profileHeader: true });
  return shell(back('Voting policy', policy) + heading('Test voting rules', 'Sample votes · Cooperative voting policy · v2 · In force') +
    grid(panel('Sample results', '<p>Outcome with these sample votes</p>' + status('Adopted in this sample') +
      actions(control('Edit sample votes', null, 'secondary'))), panel('Sample electorate', tallies('decision'))), { profileHeader: true });
}
function ballotPage(state) {
  const scheduled = state === 'ballot-scheduled';
  const operatorView = scheduled || state === 'ballot-manage';
  const opens = '<time datetime="2026-12-12T14:00:00.000Z">Dec 12, 2026 at 9:00 a.m. ET</time>';
  const closes = '<time datetime="2026-12-16T22:00:00.000Z">Dec 16, 2026 at 5:00 p.m. ET</time>';
  const pin = facts([['Candidate', 'Delivery scheduling guide · v2'],
    ['Voting policy', link('Cooperative voting policy · v2', policyVersion)],
    ...(scheduled ? [['Opens', opens]] : []), ['Closes', closes]]);
  const inspect = '<p class="ballot-change-summary"><strong>2 sections affected</strong> · 1 changed · 1 added · 0 removed · 0 moved</p>' +
    '<div class="ballot-inspect">' + link('Read exact candidate', candidate) + link('Review all 2 section changes', candidate + '?tab=changes') +
    link('Read arguments for and against', proposal + '?tab=arguments') + '</div>';
  const action = '<form class="ballot-vote">' + facts([['Chamber', className], ['Representing', organization],
    ['Your weight in this chamber', '1 vote'], ['Chamber share of the combined result', '10%']]) + '<fieldset><legend>Your vote</legend>' +
    option('Approve v2', 'Adopt the exact candidate.', 'vote') + option('Reject v2', 'Keep the current governing edition.', 'vote') +
    option('Abstain', 'Participate without choosing a side.', 'vote') + '</fieldset>' +
    actions('<button class="button ballot-cast" type="submit" disabled>Cast vote</button>') + '</form>' +
    '<details class="ballot-policy-disclosure"><summary>How votes count</summary></details>';
  const cancel = '<details class="ballot-operator-action"><summary class="button secondary">Review cancellation</summary></details>';
  return shell(back('Proposal', proposal) +
    heading(scheduled ? 'Review scheduled ballot' : 'Delivery scheduling guide', scheduled ? 'Candidate v2 · Scheduled' : 'Candidate v2 · Voting open') +
    sharedGovernanceTabs('Ballots') + '<div class="grid focused-ballot-reference">' + panel('Pinned candidate', pin + inspect) +
      (operatorView ? panel(scheduled ? 'Projected electorate' : 'Frozen electorate',
        '<p>' + (scheduled ? 'Labels, slots, and weights freeze when voting opens.' : 'Frozen ' + opens + '.') + '</p>' +
        rows(ruleRows.map(([name, , eligible]) => [name, eligible + ' slots'])) + cancel) : panel('Your eligible capacity', action)) +
    '</div>', { area:'Governance', person:operatorView ? operator : guest, profileHeader: true });
}
function historical(state) {
  if (state === 'moderation') return shell(moderationArtwork(sharedGovernanceTabs('Proposals')), { area: 'Governance', profileHeader: true });
  if (state === 'audit') return shell(auditArtwork(), { area: 'Administration', profileHeader: true });
  const frozen = facts([['Candidate', link('Delivery scheduling guide · v2', candidate)], ['Capacity', className + ' · ' + organization],
    ['Received', '<time datetime="2026-12-13T15:20:00Z">Dec 13, 2026 at 10:20 a.m. ET</time>'], ['Receipt ID', 'vote_delivery_maya']]);
  return shell(back('Ballot', ballot) + heading('Vote receipt', 'Delivery scheduling guide · Candidate v2') + sharedGovernanceTabs('Ballots') +
    '<section class="panel receipt-reference"><h2>Vote received</h2><p>Your vote on v2 was recorded.</p>' + frozen +
    '<a class="button secondary receipt-return" href="' + ballot + '">Return to ballot <span aria-hidden="true">→</span></a></section>',
    {area: 'Governance', person: guest, profileHeader: true});
}
function decisionPage(state) {
  const localTime = '<time datetime="2026-12-16T22:15:00.000Z">Dec 16, 2026 at 5:15 p.m. ET</time>';
  const votes = [6, 4, 1, 3, 2];
  const totals = '<details class="decision-totals"' + (state.endsWith('totals') ? ' open' : '') + '><summary>See vote totals</summary>' +
    '<p><strong>100% weighted approval</strong></p><ul>' + ruleRows.map(([name], index) =>
      '<li class="row"><strong>' + name + '</strong><span>' + votes[index] + ' approve · 0 reject · 0 abstain</span></li>').join('') + '</ul></details>';
  return shell(back('Decisions', governance + '/decisions') + heading('Decision', 'Delivery scheduling guide · Candidate v2',
    control('Copy citation', null, 'secondary')) + sharedGovernanceTabs('Decisions') + grid(
    panel('Adopted', '<p>Recorded ' + localTime + '.</p>' + facts([['Effective', localTime],
      ['Adopted edition', link('Delivery scheduling guide · v2', candidate)], ['Ballot', link('View finalized ballot', ballot)],
      ['Voting policy', link('Cooperative voting policy · v2', policyVersion)]]) +
      '<div class="decision-proposal">' + link('Proposal and changes', proposal + '?candidateVersionId=ver_delivery_schedule_2') + '</div>'),
    panel('Recorded chamber results', tallies('decision') + totals)), { area:'Governance', person:guest, profileHeader:true });
}
export const views = {
  'admin-neutral': [admin, 'administration', 'operator', 'riverbend', 'Open the new Chambers destination and the oldest managed admission.'],
  'admin-legacy': [admin, 'administration', 'operator', 'fractal', 'Keep the investor priority and add the authorized destination.'],
  registry: [registry, 'admin-chambers', 'operator', 'five-chambers', 'Open an active and an archived record.'],
  create: [registry, 'admin-chambers', 'operator', 'new-chamber', 'Create a chamber with administrator review or a recorded decision.'],
  validation: [registry, 'admin-chambers', 'operator', 'new-chamber-empty-name', 'Retain admission rule after rejected name.'],
  created: [settings, 'admin-chamber', 'operator', 'created-uncovered-chamber', 'Open the saved address and verify invitation access before policy coverage.'],
  settings: [settings, 'admin-chamber', 'operator', 'five-chambers', 'Open configured admission and policy status.'],
  stale: [settings, 'admin-chamber', 'operator', 'two-operator-edits', 'Keep the proposed name on revision conflict.'],
  saved: [settings, 'admin-chamber', 'operator', 'renamed-chamber', 'Save the name and keep the current chamber address.'],
  'archive-blocked': [settings, 'admin-chamber', 'operator', 'four-blockers', 'Inspect active holdings, live invitations, and two policy blockers.'],
  'archive-ready': [registry + '/chamber_launch', 'admin-chamber', 'operator', 'clear-archive', 'Confirm archive after checking its effects.'],
  archived: [registry + '/chamber_launch', 'admin-chamber', 'operator', 'archived-launch', 'Reopen the archived record and follow its history.'],
  'member-directory': [directory, 'chambers', 'representative', 'renamed-chamber', 'Browse active entries and open the verified holding.'],
  'member-chamber': [chamber, 'chamber', 'representative', 'renamed-chamber', 'Open existing activity using the saved historical names.'],
  'member-archived': [directory + '/chamber_launch', 'chamber', 'representative', 'archived-launch', 'Reopen readable past activity on the exact archived address.'],
  memberships: [memberships, 'admin-memberships', 'membership administrator', 'managed-holdings', 'Filter by custom chamber and open new invitation.'],
  'invite-individual': [memberships, 'admin-memberships', 'membership administrator', 'individual-recipient', 'Issue an individual invitation in a custom chamber.'],
  'invite-organization': [memberships, 'admin-memberships', 'membership administrator', 'organization-recipient', 'Select the organization and supply checked affiliation evidence.'],
  'register-organization': [memberships, 'admin-memberships', 'membership administrator', 'new-organization', 'Register organization and reuse the selected ID in the invitation.'],
  'invite-sent': [memberships, 'admin-memberships', 'membership administrator', 'setup-email-sent', 'Copy the saved invitation and check first-account delivery.'],
  'invite-retry': [memberships, 'admin-memberships', 'membership administrator', 'setup-needs-review', 'Retry setup without extending invitation expiry.'],
  'recipient-invitations': [invitations, 'invitations', 'verified recipient', 'mixed-managed-invitations', 'Reopen a pending organization or accepted individual invitation.'],
  'invite-review': [invitation, 'invitation', 'verified recipient', 'organization-invitation', 'Resume through bundled SSO and review organization admission.'],
  'invite-accepted': [invitation, 'invitation', 'verified recipient', 'accepted-managed-invite', 'Open the pending holding and replay the same acceptance.'],
  'invite-expired': [invitation, 'invitation', 'verified recipient', 'expired-managed-invite', 'Return to inviter or use another valid invitation.'],
  'invite-unavailable': [invitation, 'invitation', 'different verified account', 'hidden-invite', 'Switch accounts without exposing any recipient or organization details.'],
  'member-pending': [member, 'membership-request', 'verified applicant', 'pending-managed-holding', 'Read the saved pending state and open Invitations.'],
  'member-outcome': [member, 'membership-request', 'organization representative', 'admitted-managed-holding', 'Reopen the exact immutable outcome.'],
  'admin-admission': [memberships + '/mem_delivery_robin', 'admin-member', 'membership administrator', 'administrator-review', 'Record an outcome with separate private reason and member summary.'],
  'governance-evidence': [holding, 'admin-member', 'membership administrator', 'missing-decision', 'Verify an exact effective, binding adopted decision and its applicability.'],
  'governance-admission': [holding, 'admin-member', 'membership administrator', 'recorded-decision', 'Apply the authorized outcome to the same holding revision.'],
  'admission-saved': [holding, 'admin-member', 'membership administrator', 'admitted-managed-holding', 'Reopen the recorded evidence and active status.'],
  'verify-affiliation': [holding, 'admin-member', 'membership administrator', 'additional-affiliate', 'Record independently verified evidence for the exact known participant.'],
  'grant-representation': [holding, 'admin-member', 'membership administrator', 'verified-affiliate', 'Grant authority only for the exact holding and verified individual.'],
  'representative-granted': [holding, 'admin-member', 'membership administrator', 'granted-managed-holding', 'See the grant while existing ballot evidence stays fixed.'],
  'policy-current': [policy, 'admin-policies', 'policy operator', 'adopted-five-chamber-policy', 'Read all names pinned to the in-force policy edition.'],
  'policy-exact': [policyVersion, 'document-version', 'authorized member', 'policy-edition-after-rename', 'Open and cite the exact edition under its saved labels.'],
  'policy-weighted': [policyEdit, 'document-revision', 'policy editor', 'five-weighted-chambers', 'Edit and test relative weight in a custom chamber.'],
  'policy-consent': [policyEdit, 'document-revision', 'policy editor', 'five-consent-chambers', 'Select required custom chambers and exercise consent.'],
  'policy-sandbox': [policy, 'admin-policies', 'policy operator', 'five-chamber-sample', 'Edit or evaluate sample votes independently of any ballot.'],
  'ballot-scheduled': [ballot, 'ballot', 'ballot operator', 'scheduled-five-chamber-ballot', 'Review candidate, exact policy, and projected electorate.'],
  'ballot-manage': [ballot, 'ballot', 'ballot operator', 'frozen-five-chamber-ballot', 'Review opening labels and aggregate eligibility.'],
  'ballot-open': [ballot, 'ballot', 'representative', 'frozen-five-chamber-ballot', 'Read the exact capacity, then vote as the organization.'],
  'historic-receipt': [receipt, 'vote-receipt', 'voter', 'receipt-after-rename', 'Reopen the voter’s private receipt under the frozen label.'],
  'historic-decision': [decision, 'decision', 'authorized member', 'decision-after-rename', 'Follow the finalized ballot and exact policy while reading pinned tallies.'],
  'historic-decision-totals': [decision, 'decision', 'authorized member', 'decision-totals-after-rename', 'Expand and read the authorized vote totals under the frozen labels.'],
  moderation: [proposal, 'proposal', 'moderator', 'argument-after-rename', 'Review the original chamber name on the exact argument revision.'],
  audit: [audit, 'admin-audit', 'audit operator', 'moderation-after-rename', 'Reopen the recorded label and revision through the authorized evidence link.'],
};

export function render(state) {
  if (!Object.hasOwn(views, state)) throw new Error('Unknown Phase 2 review state.');
  if (state.startsWith('admin-') && state !== 'admin-admission') return administration(state === 'admin-legacy');
  if (state === 'registry') return registryList();
  if (['create', 'validation', 'created', 'settings', 'stale', 'saved'].includes(state)) return chamberForm(state);
  if (state.startsWith('archive')) return archival(state);
  if (['member-directory', 'member-chamber', 'member-archived'].includes(state)) return memberChambers(state);
  if (state === 'memberships') return membershipList();
  if (['invite-individual', 'invite-organization', 'register-organization'].includes(state)) return invitationForm(state);
  if (['invite-sent', 'invite-retry'].includes(state)) return invitationReceipt(state);
  if (state === 'recipient-invitations') return recipientInvitations();
  if (state.startsWith('invite-')) return recipientFlow(state);
  if (state.startsWith('member-')) return recipientMembership(state);
  if (['admin-admission', 'governance-evidence', 'governance-admission', 'admission-saved'].includes(state)) return reviewAdmission(state);
  if (['verify-affiliation', 'grant-representation', 'representative-granted'].includes(state)) return representation(state);
  if (state.startsWith('policy-')) return votingPolicy(state);
  if (state.startsWith('ballot-')) return ballotPage(state);
  if (state.startsWith('historic-decision')) return decisionPage(state);
  return historical(state);
}

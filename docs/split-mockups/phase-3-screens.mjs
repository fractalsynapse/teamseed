import { shell, sharedGovernanceTabs } from './phase-2-screens.mjs';

const setup = '/setup';
const signIn = '/sign-in?provider=teamseed&continue=%2Fsetup';
const title = 'Riverbend Cooperative';
const bylaws = 'Riverbend bylaws';
const policy = 'Riverbend voting policy';
const actor = 'Jordan Rivera';
const steps = ['Organization', 'Chambers', 'Founding documents', 'Review'];

const button = (label, disabled = false) => '<button type="button" class="button"' +
  (disabled ? ' disabled' : '') + '>' + label + '</button>';
const primaryLink = (label, href) => '<a class="button" href="' + href + '">' + label + '</a>';
const link = (label, href = setup) => '<a href="' + href + '">' + label + '</a>';
const actions = (...items) => '<div class="setup-actions">' + items.join('') + '</div>';
const lead = (heading, description) => '<h1>' + heading + '</h1><p class="setup-lead">' + description + '</p>';
const panel = (heading, body) => '<section class="setup-panel"><h2>' + heading + '</h2>' + body + '</section>';
const note = (heading, description, tone = '') => '<section class="setup-note ' + tone + '"><h2>' + heading +
  '</h2><p>' + description + '</p></section>';
const field = (label, control) => '<label class="setup-field"><span>' + label + '</span>' + control + '</label>';
const input = (value = '', type = 'text') => '<input type="' + type + '" value="' + value + '">';
const textarea = (value, rows = 3) => '<textarea rows="' + rows + '">' + value + '</textarea>';
const select = (choices, selected) => '<select>' + choices.map(choice => '<option' +
  (choice === selected ? ' selected' : '') + '>' + choice + '</option>').join('') + '</select>';
const facts = rows => '<dl class="setup-facts">' + rows.map(([label, value]) =>
  '<div><dt>' + label + '</dt><dd>' + value + '</dd></div>').join('') + '</dl>';

function header(context = 'Setup') {
  return '<header class="setup-header"><a class="setup-brand" href="' + setup + '"><img src="../../packages/ui/src/assets/teamseed-logo.png" alt="">Teamseed</a><span>' + context + '</span></header>';
}

function frame(body, step = -1) {
  return header() + '<main class="setup-main' + (step < 0 ? ' setup-compact' : '') + '">' +
    (step < 0 ? '' : '<nav class="setup-steps" aria-label="Setup progress"><ol>' +
      steps.map((label, index) => '<li' + (index === step ? ' aria-current="step"' : '') + '>' +
        (index < step ? link(label, setup + '?step=' + ['organization','chambers','documents','review'][index]) : label) +
        '</li>').join('') + '</ol></nav>') + body + '</main>';
}

function entry(state) {
  const available = {
    welcome: lead('Set up Teamseed', 'Create the workspace and record the bylaws and voting policy your cooperative has already ratified.') +
      panel('Before you start', '<ul class="setup-list"><li>A verified account in the bundled sign-in provider</li>' +
        '<li>The setup credential from your Teamseed installation</li><li>The ratified bylaws, voting rules, and their source references</li></ul>') +
      actions(primaryLink('Verify founding account', signIn)),
    verification: lead('Verify your email', 'Use an account in Teamseed’s bundled sign-in provider. After verification, return here to claim the installation.') +
      actions(primaryLink('Continue with Teamseed', signIn), link('Back to setup')),
    claim: lead('Claim this installation', 'Enter the one-use setup credential supplied by your local Teamseed installation.') +
      panel('Verified founding account', facts([['Account', 'Jordan Rivera · jordan@riverbend.example'], ['Provider', 'Teamseed']]) +
        field('Setup credential', '<input type="password" autocomplete="off">') +
        actions(button('Claim and continue'), link('Use another account', signIn))),
    'claim-expired': lead('Claim this installation', 'Enter the one-use setup credential supplied by your local Teamseed installation.') +
      note('Credential unavailable', 'Ask the installation operator to issue a fresh setup credential, then try again.', 'attention') +
      panel('Verified founding account', facts([['Account', 'Jordan Rivera · jordan@riverbend.example'], ['Provider', 'Teamseed']]) +
        field('Setup credential', '<input type="password" autocomplete="off">') + actions(button('Claim and continue'), link('Use another account', signIn))),
    'claimed-elsewhere': lead('Setup is unavailable', 'If you started this setup, sign in with the same verified Teamseed account to continue.') +
      actions(primaryLink('Use a different account', signIn)),
    unavailable: lead('Setup is temporarily unavailable', 'Retry to check whether your latest setup change was saved.') +
      actions(primaryLink('Retry', setup), link('Sign in', signIn)),
    configured: lead('Teamseed is already set up', 'Use your Teamseed account to open the workspace.') +
      actions(primaryLink('Open Teamseed', '/work')),
  };
  return available[state] && frame(available[state]);
}

function organization(conflict) {
  return frame(lead('Name your cooperative', 'This name appears in the workspace and on newly generated citations and exports.') +
    (conflict ? note('A newer draft was saved', 'Your edit is still here. Open the latest saved draft to review it before saving again.', 'attention') : '') +
    panel('Organization', field('Cooperative name', input(conflict ? 'Riverbend Food Cooperative' : title)) +
      (conflict ? actions(primaryLink('Review saved draft', setup)) : actions(button('Save and continue')))), 0);
}

function chambers(resumed) {
  const ruleChoices = ['Administrator review', 'Recorded governance decision'];
  const row = (name, rule) => '<fieldset class="setup-chamber"><legend>' + name + '</legend>' +
    field('Chamber name', input(name)) + field('Admission rule', select(ruleChoices, rule)) + '</fieldset>';
  return frame(lead('Set up chambers', 'Choose how each group participates and how its members are admitted.') +
    (resumed ? note('Continue your saved setup', 'The organization name was saved. Continue with Chambers.') : '') +
    panel('Chambers', row('Growers', ruleChoices[0]) + row('Local shops', ruleChoices[0]) + row('Supporters', ruleChoices[1]) +
      '<button type="button" class="text-action">Add chamber</button>' +
      actions(button('Save and continue'), link('Back to organization', setup + '?step=organization'))), 1);
}

function documentFields(name, summary, wording, date, source) {
  return field('Title', input(name)) + field('Summary', input(summary)) + field('Document text', textarea(wording)) +
    '<div class="setup-split">' + field('Ratified on', input(date, 'date')) + field('Ratification reference', input(source)) + '</div>';
}

function documents(consent) {
  return frame(lead('Record the founding documents', 'Enter the wording and references for the bylaws and voting policy already ratified by your cooperative.') +
    panel('Bylaws', documentFields(bylaws, 'How Riverbend is governed.', '## Membership\nThe cooperative admits members through its registered chambers.', '2026-12-03', 'Founding assembly minutes · item 4')) +
    panel('Initial voting policy', documentFields(policy, 'The initial rules for regular ballots.', '## Approval\nThe cooperative uses its saved chamber rules for regular ballots.', '2026-12-03', 'Founding assembly minutes · item 5') +
      field('Decision rule', select(['Weighted chamber shares', 'Chamber consent'], consent ? 'Chamber consent' : 'Weighted chamber shares')) +
      '<div class="setup-split">' + field('Add active chamber', select(['Choose a chamber', 'Supporters'], 'Choose a chamber')) +
      field('Chamber to edit', select(['Growers', 'Local shops'], 'Growers')) + '</div>' +
      (consent ? '<label class="setup-check"><input type="checkbox" checked> Require Growers’ consent</label>' :
        '<div class="setup-split">' + field('Relative chamber weight', input('0.60')) +
        '<p class="setup-inset">Resulting share <strong>60%</strong></p></div>') +
      '<details><summary>Voting settings</summary>' + facts([['Participation', 'One vote per ballot'], ['Abstentions', 'Count for quorum']]) + '</details>' +
      '<details><summary>Selected chamber settings</summary>' + facts([['Approval', 'At least 60%'], ['Quorum', 'At least 50% of eligible slots']]) + '</details>' +
      actions(button('Save and review'), link('Back to chambers', setup + '?step=chambers'))), 2);
}

function ratification(name, item, versionPath) {
  return '<div class="setup-record"><strong>' + (versionPath ? link(name + ' · v1', versionPath) : name) +
    '</strong><p>Ratified <time datetime="2026-12-03">Dec 3, 2026</time> · Founding assembly minutes · item ' + item + '</p></div>';
}

function review(checked) {
  return frame(lead('Review founding setup', 'Confirm the saved draft before recording the cooperative and putting its ratified documents in force.') +
    panel('Cooperative', facts([['Name', title], ['Chambers', 'Growers, Local shops, Supporters']]) +
      link('Edit organization and chambers', setup + '?step=organization')) +
    panel('Founding documents', ratification(bylaws, '4') + ratification(policy, '5') +
      '<p>The initial policy uses weighted chamber shares. Regular ballots will be binding.</p>' +
      '<details><summary>Read saved bylaws and policy text</summary><h3>Membership</h3><p>The cooperative admits members through its registered chambers.</p>' +
      '<h3>Approval</h3><p>The cooperative uses its saved chamber rules for regular ballots.</p></details>') +
    '<label class="setup-check"><input type="checkbox"' + (checked ? ' checked' : '') +
      '> I confirm that the cooperative ratified these exact documents.</label>' +
    actions(button('Record founding setup', !checked), link('Back to documents', setup + '?step=documents')), 3);
}

function completed() {
  return frame(lead('Your cooperative is ready', title + ' can now invite members and use its ratified voting policy.') +
    panel('Founding receipt', facts([['Recorded by', actor], ['Effective', '<time datetime="2026-12-08T15:00:00Z">Dec 8, 2026 at 10:00 a.m. ET</time>']]) +
      ratification(bylaws, '4', '/work/knowledge/doc_riverbend_bylaws/versions/ver_riverbend_bylaws_1') +
      ratification(policy, '5', '/work/knowledge/doc_riverbend_voting_policy/versions/ver_riverbend_voting_policy_1')) +
    actions(primaryLink('Invite a member', '/work/admin/memberships?view=invitations&new=1'), link('Open workspace', '/work')));
}

function bindingBallot() {
  const proposal = '/work/governance/proposals/prop_workshop_booking';
  return shell('<div class="setup-ballot"><a class="back" href="' + proposal + '/review">← Review proposal</a>' +
    '<div class="setup-ballot-heading"><div>' + lead('Prepare ballot', 'Workshop booking rules · Candidate v2') +
    '</div><span class="status neutral">In deliberation</span></div>' + sharedGovernanceTabs('Proposals') +
    '<div class="setup-ballot-grid">' + panel('Voting window', '<p>Times shown in Eastern Time.</p>' +
      '<fieldset class="setup-chamber"><legend>Opening</legend><label class="setup-check"><input type="radio" name="opening"> Open now</label>' +
      '<label class="setup-check"><input type="radio" name="opening" checked> Schedule for later</label></fieldset>' +
      field('Voting opens', input('2026-12-10T10:00', 'datetime-local')) +
      field('Voting closes', input('2026-12-12T17:00', 'datetime-local')) +
      field('Effective if adopted', input('2026-12-15T09:00', 'datetime-local')) +
      '<p>Confirming pins candidate v2 and the current cooperative voting policy.</p>' +
      actions(button('Schedule ballot'), link('Back to deliberation', proposal + '/review'))) +
    '<div class="setup-ballot-context">' + panel('Candidate and policy',
      '<p>Every new ballot uses the cooperative voting policy in force when it is scheduled or opened.</p>' +
      facts([['Candidate', link('Workshop booking rules · v2', '/work/knowledge/doc_workshop_booking/versions/ver_workshop_booking_2')],
        ['Base in force', link('Workshop booking rules · v1', '/work/knowledge/doc_workshop_booking/versions/ver_workshop_booking_1')],
        ['Voting policy in force', link(policy + ' · v1', '/work/knowledge/doc_riverbend_voting_policy/versions/ver_riverbend_voting_policy_1')],
        ['Decision rule', '60% weighted approval and quorum in all chambers']]) +
      '<p><strong>Binding ballot</strong> · An adopted result applies the candidate at the policy’s effective time.</p>' +
      link('Review proposal and arguments →', proposal)) +
    panel('Electorate preview', '<p>Estimated from current eligibility. Teamseed freezes slots and weights when voting opens.</p>' +
      '<dl class="setup-electorate"><div><dt>Growers</dt><dd>3 eligible slots</dd></div><div><dt>Local shops</dt><dd>2 eligible slots</dd></div></dl>' +
      '<p>A member eligible in several chambers chooses one capacity for this ballot.</p>') + '</div></div></div>',
    { area:'Governance', profileHeader:true });
}

export const views = {
  welcome: ['setup', 'Signed-out installation operator'],
  verification: ['setup', 'Bundled account awaiting verification'],
  claim: ['setup', 'Verified bundled account with credential'],
  'claim-expired': ['setup', 'Verified bundled account after an invalid or expired credential'],
  'claimed-elsewhere': ['setup', 'Verified bundled account outside the saved claim'],
  unavailable: ['setup', 'Founder after an unavailable response'],
  configured: ['setup', 'Visitor to an initialized workspace'],
  organization: ['setup', 'Verified claim owner'],
  conflict: ['setup', 'Claim owner with an unsaved edit and a newer saved revision'],
  chambers: ['setup', 'Claim owner adding chambers'],
  resumed: ['setup', 'Claim owner returning to the first incomplete step'],
  'documents-weighted': ['setup', 'Claim owner recording weighted voting rules'],
  'documents-consent': ['setup', 'Claim owner recording chamber consent rules'],
  review: ['setup', 'Claim owner reviewing before confirmation'],
  'review-confirmed': ['setup', 'Claim owner with attestation selected'],
  completed: ['setup', 'Founding administrator reopening the receipt'],
  'binding-ballot': ['work/governance/proposals/prop_workshop_booking/review', 'Authorized operator preparing a binding ballot'],
};

export function render(state) {
  return entry(state) ?? ({
    organization: () => organization(false), conflict: () => organization(true), chambers: () => chambers(false),
    resumed: () => chambers(true), 'documents-weighted': () => documents(false), 'documents-consent': () => documents(true),
    review: () => review(false), 'review-confirmed': () => review(true), completed, 'binding-ballot': bindingBallot,
  }[state] ?? (() => entry('welcome')))();
}

import assert from 'node:assert/strict';

export function appendClause(markdown: string, key: string, suffix: string) {
  const expression = new RegExp(`(^\\*\\*${key.replace('.', '\\.')} .+$)`, 'm');
  assert.match(markdown, expression);
  return markdown.replace(expression, '$1 ' + suffix);
}

const original = 'It may not become a member, exercise a human or organizational vote, approve a proposal, or certify a legal decision.';
const agentBase = original + ' Every agent draft identifies its exact base and named sponsor.';
const chosen = 'Every agent draft identifies its exact base and named sponsor. Only the authorized human body may advance that draft for a binding decision. An agent may not vote or certify the result.';
const offered = 'Every agent draft identifies its exact base and named sponsor. The author of the proposal must review the draft and record its source before advancing it.';

export function longBylawVersions(body: string) {
  const third = appendClause(appendClause(body, '2.6', 'Record the date the review request was received and send the affected person the resulting written determination.'),
    '3.3', 'The Secretary shall keep the exact notice and a record of when it was sent.');
  const inserted = '**3.6 Alternative participation.** The Secretary shall document the equivalent channel offered when the regular electronic system is unavailable and preserve its participation record with the meeting record.';
  const fourth = appendClause(third.replace(original, agentBase).replace('## Article IV.', inserted + '\n\n## Article IV.'),
    '8.2', 'The Board shall retain the reporting period and measurement sources with each published report.');
  const fifth = appendClause(fourth.replace(agentBase, chosen), '11.2', 'Identify the exact draft ratified by the approving body in the adoption record.');
  return { third, fourth, fifth, source: agentBase, suggestion: offered,
    reportSentence: 'Retain a citation to the exact governing objective used for each reported outcome.' };
}

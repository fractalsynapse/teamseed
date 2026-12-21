import { readFileSync } from 'node:fs';

const [mode, source, website] = process.argv.slice(2);
if (mode === 'fixtures' && source) {
  const app = {
    environment: {
      TEAMSEED_PARTICIPANT_NAMES_FILE: '/audit-fixtures/participant-names.json',
      TEAMSEED_SANDBOX_PROFILE_NAMES: '/audit-fixtures/profile-names.json',
      TEAMSEED_AUDIT_REFERENCE_TIME_FILE: '/audit-fixtures/reference-time.txt',
    },
    volumes: [{ type: 'bind', source, target: '/audit-fixtures', read_only: true }],
  };
  console.log(JSON.stringify({ services: { app } }));
} else if (mode === 'website-fixture' && source) {
  console.log(JSON.stringify({ services: {
    postgres: { volumes: [source + ':/docker-entrypoint-initdb.d/20-audit-fixture.sql:ro'] },
    'audit-fixture': { environment: { PGOPTIONS: '-c search_path=public,audit_fixture' } },
  } }));
} else if (mode === 'prepared') {
  console.log(JSON.stringify({ services: { app: { environment: { TEAMSEED_PREPARED_SANDBOX: '1' } } } }));
} else if (mode === 'names' && source) {
  const accounts: Record<string, { displayName: string }> = JSON.parse(readFileSync(source, 'utf8'));
  console.log(JSON.stringify(Object.fromEntries(Object.entries(accounts).map(([id, { displayName }]) => [id, displayName]))));
} else if (mode === 'website' && source && website) {
  console.log(JSON.stringify({ include: [{ path: source.split(':') }, { path: website }] }));
} else {
  throw new Error('Supply an audit fixture directory or both Compose file paths.');
}

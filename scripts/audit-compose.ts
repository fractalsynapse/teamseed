const [mode, source, website] = process.argv.slice(2);
if (mode === 'fixtures' && source) {
  const app = {
    environment: {
      TEAMSEED_SANDBOX_PROFILE_NAMES: '/audit-fixtures/profile-names.json',
      TEAMSEED_AUDIT_REFERENCE_TIME_FILE: '/audit-fixtures/reference-time.txt',
    },
    volumes: [{ type: 'bind', source, target: '/audit-fixtures', read_only: true }],
  };
  console.log(JSON.stringify({ services: { app } }));
} else if (mode === 'website' && source && website) {
  console.log(JSON.stringify({ include: [{ path: source.split(':') }, { path: website }] }));
} else {
  throw new Error('Supply an audit fixture directory or both Compose file paths.');
}

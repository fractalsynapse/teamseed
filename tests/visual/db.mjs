import { execFileSync } from 'node:child_process';
import { visualEnvironment } from './session.mjs';

export function sql(statement, { service = 'postgres', database = 'teamseed', user = 'postgres' } = {}) {
  const { project } = visualEnvironment();
  try {
    return execFileSync('docker', ['compose', '-p', project, 'exec', '-T', service, 'psql', '-U', user,
      '-d', database, '-At', '-v', 'ON_ERROR_STOP=1'], { input: statement, encoding: 'utf8', timeout: 15_000 }).trim();
  } catch (error) {
    const reason = error.code ?? error.signal ?? `status ${error.status}`;
    const stderr = error.stderr?.trim();
    throw new Error(`Could not stage visual fixture data for ${project} (${reason})${stderr ? `\n${stderr}` : ''}`, { cause: error });
  }
}

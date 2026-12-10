import { execFileSync } from 'node:child_process';
import { visualEnvironment } from './session.mts';

export function sql(statement: string, { service = 'postgres', database = 'teamseed', user = 'postgres' } = {}) {
  const { project } = visualEnvironment();
  try {
    return execFileSync('docker', ['compose', '-p', project, 'exec', '-T', service, 'psql', '-U', user,
      '-d', database, '-At', '-v', 'ON_ERROR_STOP=1'], { input: statement, encoding: 'utf8', timeout: 15_000 }).trim();
  } catch (error) {
    const failure = error as { code?: string; signal?: string; status?: number; stderr?: string };
    const reason = failure.code ?? failure.signal ?? `status ${failure.status}`;
    const stderr = failure.stderr?.trim();
    throw new Error(`Could not stage visual fixture data for ${project} (${reason})${stderr ? `\n${stderr}` : ''}`, { cause: error });
  }
}

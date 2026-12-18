import { accountSignInMail as mail, accountSignInProvider as provider, hostedAccountSignInMail as hosted } from '@fractalsynapse/treeseed/identity/account-provider';
import type { keycloakAccounts } from '@fractalsynapse/treeseed/identity/accounts';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import type { LocalConfig } from '../../../runtime/src/local-config.ts';
import { bundledKeycloakAdmin } from '../bundled-keycloak-admin.ts';
export type { Confirmation, CredentialKind, DirectChange, SignInChange, SignInDetails } from '@fractalsynapse/treeseed/identity/account-provider';

const recovery = 'contact your cooperative through Teamseed account recovery';
export const accountSignInMail = (origin?: string) => mail(origin, 'Teamseed', recovery);
export const hostedAccountSignInMail = (address?: string, from?: string) => hosted(address, from, 'Teamseed', recovery);

export function accountSignInProvider(config: LocalConfig, accounts: typeof keycloakAccounts) {
  return provider(bundledKeycloakAdmin(config), accounts,
    () => new OperationProblem(503, 'unavailable', 'Teamseed couldn’t reach your sign-in provider. Try again in a moment.'), unavailableRecord);
}

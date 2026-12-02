import type { InfraResult } from '@ankhorage/contracts/infra';

import type { NeonAuth, NeonControlPlane } from '../../../../types/neon.js';
import {
  type FetchLike,
  invalidResponse,
  isRecord,
  parseJsonAsync,
  requestAsync,
  requestOptionalAsync,
} from './neonHttp.js';

type AuthRequests = Pick<NeonControlPlane, 'getAuthAsync' | 'enableAuthAsync'>;

/** Create the Neon Auth (Managed Better Auth) control-plane calls for one branch. */
export function createFetchNeonAuth(fetcher: FetchLike): AuthRequests {
  return {
    getAuthAsync: (request) => getAuthAsync(fetcher, request),
    enableAuthAsync: async (request) => {
      const response = await requestAsync(
        fetcher,
        request,
        `/projects/${request.projectId}/branches/${request.branchId}/auth`,
        'POST',
        { auth_provider: 'better_auth', database_name: request.databaseName },
      );
      return response.ok ? { ok: true, value: null, diagnostics: [] } : response;
    },
  };
}

/** Read the branch's Neon Auth endpoints; an unprovisioned branch is `null`. */
async function getAuthAsync(
  fetcher: FetchLike,
  request: Parameters<AuthRequests['getAuthAsync']>[0],
): Promise<InfraResult<NeonAuth | null>> {
  const response = await requestOptionalAsync(
    fetcher,
    request,
    `/projects/${request.projectId}/branches/${request.branchId}/auth`,
    'GET',
    undefined,
    true,
  );
  if (!response.ok) return response;
  if (response.value === null) return { ok: true, value: null, diagnostics: [] };
  const payload = await parseJsonAsync(response.value);
  if (!payload.ok || !isRecord(payload.value)) return invalidResponse();
  const { base_url: baseUrl, jwks_url: jwksUrl } = payload.value;
  return typeof baseUrl === 'string' && typeof jwksUrl === 'string'
    ? { ok: true, value: { baseUrl, jwksUrl }, diagnostics: [] }
    : invalidResponse();
}

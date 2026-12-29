import type { InfraResult } from '@ankhorage/contracts/infra';

import type { NeonControlPlaneRequest } from '../../../../types/neon.js';
import {
  type FetchLike,
  invalidResponse,
  isRecord,
  parseJsonAsync,
  requestAsync,
} from './neonHttp.js';

/***
 * Resolve the organization that project listing and creation must address. A configured
 * organization wins and an organization API key implies its own (`null`). A personal key is only
 * accepted when it belongs to exactly one organization.
 */
export async function resolveNeonOrganizationAsync(
  fetcher: FetchLike,
  request: NeonControlPlaneRequest,
): Promise<InfraResult<string | null>> {
  if (request.orgId !== undefined) return { ok: true, value: request.orgId, diagnostics: [] };
  const auth = await readJsonAsync(fetcher, request, '/auth');
  if (!auth.ok) return auth;
  if (typeof auth.value.auth_method !== 'string') return invalidResponse();
  if (auth.value.auth_method === 'api_key_org') return { ok: true, value: null, diagnostics: [] };
  const payload = await readJsonAsync(fetcher, request, '/users/me/organizations');
  if (!payload.ok) return payload;
  const { organizations } = payload.value;
  if (!Array.isArray(organizations)) return invalidResponse();
  const [organization, ...others] = organizations as readonly unknown[];
  if (organization === undefined || others.length > 0) {
    return {
      ok: false,
      diagnostics: [
        {
          severity: 'error',
          code: 'neon-organization-unresolved',
          message:
            'The Neon organization is not unambiguous; set NEON_ORG_ID in the Neon credential bundle.',
        },
      ],
    };
  }
  return isRecord(organization) && typeof organization.id === 'string'
    ? { ok: true, value: organization.id, diagnostics: [] }
    : invalidResponse();
}

/*** Read one control-plane object without surfacing provider payloads. */
async function readJsonAsync(
  fetcher: FetchLike,
  request: NeonControlPlaneRequest,
  path: string,
): Promise<InfraResult<Readonly<Record<string, unknown>>>> {
  const response = await requestAsync(fetcher, request, path, 'GET');
  if (!response.ok) return response;
  const payload = await parseJsonAsync(response.value);
  return payload.ok && isRecord(payload.value)
    ? { ok: true, value: payload.value, diagnostics: [] }
    : invalidResponse();
}

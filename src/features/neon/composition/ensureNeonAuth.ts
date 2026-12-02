import type { InfraOutput, InfraResourceIdentity, InfraResult } from '@ankhorage/contracts/infra';

import type { NeonAuth, NeonControlPlane, NeonControlPlaneRequest } from '../../../types/neon.js';

interface AuthTarget {
  readonly projectId: string;
  readonly branchId: string;
  readonly databaseName: string;
}

/** Ensure Managed Better Auth exists on the branch database and publish its public endpoints. */
export async function ensureNeonAuthAsync(
  controlPlane: NeonControlPlane,
  request: NeonControlPlaneRequest,
  target: AuthTarget,
  owner: InfraResourceIdentity,
): Promise<InfraResult<readonly InfraOutput[]>> {
  const auth = await resolveAuthAsync(controlPlane, request, target);
  if (!auth.ok) return auth;
  if (auth.value === null) return missingAuth();
  return {
    ok: true,
    value: [
      {
        owner,
        name: 'auth-base-url',
        visibility: 'public',
        value: auth.value.baseUrl,
        environmentVariable: 'NEON_AUTH_BASE_URL',
      },
      {
        owner,
        name: 'auth-jwks-url',
        visibility: 'public',
        value: auth.value.jwksUrl,
        environmentVariable: 'NEON_AUTH_JWKS_URL',
      },
    ],
    diagnostics: [],
  };
}

/** Read existing Neon Auth endpoints, enabling Neon Auth first when it is not provisioned. */
async function resolveAuthAsync(
  controlPlane: NeonControlPlane,
  request: NeonControlPlaneRequest,
  target: AuthTarget,
): Promise<InfraResult<NeonAuth | null>> {
  const existing = await controlPlane.getAuthAsync({ ...request, ...target });
  if (!existing.ok || existing.value !== null) return existing;
  const enabled = await controlPlane.enableAuthAsync({ ...request, ...target });
  return enabled.ok ? controlPlane.getAuthAsync({ ...request, ...target }) : enabled;
}

/** Return a stable sanitized failure when Neon Auth is still absent after enabling. */
function missingAuth(): InfraResult<never> {
  return {
    ok: false,
    diagnostics: [
      {
        severity: 'error',
        code: 'neon-auth-unavailable',
        message: 'Neon Auth was enabled but its endpoints are not available.',
      },
    ],
  };
}

import type { InfraExecutionContext, InfraResult } from '@ankhorage/contracts/infra';

import type { NeonControlPlane, NeonControlPlaneRequest } from '../../../types/neon.js';
import { failure, neon } from './neonSelection.js';

interface BranchTarget {
  readonly projectId: string;
  readonly branchId: string;
}

/** Ensure the optional role and database on a known branch; the role comes first to own it. */
export async function ensureNeonBranchResourcesAsync(
  controlPlane: NeonControlPlane,
  request: NeonControlPlaneRequest,
  context: InfraExecutionContext,
  projectId: string,
  branchId: string | undefined,
): Promise<InfraResult<null>> {
  if (branchId === undefined) return { ok: true, value: null, diagnostics: [] };
  const target = { projectId, branchId };
  const roleName = neon(context).role?.name;
  const role = await ensureRoleAsync(controlPlane, request, target, roleName);
  if (!role.ok) return role;
  const databaseName = neon(context).database?.name;
  if (databaseName === undefined) return role;
  const databases = await controlPlane.listDatabasesAsync({ ...request, ...target });
  if (!databases.ok) return databases;
  if (databases.value.some(({ name }) => name === databaseName)) return role;
  // Without a configured role, only an unambiguous owner already on the branch is reused.
  const [inherited, ...others] = new Set(databases.value.map(({ ownerName }) => ownerName));
  const ownerName = roleName ?? (others.length === 0 ? inherited : undefined);
  return ownerName === undefined
    ? failure(
        'neon-database-owner-unresolved',
        'The Neon database owner is not unambiguous; configure a database role.',
      )
    : controlPlane.createDatabaseAsync({ ...request, ...target, name: databaseName, ownerName });
}

/** Create the configured role once; existing roles are left unchanged. */
async function ensureRoleAsync(
  controlPlane: NeonControlPlane,
  request: NeonControlPlaneRequest,
  target: BranchTarget,
  name: string | undefined,
): Promise<InfraResult<null>> {
  if (name === undefined) return { ok: true, value: null, diagnostics: [] };
  const roles = await controlPlane.listRoleNamesAsync({ ...request, ...target });
  if (!roles.ok) return roles;
  return roles.value.includes(name)
    ? { ok: true, value: null, diagnostics: [] }
    : controlPlane.createRoleAsync({ ...request, ...target, name });
}

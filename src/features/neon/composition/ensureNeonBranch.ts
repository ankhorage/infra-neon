import type { InfraExecutionContext, InfraResult } from '@ankhorage/contracts/infra';

import type { NeonControlPlane, NeonControlPlaneRequest } from '../../../types/neon.js';
import { neon } from './neonSelection.js';

/** Ensure the optional configured branch and its read-write compute, returning the branch id. */
export async function ensureNeonBranchAsync(
  controlPlane: NeonControlPlane,
  request: NeonControlPlaneRequest,
  context: InfraExecutionContext,
  projectId: string,
): Promise<InfraResult<string | undefined>> {
  const name = neon(context).branch?.name;
  if (name === undefined) return { ok: true, value: undefined, diagnostics: [] };
  const branches = await controlPlane.listBranchesAsync({ ...request, projectId });
  if (!branches.ok) return branches;
  const found = branches.value.find((branch) => branch.name === name);
  if (found === undefined) {
    const created = await controlPlane.createBranchAsync({ ...request, projectId, name });
    return created.ok ? { ok: true, value: created.value.id, diagnostics: [] } : created;
  }
  const target = { ...request, projectId, branchId: found.id };
  const types = await controlPlane.listBranchEndpointTypesAsync(target);
  if (!types.ok) return types;
  if (!types.value.includes('read_write')) {
    const added = await controlPlane.createReadWriteEndpointAsync(target);
    if (!added.ok) return added;
  }
  return { ok: true, value: found.id, diagnostics: [] };
}

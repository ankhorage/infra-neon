import type { InfraExecutionContext, InfraResult } from '@ankhorage/contracts/infra';

import type { NeonControlPlane, NeonControlPlaneRequest } from '../../../types/neon.js';
import { neon } from './neonSelection.js';

/** Ensure the optional configured branch; only a newly created branch receives a compute. */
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
  const branch =
    found === undefined
      ? await controlPlane.createBranchAsync({ ...request, projectId, name })
      : { ok: true as const, value: found, diagnostics: [] };
  return branch.ok ? { ok: true, value: branch.value.id, diagnostics: [] } : branch;
}

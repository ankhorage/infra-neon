import type { InfraExecutionContext, InfraResult } from '@ankhorage/contracts/infra';

/** Read the validated Neon selection from the canonical database capability. */
export function neon(
  context: InfraExecutionContext,
): Extract<
  NonNullable<InfraExecutionContext['desired']['database']>,
  { readonly provider: 'neon' }
> {
  if (context.desired.database?.provider !== 'neon')
    throw new Error('Neon adapter requires the Neon database selection.');
  return context.desired.database;
}
/** Return desired logical resources in dependency order. */
export function resourceNames(context: InfraExecutionContext): InfraResult<readonly string[]> {
  const selection = neon(context);
  if (
    selection.branch === undefined &&
    (selection.database !== undefined || selection.role !== undefined)
  ) {
    return failure(
      'neon-branch-required',
      'Neon database and role resources require an explicitly managed branch.',
    );
  }
  if (
    authSelected(context) &&
    (selection.branch === undefined || selection.database === undefined)
  ) {
    return failure(
      'neon-auth-database-required',
      'Neon Auth requires an explicitly managed Neon branch and database.',
    );
  }
  return {
    ok: true,
    value: [
      'project',
      ...(selection.branch === undefined ? [] : ['branch']),
      ...(selection.database === undefined ? [] : ['database']),
      ...(selection.role === undefined ? [] : ['role']),
      ...(authSelected(context) ? ['auth'] : []),
    ],
    diagnostics: [],
  };
}
/** Build one stable resource identity. */
export function identity(context: InfraExecutionContext, resourceId: string) {
  return {
    projectId: context.projectId,
    environment: context.environment,
    adapter: 'neon' as const,
    resourceId,
  };
}
/** Check ledger ownership before treating a plan action as a no-op. */
export function wasOwned(context: InfraExecutionContext, resourceId: string): boolean {
  return (
    context.previous?.resources.some(
      (resource) =>
        resource.identity.projectId === context.projectId &&
        resource.identity.environment === context.environment &&
        resource.identity.adapter === 'neon' &&
        resource.identity.resourceId === resourceId,
    ) === true
  );
}
/** Construct a sanitized failed Infra result. */
export function failure(code: string, message: string): InfraResult<never> {
  return { ok: false, diagnostics: [{ severity: 'error', code, message }] };
}

/** Neon Auth is optional and only valid on top of the Neon database selection. */
export function authSelected(context: InfraExecutionContext): boolean {
  return context.desired.auth?.provider === 'neon';
}

import type { InfraResult } from '@ankhorage/contracts/infra';

import type { NeonControlPlaneRequest } from '../../../../types/neon.js';

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

/** Send one authenticated control-plane request while keeping token and body out of diagnostics. */
export async function requestAsync(
  fetcher: FetchLike,
  request: NeonControlPlaneRequest,
  path: string,
  method: 'GET' | 'POST' | 'DELETE',
  body?: unknown,
): Promise<InfraResult<Response>> {
  const response = await requestOptionalAsync(fetcher, request, path, method, body, false);
  return response.ok && response.value === null
    ? unavailable()
    : (response as InfraResult<Response>);
}

/** Send one request; a missing resource (HTTP 404) is a successful `null` only when tolerated. */
export async function requestOptionalAsync(
  fetcher: FetchLike,
  request: NeonControlPlaneRequest,
  path: string,
  method: 'GET' | 'POST' | 'DELETE',
  body: unknown,
  tolerateMissing: boolean,
): Promise<InfraResult<Response | null>> {
  try {
    const response = await fetcher(`https://console.neon.tech/api/v2${path}`, {
      method,
      headers: {
        authorization: `Bearer ${request.token}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      ...(request.signal === undefined ? {} : { signal: request.signal }),
    });
    if (tolerateMissing && response.status === 404)
      return { ok: true, value: null, diagnostics: [] };
    return response.ok ? { ok: true, value: response, diagnostics: [] } : unavailable();
  } catch {
    return unavailable();
  }
}

/** Parse untrusted JSON without surfacing provider payloads. */
export async function parseJsonAsync(response: Response): Promise<InfraResult<unknown>> {
  try {
    return { ok: true, value: await response.json(), diagnostics: [] };
  } catch {
    return invalidResponse();
  }
}
/** Check a plain JSON object. */
export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null;
}
/** Return a stable sanitized availability failure. */
function unavailable(): InfraResult<never> {
  return {
    ok: false,
    diagnostics: [
      {
        severity: 'error',
        code: 'neon-control-plane-unavailable',
        message: 'The Neon control plane request failed.',
      },
    ],
  };
}
/** Return a stable sanitized schema failure. */
export function invalidResponse(): InfraResult<never> {
  return {
    ok: false,
    diagnostics: [
      {
        severity: 'error',
        code: 'neon-control-plane-response-invalid',
        message: 'The Neon control plane returned an invalid response.',
      },
    ],
  };
}

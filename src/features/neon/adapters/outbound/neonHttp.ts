import { setTimeout as delayAsync } from 'node:timers/promises';

import type { InfraResult } from '@ankhorage/contracts/infra';

import type { NeonControlPlaneRequest } from '../../../../types/neon.js';

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

/** Backoff between attempts while Neon still runs operations on the project (about 50 seconds). */
const LOCKED_RETRY_DELAYS_MS = [100, 200, 400, 800, 1600, 3200, 5000, 5000, 5000, 5000];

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
    const url = `https://console.neon.tech/api/v2${path}`;
    const init: RequestInit = {
      method,
      headers: {
        authorization: `Bearer ${request.token}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      ...(request.signal === undefined ? {} : { signal: request.signal }),
    };
    const response = await fetchUnlockedAsync(fetcher, url, init, request.signal);
    if (tolerateMissing && response.status === 404)
      return { ok: true, value: null, diagnostics: [] };
    return response.ok ? { ok: true, value: response, diagnostics: [] } : unavailable();
  } catch {
    return unavailable();
  }
}

/** Repeat a request that Neon rejected with `423 Locked`; a rejected request changed nothing. */
async function fetchUnlockedAsync(
  fetcher: FetchLike,
  url: string,
  init: RequestInit,
  signal: AbortSignal | undefined,
  attempt = 0,
): Promise<Response> {
  const response = await fetcher(url, init);
  const delay = LOCKED_RETRY_DELAYS_MS.at(attempt);
  if (response.status !== 423 || delay === undefined) return response;
  await delayAsync(delay, undefined, signal === undefined ? {} : { signal });
  return fetchUnlockedAsync(fetcher, url, init, signal, attempt + 1);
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

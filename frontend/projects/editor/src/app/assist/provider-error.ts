/** Fehlerarten einer Provider-Anfrage (Spec wineapi-search Req 11). */
export type ProviderErrorKind =
  | 'auth'
  | 'rate'
  | 'too-large'
  | 'timeout'
  | 'network'
  | 'format'
  | 'status'
  | 'aborted';

export const PROVIDER_LABEL: Record<string, string> = {
  wineapi: 'WineAPI',
  vinofyi: 'vinofyi',
  anthropic: 'Claude',
};

/**
 * Fehler einer Provider-Anfrage mit deutscher Meldung. Enthält nie den API-Schlüssel
 * (Req 1.6/11.3): Meldungen werden ausschließlich aus Statuscode und Art gebildet.
 */
export class ProviderError extends Error {
  constructor(
    readonly provider: string,
    readonly kind: ProviderErrorKind,
    readonly status: number | null = null,
    /** Wartezeit in Sekunden aus `Retry-After`, falls geliefert. */
    readonly retryAfter: number | null = null,
  ) {
    super(describe(provider, kind, status));
    this.name = 'ProviderError';
  }
}

function describe(provider: string, kind: ProviderErrorKind, status: number | null): string {
  const p = PROVIDER_LABEL[provider] ?? provider;
  switch (kind) {
    case 'auth':
      return `${p}: Der API-Schlüssel ist ungültig oder hat keinen Zugriff.`;
    case 'rate':
      return `${p}: Das Anfrage-Limit ist erreicht. Bitte später erneut versuchen.`;
    case 'too-large':
      return `${p}: Das Bild ist zu groß.`;
    case 'timeout':
      return `${p}: Zeitüberschreitung, keine Antwort innerhalb von 30 Sekunden.`;
    case 'network':
      return `${p}: Keine Verbindung (Netzwerkfehler oder vom Browser blockiert).`;
    case 'format':
      return `${p}: Unerwartete Antwort.`;
    case 'aborted':
      return `${p}: Abgebrochen.`;
    default:
      return `${p}: Fehler (HTTP ${status ?? '?'}).`;
  }
}

/** Ordnet einen HTTP-Status der Fehlerart zu. */
export function kindForStatus(status: number): ProviderErrorKind {
  if (status === 401 || status === 403) return 'auth';
  if (status === 429) return 'rate';
  if (status === 413) return 'too-large';
  return 'status';
}

export function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export const REQUEST_TIMEOUT_MS = 30_000;

/**
 * `fetch` mit 30-s-Timeout und optionalem äußeren Abbruchsignal. Wandelt Netzwerkfehler,
 * Timeouts und Fehlerstatus in {@link ProviderError} um und liefert das geparste JSON.
 */
export async function fetchJson(
  provider: string,
  url: string,
  init: RequestInit,
  signal?: AbortSignal,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<{ body: unknown; headers: Headers }> {
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, timeoutMs);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onAbort);
  try {
    let res: Response;
    try {
      res = await fetch(url, { ...init, signal: ctrl.signal });
    } catch {
      if (timedOut) throw new ProviderError(provider, 'timeout');
      if (signal?.aborted) throw new ProviderError(provider, 'aborted');
      throw new ProviderError(provider, 'network');
    }
    if (!res.ok) {
      throw new ProviderError(
        provider,
        kindForStatus(res.status),
        res.status,
        parseRetryAfter(res.headers.get('retry-after')),
      );
    }
    try {
      return { body: await res.json(), headers: res.headers };
    } catch {
      if (timedOut) throw new ProviderError(provider, 'timeout');
      throw new ProviderError(provider, 'format');
    }
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

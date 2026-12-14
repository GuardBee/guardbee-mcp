import { SignJWT, importPKCS8 } from "jose";

/** The fields of a Google service account key file the proxy uses. */
export interface ServiceAccountKey {
  client_email: string;
  private_key: string;
  private_key_id?: string;
  token_uri?: string;
}

const DEFAULT_TOKEN_URI = "https://oauth2.googleapis.com/token";
const METADATA_TOKEN_URL = "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token";
const REQUEST_TIMEOUT_MS = 10_000;
/** Refresh a minute early so a token never expires between fetch and use. */
const EXPIRY_MARGIN_MS = 60_000;

/** A token endpoint refused the credentials: retrying will not help. */
export class GoogleAuthError extends Error {}

/**
 * OAuth access tokens for a Google API: from a service account key (a signed
 * JWT exchanged at the token endpoint) or, without one, from the metadata
 * server (Cloud Run, GKE Workload Identity, Compute Engine). Cached until a
 * minute before expiry.
 */
export class GoogleTokenSource {
  private cached: { token: string; expiresAt: number } | null = null;
  private pending: Promise<string> | null = null;

  constructor(
    private readonly scope: string,
    private readonly key: ServiceAccountKey | undefined,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly metadataUrl: string = METADATA_TOKEN_URL,
  ) {}

  async token(): Promise<string> {
    if (this.cached && Date.now() < this.cached.expiresAt) return this.cached.token;
    // Concurrent flushes share one request
    this.pending ??= this.fetchToken().finally(() => (this.pending = null));
    return this.pending;
  }

  /** The API refused the token (401): fetch a new one next time. */
  invalidate(): void {
    this.cached = null;
  }

  private async fetchToken(): Promise<string> {
    const response = this.key ? await this.exchangeJwt(this.key) : await this.fromMetadata();
    const body = (await response.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string; error_description?: string };
    if (!response.ok || !body.access_token) {
      const detail = body.error_description ?? body.error ?? `HTTP ${response.status}`;
      // 400/401 from the token endpoint: a wrong or revoked key
      if (response.status === 400 || response.status === 401 || response.status === 403) throw new GoogleAuthError(`Google token request refused: ${detail}`);
      throw new Error(`Google token request failed: ${detail}`);
    }
    this.cached = { token: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 - EXPIRY_MARGIN_MS };
    return body.access_token;
  }

  private async exchangeJwt(key: ServiceAccountKey): Promise<Response> {
    const tokenUri = key.token_uri ?? DEFAULT_TOKEN_URI;
    const assertion = await new SignJWT({ scope: this.scope })
      .setProtectedHeader({ alg: "RS256", typ: "JWT", ...(key.private_key_id ? { kid: key.private_key_id } : {}) })
      .setIssuer(key.client_email)
      .setAudience(tokenUri)
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(await importPKCS8(key.private_key, "RS256"));
    return this.fetchImpl(tokenUri, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }).toString(),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  }

  private fromMetadata(): Promise<Response> {
    return this.fetchImpl(`${this.metadataUrl}?scopes=${encodeURIComponent(this.scope)}`, {
      headers: { "metadata-flavor": "Google" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  }
}

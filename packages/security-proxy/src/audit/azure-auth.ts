/** An Entra ID app registration: client credentials. */
export interface AzureClientCredentials {
  tenantId: string;
  clientId: string;
  clientSecret: string;
}

const IMDS_TOKEN_URL = "http://169.254.169.254/metadata/identity/oauth2/token";
const REQUEST_TIMEOUT_MS = 10_000;
/** Refresh a minute early so a token never expires between fetch and use. */
const EXPIRY_MARGIN_MS = 60_000;

/** Entra ID refused the credentials: retrying will not help. */
export class AzureAuthError extends Error {}

/**
 * Entra ID access tokens for an Azure resource: client credentials of an app
 * registration or, without them, the managed identity from the instance
 * metadata service (Azure VMs, AKS, Container Apps). Cached until a minute
 * before expiry.
 */
export class AzureTokenSource {
  private cached: { token: string; expiresAt: number } | null = null;
  private pending: Promise<string> | null = null;

  constructor(
    /** The resource, e.g. https://monitor.azure.com */
    private readonly resource: string,
    private readonly credentials: AzureClientCredentials | undefined,
    /** A user-assigned managed identity's client ID; unset is the system-assigned one. */
    private readonly managedIdentityClientId: string | undefined,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async token(): Promise<string> {
    if (this.cached && Date.now() < this.cached.expiresAt) return this.cached.token;
    this.pending ??= this.fetchToken().finally(() => (this.pending = null));
    return this.pending;
  }

  /** The API refused the token (401): fetch a new one next time. */
  invalidate(): void {
    this.cached = null;
  }

  private async fetchToken(): Promise<string> {
    const response = this.credentials ? await this.clientCredentials(this.credentials) : await this.managedIdentity();
    const body = (await response.json().catch(() => ({}))) as { access_token?: string; expires_in?: number | string; error?: string; error_description?: string };
    if (!response.ok || !body.access_token) {
      const detail = body.error_description?.split(/\r?\n/)[0] ?? body.error ?? `HTTP ${response.status}`;
      if (response.status === 400 || response.status === 401 || response.status === 403) throw new AzureAuthError(`Entra ID token request refused: ${detail}`);
      throw new Error(`Entra ID token request failed: ${detail}`);
    }
    // IMDS returns expires_in as a string
    this.cached = { token: body.access_token, expiresAt: Date.now() + Number(body.expires_in ?? 3600) * 1000 - EXPIRY_MARGIN_MS };
    return body.access_token;
  }

  private clientCredentials(credentials: AzureClientCredentials): Promise<Response> {
    return this.fetchImpl(`https://login.microsoftonline.com/${encodeURIComponent(credentials.tenantId)}/oauth2/v2.0/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: credentials.clientId,
        client_secret: credentials.clientSecret,
        // The v2 endpoint takes the resource as a scope: <resource>/.default
        scope: `${this.resource.replace(/\/$/, "")}//.default`,
      }).toString(),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  }

  private managedIdentity(): Promise<Response> {
    const params = new URLSearchParams({ "api-version": "2018-02-01", resource: this.resource, ...(this.managedIdentityClientId ? { client_id: this.managedIdentityClientId } : {}) });
    return this.fetchImpl(`${IMDS_TOKEN_URL}?${params.toString()}`, { headers: { metadata: "true" }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  }
}

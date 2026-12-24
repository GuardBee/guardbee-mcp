import type { TrustedRoot } from "@sigstore/protobuf-specs";
import { getTrustedRoot as fetchTrustedRoot } from "@sigstore/tuf";

/**
 * The Sigstore TUF client. scripts/bundle-tuf.mjs replaces the compiled form
 * of this file with the client's own code, so users do not install it: it
 * declares support only for the newest Node.js releases and npm warns about
 * that on every install, although it runs on the versions we support.
 */
export const getTrustedRoot: (options: { cachePath: string; forceCache: boolean }) => Promise<TrustedRoot> = fetchTrustedRoot;

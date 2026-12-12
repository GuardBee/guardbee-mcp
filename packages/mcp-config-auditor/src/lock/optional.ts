/**
 * The packages `lock` and `lock verify` load only when a check needs them.
 * They are optional peer dependencies of this package, so a plain install
 * for `discover` and `audit` does not carry them.
 */

export const SIGSTORE_PACKAGES = ["@sigstore/bundle", "@sigstore/protobuf-specs", "@sigstore/tuf", "@sigstore/verify"] as const;
export const RUG_PULL_PACKAGE = "@guardbee/mcp-rug-pull-detector";

/** Words that start the reason of a signature check that could not run, whatever the cause. */
export const SIGNATURE_CHECK_PREFIX = "signature checks need ";

/** An optional package is not installed and a check needs it. The command exits 2 and prints the message. */
export class MissingOptionalError extends Error {
  constructor(
    message: string,
    readonly packages: readonly string[],
  ) {
    super(message);
    this.name = "MissingOptionalError";
  }
}

/** True for the error Node.js throws when a package cannot be found, in an ES module or a CommonJS import. */
export function isModuleNotFound(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code;
  return code === "ERR_MODULE_NOT_FOUND" || code === "MODULE_NOT_FOUND";
}

export function missingSigstoreMessage(): string {
  return `${SIGNATURE_CHECK_PREFIX}the Sigstore packages, which are not installed: ${SIGSTORE_PACKAGES.join(", ")}. Install them with: npm install ${SIGSTORE_PACKAGES.join(" ")}`;
}

export function missingRugPullMessage(): string {
  return `Live listing needs ${RUG_PULL_PACKAGE}, which is not installed. Install it with: npm install ${RUG_PULL_PACKAGE}. To lock without starting servers, run with --live=off.`;
}

type RugPull = typeof import("@guardbee/mcp-rug-pull-detector");

/** Loads the listing client, or throws `MissingOptionalError` when its package is not installed. */
export async function loadRugPull(): Promise<RugPull> {
  try {
    return await import("@guardbee/mcp-rug-pull-detector");
  } catch (err) {
    if (isModuleNotFound(err) && String((err as Error).message).includes(RUG_PULL_PACKAGE)) throw new MissingOptionalError(missingRugPullMessage(), [RUG_PULL_PACKAGE]);
    throw err;
  }
}

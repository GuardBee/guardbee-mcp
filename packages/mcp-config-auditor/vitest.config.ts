import { fileURLToPath } from "node:url";
import { createVitestConfig } from "../../vitest.shared";

// Vite replaces an optional peer dependency that is a workspace link with an empty stub, so the tests resolve the listing client by its path
export default createVitestConfig({
  resolve: { alias: { "@guardbee/mcp-rug-pull-detector": fileURLToPath(new URL("../rug-pull-detector/dist/index.js", import.meta.url)) } },
});

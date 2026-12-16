import { createVitestConfig } from "../../vitest.shared";

// Starts the gateway and an MCP server as real processes
export default createVitestConfig({ test: { testTimeout: 120_000 } });

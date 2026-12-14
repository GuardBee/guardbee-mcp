import { describe, it, expect } from "vitest";
import { scanText } from "../scanner.js";

const AWS = "AKIACWZ3CLGY2QN8Y13Y";
const GH1 = "ghp_NU7ehiHZlgqy6Zmj62PbR47GRUbn3k8mXjVG";
const GH2 = "ghp_Qw3rTy7uIoP9aSdF1gHjK5lZxC2vBnM4qWeR";

describe("context line", () => {
  it("hides the same secret written twice on a line", () => {
    const findings = scanText(`export AWS_ACCESS_KEY_ID=${AWS}; echo ${AWS}`);
    expect(findings.length).toBeGreaterThan(0);
    for (const f of findings) expect(f.context).not.toContain(AWS);
  });

  it("hides a second secret on the same line", () => {
    const findings = scanText(`tokens: ${GH1} ${GH2}`);
    expect(findings).toHaveLength(2);
    for (const f of findings) {
      expect(f.context).not.toContain(GH1);
      expect(f.context).not.toContain(GH2);
    }
  });

  it("hides a reported secret where it shows up again on another finding's line", () => {
    const findings = scanText(`a=${GH1}\nb=${GH2} # was ${GH1}`);
    for (const f of findings) expect(f.context).not.toContain(GH1);
  });

  it("hides the first line of a secret that spans lines", () => {
    const key = ["-----BEGIN RSA PRIVATE KEY-----", "MIIEowIBAAKCAQEAu1SU1LfVLPHCozMxH2Mo4lgOEePzNm0tRgeLezV6ffAt0gun", "-----END RSA PRIVATE KEY-----"].join("\n");
    const findings = scanText(key);
    expect(findings.length).toBeGreaterThan(0);
    for (const f of findings) expect(f.context).not.toContain("MIIEowIBAAKCAQEAu1SU1LfVLPHCozMxH2Mo4lgOEePzNm0tRgeLezV6ffAt0gun");
  });
});

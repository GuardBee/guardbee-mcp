import { describe, expect, it } from "vitest";
import {
  canonicalJson,
  canonicalize,
  hashPromptDefinition,
  hashResourceDefinition,
  hashResourceTemplate,
  hashToolDefinition,
  promptSnapshot,
  resourceSnapshot,
  resourceTemplateSnapshot,
  toolSnapshot,
} from "../tool-hash.js";

describe("canonicalize", () => {
  it("sorts object keys at every depth and keeps array order", () => {
    const value = { b: 1, a: { d: [3, { z: 1, y: 2 }], c: null } };
    expect(JSON.stringify(canonicalize(value))).toBe('{"a":{"c":null,"d":[3,{"y":2,"z":1}]},"b":1}');
    expect(canonicalJson(value)).toBe(JSON.stringify(canonicalize(value)));
  });

  it("leaves scalars as they are", () => {
    expect(canonicalize("x")).toBe("x");
    expect(canonicalize(0)).toBe(0);
    expect(canonicalize(null)).toBeNull();
  });
});

// Fixed values: a change here changes every stored pin, baseline and lock file
describe("definition hashes", () => {
  it("hashes a tool as pins and rug-pull baselines always have", () => {
    expect(hashToolDefinition({ name: "echo", description: "Echo text.", inputSchema: { type: "object", properties: { text: { type: "string" } } } })).toBe(
      "45392c56435e52111dffb6f1c0e051174181d5802d08260a88236d52ed1d67bc",
    );
  });

  it("hashes a prompt over name, title, description and arguments", () => {
    const prompt = { name: "summarize", title: "Summarize", description: "Summarize a document.", arguments: [{ name: "uri", required: true }] };
    expect(hashPromptDefinition(prompt)).toBe("b6081255f3b158f0fe7a52b309ecd448b9456237762756467a0440509a5a6056");
    expect(hashPromptDefinition({ name: "p" })).toBe("291be15e90e5621b9aebcb4ac6a4ca30715abf8975e9e17c68267c9a3b6f21bd");
  });

  it("hashes a resource template and a resource", () => {
    expect(hashResourceTemplate({ uriTemplate: "file:///{path}", name: "file", mimeType: "text/plain" })).toBe("cd714fb3dd14ebcffeb4abead811503056be80b26fd7706dcb27244eb743bd36");
    expect(hashResourceDefinition({ uri: "file:///README.md", name: "readme", description: "The README", mimeType: "text/markdown" })).toBe(
      "530fe26520eb271a12ba27a2c7dac0b6c44115341d89dd8b4f8365754abf9c5e",
    );
  });

  it("gives the same hash whatever the key order of a schema or argument", () => {
    const a = { name: "t", inputSchema: { type: "object", properties: { b: { type: "string" }, a: { type: "number" } }, required: ["a"] } };
    const b = { inputSchema: { required: ["a"], properties: { a: { type: "number" }, b: { type: "string" } }, type: "object" }, name: "t" };
    expect(hashToolDefinition(a)).toBe(hashToolDefinition(b));
    expect(hashPromptDefinition({ name: "p", arguments: [{ name: "x", required: true }] })).toBe(hashPromptDefinition({ arguments: [{ required: true, name: "x" }], name: "p" }));
  });

  it("changes when a single field changes, and with the order of prompt arguments", () => {
    const prompt = { name: "p", arguments: [{ name: "a" }, { name: "b" }] };
    expect(hashPromptDefinition({ ...prompt, title: "P" })).not.toBe(hashPromptDefinition(prompt));
    expect(hashPromptDefinition({ ...prompt, arguments: [{ name: "b" }, { name: "a" }] })).not.toBe(hashPromptDefinition(prompt));
    const template = { uriTemplate: "db://{table}", name: "table" };
    expect(hashResourceTemplate({ ...template, mimeType: "application/json" })).not.toBe(hashResourceTemplate(template));
    expect(hashResourceDefinition({ uri: "db://a", description: "A" })).not.toBe(hashResourceDefinition({ uri: "db://a", description: "B" }));
  });

  it("keeps the kinds apart: a prompt and a template with the same text do not collide", () => {
    expect(hashPromptDefinition({ name: "x" })).not.toBe(hashToolDefinition({ name: "x" }));
    expect(hashResourceTemplate({ uriTemplate: "x" })).not.toBe(hashResourceDefinition({ uri: "x" }));
  });
});

describe("snapshots", () => {
  it("keep only the hashed fields and leave absent ones out", () => {
    const listed = { name: "p", description: "d", arguments: [], icons: [{ src: "x" }], _meta: { a: 1 } };
    expect(promptSnapshot(listed)).toEqual({ name: "p", description: "d", arguments: [] });
    const template = { uriTemplate: "u/{x}", annotations: {} };
    const resource = { uri: "u", name: "n", size: 3 };
    const tool = { name: "t", title: "T" };
    expect(resourceTemplateSnapshot(template)).toEqual({ uriTemplate: "u/{x}" });
    expect(resourceSnapshot(resource)).toEqual({ uri: "u", name: "n" });
    expect(toolSnapshot(tool)).toEqual({ name: "t" });
  });

  it("hash the same as the definition they come from", () => {
    const prompt = { name: "p", title: "t", extra: 1 };
    expect(hashPromptDefinition(promptSnapshot(prompt))).toBe(hashPromptDefinition(prompt));
    const resource = { uri: "u", mimeType: "text/plain" };
    expect(hashResourceDefinition(resourceSnapshot(resource))).toBe(hashResourceDefinition(resource));
  });
});

// @vitest-environment node
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

import { ModuleKind, ScriptTarget, transpileModule } from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";

import { devFail, devWarn } from "@utils/devDiagnostics";

const MESSAGE = "a consumer mistake";

// Vitest runs in Node, where `process` always exists. A consumer's dev server
// replaces the text `process.env.NODE_ENV` and serves the rest to a page that has
// no `process`, so this does the same and runs the result without one.
const compileForDevServer = () => {
  const source = readFileSync(new URL("../devDiagnostics.ts", import.meta.url), "utf8");
  const { outputText } = transpileModule(source, {
    compilerOptions: { module: ModuleKind.CommonJS, target: ScriptTarget.ES2022 }
  });
  return outputText.replaceAll("process.env.NODE_ENV", JSON.stringify("development"));
};

describe("the development gate in a browser, which has no `process`", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("reports once a bundler has replaced process.env.NODE_ENV", () => {
    const error = vi.fn();

    runInNewContext(`${compileForDevServer()}; exports.devWarn(MESSAGE)`, {
      console: { error },
      exports: {},
      MESSAGE
    });

    expect(error).toHaveBeenCalledWith(expect.stringContaining(MESSAGE));
  });

  it("stays silent instead of throwing when nothing replaced it", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("process", undefined);

    expect(() => devWarn(MESSAGE)).not.toThrow();
    expect(error).not.toHaveBeenCalled();
  });
});

describe("devFail", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("throws at the call site in development, and lets production carry on", () => {
    expect(() => devFail(MESSAGE)).toThrow(MESSAGE);

    vi.stubEnv("NODE_ENV", "production");
    expect(() => devFail(MESSAGE)).not.toThrow();
  });
});

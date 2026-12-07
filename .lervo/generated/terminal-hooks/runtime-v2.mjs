#!/usr/bin/env node
// Lervo terminal hook launcher (ADR-0539, ADR-0708). It runs the launcher the installed Lervo
// keeps in this host's private runtime store; change it only with the hook contract.
import { writeSync } from "node:fs";
import { lstat, realpath, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const posix = process.platform !== "win32";
const store = posix
  ? resolve(homedir(), ".lervo/terminal-hooks")
  : resolve(
      process.env.LOCALAPPDATA || resolve(homedir(), "AppData/Local"),
      "Lervo/terminal-hooks",
    );
const launcher = resolve(store, "launcher.mjs");
const owned = (stat) =>
  !stat.isSymbolicLink() && (!posix || (stat.uid === process.getuid() && !(stat.mode & 0o022)));
async function trusted() {
  if (posix) {
    const within = relative(await realpath(homedir()), await realpath(resolve(store, "..")));
    if (within === ".." || within.startsWith(`..${sep}`) || within.startsWith(sep)) return false;
  }
  const directory = await lstat(store);
  const file = await lstat(launcher);
  return (
    directory.isDirectory() && owned(directory) && file.isFile() && owned(file) && file.size <= 65536
  );
}
async function unavailable() {
  const temporary = resolve(store, `.unavailable-${process.pid}.tmp`);
  try {
    const directory = await lstat(store);
    if (!directory.isDirectory() || !owned(directory)) return;
    await writeFile(temporary, '{"schemaVersion":1,"code":"hook_runtime_unavailable"}\n', {
      mode: 0o600,
      flag: "wx",
    });
    await rename(temporary, resolve(store, "unavailable.json"));
  } catch {
  } finally {
    await rm(temporary, { force: true }).catch(() => undefined);
  }
}
// An unanswered claim refuses the write (ADR-0652).
let decided = false;
if (process.argv.includes("--claim"))
  process.on("exit", (code) => {
    if (code ? code === 2 : decided) return;
    process.exitCode = 2;
    writeSync(2, "Lervo could not check this write; retry it.\n");
  });
let state;
try {
  state = (await trusted()) ? "run" : "integrity";
} catch (error) {
  state = error.code === "ENOENT" ? "unavailable" : "integrity";
}
// Only the host launcher itself going missing is unavailable; an error from inside it surfaces.
let entry;
if (state === "run")
  try {
    entry = pathToFileURL(await realpath(launcher)).href;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    state = "unavailable";
  }
if (entry !== undefined)
  try {
    decided = true;
    await import(entry);
  } catch (error) {
    decided = false;
    if (error.code !== "ERR_MODULE_NOT_FOUND" || error.url !== entry) throw error;
    state = "unavailable";
  }
if (state === "unavailable") await unavailable();
if (state === "integrity") {
  process.stderr.write("Lervo terminal hook runtime integrity verification failed.\n");
  process.exitCode = 2;
}

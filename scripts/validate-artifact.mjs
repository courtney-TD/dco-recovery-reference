import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const workerPath = resolve(projectRoot, "dist/server/index.js");
const manifestPath = resolve(projectRoot, "dist/.openai/hosting.json");

const [source, manifest] = await Promise.all([
  readFile(workerPath, "utf8"),
  readFile(manifestPath, "utf8"),
]);
JSON.parse(manifest);

// A data URL forces ESM parsing even though the generated output has no package.json.
const moduleUrl = `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const workerModule = await import(moduleUrl);
assert.equal(
  typeof workerModule.default?.fetch,
  "function",
  `${pathToFileURL(workerPath)} must export default.fetch`,
);

console.log("Artifact is valid ESM and exports default.fetch");

// The Worker serves the browser bundle as text, so importing the Worker alone
// cannot catch JavaScript parser errors that prevent the terminal from starting.
const terminalResponse = await workerModule.default.fetch(new Request('https://artifact.test/terminal.js'), {});
assert.equal(terminalResponse.status, 200, 'The artifact must serve the terminal script');
const { Script } = await import('node:vm');
new Script(await terminalResponse.text(), { filename: '/terminal.js' });
console.log('Browser terminal script parses successfully');

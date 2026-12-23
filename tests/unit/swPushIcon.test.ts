import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Runs the real service worker against stand-ins for the browser and Serwist.
const loadWorker = () => {
  const handlers: Record<string, (event: unknown) => void> = {};
  const shown: { title: string; options: NotificationOptions }[] = [];
  const self = {
    location: { origin: "https://grace.b1.church" },
    addEventListener: (type: string, handler: (event: unknown) => void) => { handlers[type] = handler; },
    clients: { matchAll: async () => [] },
    registration: { showNotification: async (title: string, options: NotificationOptions) => { shown.push({ title, options }); } }
  };
  const modules: Record<string, unknown> = {
    serwist: { Serwist: class { addEventListeners() { } setCatchHandler() { } } },
    "./swCaching": { mobileRuntimeCaching: [], isMobilePath: () => false }
  };
  const { outputText } = ts.transpileModule(readFileSync("src/app/sw.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  vm.runInNewContext(outputText, { self, exports: {}, require: (name: string) => modules[name], navigator: {}, console, URL });
  return { handlers, shown };
};

it("shows the church's icon on a push notification", async () => {
  const { handlers, shown } = loadWorker();
  let done: Promise<unknown> = Promise.resolve();
  handlers.push({ data: { json: () => ({ title: "Grace", body: "Hello" }) }, waitUntil: (work: Promise<unknown>) => { done = work; } });
  await done;
  assert.equal(shown.length, 1);
  assert.equal(shown[0].title, "Grace");
  assert.equal(shown[0].options.icon, "/mobile/icon/192");
});

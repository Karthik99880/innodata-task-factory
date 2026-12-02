// Vitest reporter that records every test as "<project>::<file>::<fullName>" with its state.
// The built-in JSON reporter has no project field, and zod's compile-mode project re-runs
// the zod suite, so file + name alone is not unique.
import { writeFileSync } from "node:fs";
import { relative } from "node:path";

export default class ProjectJsonReporter {
  onInit(vitest) {
    this.root = vitest.config.root;
  }

  onTestRunEnd(testModules, unhandledErrors, reason) {
    const out = process.env.VITEST_RESULTS_PATH;
    if (!out) return;
    const modules = [];
    const tests = [];
    for (const mod of testModules) {
      const project = mod.project.name;
      const file = relative(this.root, mod.moduleId);
      modules.push({ project, file, state: mod.state(), errors: mod.errors().map((e) => String(e.message).slice(0, 500)) });
      for (const test of mod.children.allTests()) {
        tests.push({ id: `${project}::${file}::${test.fullName}`, state: test.result().state });
      }
    }
    writeFileSync(
      out,
      JSON.stringify({ reason, unhandledErrors: unhandledErrors.map((e) => String(e.message).slice(0, 500)), modules, tests })
    );
  }
}

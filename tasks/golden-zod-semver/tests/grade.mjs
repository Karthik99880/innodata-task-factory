// reward = 0 if any p2p test is not passed or vitest reported unhandled errors, else passed f2p / total f2p.
// A test ID reported more than once counts as passed only if every occurrence passed.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const [resultsPath, f2pPath, p2pPath, rewardPath, gradingPath] = process.argv.slice(2);
const f2p = JSON.parse(readFileSync(f2pPath, "utf8"));
const p2p = JSON.parse(readFileSync(p2pPath, "utf8"));

const status = new Map();
let results = { tests: [], modules: [], unhandledErrors: ["no results file: vitest did not finish"] };
if (existsSync(resultsPath)) results = JSON.parse(readFileSync(resultsPath, "utf8"));
for (const { id, state } of results.tests) {
  const ok = state === "passed";
  status.set(id, status.has(id) ? status.get(id) && ok : ok);
}

const passed = (id) => status.get(id) === true;
const p2pFailed = p2p.filter((id) => !passed(id));
const f2pPassed = f2p.filter(passed);
const unhandled = results.unhandledErrors ?? [];
const reward = p2pFailed.length > 0 || f2p.length === 0 || unhandled.length > 0 ? 0 : f2pPassed.length / f2p.length;

writeFileSync(rewardPath, `${Number.isInteger(reward) ? reward.toFixed(1) : reward}\n`);
writeFileSync(
  gradingPath,
  JSON.stringify(
    {
      reward,
      fail_to_pass: { total: f2p.length, passed: f2pPassed.length, failed: f2p.filter((id) => !passed(id)) },
      pass_to_pass: { total: p2p.length, failed_count: p2pFailed.length, failed: p2pFailed.slice(0, 200) },
      tests_reported: results.tests.length,
      failed_modules: results.modules.filter((m) => m.state === "failed"),
      unhandled_errors: unhandled,
    },
    null,
    2
  )
);
console.log(
  `reward=${reward} f2p=${f2pPassed.length}/${f2p.length} p2p_failed=${p2pFailed.length}/${p2p.length} reported=${results.tests.length}`
);

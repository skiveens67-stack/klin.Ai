import {evaluateMediumBrain} from "../experiments/klin-medium-brain-evaluation.mjs";
const report=await evaluateMediumBrain();
console.log(JSON.stringify(report,null,2));
if(!report.probesPassed)process.exitCode=1;
// Even a passing smoke report is not a release approval or proof of general intelligence.

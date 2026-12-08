// Deliberately synthetic; no customer data and no provider fallback.
import {askLocalBrain} from "../lib/klin-local-brain.ts";
const start=performance.now();
const result=await askLocalBrain([{role:"system",content:"Reply with only the requested integer."},{role:"user",content:"What is 17 plus 25?"}]);
if(result.state!=="ready"){console.error("Local brain smoke:",result.state);process.exitCode=1;}
else if(result.text.trim()!=="42"){console.error("Local brain smoke: unexpected answer");process.exitCode=1;}
else console.log(JSON.stringify({synthetic:true,passed:true,elapsedMs:Math.round(performance.now()-start)}));

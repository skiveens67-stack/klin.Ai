import {setTimeout as pause} from "node:timers/promises";

// Publish the first visible chunk as soon as it is available. Subsequent updates
// stay serialized and paced so a token burst cannot flood the relay.
export async function publishLabProgress({firstChunk,signal,publish,intervalMs=2000}:{
 firstChunk:Promise<void>; signal:AbortSignal; publish:()=>Promise<boolean>; intervalMs?:number;
}) {
 try {
  await Promise.race([firstChunk,pause(intervalMs,undefined,{signal})]);
  while (!signal.aborted) {
   if (!(await publish())) return false;
   await pause(intervalMs,undefined,{signal});
  }
 } catch (error) {
  if (!signal.aborted) throw error;
 }
 return true;
}

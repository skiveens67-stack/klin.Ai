// Pure task-control policy. Call with authoritative server time, verified owner,
// and persisted state. Durable worker cancellation and atomic writes are required separately.
export const MAX_TASK_MS=72*60*60*1000;
const time=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const id=(s:unknown):s is string=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
export type TaskDeadline={taskId:string;owner:string;startedAt:number;deadline:number;revision:number;state:"running"|"paused"|"expired"|"cancelled"|"completed";extensions:readonly string[]};
export function createTaskDeadline(taskId:string,owner:string,now:number,durationMs:number):TaskDeadline{
 if(!id(taskId)||!id(owner)||!time(now)||!time(durationMs)||durationMs<60000||durationMs>MAX_TASK_MS||!time(now+MAX_TASK_MS))throw Error("Invalid task deadline");
 return {taskId,owner,startedAt:now,deadline:now+durationMs,revision:1,state:"running",extensions:[]};
}
function valid(t:TaskDeadline,now:number){
 return t&&id(t.taskId)&&id(t.owner)&&time(t.startedAt)&&time(t.deadline)&&time(t.startedAt+MAX_TASK_MS)&&t.deadline>t.startedAt&&t.deadline<=t.startedAt+MAX_TASK_MS&&time(t.revision)&&t.revision>=1&&time(now)&&now>=t.startedAt&&Array.isArray(t.extensions)&&t.extensions.length<=100&&["running","paused","expired","cancelled","completed"].includes(t.state);
}
export function remainingTaskTime(t:TaskDeadline,now:number){if(!valid(t,now))throw Error("Invalid task clock or record");return Math.max(0,t.deadline-now);}
export function refreshTaskDeadline(t:TaskDeadline,now:number):TaskDeadline{
 const remaining=remainingTaskTime(t,now);
 if(remaining===0&&(t.state==="running"||t.state==="paused"))return {...t,state:"expired",revision:t.revision+1};
 return t;
}
export function mayDispatchTask(t:TaskDeadline,now:number,stepBoundMs:number,reserveMs:number,leaseRevision:number){
 if(!valid(t,now)||!time(stepBoundMs)||stepBoundMs===0||!time(reserveMs)||!time(stepBoundMs+reserveMs)||t.state!=="running"||leaseRevision!==t.revision)return false;
 return now<t.deadline&&stepBoundMs+reserveMs<=t.deadline-now;
}
export function mayCommitTask(t:TaskDeadline,now:number,leaseRevision:number){
 return valid(t,now)&&t.state==="running"&&leaseRevision===t.revision&&now<t.deadline;
}
export function transitionTask(t:TaskDeadline,authenticatedOwner:string,action:"pause"|"resume"|"cancel"|"complete",now:number):TaskDeadline|null{
 if(!valid(t,now)||t.owner!==authenticatedOwner)return null;
 const current=refreshTaskDeadline(t,now);
 if(current.state!=="running"&&current.state!=="paused")return current;
 if(action==="pause"&&current.state==="running")return {...current,state:"paused",revision:current.revision+1};
 if(action==="resume"&&current.state==="paused")return {...current,state:"running",revision:current.revision+1};
 if(action==="cancel")return {...current,state:"cancelled",revision:current.revision+1};
 if(action==="complete"&&current.state==="running")return {...current,state:"completed",revision:current.revision+1};
 return null;
}
// Approval must be authenticated, single-use, durably recorded and bound to task,
// revision, exact requested extension, and the Gem budget by the server.
export type DeadlineApproval={id:string;taskId:string;owner:string;revision:number;additionalMs:number;approvedAt:number;expiresAt:number};
export function extendTaskDeadline(t:TaskDeadline,authenticatedOwner:string,approval:DeadlineApproval,now:number):TaskDeadline|null{
 if(!valid(t,now)||!approval||authenticatedOwner!==t.owner||approval.owner!==t.owner||approval.taskId!==t.taskId||approval.revision!==t.revision||!id(approval.id)||t.extensions.includes(approval.id)||t.extensions.length>=100||!time(approval.additionalMs)||approval.additionalMs<60000||!time(approval.approvedAt)||!time(approval.expiresAt)||approval.approvedAt<t.startedAt||approval.approvedAt>now||now>=approval.expiresAt||approval.expiresAt-approval.approvedAt>300000||t.state==="cancelled"||t.state==="completed")return null;
 const deadline=Math.max(approval.approvedAt,t.deadline)+approval.additionalMs;
 if(!time(deadline)||deadline<=now||deadline>t.startedAt+MAX_TASK_MS)return null;
 return {...t,deadline,state:"paused",revision:t.revision+1,extensions:[...t.extensions,approval.id]};
}

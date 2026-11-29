/** Server-configured model selection. This module has no provider credentials. */
export type BrainTask="general"|"coding"|"analysis"|"complex";
export type BrainModels={general:string;coding?:string;analysis?:string;complex?:string;review?:string};
export function classifyBrainTask(prompt:string):BrainTask{
 const p=prompt.trim().toLowerCase().slice(0,20000);
 if(/\b(architecture|complex|multi[- ]step|deep research|compare.{0,60}trade[- ]?offs|prove|derive|audit|design a system)\b/.test(p))return "complex";
 if(/\b(code|coding|programming|debug|typescript|javascript|python|react|next\.js|sql|api|build.{0,35}(app|website|game)|repository|compile|bug|refactor)\b/.test(p))return "coding";
 if(/\b(analy[sz]e|analysis|compare|evaluate|critique|forecast|statistics|reasoning|calculate|math|logic|pros and cons)\b/.test(p))return "analysis";
 return "general";
}
export function chooseBrainModels(prompt:string,models:BrainModels,reviewEnabled=false){
 const task=classifyBrainTask(prompt);
 const primary=models[task]||models.general;
 // Fallback never changes credentials or uses a model not approved in server configuration.
 const fallback=primary!==models.general?models.general:undefined;
 const review=reviewEnabled&&task==="complex"&&models.review&&models.review!==primary?models.review:undefined;
 return {task,primary,fallback,review};
}

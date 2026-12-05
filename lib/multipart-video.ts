// Scene planning only. Paid provider dispatch and publication are separate from this pure function.
export function planVideo(seconds:number,clipLimit:number){
 if(!Number.isInteger(seconds)||seconds<3||seconds>180||!Number.isInteger(clipLimit)||clipLimit<3||clipLimit>15)throw Error("Invalid video length");
 const count=Math.ceil(seconds/clipLimit),base=Math.floor(seconds/count),extra=seconds%count;
 if(base<3)throw Error("Unsupported clip length");
 let start=0;return Array.from({length:count},(_,i)=>{const duration=base+(i<extra?1:0),scene={part:i+1,file:"part-"+String(i+1).padStart(2,"0")+".mp4",seconds:duration,startSeconds:start,endSeconds:start+duration};start+=duration;return scene;});
}
export function adGenerationAllowed(paymentState:string,reviewState:string,verifiedReceipt:boolean,runtimeReady:boolean){return paymentState==="paid"&&reviewState==="approved"&&verifiedReceipt===true&&runtimeReady===true;}

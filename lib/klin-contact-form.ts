// Fixed destinations only. User input is untrusted and is never a recipient or HTML instruction.
export const CONTACT_TYPES=["support","report","feedback","partnership","other"] as const;
export type ContactType=typeof CONTACT_TYPES[number];
export const CONTACT_LABELS:Record<ContactType,string>={support:"Support",report:"Report a problem",feedback:"Feedback",partnership:"Partnership",other:"Other"};
export function contactType(v:unknown):ContactType{return CONTACT_TYPES.some(t=>t===v)?v as ContactType:"support"}
export type ContactMessage={type:ContactType;name:string;email:string;subject:string;message:string;requestId?:string};
type Result={kind:"invalid";error:string}|{kind:"bot"}|{kind:"valid";message:ContactMessage};
const invalid=(error:string):Result=>({kind:"invalid",error});
export function parseSupportMessage(value:unknown):Result{
 if(!value||typeof value!=="object"||Array.isArray(value))return invalid("Invalid support request.");
 const x=value as Record<string,unknown>;
 if(Object.keys(x).some(k=>!["type","name","email","subject","message","website","requestId"].includes(k)))return invalid("Unexpected support request field.");
 if(typeof x.website==="string"&&x.website.trim())return {kind:"bot"};
 const type=x.type===undefined?"support":x.type;
 if(!CONTACT_TYPES.some(t=>t===type))return invalid("Choose a contact category.");
 const line=(v:unknown,min:number,max:number)=>typeof v==="string"&&v.trim().length>=min&&v.trim().length<=max&&!/[\r\n\u0000-\u001f]/.test(v)?v.trim():"";
 const name=line(x.name,2,100),email=line(x.email,3,254).toLowerCase(),subject=line(x.subject,3,140);
 const message=typeof x.message==="string"?x.message.trim():"";
 if(!name||!email||! /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i.test(email)||!subject||message.length<10||message.length>5000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(message))return invalid("Enter your name, a valid email, a subject and a message of 10–5,000 characters.");
 if(x.requestId!==undefined&&(typeof x.requestId!=="string"||! /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x.requestId)))return invalid("Invalid request reference.");
 return {kind:"valid",message:{type:type as ContactType,name,email,subject,message,...(typeof x.requestId==="string"?{requestId:x.requestId}:{})}};
}
const escapeHtml=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]??c));
export async function sendSupportMessage(m:ContactMessage,env:Record<string,string|undefined>,send:typeof fetch=fetch){
 const fail=(status:number,error:string)=>({status,body:{sent:false,error}});
 if(!env.RESEND_API_KEY)return fail(503,"Klin messaging is temporarily unavailable. Your message has not been sent.");
 const category=CONTACT_LABELS[m.type];
 const to=m.type==="partnership"?(env.KLIN_PARTNERSHIP_EMAIL||"partnerships@klin.help"):(env.KLIN_SUPPORT_EMAIL||"support@klin.help");
 const from=env.KLIN_SUPPORT_FROM||env.KLIN_EMAIL_FROM||"Klin Support <no-reply@klin.website>";
 const text="New Klin "+category+" request\nName: "+m.name+"\nReply email (provided, not verified): "+m.email+"\nSubject: "+m.subject+"\n\n"+m.message;
 try{
  const r=await send("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+env.RESEND_API_KEY,"Content-Type":"application/json","Idempotency-Key":"klin-contact-"+(m.requestId??crypto.randomUUID())},body:JSON.stringify({from,to:[to],reply_to:[m.email],subject:"[Klin "+category+"] "+m.subject,text,html:"<div style='font-family:Arial,sans-serif;white-space:pre-wrap'>"+escapeHtml(text)+"</div>"}),signal:AbortSignal.timeout(12000),redirect:"error",cache:"no-store"});
  if(!r.ok)return fail(502,"Klin could not send your message. Please try again.");
  const data=await r.json() as {id?:unknown};
  if(typeof data.id!=="string"||!data.id)return fail(502,"Delivery acceptance could not be confirmed. Please retry.");
  return {status:200,body:{sent:true,message:"Your message was accepted for delivery to the Klin team. Replies can arrive at the email address you provided.",reference:m.requestId??null}};
 }catch{return fail(503,"Delivery could not be confirmed. Your message is still here; please retry.")}
}

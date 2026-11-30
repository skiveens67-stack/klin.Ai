export type MessageDraft={channel:"sms"|"email";to:string;subject:string;text:string};
export function parseMessageDraft(input:string):MessageDraft|null{
 const s=input.trim();if(!/^(?:please\s+)?(?:send|text|message|email)\b/i.test(s)||s.length>6000)return null;
 const address=s.match(/[a-zA-Z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
 const number=s.match(/(?:\+\d{1,3}[ -]?)?(?:\(\d{3}\)|\d{3})[ -]?\d{3}[ -]?\d{4}\b|\+\d{8,15}\b/);
 if(!address&&!number)return null;
 const match=address??number!;const to=address?match[0]:match[0].replace(/[^+\d]/g,"");const tail=s.slice((match.index??0)+match[0].length).trim();
 const text=tail.replace(/^[\s,:-]*(?:saying|say|that|with (?:the )?message|the message|message|and tell them|tell them|to say)\s*[:,-]?\s*/i,"").replace(/^[:\s]+/,"").trim();
 return {channel:address?"email":"sms",to,subject:"",text:text.replace(/^["“]|["”]$/g,"").slice(0,5000)};
}

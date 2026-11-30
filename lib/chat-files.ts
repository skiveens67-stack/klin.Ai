export const CHAT_FILE_BUCKET="klin-chat-files";
export const CHAT_FILE_MAX=25*1024*1024;
export const CHAT_FILE_COUNT=5;
const types:Record<string,string>={jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",gif:"image/gif",mp4:"video/mp4",webm:"video/webm",mp3:"audio/mpeg",wav:"audio/wav",m4a:"audio/mp4",pdf:"application/pdf",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",pptx:"application/vnd.openxmlformats-officedocument.presentationml.presentation",zip:"application/zip",apk:"application/vnd.android.package-archive",aab:"application/octet-stream",ipa:"application/octet-stream",txt:"text/plain",md:"text/plain",csv:"text/csv",json:"application/json",js:"text/plain",jsx:"text/plain",ts:"text/plain",tsx:"text/plain",py:"text/plain",html:"text/plain",css:"text/plain",xml:"text/plain",yaml:"text/plain",yml:"text/plain",java:"text/plain",kt:"text/plain",swift:"text/plain",sql:"text/plain",c:"text/plain",cpp:"text/plain",cs:"text/plain",go:"text/plain",rs:"text/plain",rb:"text/plain",php:"text/plain",log:"text/plain"};
export const CHAT_FILE_ACCEPT=Object.keys(types).map(x=>"."+x).join(",");
export function fileMime(name:string){const ext=name.toLowerCase().split(".").pop()||"";return Object.prototype.hasOwnProperty.call(types,ext)?types[ext]:null;}
export function cleanFileName(name:string){return name.replace(/[\x00-\x1f\x7f/\\]/g,"_").trim().slice(0,180);}
export function validFileId(x:unknown):x is string{return typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);}
export type ChatAttachment={id:string;name:string;mime:string;size_bytes:number};
export function isTextFile(mime:string){return ["text/plain","text/csv","application/json"].includes(mime);}

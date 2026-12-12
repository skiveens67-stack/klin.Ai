"use client";
import {companionActionLabel} from "@/lib/klin-companion-motion";
import {replyReaction,draftParts,composeDraft,atLatest,resizeFollowAction} from "@/lib/klin-chat-experience";
import {companionSoundError,companionSoundReady,companionSoundEnabled,readCompanionSoundPreference,setCompanionSound,unlockCompanionSound,playKlinSound,useNativeCompanionSound as enableNativeCompanionSound} from "@/lib/klin-companion-audio";
import {companionAction} from "@/lib/klin-companion-actions";
import KlinGem from "@/components/ui/KlinGem";


import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import dynamic from "next/dynamic";
import {createSupabaseBrowserClient} from "@/lib/supabase/browser";
import AvatarEditor,{type AvatarRecord} from "@/components/companion/AvatarEditor";
import ChatCreation,{PrivateCreationTest,ChatCompanion,OilStatus,CompanionFormViewer,type KlinieMood} from "@/components/chat/ChatCreation";
import {creationIntent,type CreationRequest} from "@/lib/klin-creation-intent";
import {MUSIC_VIDEO_INPUTS,MUSIC_VIDEO_ROUTE,musicVideoRequest} from "@/lib/klin-music-request";
import {CompanionAppearanceFields} from "@/components/companion/CompanionAppearance";
import MessageApproval from "@/components/chat/MessageApproval";
import type {MessageDraft} from "@/lib/klin-message-draft";
import {voicePlainText} from "@/lib/klin-voice-text";
import KlinVoiceCall from "@/components/chat/KlinVoiceCall";
import KlinEducation from "@/components/chat/KlinEducation";
import {LANGUAGES,VOICES,validVoice} from "@/lib/chat-preferences";
import {downloadChatExport,exportKind,type ExportKind} from "@/lib/chat-export";
import {CHAT_FILE_ACCEPT,CHAT_FILE_BUCKET,CHAT_FILE_MAX,CHAT_FILE_COUNT,cleanFileName,fileMime,validFileId,type ChatAttachment} from "@/lib/chat-files";
import {
  Archive, MessageSquare, Mic, Plus, RefreshCw, Send, Square, Volume2, X, Settings2, Phone, ThumbsUp, ThumbsDown, Pencil, Trash2, MoreHorizontal, Globe2, Youtube, Search, FileText, Paperclip, Ghost, Heart, Star, Crown, Zap, Moon, Sun, Music, Gamepad2, Cat, Bot, PartyPopper, Coffee, Lock, Cloud, Skull,
} from "lucide-react";

const MusicVideoStudio = dynamic(() => import("@/components/chat/MusicVideoStudio"), {ssr:false});

function compactGems(n:number){if(!Number.isFinite(n))return "—";for(const [limit,label] of [[1e15,"quad"],[1e12,"tril"],[1e9,"bil"],[1e6,"mil"],[1e3,"k"]] as const){if(Math.abs(n)>=limit)return (Math.trunc(n/limit*100)/100).toLocaleString("en-US",{maximumFractionDigits:2})+label}return n.toLocaleString("en-US",{maximumFractionDigits:1})}
type Conversation = {
  id: string;
  title: string;
  assistant_key: string;
  archived_at?: string | null;
  created_at: string;
  updated_at: string;
};

type ChatMessage = {
  id: string;
  uiKey?:string;
  role: "user" | "assistant" | "system";
  content: string;
  status?: string;
  created_at: string;
  metadata?: {attachments?:ChatAttachment[];feedback?:"like"|"dislike"|null;sources?:{title:string;url:string}[];export_type?:ExportKind;message_draft?:MessageDraft;creation_request?:CreationRequest};
};

type ConversationResponse = { conversation: Conversation; messages: ChatMessage[] };
type ApiError = { error?: string; studio?: string };
const FRIENDLY_ERROR="Sorry, I’m having trouble right now. Try again later.";

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(init?.headers as Record<string, string> | undefined) },
    cache: "no-store",
  });
  const payload = await response.json().catch(() => ({})) as T & ApiError;
  if (!response.ok) throw new Error(payload.error || `Request failed (${response.status}).`);
  return payload;
}

type ChatStage="waiting"|"sending"|"reading"|"answering"|"searching"|"youtube"|"researching";
type SendResult={message:ChatMessage;assistant?:{status?:string;detail?:string;message?:ChatMessage}};
class ChatRequestError extends Error{constructor(message:string,public status:number,public studio?:string){super(message)}}
async function sendWithProgress(url:string,body:unknown,onStage:(stage:ChatStage)=>void,signal?:AbortSignal):Promise<SendResult>{
 const response=await fetch(url,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json","Accept":"application/x-ndjson"},body:JSON.stringify(body),signal});
 if(!response.headers.get("content-type")?.includes("application/x-ndjson")){
  const result=await response.json() as SendResult&ApiError;
  if(!response.ok)throw new ChatRequestError(result.error||"Could not send message.",response.status,result.studio);
  return result;
 }
 if(!response.body)throw Error("No response received. Check chat history before retrying.");
 const reader=response.body.getReader();const decoder=new TextDecoder();let buffer="";
 function parse(line:string):SendResult|undefined{
  if(!line.trim())return;
  const event=JSON.parse(line) as {type?:string;stage?:ChatStage;status?:number;body?:SendResult&ApiError};
  if(event.type==="progress"&&(event.stage==="waiting"||event.stage==="reading"||event.stage==="answering"||event.stage==="searching"||event.stage==="youtube"||event.stage==="researching"))onStage(event.stage);
  if(event.type==="result"){
   if(!event.body||!event.status||event.status>=400)throw new ChatRequestError(event.body?.error||"Could not send message.",event.status||500,event.body?.studio);
   return event.body;
  }
 }
 try{
  while(true){
   const chunk=await reader.read();buffer+=decoder.decode(chunk.value,{stream:!chunk.done});
   let index:number;
   while((index=buffer.indexOf("\n"))>=0){const line=buffer.slice(0,index);buffer=buffer.slice(index+1);const result=parse(line);if(result)return result;}
   if(buffer.length>400000)throw Error("Response too large.");
   if(chunk.done){const result=parse(buffer);if(result)return result;break;}
  }
  throw Error("Connection interrupted. Check chat history before retrying.");
 }finally{try{await reader.cancel()}catch{/* stream already closed */}reader.releaseLock();}
}
function AnimatedReply({text,onGrow}:{text:string;onGrow:()=>void}){
 const [shown,setShown]=useState(0);
 const units=Array.from(text);
 useEffect(()=>{
  if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){setShown(Array.from(text).length);return;}
  let frame=0;let start=0;let last=0;
  const duration=Math.min(18000,Math.max(650,text.length*22));
  function tick(now:number){
   if(!start)start=now;
   const progress=Math.min(1,(now-start)/duration);
   const count=Math.ceil(progress*Array.from(text).length);
   if(count!==last){last=count;setShown(count);}
   if(progress<1)frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
 },[text]);
 useEffect(()=>{onGrow()},[shown,onGrow]);
 if(shown>=units.length)return <LinkedText text={text}/>;
 return <p><span aria-hidden={shown<units.length}>{<EmojiText text={units.slice(0,shown).join("").replace(/:klin(?:_[a-z]*|my_[a-z0-9_-]*)$/,"").replace(/:klinm(?:y)?$/,"").replace(/:k(?:l(?:i(?:n)?)?)?$/,"")}/> }</span>{shown<units.length&&<><span className="klin-chat-sr-only">{text}</span><span className="klin-reply-caret" aria-hidden="true"/></>}</p>
}

function ChatImage({file,onDownload}:{file:ChatAttachment;onDownload:()=>void}){
 const [src,setSrc]=useState("");
 useEffect(()=>{let alive=true;api<{url:string}>("/api/chat-files",{method:"POST",body:JSON.stringify({action:"preview",id:file.id})}).then(d=>{if(alive&&new URL(d.url).protocol==="https:")setSrc(d.url)}).catch(()=>{});return()=>{alive=false}},[file.id]);
 return <button type="button" className="klin-chat-image" onClick={onDownload} aria-label={"Download "+file.name}>{src?<img src={src} alt={file.name} onError={()=>setSrc("")} referrerPolicy="no-referrer"/>:<span>{file.name}</span>}<small>Download image</small></button>
}
function safeUrl(value:unknown):value is string{try{return typeof value==="string"&&value.length<5000&&["https:","http:"].includes(new URL(value).protocol)}catch{return false}}
const KLIN_EMOJIS = {
 smile:{label:"Klinie happy",color:"#4ea5fa",art:"smile"}, laugh:{label:"Klinie laughing",color:"#58bfff",art:"laugh"}, think:{label:"Klinie thinking",color:"#7f9eff",art:"think"}, shock:{label:"Klinie surprised",color:"#a18bff",art:"shock"},
 cool:{label:"Klinie cool",color:"#35c5ef",art:"cool"}, love:{label:"Klinie love",color:"#f47fae",art:"love"}, sleep:{label:"Klinie sleepy",color:"#8ea5e5",art:"sleep"}, sad:{label:"Klinie sad",color:"#6f96ce",art:"sad"},
 gem:{label:"Klin Gem",color:"#36bff6",art:"gem"}, rocket:{label:"Klin launch",color:"#f9b454",art:"rocket"}, build:{label:"Klin builder",color:"#76a5ff",art:"build"}, shield:{label:"Klin shield",color:"#52d4a7",art:"shield"},
 fire:{label:"Klin fire",color:"#ff9b58",art:"fire"}, win:{label:"Klin victory",color:"#f6cd63",art:"win"}, spark:{label:"Klin creativity",color:"#ae95ff",art:"spark"}, check:{label:"Klin success",color:"#65d8b1",art:"check"},
 ghost:{label:"Klin Ghost",color:"#9db7ef",art:"ghost"},
 heart:{label:"Klin Heart",color:"#f47fae",art:"heart"},
 star:{label:"Klin Star",color:"#f6cd63",art:"star"},
 crown:{label:"Klin Crown",color:"#f4c35c",art:"crown"},
 zap:{label:"Klin Lightning",color:"#fbe574",art:"zap"},
 moon:{label:"Klin Moon",color:"#b9a7ff",art:"moon"},
 sun:{label:"Klin Sun",color:"#ffb54e",art:"sun"},
 music:{label:"Klin Music",color:"#d3a5ff",art:"music"},
 game:{label:"Klin Gamepad",color:"#6fc7ff",art:"game"},
 cat:{label:"Klin Cat",color:"#ffc080",art:"cat"},
 bot:{label:"Klin Robot",color:"#52d4a7",art:"bot"},
 party:{label:"Klin Party",color:"#ec92cd",art:"party"},
 coffee:{label:"Klin Coffee",color:"#d8af80",art:"coffee"},
 lock:{label:"Klin Lock",color:"#7caaff",art:"lock"},
 cloud:{label:"Klin Cloud",color:"#9edaff",art:"cloud"},
 skull:{label:"Klin Skull",color:"#d5dfeb",art:"skull"}
} as const;
type KlinEmojiKey=keyof typeof KLIN_EMOJIS;
const klinEmojiKeys=Object.keys(KLIN_EMOJIS) as KlinEmojiKey[];
const EXTRA_GLYPHS:Record<string,typeof Ghost>={ghost:Ghost,heart:Heart,star:Star,crown:Crown,zap:Zap,moon:Moon,sun:Sun,music:Music,game:Gamepad2,cat:Cat,bot:Bot,party:PartyPopper,coffee:Coffee,lock:Lock,cloud:Cloud,skull:Skull};
const motions=["bounce","wiggle","pulse","float","spin","still"] as const;
type EmojiMotion=typeof motions[number];
const customPattern=/^:klinmy_([a-z]+)_([a-f0-9]{6})_(bounce|wiggle|pulse|float|spin|still)_([a-z0-9-]{1,20}):$/;
function customEmoji(token:string){const m=customPattern.exec(token);if(!m||!Object.prototype.hasOwnProperty.call(KLIN_EMOJIS,m[1]))return null;return {name:m[1] as KlinEmojiKey,color:"#"+m[2],motion:m[3] as EmojiMotion,label:m[4].replace(/-/g," ")};}
function KlinEmoji({name,customColor,customLabel,motion}:{name:KlinEmojiKey;customColor?:string;customLabel?:string;motion?:EmojiMotion}){
 const entry=KLIN_EMOJIS[name];const color=customColor??entry.color,label=customLabel??entry.label,art=entry.art;
 const Glyph=EXTRA_GLYPHS[art];
 const selectedMotion=motion??(["think","cool","shock","laugh","skull","ghost"].includes(art)?"wiggle":["love","heart","gem","fire","zap","spark","check","star"].includes(art)?"pulse":["rocket","cloud","sleep","moon","sun","music"].includes(art)?"float":"bounce");
 const faces=["smile","laugh","think","shock","cool","love","sleep","sad"];
 return <svg className={"klin-emoji klin-emoji-"+selectedMotion} role="img" aria-label={label} viewBox="0 0 32 32" width="1.65em" height="1.65em" style={{display:"inline-block",verticalAlign:"-0.38em",margin:"0 .07em"}}><title>{label}</title>
 {faces.includes(art)?<><rect x="3" y="5" width="26" height="24" rx="10" fill={color} stroke="#103460" strokeWidth="1.5"/><path d="M8 5L12 2M24 5L20 2" stroke={color} strokeWidth="2.5" strokeLinecap="round"/><rect x="6.5" y="9" width="19" height="14" rx="6" fill="#0d2445"/>
 {art==="cool"?<path d="M8 13h7v5H8zM17 13h7v5h-7zM15 14h2" fill="#77d6ff" stroke="#77d6ff"/>:art==="love"?<path d="M12 18C3 13 11 9 12 13C14 9 21 13 12 18M21 18C12 13 20 9 21 13C23 9 30 13 21 18" fill="#ff8fbd"/>:art==="laugh"||art==="sleep"?<path d="M9 15q2-3 4 0m6 0q2-3 4 0" fill="none" stroke="#e8f8ff" strokeWidth="2" strokeLinecap="round"/>:<><circle cx="11.5" cy="14.5" r="1.8" fill="#d4f7ff"/><circle cx="20.5" cy="14.5" r="1.8" fill="#d4f7ff"/></>}
 {art==="shock"?<circle cx="16" cy="19.5" r="2.2" fill="#e8f8ff"/>:art==="sad"?<path d="M12 21q4-5 8 0" fill="none" stroke="#e8f8ff" strokeWidth="1.6"/>:art==="think"?<path d="M14 20h5M24 23l3-4" fill="none" stroke="#e8f8ff" strokeWidth="2" strokeLinecap="round"/>:art==="sleep"?<path d="M14 20h4" stroke="#e8f8ff" strokeWidth="1.5"/>:<path d="M12 18q4 6 8 0" fill="none" stroke="#e8f8ff" strokeWidth="1.8" strokeLinecap="round"/>}<path d="M12 26h8" stroke="#ffffff99" strokeWidth="1.4" strokeLinecap="round"/></>:<>
 <rect x="2.5" y="2.5" width="27" height="27" rx="8" fill="#102c50" stroke={color} strokeWidth="1.5"/>
 {Glyph?<Glyph x={7} y={7} width={18} height={18} color={color} strokeWidth={2}/>:art==="gem"?<><path d="M6 12l5-6h10l5 6-10 15z" fill={color}/><path d="M6 12h20M11 6l5 21 5-21" fill="none" stroke="#e5f9ff" strokeWidth="1.1"/></>:art==="rocket"?<><path d="M11 20Q9 10 25 5q2 12-9 17l-5-2z" fill={color}/><circle cx="19" cy="12" r="2.7" fill="#14304d"/><path d="M10 21l-4 6 7-3" stroke="#fff0a9" strokeWidth="2" fill="none"/></>:art==="build"?<><path d="M7 8h18v12H7z" fill={color}/><path d="M10 12l-2 2 2 2m12-4 2 2-2 2m-6-5-2 6M12 24h8m-4-4v4" stroke="#eaf5ff" strokeWidth="1.6" fill="none" strokeLinecap="round"/></>:art==="shield"?<><path d="M16 5l10 4v7q0 7-10 12Q6 23 6 16V9z" fill={color}/><path d="M11 16l3 3 7-8" stroke="#0d3850" strokeWidth="2.5" fill="none" strokeLinecap="round"/></>:art==="fire"?<><path d="M17 4q6 8 5 12l3-3q7 16-9 16Q1 27 8 15l3 3Q10 10 17 4" fill={color}/><path d="M16 15q8 12 0 12-8 0 0-12" fill="#ffe19b"/></>:art==="win"?<><path d="M10 6h12v10q0 5-6 5t-6-5zM10 8H5v3q0 5 6 5M22 8h5v3q0 5-6 5M16 21v5M10 26h12" fill={color} stroke={color} strokeWidth="2" strokeLinejoin="round"/></>:art==="spark"?<><path d="M16 4l3.5 8.5L28 16l-8.5 3.5L16 28l-3.5-8.5L4 16l8.5-3.5z" fill={color}/><path d="M25 3v6M22 6h6" stroke="#d9ceff" strokeWidth="1.8" strokeLinecap="round"/></>:<path d="M8 16l5 6L25 9" stroke={color} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round"/>}
 </>}
 </svg>;
}
function EmojiText({text}:{text:string}){return <>{text.split(/(:klin_[a-z]+:|:klinmy_[a-z]+_[a-f0-9]{6}_(?:bounce|wiggle|pulse|float|spin|still)_[a-z0-9-]{1,20}:)/g).map((part,i)=>{const custom=customEmoji(part);if(custom)return <KlinEmoji key={i} name={custom.name} customColor={custom.color} customLabel={custom.label} motion={custom.motion}/>;const key=part.slice(6,-1);return part.startsWith(":klin_")&&part.endsWith(":")&&Object.prototype.hasOwnProperty.call(KLIN_EMOJIS,key)?<KlinEmoji key={i} name={key as KlinEmojiKey}/>:<span key={i}>{part}</span>})}</>}

function LinkedText({text}:{text:string}){return <p>{text.split(/(https?:\/\/[^\s<>"']+)/g).map((part,i)=>safeUrl(part)?<a key={i} href={part} target="_blank" rel="noopener noreferrer">{part}</a>:<span key={i}><EmojiText text={part}/></span>)}</p>}


function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export default function KlinieChat({ assistantKey = "klinie", assistantName = "Klinie", privateTest=false, accountId, initialVoice }: { assistantKey?: "klinie" | "xzello"; assistantName?: string;privateTest?:boolean;accountId?:string;initialVoice?:string }) {
  const [testLink,setTestLink]=useState(""),[testLinkDraft,setTestLinkDraft]=useState(""),[testLinkError,setTestLinkError]=useState("");
  const validTestLink=(value:string)=>{try{const u=new URL(value);return u.protocol==="https:"&&u.hostname==="chatgpt.com"&&/^\/c\/[a-z0-9-]+\/?$/i.test(u.pathname)&&!u.username&&!u.password?u.origin+u.pathname:""}catch{return ""}};
  useEffect(()=>{if(privateTest)try{const saved=localStorage.getItem("klin-xzello-private-chat-shortcut")||"";setTestLink(validTestLink(saved));setTestLinkDraft(validTestLink(saved))}catch{}},[privateTest]);
  function saveTestLink(){if(!privateTest)return;const link=validTestLink(testLinkDraft);if(!link){setTestLinkError("Paste the private ChatGPT conversation URL from your browser, not a public share link.");return}try{localStorage.setItem("klin-xzello-private-chat-shortcut",link);setTestLink(link);setTestLinkError("")}catch{setTestLinkError("Could not save the shortcut on this device.")}}
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [attachments,setAttachments]=useState<ChatAttachment[]>([]);
  const [uploading,setUploading]=useState(false);
  const fileInput=useRef<HTMLInputElement>(null),gifInput=useRef<HTMLInputElement>(null);
  const uploadLock=useRef(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [sending, setSending] = useState(false);
  const [stage,setStage]=useState<ChatStage|null>(null);
  const [animatedId,setAnimatedId]=useState<string|null>(null);
  const sendLock=useRef(false);
  const stopRef=useRef<AbortController|null>(null);
  const [useChatHistory,setUseChatHistory]=useState(true);
  const [thinking,setThinking]=useState<"minimal"|"medium"|"high">("medium");
  const stickToBottom=useRef(true);
  const [following,setFollowing]=useState(true);
  const touchStartY=useRef<number|null>(null),lastScrollTop=useRef(0),scrollFrame=useRef(0),manualUntil=useRef(0);
  const pauseFollowing=useCallback(()=>{stickToBottom.current=false;setFollowing(false)},[]);
  const [creatingConversation, setCreatingConversation] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [composerHeight, setComposerHeight] = useState(24);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [prefsOpen,setPrefsOpen]=useState(false),[toolsOpen,setToolsOpen]=useState(false);
  const [musicStudioRequest,setMusicStudioRequest]=useState<string|null>(null);
  const [dismissedMusicPrompt,setDismissedMusicPrompt]=useState<string|null>(null);
  const [emojiOpen,setEmojiOpen]=useState(false);
  const [emojiMaker,setEmojiMaker]=useState(false);
  const [emojiDesign,setEmojiDesign]=useState<KlinEmojiKey>("smile");
  const [emojiColor,setEmojiColor]=useState("#4ea5fa");
  const [emojiMotion,setEmojiMotion]=useState<EmojiMotion>("bounce");
  const [emojiName,setEmojiName]=useState("my-emoji");
  const [savedEmojis,setSavedEmojis]=useState<string[]>([]);
  const [emojiStorage,setEmojiStorage]=useState("");
  useEffect(()=>{let alive=true;try{void createSupabaseBrowserClient().auth.getUser().then(({data:{user}}: {data:{user:{id:string}|null}})=>{if(!alive||!user)return;const storage="klin-custom-emojis-v1:"+user.id;setEmojiStorage(storage);try{const list:unknown=JSON.parse(localStorage.getItem(storage)||"[]");if(Array.isArray(list))setSavedEmojis(list.filter((x):x is string=>typeof x==="string"&&!!customEmoji(x)).slice(0,40))}catch{}}).catch(()=>{})}catch{}return()=>{alive=false}},[]);
  function saveEmojiList(list:string[]){setSavedEmojis(list);if(emojiStorage)try{localStorage.setItem(emojiStorage,JSON.stringify(list))}catch{}}
  function createOwnEmoji(){const label=emojiName.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,20)||"my-emoji";const token=":klinmy_"+emojiDesign+"_"+emojiColor.slice(1).toLowerCase()+"_"+emojiMotion+"_"+label+":";if(!customEmoji(token))return;saveEmojiList([token,...savedEmojis.filter(x=>x!==token)].slice(0,40));onInputChange(input+(input&&!/\s$/.test(input)?" ":"")+token+" ");setEmojiMaker(false);setEmojiOpen(false);textareaRef.current?.focus()}

  const [language,setLanguage]=useState("auto"),[voice,setVoice]=useState(initialVoice??"device"),[replyLength,setReplyLength]=useState("short");
  const voiceWrites=useRef(Promise.resolve());
  const [research,setResearch]=useState<"web"|"youtube"|"deep"|null>(null),[format,setFormat]=useState<ExportKind|null>(null);
  const [callMode,setCallMode]=useState(false),[educationMode,setEducationMode]=useState(false);
  const audioRef=useRef<HTMLAudioElement|null>(null),speechEpoch=useRef(0);
  const [messageMenu,setMessageMenu]=useState<string|null>(null),[actionBusy,setActionBusy]=useState(false);
  const [chatBalance,setChatBalance]=useState<number|null>(null);
  const [availability,setAvailability]=useState<{kind:string;remaining:number;limit:number;nextSlot:string|null}[]|null>(null),[availabilityError,setAvailabilityError]=useState("");
  async function checkMediaAvailability(){setCheckingOil(true);setAvailabilityError("");try{const d=await api<{media:{kind:string;remaining:number;limit:number;nextSlot:string|null}[]}>("/api/companion-status");setAvailability(d.media)}catch{setAvailabilityError("Unable to check allowance right now.")}finally{setCheckingOil(false)}}
  const [gemMotion,setGemMotion]=useState<{kind:"spend"|"earn";id:number;amount:number}|null>(null),[oilDismissed,setOilDismissed]=useState(false);
  useEffect(()=>{if(!gemMotion)return;const timer=window.setTimeout(()=>setGemMotion(null),1300);return()=>window.clearTimeout(timer)},[gemMotion]);
  const [avatar,setAvatar]=useState<AvatarRecord|null>(null),[avatarLoaded,setAvatarLoaded]=useState(false),[avatarVerified,setAvatarVerified]=useState(true),[avatarEdit,setAvatarEdit]=useState(false),[avatarError,setAvatarError]=useState("");
  const [action,setAction]=useState<KlinieMood|null>(null),[actionId,setActionId]=useState(0),[actionSound,setActionSound]=useState(false);
  const [soundStatus,setSoundStatus]=useState("");
  const loadAvatar=useCallback(async()=>{try{const d=await api<{avatar:AvatarRecord|null;verified:boolean}>("/api/companion-avatar");setAvatar(d.avatar);setAvatarVerified(d.verified);setAvatarLoaded(true);setAvatarError("")}catch{setAvatarError("Avatar service unavailable. Retry to set up your avatar.")}},[]);
  useEffect(()=>{void loadAvatar()},[loadAvatar]);
  useEffect(()=>{setCompanionSound(readCompanionSoundPreference());const sync=()=>{setActionSound(companionSoundEnabled());const error=companionSoundError();if(error)setSoundStatus(error)};sync();window.addEventListener("klin:sound-change",sync);return()=>window.removeEventListener("klin:sound-change",sync)},[]);
  useEffect(()=>{if(!action)return;const timer=window.setTimeout(()=>{setAction(null);window.dispatchEvent(new CustomEvent("klin:reaction",{detail:{mood:"idle"}}))},10000);return()=>window.clearTimeout(timer)},[action,actionId]);
  async function testSound(enable=true){setSoundStatus("");setCompanionSound(enable);if(!enable)return;try{await unlockCompanionSound("beep");setSoundStatus("Test chime sent to your device. If you hear nothing, try the native player below and check media volume or Bluetooth.")}catch(e){setSoundStatus(e instanceof Error?e.message:"Sound unavailable.")}}
  function playCompanionSound(dog:boolean){if(!companionSoundEnabled())return;if(companionSoundReady())playKlinSound(dog?"bark":"beep");else void unlockCompanionSound(dog?"bark":"beep").catch(()=>setSoundStatus("Tap Test sound in Chat settings to resume audio."))}
  const [mood,setMood]=useState<KlinieMood>("idle"),[reaction,setReaction]=useState(0),[oil,setOil]=useState<"gems"|"capacity"|"refilled"|null>(null),[checkingOil,setCheckingOil]=useState(false);
  const oilSource=useRef<"chat"|"creation">("chat");const oilRef=useRef<"gems"|"capacity"|"refilled"|null>(null),balanceRef=useRef<number|null>(null);
  const reactMood=useCallback((next:KlinieMood)=>{setMood(next);setReaction(n=>n+1);window.dispatchEvent(new CustomEvent("klin:reaction",{detail:{mood:next}}))},[]);
  const reportOil=useCallback((reason:"gems"|"capacity"|"refilled",source:"chat"|"creation"="chat")=>{if(reason==="gems"&&(privateTest||source==="creation"))return;if(reason==="refilled"&&(oilRef.current!=="capacity"||oilSource.current!==source))return;setOilDismissed(false);oilSource.current=source;oilRef.current=reason;setOil(reason==="refilled"?null:reason);if(reason==="refilled")oilRef.current=null;reactMood(reason==="refilled"?"joy":"tired")},[reactMood,privateTest]);
  useEffect(()=>{if(mood==="idle")return;const timer=window.setTimeout(()=>{setMood("idle");if(!action)window.dispatchEvent(new CustomEvent("klin:reaction",{detail:{mood:"idle"}}))},4800);return()=>window.clearTimeout(timer)},[mood,reaction,action]);
  useEffect(()=>{if(oil!=="refilled")return;const timer=window.setTimeout(()=>{oilRef.current=null;setOil(null)},14000);return()=>window.clearTimeout(timer)},[oil]);
  const [mediaPrices,setMediaPrices]=useState<{shared:boolean;imageShared?:boolean;videoShared?:boolean;imageCost:number;videoCost:number}|null>(null);
  const [mediaApprovals,setMediaApprovals]=useState<Record<string,number>>({});
  const [freshSavedArt,setFreshSavedArt]=useState<Record<string,boolean>>({});
  const finishSavedDrawing=useCallback((id:string)=>setFreshSavedArt(current=>{if(!current[id])return current;const next={...current};delete next[id];return next}),[]);
  const [activeCreations,setActiveCreations]=useState<Record<string,boolean>>({});
  const [creationPaused,setCreationPaused]=useState(false);
  const [skippedCreations,setSkippedCreations]=useState<Record<string,boolean>>({});
  const [companionEnabled,setCompanionEnabled]=useState(true);
  useEffect(()=>{try{setCompanionEnabled(localStorage.getItem("klin-chat-companion")!=="off")}catch{}},[]);
  function toggleCompanion(enabled:boolean){setCompanionEnabled(enabled);try{localStorage.setItem("klin-chat-companion",enabled?"on":"off");window.dispatchEvent(new Event("klin:companion:preference"))}catch{}}
  const onCreationActivity=useCallback((id:string,active:boolean)=>setActiveCreations(current=>{
    if(Boolean(current[id])===active)return current;
    const next={...current};if(active)next[id]=true;else delete next[id];return next;
  }),[]);
  const creationActive=messages.some(m=>activeCreations[m.id]);
  const allActiveSkipped=creationActive&&messages.every(m=>!activeCreations[m.id]||skippedCreations[m.id]);
  function skipActiveAnimation(){setSkippedCreations(current=>({...current,...Object.fromEntries(messages.filter(m=>activeCreations[m.id]).map(m=>[m.id,true]))}));}
  const composerLocked=(creationActive&&!creationPaused&&!allActiveSkipped)||(!privateTest&&chatBalance!==null&&chatBalance<.7);
  useEffect(()=>{if(!creationActive)setCreationPaused(false)},[creationActive]);
  useEffect(()=>{if(composerLocked){setToolsOpen(false);setEmojiOpen(false)}},[composerLocked]);
  useEffect(()=>{let alive=true;void api<{shared:boolean;imageShared?:boolean;videoShared?:boolean;imageCost:number;videoCost:number}>("/api/creative/generate").then(d=>{if(alive)setMediaPrices(d)}).catch(()=>{});return()=>{alive=false}},[]);
  const mediaIntentFor=(value:string)=>{const last=messages[messages.length-1];const previous=last?.role==="assistant"?last.metadata?.creation_request:undefined;const intent=creationIntent(value,previous);return intent?.prompt&&(intent.kind==="image"||intent.kind==="video")?intent:null};
  const musicDraft=musicVideoRequest(draftParts(input).text);
  const draftMedia=attachments.length||musicDraft?null:mediaIntentFor(input);
  const draftMediaCost=draftMedia&&mediaPrices&&(draftMedia.kind==="image"?(mediaPrices.imageShared??mediaPrices.shared):(mediaPrices.videoShared??mediaPrices.shared))?(draftMedia.kind==="image"?mediaPrices.imageCost:mediaPrices.videoCost):null;
  const preferencesKey=accountId?"klin-chat-preferences-v2:"+accountId:null;
  useEffect(()=>{
    if(!preferencesKey)return;
    try{
      const p=JSON.parse(localStorage.getItem(preferencesKey)||"{}");
      if(LANGUAGES.some(l=>l.code===p.language))setLanguage(p.language);
      if(!initialVoice&&validVoice(p.voice))setVoice(p.voice);
      if(["short","balanced","detailed"].includes(p.replyLength))setReplyLength(p.replyLength);
      if(["minimal","medium","high"].includes(p.thinking))setThinking(p.thinking);
      if(typeof p.useChatHistory==="boolean")setUseChatHistory(p.useChatHistory);
      else if(JSON.parse(localStorage.getItem("klin-chat-preferences-v1")||"{}")?.useChatHistory===false)setUseChatHistory(false);
    }catch{}
  },[preferencesKey,initialVoice]);
  function storePrefs(preferences:{language:string;voice:string;replyLength:string;thinking:string;useChatHistory:boolean}){
    if(preferencesKey)try{localStorage.setItem(preferencesKey,JSON.stringify(preferences))}catch{}
  }
  function savePrefs(l:string,v:string,len:string){
    setLanguage(l);setVoice(v);setReplyLength(len);
    storePrefs({language:l,voice:v,replyLength:len,thinking,useChatHistory});
    if(accountId&&v!==voice&&validVoice(v))voiceWrites.current=voiceWrites.current.then(async()=>{
      try{await api("/api/account/voice",{method:"POST",body:JSON.stringify({voice:v,accountId})});}
      catch{setNotice("Voice changed for this chat, but the account preference could not be saved.");}
    });
  }
  const refreshBalance=useCallback(async()=>{try{const w=await api<{wallet:{balance_gems:number;chat_credit_tenths?:number}}>("/api/wallet");const next=Number(w.wallet.balance_gems)+Number(w.wallet.chat_credit_tenths||0)/10;if(!Number.isFinite(next))throw Error();const previous=balanceRef.current;balanceRef.current=next;setChatBalance(next);if(previous!==null&&Math.abs(next-previous)>.049)setGemMotion({kind:next<previous?"spend":"earn",id:Date.now(),amount:Math.round(Math.abs(next-previous)*10)/10});if(!privateTest&&next<.7)reportOil("gems");else if(oilRef.current==="gems"&&(privateTest||next>=.7)){oilRef.current=null;setOilDismissed(false);setOil(null);reactMood("joy")}}catch{setChatBalance(null)}},[reportOil,reactMood,privateTest]);
  useEffect(()=>{void refreshBalance();const check=()=>{if(!document.hidden)void refreshBalance()};window.addEventListener("focus",check);return()=>window.removeEventListener("focus",check)},[refreshBalance]);
  useEffect(()=>()=>{audioRef.current?.pause();if(typeof speechSynthesis!=="undefined")speechSynthesis.cancel();audioStreamRef.current?.getTracks().forEach(t=>t.stop())},[]);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const drafts=useRef(new Map<string,{text:string;files:ChatAttachment[]}>());
  const draftKey=(id:string|null)=>id||"new";
  function saveDraft(){drafts.current.set(draftKey(activeId),{text:input,files:[...attachments]});}
  function restoreDraft(id:string|null){const d=drafts.current.get(draftKey(id));setInput(d?.text||"");setAttachments(d?.files||[]);setComposerHeight(38);}


  const loadHistory = useCallback(async (archived = false) => {
    setLoadingHistory(true);
    setHistoryError("");
    try {
      const result = await api<{ conversations: Conversation[] }>(
        `/api/conversations?archived=${archived ? "true" : "false"}&assistant=${assistantKey}`,
      );
      setConversations(result.conversations ?? []);
    } catch (error) {
      setHistoryError(FRIENDLY_ERROR);
    } finally {
      setLoadingHistory(false);
    }
  }, [assistantKey]);

  const openConversation = async (id: string) => {
    if(sending||uploading||loadingConversation)return;
    saveDraft();
    setLoadingConversation(true);
    setHistoryError("");
    setNotice("");
    try {
      const result = await api<ConversationResponse>(`/api/conversations/${id}`);
      setActiveId(id);
      restoreDraft(id);
      setAnimatedId(null);touchStartY.current=null;manualUntil.current=0;stickToBottom.current=true;setFollowing(true);setMessages(result.messages ?? []);
      setMobileHistoryOpen(false);
    } catch (error) {
      setHistoryError(FRIENDLY_ERROR);
    } finally {
      setLoadingConversation(false);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const followReply=useCallback(()=>{
    if(!stickToBottom.current||touchStartY.current!==null||performance.now()<manualUntil.current||scrollFrame.current)return;
    scrollFrame.current=requestAnimationFrame(()=>{scrollFrame.current=0;const node=scrollRef.current;if(!node||!stickToBottom.current||touchStartY.current!==null||performance.now()<manualUntil.current)return;const bottom=Math.max(0,node.scrollHeight-node.clientHeight);if(Math.abs(bottom-node.scrollTop)>2){node.scrollTop=bottom;}lastScrollTop.current=node.scrollTop;});
  },[]);
  useEffect(()=>()=>cancelAnimationFrame(scrollFrame.current),[]);
  function jumpLatest(){touchStartY.current=null;manualUntil.current=0;stickToBottom.current=true;setFollowing(true);followReply()}
  function releaseScroll(){touchStartY.current=null;manualUntil.current=0;const n=scrollRef.current;if(n&&atLatest(n.scrollHeight,n.scrollTop,n.clientHeight)){stickToBottom.current=true;setFollowing(true);}if(stickToBottom.current)followReply();}

  useEffect(()=>{if(messages.length>0||stage)followReply()},[messages,stage,followReply]);
  useEffect(()=>{const node=scrollRef.current;if(!node)return;const resize=()=>{const action=resizeFollowAction(node.scrollHeight,node.scrollTop,node.clientHeight,stickToBottom.current,touchStartY.current!==null||performance.now()<manualUntil.current);if(action==="resume"){stickToBottom.current=true;setFollowing(true);lastScrollTop.current=Math.max(0,node.scrollTop);}else if(action==="follow"){followReply();}};const observer=new ResizeObserver(resize);observer.observe(node);const content=node.querySelector(".klin-clean-messages");if(content)observer.observe(content);window.visualViewport?.addEventListener("resize",resize);window.addEventListener("resize",resize);return()=>{observer.disconnect();window.visualViewport?.removeEventListener("resize",resize);window.removeEventListener("resize",resize)}},[followReply,messages.length>0]);

  const startConversation = async () => {
    if (creatingConversation||uploading||sending) return;
    saveDraft();setCreatingConversation(true);
    setHistoryError("");
    setNotice("");
    try {
      const result = await api<{ conversation: Conversation }>("/api/conversations", {
        method: "POST",
        body: JSON.stringify({ title: "New conversation", assistant_key: assistantKey }),
      });
      setConversations((current) => [result.conversation, ...current.filter((item) => item.id !== result.conversation.id)]);
      setActiveId(result.conversation.id);
      setAnimatedId(null);restoreDraft(result.conversation.id);touchStartY.current=null;manualUntil.current=0;stickToBottom.current=true;setFollowing(true);
      setMessages([]);
      setMobileHistoryOpen(false);
      requestAnimationFrame(() => textareaRef.current?.focus({preventScroll:true}));
    } catch (error) {
      setHistoryError(FRIENDLY_ERROR);
    } finally {
      setCreatingConversation(false);
    }
  };

  const archiveConversation = async (conversation: Conversation) => {
    try {
      await api(`/api/conversations/${conversation.id}`, {
        method: "PATCH",
        body: JSON.stringify({ archived: !showArchived }),
      });
      setConversations((current) => current.filter((item) => item.id !== conversation.id));
      if (activeId === conversation.id) {
        setActiveId(null);
        setMessages([]);
      }
    } catch (error) {
      setHistoryError(FRIENDLY_ERROR);
    }
  };

  async function pickFiles(files:FileList|null){
    if(!files?.length||uploadLock.current||sending||loadingConversation)return;
    if(files.length+attachments.length>CHAT_FILE_COUNT){setNotice("Attach up to five files per message.");return;}
    uploadLock.current=true;setUploading(true);setNotice("");
    try{
      const client=createSupabaseBrowserClient();
      for(const file of Array.from(files)){
        const name=cleanFileName(file.name);const mime=fileMime(name);
        if(!mime||file.size<1||file.size>CHAT_FILE_MAX){setNotice("Unsupported file or size over 25 MB: "+name);continue;}
        const prepared=await api<{file:ChatAttachment;upload:{path:string;token:string}}>("/api/chat-files",{method:"POST",body:JSON.stringify({action:"reserve",name,size_bytes:file.size})});
        const {error}=await client.storage.from(CHAT_FILE_BUCKET).uploadToSignedUrl(prepared.upload.path,prepared.upload.token,file,{contentType:mime});
        if(error)throw Error("Upload failed: "+name);
        const done=await api<{file:ChatAttachment}>("/api/chat-files",{method:"POST",body:JSON.stringify({action:"confirm",id:prepared.file.id})});
        setAttachments(current=>[...current,done.file]);
      }
    }catch(e){setNotice(FRIENDLY_ERROR);}
    finally{uploadLock.current=false;setUploading(false);if(fileInput.current)fileInput.current.value="";}
  }
  async function downloadFile(f:ChatAttachment){
    if(!validFileId(f.id))return;
    try{const d=await api<{url:string}>("/api/chat-files",{method:"POST",body:JSON.stringify({action:"download",id:f.id})});const url=new URL(d.url);if(url.protocol!=="https:")throw Error("Invalid download URL.");const a=document.createElement("a");a.href=url.href;a.rel="noopener noreferrer";a.click();}
    catch(e){setNotice(FRIENDLY_ERROR);}
  }
  const sendMessage = async (event?: FormEvent,override?:{text:string;files:ChatAttachment[];voice?:boolean}):Promise<string|null> => {
    if(companionSoundEnabled()&&!companionSoundReady())void unlockCompanionSound().catch(()=>{});
    event?.preventDefault();
    const content = override?override.text.trim():input.trim() || (attachments.length ? "Please review these attachments." : "");
    if(!sendLock.current&&!sending&&!uploading&&musicVideoRequest(draftParts(content).text)){
      if(callMode){setNotice(MUSIC_VIDEO_INPUTS);return `${MUSIC_VIDEO_INPUTS} Open Music Video Studio in chat after the call.`;}
      setToolsOpen(false);
      setMusicStudioRequest(content);
      return null;
    }
    if(!override?.voice&&!attachments.length&&!sending&&(!creationActive||creationPaused)){const n=content.toLowerCase().replace(/[’']/g,"").trim().replace(/[?!.]+$/,"").replace(/^please\s+/,"");const requestedAction=companionAction(content);if(requestedAction){if(!companionEnabled){setNotice("Enable the animated companion in Chat Settings first.");return null}setAction(requestedAction);setActionId(v=>v+1);window.dispatchEvent(new CustomEvent("klin:reaction",{detail:{mood:requestedAction}}));setInput("");setHistoryError("");setNotice(companionActionLabel(requestedAction));jumpLatest();textareaRef.current?.blur();playCompanionSound(requestedAction==="walkdog"||requestedAction.startsWith("dog"));return null;}if(/^(?:are (?:u|you) full(?: yet)?|how much (?:oil|power)(?: do (?:u|you) have)?|(?:oil|power) (?:level|status))$/.test(n)){setInput("");setNotice(oilRef.current==="capacity"?oilSource.current==="creation"?"Chat is ready; creation capacity was unavailable. Try the creation again when available.":"Chat was temporarily busy. A successful retry confirms recovery.":oilRef.current==="gems"?"Chat power is empty. Add Gems.":oilRef.current==="refilled"?"Chat is ready.":"Companion power is ready.");return null;}if(/^(?:fill up|refill|refill oil|fill up your oil)$/.test(n)){setInput("");setHistoryError("");if(oilRef.current==="capacity"){setOilDismissed(false);setNotice("Creation capacity must recover before new images can be generated.")}else if(oilRef.current==="gems"){void refreshBalance();setNotice("Checking your available Gems.")}else setNotice("Oil is ready.");return null;}}
    // Explicit navigation commands only; do not interpret arbitrary generated replies as actions.
    if(!override?.voice&&!attachments.length&&!sending&&!creationActive){const normalized=content.toLowerCase().replace(/[’']/g,"").trim().replace(/[?!.]+$/,"");const match=normalized.match(/^(?:(?:please )?(?:open|show|take me to|go to|where is|wheres|were is|were|where are) (?:the |my )?)(wallet(?: & payment plans)?|rewards|earn gems|sidebar|menu|shop|marketplace|settings|promotions|promote)$/);if(match){const destinations:Record<string,string>={wallet:"/wallet","wallet & payment plans":"/wallet",rewards:"/rewards","earn gems":"/rewards",sidebar:"sidebar",menu:"sidebar",shop:"/shop",marketplace:"/shop",settings:"/settings",promotions:"/promote",promote:"/promote"};window.dispatchEvent(new CustomEvent("klin:guide",{detail:{target:destinations[match[1]]}}));setInput("");setNotice("Klinie is showing you "+match[1]+".");return null;}}
    if(!avatarLoaded||!avatar){setNotice("Create your free avatar before chatting.");return null;}
    if (!content || sendLock.current || sending || uploading || uploadLock.current || loadingConversation || creatingConversation || composerLocked) return null;
    if(creationActive&&mediaIntentFor(content)){setNotice("Finish your current creation before starting another one.");return null;}
    sendLock.current=true;const stop=new AbortController();stopRef.current=stop;
    const sentFiles=override?.files??[...attachments];
    const approvedIntent=!override&&!sentFiles.length?draftMedia:null;
    const approvedCost=approvedIntent?draftMediaCost:null;
    setHistoryError("");
    setNotice("");
    reactMood("think");setSending(true);setStage("sending");setAnimatedId(null);touchStartY.current=null;manualUntil.current=0;stickToBottom.current=true;setFollowing(true);
    let conversationId=activeId;
    let acknowledged=false;
    const pending=messages.find(m=>m.role==="user"&&["unconfirmed","failed"].includes(m.status||"")&&m.content===content&&JSON.stringify((m.metadata?.attachments||[]).map(f=>f.id))===JSON.stringify(sentFiles.map(f=>f.id)));
    const optimistic:ChatMessage={id:pending?.id||crypto.randomUUID(),role:"user",content,status:"sending",metadata:{attachments:sentFiles},created_at:pending?.created_at||new Date().toISOString()};
    setMessages(current=>[...current.filter(m=>m.id!==optimistic.id),optimistic]);
    drafts.current.delete(draftKey(activeId));setInput("");setComposerHeight(24);setAttachments([]);
    if(textareaRef.current)textareaRef.current.style.height="24px";
    try {
      if(!conversationId){
        const created=await api<{conversation:Conversation}>("/api/conversations",{method:"POST",body:JSON.stringify({title:content.slice(0,80)||"New conversation",assistant_key:assistantKey})});
        conversationId=created.conversation.id;setActiveId(conversationId);setConversations(current=>[created.conversation,...current]);
      }
      if(pending){const existing=await api<ConversationResponse>(`/api/conversations/${conversationId}`);if(existing.messages.some(m=>m.id===optimistic.id)){setMessages(existing.messages);setNotice("Your previous message was saved. Chat history is refreshed.");return null;}}
      const saved=await sendWithProgress(`/api/conversations/${conversationId}/messages`,{content,attachment_ids:sentFiles.map(f=>f.id),request_id:optimistic.id,time_zone:Intl.DateTimeFormat().resolvedOptions().timeZone,use_chat_history:useChatHistory,language,reply_length:override?.voice?"short":replyLength,thinking:override?.voice?"minimal":thinking,research:override?.voice?null:research,export_type:override?.voice?null:format},next=>{
        setStage(next);
        if(next==="answering"){acknowledged=true;setMessages(current=>current.map(m=>m.id===optimistic.id?{...m,status:"complete"}:m));}
      },stop.signal);
      setStage(null);
      if(saved.assistant?.status==="complete"){reportOil("refilled");if(!saved.assistant.message?.metadata?.creation_request){reactMood(replyReaction(content,saved.assistant.message?.content||""))}}
      if(saved.assistant?.message){
        const reply=saved.assistant.message;
        setAnimatedId(reply.id);
        const intent=reply.metadata?.creation_request;
        if(intent?.kind==="image"&&(intent.libraryArtId||intent.sharedArtId||intent.ownedArtId))setFreshSavedArt(current=>({...current,[reply.id]:true}));
        if(approvedIntent&&approvedCost!==null&&intent?.kind===approvedIntent.kind&&intent.prompt===approvedIntent.prompt){
          setMediaApprovals(current=>({...current,[reply.id]:approvedCost}));
        }
      }
      setMessages(current=>[...current.map(m=>m.id===optimistic.id?{...saved.message,uiKey:optimistic.id}:m),...(saved.assistant?.message?[saved.assistant.message]:[])]);
      setAttachments([]);
      if (saved.assistant?.status === "not_connected" || saved.assistant?.status === "failed") {
        const detail=saved.assistant?.detail||"";if(/temporarily at capacity|search is busy/i.test(detail))reportOil("capacity");else reactMood("sad");
        setNotice(saved.assistant?.status==="not_connected"?"Chat is temporarily unavailable. Your message is saved.":detail||FRIENDLY_ERROR);
      }
      setFormat(null);await loadHistory(showArchived);
      // Preserve the reader’s scroll position and keyboard state when a reply finishes.
      return saved.assistant?.status==="complete"?saved.assistant.message?.content??null:null;
    } catch (error) {
      if(error instanceof ChatRequestError&&error.status===422&&error.studio===MUSIC_VIDEO_ROUTE){
        setMessages(current=>current.filter(m=>m.id!==optimistic.id));
        setInput(content);setAttachments(sentFiles);
        if(override?.voice){setNotice(MUSIC_VIDEO_INPUTS);return `${MUSIC_VIDEO_INPUTS} Open Music Video Studio in chat after the call.`;}
        setMusicStudioRequest(content);
        return null;
      }
      if(!stop.signal.aborted&&error instanceof ChatRequestError&&error.status===402)reportOil("gems");else if(!stop.signal.aborted&&error instanceof ChatRequestError&&error.status===429)reportOil("capacity");else if(!stop.signal.aborted)reactMood("sad");
      if(conversationId){try{const history=await api<ConversationResponse>(`/api/conversations/${conversationId}`);if(history.messages.some(m=>m.id===optimistic.id)){setMessages(history.messages);setHistoryError("Your message was saved. Chat history refreshed. If no reply arrived, you can send a new request.");return null;}}catch{/* Keep the original request ID on uncertain delivery. */}}
      const status=error instanceof ChatRequestError?error.status:0;
      const detail=stop.signal.aborted?"Response stopped.":status===402?"Not enough Gems for this request.":status===429?"Request limit reached. Try again shortly.":status===401?"Your session expired. Sign in again.":status===403?"This request is not authorized. Refresh and check your account.":"Message delivery could not be confirmed. Tap Retry message to check and resend without creating another copy.";
      setHistoryError(detail);setInput(content);setAttachments(sentFiles);
      setMessages(current=>current.map(m=>m.id===optimistic.id?{...m,status:"unconfirmed"}:m));
      return null;
    } finally {
      setStage(null);stopRef.current=null;sendLock.current=false;setSending(false);void refreshBalance();
    }
  };

  const toggleRecording = async () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setNotice("Voice input is not supported by this browser. Try a current version of Chrome, Edge, or Safari.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;
      audioChunksRef.current = [];
      const preferredType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus" : "";
      const recorder = new MediaRecorder(stream, preferredType ? { mimeType: preferredType } : undefined);
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        setNotice("Microphone recording failed. Check browser microphone permissions and try again.");
        setRecording(false);
      };
      recorder.onstop = async () => {
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        audioStreamRef.current?.getTracks().forEach((track) => track.stop());
        audioStreamRef.current = null;
        recorderRef.current = null;
        if (!blob.size) return;
        if (blob.size > 4 * 1024 * 1024) {
          setNotice("That recording is too large. Record a shorter voice message (maximum 4 MB).");
          return;
        }
        setTranscribing(true);
        setNotice("Transcribing your voice with Deepgram Nova-3…");
        try {
          const form = new FormData();
          form.append("audio", blob, "voice-message.webm");
          const response = await fetch("/api/voice/transcribe", {
            method: "POST", credentials: "same-origin", body: form, cache: "no-store",
          });
          const result = await response.json() as { transcript?: string; error?: string };
          if (!response.ok || !result.transcript) throw new Error(result.error || "Deepgram could not transcribe that recording.");
          onInputChange(input ? `${input} ${result.transcript}` : result.transcript);setNotice("Voice transcription added to your message. Review it, then press Send.");
          requestAnimationFrame(() => textareaRef.current?.focus({preventScroll:true}));
        } catch (error) {
          setNotice(FRIENDLY_ERROR);
        } finally {
          setTranscribing(false);
        }
      };
      recorder.start();
      setRecording(true);
      setNotice("Recording… press the microphone button again to stop.");
    } catch {
      setNotice("Microphone access was blocked. Allow microphone access for Klin and try again.");
    }
  };

  const speakMessage = async (message: ChatMessage) => {
    if (speakingId) return;
    setSpeakingId(message.id);const epoch=++speechEpoch.current;
    try {
      if(voice==="device"&&typeof speechSynthesis!=="undefined"){
        const utterance=new SpeechSynthesisUtterance(voicePlainText(message.content));if(language!=="auto")utterance.lang=language;else utterance.lang=/[¿¡ñáéíóú]/i.test(message.content)?"es":"en";
        const chosen=speechSynthesis.getVoices().find(v=>v.lang.toLowerCase().startsWith(utterance.lang));if(chosen)utterance.voice=chosen;
        utterance.onend=()=>setSpeakingId(null);utterance.onerror=()=>setSpeakingId(null);speechSynthesis.speak(utterance);return;
      }
      const response = await fetch("/api/voice/speak", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: message.content.slice(0,5000),voice }),
        cache: "no-store",
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(result.error || "Deepgram speech generation failed.");
      }
      const audioUrl = URL.createObjectURL(await response.blob());
      if(epoch!==speechEpoch.current){URL.revokeObjectURL(audioUrl);return;}
      const audio = new Audio(audioUrl);audioRef.current=audio;
      audio.onended = () => { URL.revokeObjectURL(audioUrl); setSpeakingId(null); };
      audio.onerror = () => { URL.revokeObjectURL(audioUrl); setSpeakingId(null); setNotice("Audio playback failed."); };
      await audio.play();
    } catch (error) {
      setSpeakingId(null);
      setNotice(FRIENDLY_ERROR);
    }
  };

  async function shareCallPicture(file:File,signal:AbortSignal){
    if(signal.aborted||sendLock.current||uploadLock.current||sending||uploading)throw Error("Wait until Klin is listening.");
    if(file.type!=="image/jpeg"||file.size<1||file.size>1024*1024)throw Error("Invalid camera picture.");
    const client=createSupabaseBrowserClient();uploadLock.current=true;setUploading(true);let attachment:ChatAttachment;
    try{const prepared=await api<{file:ChatAttachment;upload:{path:string;token:string}}>("/api/chat-files",{method:"POST",body:JSON.stringify({action:"reserve",name:"camera-picture.jpg",size_bytes:file.size}),signal});if(signal.aborted)throw Error("Picture sharing canceled.");const {error}=await client.storage.from(CHAT_FILE_BUCKET).uploadToSignedUrl(prepared.upload.path,prepared.upload.token,file,{contentType:"image/jpeg"});if(error||signal.aborted)throw Error("Picture sharing failed or canceled.");const done=await api<{file:ChatAttachment}>("/api/chat-files",{method:"POST",body:JSON.stringify({action:"confirm",id:prepared.file.id}),signal});attachment=done.file;}finally{uploadLock.current=false;setUploading(false)}
    if(signal.aborted)throw Error("Picture sharing canceled.");return sendMessage(undefined,{text:"Describe only the visible objects or scene in the attached camera picture. If you cannot actually see the image, say so. Do not identify people or infer private traits. Keep the answer brief.",files:[attachment],voice:true});
  }
  function startEducation(){if(sending||recording||transcribing||uploading||speakingId||sendLock.current||callMode)return;setToolsOpen(false);setEducationMode(true);}
  function startCall(){if(sending||recording||transcribing||uploading||speakingId||sendLock.current)return;setCompanionSound(true);void unlockCompanionSound("beep").catch(()=>{});setToolsOpen(false);setCallMode(true);}
  function exportMessage(m:ChatMessage,kind:ExportKind){try{const sources=m.metadata?.sources?.filter(s=>safeUrl(s.url))??[];downloadChatExport(m.content+(sources.length?"\n\nSources:\n"+sources.map(s=>s.title+": "+s.url).join("\n"):""),kind)}catch(e){setNotice(FRIENDLY_ERROR);}}
  async function messageAction(m:ChatMessage,action:"delete"|"feedback",rating?:"like"|"dislike"|null){
   if(!activeId||!validFileId(m.id)||sending||actionBusy)return;
   if(action==="delete"&&!window.confirm("Delete this message from chat history? Gems already used will not be refunded."))return;
   setActionBusy(true);setMessageMenu(null);try{await api(`/api/conversations/${activeId}/messages/${m.id}`,{method:"POST",body:JSON.stringify({action,rating})});setMessages(list=>action==="delete"?list.filter(x=>x.id!==m.id):list.map(x=>x.id===m.id?{...x,metadata:{...x.metadata,feedback:rating}}:x));}catch(e){setNotice(FRIENDLY_ERROR);}finally{setActionBusy(false);}
  }

  const onComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  };

  const onInputChange = (value: string) => {
    setInput(value);
    const element = textareaRef.current;
    if (element) {
      element.style.height = "24px";
      const nextHeight = Math.min(element.scrollHeight, 160);
      element.style.height = `${nextHeight}px`;
      setComposerHeight(nextHeight);
    }
  };

  const defaultSuggestions=[{label:"Plan a project",prompt:"Help me plan a new project step by step."},{label:"Create something",prompt:"Help me decide what to create."},{label:"Review an idea",prompt:"Review my idea and suggest ways to improve it."}];
  const recentTopics=useChatHistory?conversations.filter(t=>!t.archived_at&&t.id!==activeId&&t.title&&t.title!=="New conversation"&&!/\b(?:password|passcode|secret|api key|token|credit card|bank account|medical|diagnosis|address|phone number)\b|@|\d{7,}/i.test(t.title)).slice(0,3):[];
  const suggestedMessages=recentTopics.length?recentTopics.map(t=>({label:"Continue: "+t.title.slice(0,65),prompt:"Continue our previous conversation titled "+JSON.stringify(t.title.slice(0,120))+". Recap what we discussed and suggest the next step."})):defaultSuggestions;
  const visibleMessages = messages;
  useEffect(() => { const history = () => setMobileHistoryOpen(true); const fresh = () => { if (!sending && !loadingConversation && !creatingConversation && !uploading) { saveDraft();setActiveId(null); setMessages([]); restoreDraft(null); setNotice(""); setHistoryError(""); setMobileHistoryOpen(false); requestAnimationFrame(() => textareaRef.current?.focus({preventScroll:true})); } }; window.addEventListener("klin:chat:history", history); window.addEventListener("klin:chat:new", fresh); return () => { window.removeEventListener("klin:chat:history", history); window.removeEventListener("klin:chat:new", fresh); }; }, [sending, loadingConversation, creatingConversation, uploading,activeId,input,attachments]);

  return <section className="klin-clean-chat" style={{position:"relative"}}>
    {mobileHistoryOpen && <><button className="klin-clean-history-scrim" aria-label="Close chat history" onClick={()=>setMobileHistoryOpen(false)}/><aside className="klin-clean-history" aria-label="Chat history">
      <div className="klin-clean-history-header"><h2>Chat history</h2><button className="klin-clean-icon" aria-label="Close history" onClick={()=>setMobileHistoryOpen(false)}><X size={20}/></button></div>
      <button className="klin-clean-new" disabled={creatingConversation||sending||loadingConversation||uploading} onClick={()=>void startConversation()}><Plus size={18}/> New chat</button>
      <button className="klin-clean-history-filter" onClick={()=>{setShowArchived(v=>!v);void loadHistory(!showArchived)}}>{showArchived?"Show recent chats":"Archived chats"}</button>
      <div className="klin-clean-history-list">{loadingHistory?<p>Loading…</p>:conversations.length===0?<p>No chats yet.</p>:conversations.map(t=><div className="klin-clean-history-row" key={t.id}><button className="klin-clean-history-title" disabled={sending||loadingConversation||uploading} onClick={()=>void openConversation(t.id)}><MessageSquare size={16}/><span>{t.title||"New conversation"}</span></button><button className="klin-clean-icon" disabled={sending||loadingConversation||uploading} aria-label={showArchived?"Restore chat":"Archive chat"} onClick={()=>void archiveConversation(t)}>{showArchived?<RefreshCw size={15}/>:<Archive size={15}/>}</button></div>)}</div>
    </aside></>}
    <div className="klin-chat-utility"><a href="/wallet" className="klin-chat-balance" title={chatBalance===null?"Open Wallet":chatBalance.toLocaleString("en-US",{maximumFractionDigits:1})+" chat Gems · Open Wallet"} aria-label={chatBalance===null?"Open Wallet":chatBalance.toLocaleString("en-US",{maximumFractionDigits:1})+" chat Gems. Open Wallet"}><KlinGem size={20}/><span className="klin-balance-copy"><span>{chatBalance===null?"Wallet":compactGems(chatBalance)+" Gems"}</span><small>{privateTest?"Free messages":"0.7 / message"}</small></span>{gemMotion&&<span key={gemMotion.id} aria-hidden="true" style={{position:"absolute",left:2,top:-4,pointerEvents:"none",zIndex:8,whiteSpace:"nowrap",color:gemMotion.kind==="earn"?"#98ffe1":"#e4efff",animation:gemMotion.kind==="earn"?"klinGemEarn 1.2s ease-out both":"klinGemSpend 1.2s ease-out both"}}><KlinGem size={26} animated={false}/> {gemMotion.kind==="earn"?"+":"−"}{gemMotion.amount}</span>}<style>{`@keyframes klinGemSpend{0%{transform:translate(0,0) scale(1);opacity:1}65%{transform:translate(46px,30px) scale(.8);opacity:1}100%{transform:translate(58px,38px) scale(.15);opacity:0}} @keyframes klinGemEarn{0%{transform:translate(45px,35px) scale(.5);opacity:0}55%{transform:translate(0,-5px) scale(1.2);opacity:1}100%{transform:translate(0,0) scale(.7);opacity:0}} @media(prefers-reduced-motion:reduce){.klin-chat-utility span{animation:none!important}}`}</style></a><a className="klin-chat-earn" href="/rewards"><KlinGem size={17}/> Earn Gems</a><button type="button" aria-label="Voice and language settings" onClick={()=>setPrefsOpen(v=>!v)}><Settings2 size={18}/></button></div>
    {prefsOpen&&<section className="klin-chat-preferences" aria-label="Chat settings"><div className="klin-chat-preferences-heading"><strong>Chat settings</strong><button onClick={()=>setPrefsOpen(false)} aria-label="Close settings"><X size={18}/></button></div><label>Language<select value={language} onChange={e=>savePrefs(e.target.value,voice,replyLength)}>{LANGUAGES.map(l=><option key={l.code} value={l.code}>{l.label}</option>)}</select></label><CompanionAppearanceFields/><label>Voice<select value={voice} onChange={e=>savePrefs(language,e.target.value,replyLength)}>{VOICES.map(v=><option key={v.id} value={v.id}>{v.label}</option>)}</select></label><label>Reply length<select value={replyLength} onChange={e=>savePrefs(language,voice,e.target.value)}><option value="short">Short</option><option value="balanced">Balanced</option><option value="detailed">Detailed</option></select></label><label>Thinking level<select value={thinking} onChange={e=>{const next=e.target.value as "minimal"|"medium"|"high";setThinking(next);storePrefs({language,voice,replyLength,thinking:next,useChatHistory})}}><option value="minimal">Instant</option><option value="medium">Medium</option><option value="high">High</option></select></label><CompanionFormViewer/><button type="button" onClick={()=>{setPrefsOpen(false);setAvatarEdit(true)}}>Customize your 3D avatar</button><label className="klin-history-consent"><span>Companion sounds</span><input type="checkbox" checked={actionSound} onChange={e=>void testSound(e.target.checked)}/></label><button type="button" onClick={()=>void testSound()}>Test sound</button>{soundStatus&&<small role="status">{soundStatus}</small>}<details><summary>Audio troubleshooting</summary><button type="button" onClick={()=>{setSoundStatus("");void enableNativeCompanionSound().then(()=>setSoundStatus("Native sound mode enabled.")).catch(e=>setSoundStatus(e instanceof Error?e.message:"Native playback failed."))}}>Use native audio mode</button><p>Press play to test a real audio file independently of the animations.</p><audio controls preload="none" src="/api/companion-sound/beep" style={{width:"100%",maxWidth:300}}/><p><a href="/api/companion-sound/bark" target="_blank" rel="noreferrer">Open dog sound directly</a></p></details><label className="klin-history-consent"><span>Animated Klinie companion</span><input type="checkbox" checked={companionEnabled} onChange={e=>toggleCompanion(e.target.checked)}/></label><label className="klin-history-consent"><span>Use previous chats</span><input type="checkbox" checked={useChatHistory} onChange={e=>{const enabled=e.target.checked;setUseChatHistory(enabled);storePrefs({language,voice,replyLength,thinking,useChatHistory:enabled})}}/></label><small>Relevant excerpts from your own recent chats may be provided to the AI model. Archived chats are excluded. Turning this off stops cross-chat retrieval on this browser.</small><small>Voice is saved to your account. Other chat settings are saved on this device.</small></section>}
    {musicStudioRequest!==null&&<MusicVideoStudio request={musicStudioRequest} onClose={()=>setMusicStudioRequest(null)}/> }
    {educationMode&&<KlinEducation onClose={()=>setEducationMode(false)}/>}
    {callMode&&<KlinVoiceCall accountId={accountId} language={language} voice={voice} freeMessages={privateTest} balance={chatBalance} onTurn={text=>sendMessage(undefined,{text,files:[],voice:true})} onView={shareCallPicture} onEnd={()=>setCallMode(false)}/>}
    <div className="klin-clean-chat-scroll" ref={scrollRef} tabIndex={0} aria-label="Conversation history" onScroll={e=>{const n=e.currentTarget,top=Math.max(0,n.scrollTop),delta=top-lastScrollTop.current,gap=n.scrollHeight-top-n.clientHeight;lastScrollTop.current=top;if(delta< -3&&gap>48&&(touchStartY.current!==null||performance.now()<manualUntil.current))pauseFollowing();else if(gap<32){stickToBottom.current=true;setFollowing(true)}}} onWheel={e=>{manualUntil.current=performance.now()+350;if(e.deltaY<0)pauseFollowing()}} onTouchStart={e=>{touchStartY.current=e.touches[0]?.clientY??null;manualUntil.current=performance.now()+350}} onTouchMove={e=>{const y=e.touches[0]?.clientY;if(y!==undefined&&touchStartY.current!==null&&y-touchStartY.current>5){pauseFollowing();manualUntil.current=performance.now()+350}}} onTouchEnd={releaseScroll} onTouchCancel={releaseScroll} onKeyDown={e=>{if(e.key==="PageUp"||e.key==="Home"||e.key==="ArrowUp")pauseFollowing()}}>
      {privateTest&&<details style={{margin:"8px 0 16px",padding:10,border:"1px solid #365a80",borderRadius:12,background:"#102542",color:"#dceaff"}}><summary>Preview admin &amp; test tools</summary><p>Verified preview owner · Free messages · Provider media limits still apply.</p><button type="button" disabled={checkingOil} onClick={()=>void checkMediaAvailability()}>Check creation allowance</button>{availability?.map(a=><p key={a.kind}>{a.kind}: {a.remaining}/{a.limit} image/video pool slots remaining. {a.nextSlot?"Earliest possible release: "+new Date(a.nextSlot).toLocaleString():"Provider availability is not guaranteed."}</p>)}{availabilityError&&<p role="status">{availabilityError}</p>}<CompanionFormViewer/><div style={{display:"grid",gap:10,marginTop:12}}><PrivateCreationTest/>{testLink&&<a href={testLink} target="_blank" rel="noopener noreferrer">Open private ChatGPT conversation</a>}<label style={{fontSize:12}}>Private ChatGPT conversation shortcut<input type="url" value={testLinkDraft} onChange={e=>setTestLinkDraft(e.target.value)} placeholder="https://chatgpt.com/c/..." style={{display:"block",width:"100%",padding:8,marginTop:4,background:"#0b1b32",color:"#e7f3ff",border:"1px solid #42628a",borderRadius:8}}/></label><div style={{display:"flex",gap:8}}><button type="button" onClick={saveTestLink}>Save shortcut</button>{testLink&&<button type="button" onClick={()=>{try{localStorage.removeItem("klin-xzello-private-chat-shortcut")}catch{}setTestLink("");setTestLinkDraft("");setTestLinkError("")}}>Remove</button>}</div><small>Stored only on this browser. ChatGPT still requires your own login.</small>{testLinkError&&<small role="status">{testLinkError}</small>}</div></details>}
      {loadingConversation?<div className="klin-clean-chat-loading" role="status">Opening chat…</div>:visibleMessages.length===0?
        <div className="klin-clean-welcome">
          <div className="klin-clean-welcome-spacer"/>
          <div className="klin-clean-suggestions">
            {suggestedMessages.map(s=><button key={s.label} onClick={()=>{onInputChange(s.prompt);requestAnimationFrame(()=>textareaRef.current?.focus({preventScroll:true}))}}><MessageSquare size={17}/><span>{s.label}</span></button>)}
            {!loadingHistory&&conversations.length>0&&<button onClick={()=>setMobileHistoryOpen(true)}><Archive size={17}/><span>Continue a recent chat</span></button>}
          </div>
        </div>:
        <div className="klin-clean-messages">{visibleMessages.map(m=><article key={m.uiKey||m.id} className={"klin-clean-message "+(m.role==="user"?"user":"assistant")+(m.status==="sending"?" klin-message-arriving":"")+(m.id===animatedId?" klin-message-arriving":"")}><div>{m.role!=="user"&&<strong>{assistantName}</strong>}{m.role==="assistant"&&m.metadata?.creation_request?.prompt&&["image","video"].includes(m.metadata.creation_request.kind)?null:m.id===animatedId&&m.role==="assistant"?<AnimatedReply text={m.content} onGrow={followReply}/>:<LinkedText text={m.content}/>}{Array.isArray(m.metadata?.attachments)&&<div className="klin-chat-attachments">{m.metadata.attachments.filter(f=>f&&validFileId(f.id)&&typeof f.name==="string").slice(0,5).map(f=>f.mime.startsWith("image/")?<ChatImage key={f.id} file={f} onDownload={()=>void downloadFile(f)}/>:<button key={f.id} type="button" onClick={()=>void downloadFile(f)} className="klin-chat-file-chip"><span>{f.name}</span><small>{(Number(f.size_bytes)/1048576).toFixed(2)} MB · Download</small></button>)}</div>}{m.role==="assistant"&&Array.isArray(m.metadata?.sources)&&m.metadata.sources.length>0&&<details className="klin-chat-sources" open><summary>Sources</summary>{m.metadata.sources.filter(s=>safeUrl(s.url)).map((s,i)=><a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">{i+1}. {s.title}</a>)}</details>}
{m.role==="assistant"&&m.metadata?.creation_request&&<ChatCreation key={m.id} request={m.metadata.creation_request} id={m.id} autoCost={mediaApprovals[m.id]} animateSaved={Boolean(freshSavedArt[m.id])} onSavedDrawn={()=>finishSavedDrawing(m.id)} onActivity={onCreationActivity} onOil={reason=>reportOil(reason,"creation")} paused={creationPaused} skipAnimation={Boolean(skippedCreations[m.id])} onAutoStart={()=>setMediaApprovals(current=>{const next={...current};delete next[m.id];return next})} onGrow={followReply} onBalance={()=>void refreshBalance()}/>} {m.role==="assistant"&&m.metadata?.message_draft&&<MessageApproval draft={m.metadata.message_draft}/>} {m.role==="assistant"&&exportKind(m.metadata?.export_type)&&<button className="klin-chat-file-chip" type="button" onClick={()=>exportMessage(m,exportKind(m.metadata?.export_type)!)}><FileText size={19}/> Download {m.metadata?.export_type?.toUpperCase()}</button>}
{m.role==="user"&&musicVideoRequest(draftParts(m.content).text)&&<button type="button" className="klin-chat-file-chip" onClick={()=>setMusicStudioRequest(m.content)}><Music size={17}/> Create music video from this request</button>}
<div className="klin-clean-message-meta"><small>{m.status==="sending"?"Sending…":m.status==="unconfirmed"?"Not confirmed · retry":m.status==="failed"?"Not saved":formatTime(m.created_at)}</small>{m.role==="assistant"&&<button onClick={()=>void speakMessage(m)} disabled={Boolean(speakingId)} aria-label="Read response aloud"><Volume2 size={15}/>{speakingId===m.id?"Playing…":"Listen"}</button>}{m.role==="assistant"&&<><button disabled={sending||actionBusy} aria-label="Like response" aria-pressed={m.metadata?.feedback==="like"} onClick={()=>void messageAction(m,"feedback",m.metadata?.feedback==="like"?null:"like")}><ThumbsUp size={15}/></button><button disabled={sending||actionBusy} aria-label="Dislike response" aria-pressed={m.metadata?.feedback==="dislike"} onClick={()=>void messageAction(m,"feedback",m.metadata?.feedback==="dislike"?null:"dislike")}><ThumbsDown size={15}/></button></>}{m.status==="unconfirmed"&&m.role==="user"&&<button type="button" disabled={sending||composerLocked} onClick={()=>void sendMessage(undefined,{text:m.content,files:m.metadata?.attachments??[]})}><RefreshCw size={14}/> Retry message</button>}{m.status!=="sending"&&<button aria-label="Message actions" onClick={()=>setMessageMenu(messageMenu===m.id?null:m.id)}><MoreHorizontal size={18}/></button>}</div>{messageMenu===m.id&&<div className="klin-message-actions">{m.role==="user"&&<><button disabled={sending} onClick={()=>{setMessageMenu(null);onInputChange(m.content);setAttachments(m.metadata?.attachments??[]);requestAnimationFrame(()=>textareaRef.current?.focus({preventScroll:true}))}}><Pencil size={14}/> Edit &amp; resend</button><button disabled={sending} onClick={()=>{setMessageMenu(null);void sendMessage(undefined,{text:m.content,files:m.metadata?.attachments??[]})}}><RefreshCw size={14}/> Resend</button></>}{m.role==="assistant"&&<><button onClick={()=>exportMessage(m,"pdf")}><FileText size={14}/> Download PDF</button><button onClick={()=>exportMessage(m,"txt")}>Download text</button><button onClick={()=>exportMessage(m,"md")}>Download Markdown</button></>}<button disabled={sending||actionBusy} onClick={()=>void messageAction(m,"delete")}><Trash2 size={14}/> Delete</button></div>}</div></article>)}{stage&&<div className="klin-chat-progress" role="status" aria-live="polite"><div className="klin-chat-progress-dots" aria-hidden="true"><i/><i/><i/></div><span>{stage==="waiting"?"Message saved · waiting for available capacity…":stage==="sending"?"Sending message…":stage==="reading"?"Reading message…":stage==="searching"?"Searching the web…":stage==="youtube"?"Finding YouTube videos…":stage==="researching"?"Researching sources…":"Answering your question…"}</span></div>}<div ref={bottomRef}/></div>}
    </div>
    {companionEnabled&&(!creationActive||creationPaused)&&!mobileHistoryOpen&&!prefsOpen&&!toolsOpen&&!emojiOpen&&!callMode&&!educationMode&&!input.trim()&&!loadingConversation&&!messageMenu&&(!oil||oil==="capacity"||action)&&<ChatCompanion areaRef={scrollRef} mood={action||"idle"} reaction={actionId} command={Boolean(action)}/>}
    {avatarLoaded&&(!avatar||avatarEdit)&&<div style={{position:"absolute",inset:0,zIndex:20,background:"#0a172beb",overflow:"auto",padding:14}}>{avatar&&<button type="button" onClick={()=>setAvatarEdit(false)}>Close</button>}<AvatarEditor avatar={avatar} verified={avatarVerified} onSaved={a=>{setAvatar(a);setAvatarEdit(false);void refreshBalance()}}/></div>}
    {avatarError&&<div role="status" style={{padding:8}}>{avatarError} <button type="button" onClick={()=>void loadAvatar()}>Retry</button></div>}
    <div className="klin-clean-composer-area">
      {dismissedMusicPrompt!==input&&musicDraft&&<div className="klin-chat-mode"><button type="button" onClick={()=>setMusicStudioRequest(input)}>Open music video studio</button><button type="button" aria-label="Dismiss music video suggestion" onClick={()=>setDismissedMusicPrompt(input)}>×</button></div>}
      {messages.length>0&&<button type="button" className="klin-jump-latest" onClick={jumpLatest} aria-label="Jump to latest reply" title={following?"At the latest message":"Newer messages below"}>Latest ↓</button>}
      {(notice||historyError)&&<p className="klin-clean-chat-notice" role="status">{historyError||notice}</p>}
      {attachments.length>0&&<div className="klin-chat-attachments">{attachments.map(f=><div key={f.id} className="klin-chat-file-chip"><span>{f.name}</span><small>{(f.size_bytes/1048576).toFixed(2)} MB</small><button type="button" disabled={sending||uploading} aria-label={"Remove "+f.name+" from draft"} onClick={()=>setAttachments(list=>list.filter(x=>x.id!==f.id))}><X size={15}/></button></div>)}</div>}
      {uploading&&<p role="status" className="klin-clean-chat-notice">Uploading files…</p>}
      {research&&<div className="klin-chat-mode"><span>{research==="deep"?"Deep research":research==="youtube"?"YouTube search":"Web search"}</span><button onClick={()=>setResearch(null)} aria-label="Disable research"><X size={15}/></button></div>}{format&&<div className="klin-chat-mode"><span>Create {format.toUpperCase()}</span><button onClick={()=>setFormat(null)} aria-label="Cancel file creation"><X size={15}/></button></div>}
      {emojiOpen&&<div aria-label="Klin emoji picker" style={{background:"#102b4b",border:"1px solid #365f8b",borderRadius:12,padding:10,marginBottom:8,maxHeight:"min(45dvh,350px)",overflow:"auto"}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}><strong>{emojiMaker?"Create your emoji":"Klin emojis"}</strong><button type="button" onClick={()=>setEmojiMaker(v=>!v)}>{emojiMaker?"Back":"Make your own"}</button><button type="button" onClick={()=>setEmojiOpen(false)} aria-label="Close emoji picker"><X size={16}/></button></div>{emojiMaker?<div className="klin-emoji-maker"><div className="klin-emoji-preview"><KlinEmoji name={emojiDesign} customColor={emojiColor} customLabel={emojiName} motion={emojiMotion} key={emojiDesign+emojiColor+emojiMotion}/></div><label>Name<input value={emojiName} maxLength={20} onChange={e=>setEmojiName(e.target.value)}/></label><label>Design<select value={emojiDesign} onChange={e=>{const k=e.target.value as KlinEmojiKey;setEmojiDesign(k);setEmojiColor(KLIN_EMOJIS[k].color)}}>{klinEmojiKeys.map(k=><option key={k} value={k}>{KLIN_EMOJIS[k].label}</option>)}</select></label><label>Color<input type="color" value={emojiColor} onChange={e=>setEmojiColor(e.target.value)}/></label><label>Animation<select value={emojiMotion} onChange={e=>setEmojiMotion(e.target.value as EmojiMotion)}>{motions.map(m=><option key={m}>{m}</option>)}</select></label><button type="button" onClick={createOwnEmoji}>Save and insert</button><small>Saved on this browser for your account. No creation fee. Normal chat charges apply when sent.</small></div>:<>{savedEmojis.length>0&&<div className="klin-emoji-saved"><strong>Your emojis</strong><div>{savedEmojis.map(token=><span key={token}><button type="button" aria-label="Insert custom emoji" onClick={()=>{onInputChange(input+" "+token+" ");setEmojiOpen(false);textareaRef.current?.focus()}}><EmojiText text={token}/></button><button type="button" aria-label="Remove saved emoji" onClick={()=>saveEmojiList(savedEmojis.filter(x=>x!==token))}>×</button></span>)}</div></div>}<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(36px,1fr))",gap:5}}>{klinEmojiKeys.map(key=><button type="button" key={key} title={KLIN_EMOJIS[key].label} aria-label={"Insert "+KLIN_EMOJIS[key].label} style={{padding:4,fontSize:19,background:"transparent",border:0}} onClick={()=>{onInputChange(input+(input&&!/\s$/.test(input)?" ":"")+":klin_"+key+": ");setEmojiOpen(false);textareaRef.current?.focus()}}><KlinEmoji name={key}/></button>)}{("😀 😃 😄 😁 😆 😂 🤣 😊 🙂 🙃 😉 🥰 😍 🤩 😘 😋 😛 😜 🤪 🤔 🫡 🤫 😶 😏 😬 🙄 😮 😱 😨 😢 😭 😤 😡 😴 🤤 🤯 🥳 😎 🤓 🧐 🫠 🤗 🤝 👋 👍 👎 👏 🙌 🫶 ❤️ 🩷 💙 💚 💛 💜 🖤 🤍 💔 ❤️‍🔥 🔥 ✨ ⭐ 🌟 💫 💎 🎉 🎊 🎈 🚀 🛸 🤖 👾 🎮 🎵 🎧 🎬 🎨 🖼️ 📷 📱 💻 🐶 🐱 🐰 🐻 🦊 🦁 🐉 🦋 🐝 🐬 🐢 🌸 🌈 ☀️ 🌙 ⚡ 🍕 🍔 🍓 🍉 🎂 🧋 ⚽ 🏀 🏆 🏅 ✅ ❌ ❓ ❗ 💯 🇺🇸 🇨🇦 🇯🇵 👨‍💻 👩‍💻 🧑‍🎨").split(" ").map((emoji,i)=><button type="button" key={"standard-"+i} aria-label={"Insert "+emoji} style={{padding:4,fontSize:22,background:"transparent",border:0}} onClick={()=>{onInputChange(input+emoji);setEmojiOpen(false);textareaRef.current?.focus()}}>{emoji}</button>)}</div></>}</div>}
      {toolsOpen&&<div className="klin-chat-tools"><button type="button" onClick={()=>{setToolsOpen(false);setMusicStudioRequest("")}}><Music size={18}/> Music video studio</button><button type="button" onClick={()=>{setToolsOpen(false);setEmojiOpen(true)}}>😀 Emojis</button><button type="button" onClick={()=>{setToolsOpen(false);gifInput.current?.click()}}>GIF · Upload animation</button><button onClick={()=>{setToolsOpen(false);fileInput.current?.click()}}><Paperclip size={18}/> Upload files</button><button onClick={()=>{setResearch("web");setToolsOpen(false)}}><Globe2 size={18}/> Web search</button><button onClick={()=>{setResearch("youtube");setToolsOpen(false)}}><Youtube size={18}/> YouTube search</button><button onClick={()=>{setResearch("deep");setToolsOpen(false)}}><Search size={18}/> Deep research</button><button onClick={()=>{setFormat("pdf");setToolsOpen(false)}}><FileText size={18}/> Create PDF</button><button onClick={()=>{setFormat("txt");setToolsOpen(false)}}><FileText size={18}/> Create text file</button><button onClick={()=>{setFormat("md");setToolsOpen(false)}}><FileText size={18}/> Create Markdown</button><button onClick={startCall}><Phone size={18}/> Face call</button><button type="button" onClick={startEducation}><Phone size={18}/> Klin Educational Face Time</button><button onClick={()=>{setToolsOpen(false);onInputChange("Create an image of ");textareaRef.current?.focus()}}>Create image</button><button onClick={()=>{setToolsOpen(false);onInputChange("Create a video of ");textareaRef.current?.focus()}}>Create video</button><button onClick={()=>{setToolsOpen(false);onInputChange("Build a website for ");textareaRef.current?.focus()}}>Build website</button><button onClick={()=>{setToolsOpen(false);onInputChange("Build an app for ");textareaRef.current?.focus()}}>Build app</button><button onClick={()=>{setToolsOpen(false);onInputChange("Build a game about ");textareaRef.current?.focus()}}>Build game</button></div>}
      {draftMediaCost!==null&&<p style={{fontSize:12,color:"#b1c7e2",margin:"0 0 5px"}}>Send to create {draftMedia?.kind} · {draftMediaCost} Gems{privateTest?" · free preview message":" + 0.7 chat Gems"}</p>}
      {oil&&!creationActive&&!oilDismissed&&<OilStatus state={oil} source={oilSource.current} refreshing={checkingOil} onDismiss={()=>setOilDismissed(true)} onRefresh={oil==="gems"?()=>{setCheckingOil(true);void refreshBalance().finally(()=>setCheckingOil(false))}:oil==="capacity"&&oilSource.current==="creation"?()=>void checkMediaAvailability():undefined}/>}
      {oil==="capacity"&&!oilDismissed&&oilSource.current==="creation"&&availability&&<div role="status" style={{fontSize:12,padding:"5px 10px",color:"#c7deef"}}>{availability.map(a=><div key={a.kind}>{a.kind}: {a.remaining}/{a.limit} shared slots remaining. {a.nextSlot?"Earliest possible release: "+new Date(a.nextSlot).toLocaleString():"Live creation availability not verified."}</div>)}</div>}
      {creationActive&&<div className="klin-creation-controls" role="status" style={{display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:8,padding:"8px 12px",marginBottom:6,borderRadius:12,background:"#102542",color:"#e3efff",fontSize:13}}><span style={{flex:"1 1 100%"}}>{allActiveSkipped?"Animation skipped · generation continues":creationPaused?"Chat enabled · creation continues":"Creation in progress"}</span>{!allActiveSkipped&&<><button type="button" onClick={()=>setCreationPaused(v=>!v)} style={{flex:1,padding:"8px 10px",borderRadius:10,border:"1px solid #527aa4",background:"#17365a",color:"#edf5ff"}}>{creationPaused?"Resume animation":"Pause to chat"}</button><button type="button" onClick={skipActiveAnimation} style={{flex:1,padding:"8px 10px",borderRadius:10,border:"1px solid #85b7e7",background:"#245680",color:"#fff"}}>Skip animation</button></>}</div>}
      <form className="klin-clean-composer" onSubmit={e=>void sendMessage(e)}>
        <input ref={gifInput} type="file" accept=".gif,image/gif" hidden onChange={e=>{void pickFiles(e.target.files);e.target.value=""}}/><input ref={fileInput} type="file" multiple accept={CHAT_FILE_ACCEPT} hidden onChange={e=>void pickFiles(e.target.files)}/>
        <button type="button" className="klin-clean-attach" title="Chat tools" aria-label="Open chat tools" aria-expanded={toolsOpen} disabled={uploading||sending||composerLocked} onClick={()=>setToolsOpen(v=>!v)}><Plus size={22}/></button>
        <div className="klin-composer-entry">{draftParts(input).tokens.length>0&&<div className="klin-composer-emoji-chips" aria-label="Emojis in message">{draftParts(input).tokens.map((token,index)=><span key={index} className="klin-composer-emoji-chip"><EmojiText text={token}/><button type="button" aria-label={"Remove emoji "+(index+1)} onClick={()=>onInputChange(composeDraft(draftParts(input).text,draftParts(input).tokens.filter((_,i)=>i!==index)))}>×</button></span>)}</div>}<textarea ref={textareaRef} value={draftParts(input).text} onChange={e=>onInputChange(composeDraft(e.target.value,draftParts(input).tokens))} onKeyDown={onComposerKeyDown} placeholder={composerLocked?"Creating… pause to chat":`Ask ${assistantName}`} disabled={composerLocked} rows={1} style={{height:composerHeight}} aria-label={`Message ${assistantName}`}/></div>
        <button type="button" className={"klin-clean-voice"+(recording?" recording":"")} disabled={transcribing||sending||Boolean(speakingId)||composerLocked} onClick={()=>void toggleRecording()} aria-label={recording?"Stop recording":"Record voice message"}>{transcribing?<RefreshCw size={20}/>:recording?<Square size={20}/>:<Mic size={21}/>}</button>
        {sending?<button type="button" className="klin-clean-send" onClick={()=>stopRef.current?.abort()} aria-label="Stop response"><Square size={18}/></button>:!input.trim()&&!attachments.length?<button type="button" className="klin-clean-send" onClick={startCall} disabled={recording||transcribing||uploading||Boolean(speakingId)||composerLocked} aria-label="Start face call"><Phone size={20}/></button>:<button className="klin-clean-send" type="submit" disabled={(!input.trim()&&!attachments.length)||sending||loadingConversation||uploading||composerLocked} aria-label="Send message">{sending?<RefreshCw className="klin-send-spinning" size={20}/>:<Send size={20}/>}</button>}
      </form>
      <p className="klin-clean-disclaimer">{assistantName} can make mistakes. Check important information.</p>
    </div>
  </section>
}

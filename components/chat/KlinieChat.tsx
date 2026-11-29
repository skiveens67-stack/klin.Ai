"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import {
  Archive, MessageSquare, Mic, Plus, RefreshCw, Send, Square, Volume2, X,
} from "lucide-react";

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
  role: "user" | "assistant" | "system";
  content: string;
  status?: string;
  created_at: string;
};

type ConversationResponse = { conversation: Conversation; messages: ChatMessage[] };
type ApiError = { error?: string };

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

function newLocalId() {
  return `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export default function KlinieChat({ assistantKey = "klinie", assistantName = "Klinie" }: { assistantKey?: "klinie" | "xzello"; assistantName?: string }) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [sending, setSending] = useState(false);
  const [creatingConversation, setCreatingConversation] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [composerHeight, setComposerHeight] = useState(24);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const loadHistory = useCallback(async (archived = false) => {
    setLoadingHistory(true);
    setHistoryError("");
    try {
      const result = await api<{ conversations: Conversation[] }>(
        `/api/conversations?archived=${archived ? "true" : "false"}&assistant=${assistantKey}`,
      );
      setConversations(result.conversations ?? []);
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : "Could not load chat history.");
    } finally {
      setLoadingHistory(false);
    }
  }, [assistantKey]);

  const openConversation = useCallback(async (id: string) => {
    setLoadingConversation(true);
    setHistoryError("");
    setNotice("");
    try {
      const result = await api<ConversationResponse>(`/api/conversations/${id}`);
      setActiveId(id);
      setMessages(result.messages ?? []);
      setMobileHistoryOpen(false);
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : "Could not open this conversation.");
    } finally {
      setLoadingConversation(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (messages.length > 0) {
      bottomRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
    }
  }, [messages.length]);

  const startConversation = async () => {
    if (creatingConversation) return;
    setCreatingConversation(true);
    setHistoryError("");
    setNotice("");
    try {
      const result = await api<{ conversation: Conversation }>("/api/conversations", {
        method: "POST",
        body: JSON.stringify({ title: "New conversation", assistant_key: assistantKey }),
      });
      setConversations((current) => [result.conversation, ...current.filter((item) => item.id !== result.conversation.id)]);
      setActiveId(result.conversation.id);
      setMessages([]);
      setMobileHistoryOpen(false);
      requestAnimationFrame(() => textareaRef.current?.focus());
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : "Could not create a conversation.");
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
      setHistoryError(error instanceof Error ? error.message : "Could not update this conversation.");
    }
  };

  const sendMessage = async (event?: FormEvent) => {
    event?.preventDefault();
    const content = input.trim();
    if (!content || sending) return;
    setHistoryError("");
    setNotice("");
    setSending(true);
    let conversationId = activeId;

    try {
      if (!conversationId) {
        const created = await api<{ conversation: Conversation }>("/api/conversations", {
          method: "POST",
          body: JSON.stringify({ title: content.slice(0, 80) || "New conversation", assistant_key: assistantKey }),
        });
        conversationId = created.conversation.id;
        setActiveId(conversationId);
        setConversations((current) => [created.conversation, ...current]);
      }

      const optimistic: ChatMessage = {
        id: newLocalId(),
        role: "user",
        content,
        status: "sending",
        created_at: new Date().toISOString(),
      };
      setMessages((current) => [...current, optimistic]);
      setInput("");
      setComposerHeight(24);
      if (textareaRef.current) textareaRef.current.style.height = "24px";

      const saved = await api<{
        message: ChatMessage;
        assistant?: { status?: string; detail?: string; message?: ChatMessage };
      }>(`/api/conversations/${conversationId}/messages`, {
        method: "POST",
        body: JSON.stringify({ content }),
      });

      setMessages((current) => [
        ...current.map((message) => message.id === optimistic.id ? saved.message : message),
        ...(saved.assistant?.message ? [saved.assistant.message] : []),
      ]);
      if (saved.assistant?.status === "not_connected" || saved.assistant?.status === "failed") {
        setNotice(saved.assistant.detail || "Your message was saved, but Klinie could not generate a reply.");
      }
      await loadHistory(showArchived);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          textareaRef.current.style.height = "24px";
        }
      });
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : "Message could not be saved.");
      setMessages((current) => current.map((message) =>
        message.status === "sending" ? { ...message, status: "failed" } : message,
      ));
    } finally {
      setSending(false);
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
          onInputChange(input ? `${input} ${result.transcript}` : result.transcript);
          setNotice("Voice transcription added to your message. Review it, then press Send.");
          requestAnimationFrame(() => textareaRef.current?.focus());
        } catch (error) {
          setNotice(error instanceof Error ? error.message : "Voice transcription failed.");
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
    setSpeakingId(message.id);
    try {
      const response = await fetch("/api/voice/speak", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: message.content }),
        cache: "no-store",
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(result.error || "Deepgram speech generation failed.");
      }
      const audioUrl = URL.createObjectURL(await response.blob());
      const audio = new Audio(audioUrl);
      audio.onended = () => { URL.revokeObjectURL(audioUrl); setSpeakingId(null); };
      audio.onerror = () => { URL.revokeObjectURL(audioUrl); setSpeakingId(null); setNotice("Audio playback failed."); };
      await audio.play();
    } catch (error) {
      setSpeakingId(null);
      setNotice(error instanceof Error ? error.message : "Could not play this response.");
    }
  };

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

  const visibleMessages = messages;
  useEffect(() => { const history = () => setMobileHistoryOpen(true); const fresh = () => { if (!sending && !loadingConversation && !creatingConversation) { setActiveId(null); setMessages([]); setInput(""); setComposerHeight(24); setNotice(""); setHistoryError(""); setMobileHistoryOpen(false); requestAnimationFrame(() => textareaRef.current?.focus()); } }; window.addEventListener("klin:chat:history", history); window.addEventListener("klin:chat:new", fresh); return () => { window.removeEventListener("klin:chat:history", history); window.removeEventListener("klin:chat:new", fresh); }; }, [sending, loadingConversation, creatingConversation]);

  return <section className="klin-clean-chat">
    {mobileHistoryOpen && <><button className="klin-clean-history-scrim" aria-label="Close chat history" onClick={()=>setMobileHistoryOpen(false)}/><aside className="klin-clean-history" aria-label="Chat history">
      <div className="klin-clean-history-header"><h2>Chat history</h2><button className="klin-clean-icon" aria-label="Close history" onClick={()=>setMobileHistoryOpen(false)}><X size={20}/></button></div>
      <button className="klin-clean-new" disabled={creatingConversation||sending||loadingConversation} onClick={()=>void startConversation()}><Plus size={18}/> New chat</button>
      <button className="klin-clean-history-filter" onClick={()=>{setShowArchived(v=>!v);void loadHistory(!showArchived)}}>{showArchived?"Show recent chats":"Archived chats"}</button>
      <div className="klin-clean-history-list">{loadingHistory?<p>Loading…</p>:conversations.length===0?<p>No chats yet.</p>:conversations.map(t=><div className="klin-clean-history-row" key={t.id}><button className="klin-clean-history-title" disabled={sending||loadingConversation} onClick={()=>void openConversation(t.id)}><MessageSquare size={16}/><span>{t.title||"New conversation"}</span></button><button className="klin-clean-icon" disabled={sending||loadingConversation} aria-label={showArchived?"Restore chat":"Archive chat"} onClick={()=>void archiveConversation(t)}>{showArchived?<RefreshCw size={15}/>:<Archive size={15}/>}</button></div>)}</div>
    </aside></>}
    <div className="klin-clean-chat-scroll" ref={scrollRef}>
      {loadingConversation?<div className="klin-clean-chat-loading" role="status">Opening chat…</div>:visibleMessages.length===0?
        <div className="klin-clean-welcome">
          <div className="klin-clean-welcome-spacer"/>
          <div className="klin-clean-suggestions">
            {[{label:"Plan a project",prompt:"Help me plan a new project step by step."},{label:"Build a website or app",prompt:"Help me start building a website or app."},{label:"Review an idea",prompt:"Review my idea and suggest ways to improve it."}].map(s=><button key={s.label} onClick={()=>{onInputChange(s.prompt);requestAnimationFrame(()=>textareaRef.current?.focus())}}><MessageSquare size={17}/><span>{s.label}</span></button>)}
            {!loadingHistory&&conversations.length>0&&<button onClick={()=>setMobileHistoryOpen(true)}><Archive size={17}/><span>Continue a recent chat</span></button>}
          </div>
        </div>:
        <div className="klin-clean-messages">{visibleMessages.map(m=><article key={m.id} className={"klin-clean-message "+(m.role==="user"?"user":"assistant")}><div>{m.role!=="user"&&<strong>{assistantName}</strong>}<p>{m.content}</p><div className="klin-clean-message-meta"><small>{m.status==="failed"?"Not saved":formatTime(m.created_at)}</small>{m.role==="assistant"&&<button onClick={()=>void speakMessage(m)} disabled={Boolean(speakingId)} aria-label="Read response aloud"><Volume2 size={15}/>{speakingId===m.id?"Playing…":"Listen"}</button>}</div></div></article>)}<div ref={bottomRef}/></div>}
    </div>
    <div className="klin-clean-composer-area">
      {(notice||historyError)&&<p className="klin-clean-chat-notice" role="status">{historyError||notice}</p>}
      <form className="klin-clean-composer" onSubmit={e=>void sendMessage(e)}>
        <textarea ref={textareaRef} value={input} onChange={e=>onInputChange(e.target.value)} onKeyDown={onComposerKeyDown} placeholder={`Ask ${assistantName}`} rows={1} style={{height:composerHeight}} aria-label={`Message ${assistantName}`}/>
        <button type="button" className={"klin-clean-voice"+(recording?" recording":"")} disabled={transcribing||sending} onClick={()=>void toggleRecording()} aria-label={recording?"Stop recording":"Record voice message"}>{transcribing?<RefreshCw size={20}/>:recording?<Square size={20}/>:<Mic size={21}/>}</button>
        <button className="klin-clean-send" type="submit" disabled={!input.trim()||sending||loadingConversation} aria-label="Send message">{sending?<RefreshCw size={20}/>:<Send size={20}/>}</button>
      </form>
      <p className="klin-clean-disclaimer">{assistantName} can make mistakes. Check important information.</p>
    </div>
  </section>
}

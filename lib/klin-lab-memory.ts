export type LabMemory = { id: string; text: string };

export function brainMemoryPreviewEnabled(env = process.env) {
  return env.VERCEL_ENV === "preview" && env.KLIN_BRAIN_MEMORY_PREVIEW_ENABLED === "true";
}

export function brainMemoryQaOnly(env = process.env) {
  return env.VERCEL_ENV === "preview" && env.KLIN_BRAIN_MEMORY_QA_ONLY === "true";
}

export function validLabMemories(value: unknown): value is LabMemory[] {
  if (!Array.isArray(value) || value.length > 3) return false;
  const ids = new Set();
  for (const item of value) {
    if (!item || typeof item !== "object" ||
        typeof item.id !== "string" || !/^memory-[1-9]\d{0,3}$/.test(item.id) ||
        Number(item.id.slice(7)) > 3000 || ids.has(item.id) ||
        typeof item.text !== "string" || !item.text.trim() || item.text.length > 1000) {
      return false;
    }
    ids.add(item.id);
  }
  return true;
}

export function savedMemoryQuestion(question: string, memories: LabMemory[]) {
  if (!validLabMemories(memories)) throw Error("Invalid saved-memory context");
  if (!memories.length) return question;
  // JSON keeps multiline memory inside a data value. Escape the opening
  // character of chat-template control tokens before passing it to llama.cpp.
  return JSON.stringify({
    question,
    savedMemory: memories.map(({ id, text }) => ({ id, text })),
  }).replace(/<(?=[|/])/g, "\\u003c");
}

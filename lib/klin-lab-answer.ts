// Honor a number-only request when the model supplies an unambiguous final line.
// No arithmetic is inferred from its explanation.
const numberOnly = /\b(?:reply|answer|respond|return|give)\s+(?:with\s+)?(?:(?:just|only)\s+(?:the\s+)?number|(?:the\s+)?number\s+only)[.!?]?$/i;
const numericLine = /^(-?(?:\d+\/\d+|(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?))\.?$/;
const answerLabel = /^(?:final\s+)?answer\s*:\s*/i;
const stripBold = (line: string) => line.replace(/^\*\*(.+)\*\*$/, "$1");

export function isNumberOnlyRequest(question: string) {
  return numberOnly.test(question.trim());
}

export function numberOnlyReply(reply: string) {
  const lines = reply.trim().split(/\r?\n/);
  const last = lines.at(-1)?.trim() ?? "";
  const value = stripBold(stripBold(last).replace(answerLabel, ""));
  return value.match(numericLine)?.[1] ?? reply;
}

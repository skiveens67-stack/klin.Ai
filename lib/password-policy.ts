const common = new Set(["password","passwordpassword","password12345678","123456789012345","1234567890123456","qwertyuiopasdfgh","letmeinletmeinletmein","iloveyouiloveyou","correcthorsebatterystaple","adminadminadmin","abcdefghijklmnop"]);
export function passwordProblem(password: string, email = "", username = ""): string | null {
  if (Array.from(password).length < 15 || password.length > 128) return "Use 15–128 characters for your password.";
  const normalized = password.trim().toLowerCase();
  if (!normalized || common.has(normalized) || /^(.)\1+$/u.test(normalized) || /^(\d{1,5})\1+$/u.test(normalized)) return "Choose a less predictable password.";
  if ([email.toLowerCase(), email.split("@")[0].toLowerCase(), username.toLowerCase()].some(value => value.length >= 4 && normalized === value)) return "Do not use your email address or username as your password.";
  return null;
}

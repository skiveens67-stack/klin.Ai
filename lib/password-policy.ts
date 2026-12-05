const common = new Set(["password","passwordpassword","password12345678","123456789012345","1234567890123456","qwertyuiopasdfgh","letmeinletmeinletmein","iloveyouiloveyou","correcthorsebatterystaple","adminadminadmin","abcdefghijklmnop","1234567890","qwerty","welcome","iloveyou","letmein","changeme","admin","klin","klinie","password123","password1","password1234","123456","12345678","123456789","qwerty123","qwertyuiop","abc123","monkey","dragon","football","sunshine","princess"]);
export function passwordProblem(password:string,email="",username=""):string|null {
  if(Array.from(password).length<15||password.length>128)return "Use 15–128 characters for your password.";
  const normalized=password.trim().toLowerCase(), compact=normalized.replace(/[^a-z0-9]/g,"");
  if(/[\u0000-\u001f\u007f]/u.test(password))return "Passwords cannot contain control characters.";
  if(!normalized||common.has(normalized)||common.has(compact)||/^(.)\1+$/u.test(normalized)||/^(\d{1,5})\1+$/u.test(normalized))return "Choose a less predictable password.";
  if(compact&&(/^(?:password|passw0rd|qwerty|letmein|iloveyou|welcome|admin|changeme|klinie?)[0-9]*$/i.test(compact)||/^(?:1234567890|0123456789|abcdefghijklmnopqrstuvwxyz|qwertyuiopasdfghjklzxcvbnm)+$/i.test(compact)))return "Avoid common words with predictable numbers or keyboard sequences.";
  if(/^(?:0123456789|9876543210|1234567890|0987654321)+$/.test(compact))return "Avoid predictable number sequences.";
  for(const value of [email.toLowerCase(),email.split("@")[0].toLowerCase(),username.toLowerCase()]){if(value.length>=4&&(normalized===value||normalized.startsWith(value)&&/^[0-9!@#$%^&*_. -]*$/.test(normalized.slice(value.length))))return "Do not use your email address or username with predictable suffixes as your password.";}
  return null;
}

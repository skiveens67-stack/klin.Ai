export type AccountSection="wallet"|"plan"|"profile"|"seller"|"all";
export function accountIntent(input:string):AccountSection|null{
 const q=input.toLowerCase().replace(/[’]/g,"'").trim();
 if(!q||/\b(?:another user|other users?|someone else|all accounts|everyone.s account|admin access|password|api key|card number|credit card number|bank account|change|delete|cancel|upgrade|downgrade|transfer|send gems|buy gems|purchase gems|grant gems|give me gems)\b/.test(q))return null;
 const own=/\b(?:my|me|i have|i am|i'm|i on|i own|do i|am i|for me|mi|mis|tengo|estoy|me quedan|mon|ma|mes|mwen|meu|minha|meine|mein)\b|私の|自分の/.test(q);
 if(!own&&!/\b(?:show|tell|check) me (?:my|how many|which plan|what plan)\b/.test(q))return null;
 if(/\b(?:business plan|project plan|marketing plan|study plan|meal plan|workout plan|travel plan|lesson plan|detailed plan|step.by.step plan|budget plan|action plan)\b/.test(q)&&!/\b(?:my membership|my subscription|my klin plan|what plan am i on|my gem balance|my wallet)\b/.test(q))return null;
 if(/\b(?:seller|selling|merchant|vendedor|vender|vendeur)\b/.test(q))return "seller";
 const wallet=/\b(?:gems?|wallet|credits?|balance|gemas?|saldo|cr[eé]ditos?|portefeuille|solde|g[eé]mas|guthaben)\b|ジェム|残高/.test(q);
 const plan=/\b(?:plan|plans|membership|subscription|renewal|renew|billing|suscripci[oó]n|abonnement|assinatura|tarif)\b|プラン|契約/.test(q);
 const profile=/\b(?:username|display name|account name|profile|verified|verification|nombre de usuario|perfil|identidad|profil|benutzername)\b|ユーザー名|プロフィール/.test(q);
 if((wallet&&plan)||/\b(?:account details|account info|account status|my account overview|what is my account|which account am i|mi cuenta|mon compte|meu cadastro|mein konto)\b/.test(q))return "all";
 if(wallet)return "wallet";if(plan&&(/\b(?:membership|subscription|renewal|renew|billing|suscripci[oó]n|abonnement|assinatura|tarif)\b|プラン|契約/.test(q)||/\b(?:what plan|which plan|my (?:klin )?plan|plan am i on|plan (?:do i have|i am on)|starter plan|ultimate plan|plan benefits)\b/.test(q)))return "plan";if(profile)return "profile";return null;
}
export const planNames:Record<string,string>={free:"Starter (Free)",plus:"Plus",pro:"Pro",creator:"Creator",galaxy:"Galaxy",studio_pro:"Studio Pro",family_fortress:"Family Fortress",developer:"Developer",merchant_enterprise:"Merchant & Enterprise",ultimate:"Ultimate",business:"Business",enterprise:"Enterprise",builder_starter:"Starter Builder",builder_pro:"Pro Builder",builder_business:"Business Builder",klin_v6_ultra:"V6 Ultra Smart"};

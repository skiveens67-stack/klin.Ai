import "server-only";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {planNames,type AccountSection} from "@/lib/klin-account-intent";
const addOns=new Set(["builder_starter","builder_pro","builder_business","klin_v6_ultra"]);
const n=(v:unknown)=>{const number=Number(v??0);if(!Number.isSafeInteger(number)||number<0)throw Error("Invalid account balance");return number;};
const date=(v:string|null|undefined)=>v&&Number.isFinite(Date.parse(v))?new Date(v).toISOString().slice(0,10):null;
export async function ownAccountAnswer(userId:string,section:AccountSection,language:unknown,query:string,emailVerified:boolean){
 // The user ID is taken only from the authenticated server session; never from message content.
 const db=createSupabaseAdminClient();
 const es=language==="es"||(language==="auto"&&/\b(?:mi|mis|tengo|estoy|gemas|saldo|cuenta)\b/i.test(query));
 const lines:string[]=[];
 const wants=(s:AccountSection)=>section===s||section==="all";
 if(wants("plan")||wants("wallet")){
  const {data:subscriptions,error}=await db.from("subscriptions").select("plan_code,status,current_period_end,cancel_at_period_end").eq("user_id",userId).order("updated_at",{ascending:false}).limit(50);
  if(error)throw Error("Could not read membership");
  const now=Date.now();
  const paid=(subscriptions??[]).filter(s=>s.plan_code!=="free"&&["active","trialing"].includes(s.status)&&(!s.current_period_end||Date.parse(s.current_period_end)>now));
  const active=paid.filter(s=>!addOns.has(s.plan_code));
  const extras=paid.filter(s=>addOns.has(s.plan_code));
  if(wants("plan")){
   lines.push((es?"Tu plan: ":"Your plan: ")+(active.length?active.map(s=>planNames[s.plan_code]??"Membership").join(", "):"Starter (Free)"));
   for(const s of active){const end=date(s.current_period_end);if(end)lines.push((planNames[s.plan_code]??"Membership")+(s.cancel_at_period_end?(es?" termina el ":" ends on "):(es?" · periodo hasta ":" · current period ends "))+end+".");if(s.status==="trialing")lines.push(es?"Periodo de prueba activo.":"Trial period active.");}
   if(extras.length)lines.push((es?"Complementos: ":"Add-ons: ")+extras.map(s=>planNames[s.plan_code]??"Add-on").join(", "));
   if(!active.length&&!extras.length)lines.push(es?"Incluye 150 Gems de bienvenida una vez y 50 cada siete días.":"Includes a one-time 150-Gem welcome grant and 50 Gems every seven days.");
  }
  if(wants("wallet")){
   const [w,c,g]=await Promise.all([db.from("wallets").select("balance_gems,purchased_gems,subscription_gems").eq("user_id",userId).maybeSingle(),db.from("klin_chat_credit_accounts").select("tenths").eq("user_id",userId).maybeSingle(),db.from("klin_free_gem_grants").select("next_weekly_at").eq("user_id",userId).maybeSingle()]);
   if(w.error||c.error||g.error)throw Error("Could not read credits");
   const total=n(w.data?.balance_gems),purchased=n(w.data?.purchased_gems),subscription=n(w.data?.subscription_gems),fraction=n(c.data?.tenths)/10;
   lines.push((es?"Gems disponibles para el chat: ":"Available chat Gems: ")+(total+fraction).toFixed(1)+".");
   lines.push((es?"Mensajes completos restantes: ":"Full messages remaining: ")+Math.floor((total*10+n(c.data?.tenths))/7)+".");
   lines.push(es?"Gems compradas: "+purchased+" · Gems del plan: "+subscription+" · Crédito de chat reservado: "+fraction.toFixed(1)+".":"Purchased Gems: "+purchased+" · Plan/promotional Gems: "+subscription+" · Preallocated chat credit: "+fraction.toFixed(1)+".");
   const next=date(g.data?.next_weekly_at);if(!paid.length&&next)lines.push((es?"Próxima entrega de 50 Gems: ":"Next 50-Gem grant due: ")+next+".");
   lines.push(es?"Cada mensaje respondido cuesta 0,7 Gems, incluido este.":"Each answered message costs 0.7 Gems, including this one.");
  }
 }
 if(wants("profile")){
  const {data:p,error}=await db.from("profiles").select("username,display_name,phone_verified_at,account_activated_at").eq("id",userId).maybeSingle();
  if(error)throw Error("Could not read profile");
  if(!p)lines.push(es?"Perfil no disponible.":"Profile unavailable.");
  else{if(p.display_name)lines.push((es?"Nombre visible: ":"Display name: ")+String(p.display_name).slice(0,40));if(p.username)lines.push((es?"Usuario: @":"Username: @")+String(p.username).slice(0,20));lines.push(es?"Correo verificado: "+(emailVerified?"Sí":"No")+" · Teléfono verificado: "+(p.phone_verified_at?"Sí":"No"):"Email verified: "+(emailVerified?"Yes":"No")+" · Phone verified: "+(p.phone_verified_at?"Yes":"No"));lines.push(es?"Cuenta activada: "+(p.account_activated_at?"Sí":"No"):"Account activated: "+(p.account_activated_at?"Yes":"No"));}
 }
 if(wants("seller")){
  const {data:s,error}=await db.from("klin_seller_profiles").select("business_status,identity_status").eq("user_id",userId).maybeSingle();
  if(error)throw Error("Could not read seller status");
  lines.push(s?.business_status==="verified"&&s.identity_status==="verified_adult"?(es?"Tu cuenta cumple los requisitos para vender.":"Your seller eligibility is verified."):(es?"Tu cuenta aún no está verificada para vender.":"Your account is not yet verified to sell."));
 }
 return lines.join("\n");
}

import {qaOwner} from "@/lib/klin-qa-owner";
import {hasTrustedOrigin} from "@/lib/request-security";
import {labEnabled} from "@/lib/klin-lab-relay";
import {portalOrigin,signPairing} from "@/lib/klin-lab-pairing";
export async function POST(r:Request){
 const portal=portalOrigin(process.env.KLIN_LAB_PORTAL),origin=new URL(r.url).origin;
 if(!labEnabled()||!portal||!hasTrustedOrigin(r)||!await qaOwner())return new Response(null,{status:403});
 return Response.json({portal,grant:signPairing(origin,portal,process.env.KLIN_LAB_SECRET!)},{headers:{"Cache-Control":"private, no-store"}});
}

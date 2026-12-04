import "server-only";
export function isPreviewOwner(user:{id:string;email?:string|null;email_confirmed_at?:string|null}){
 return process.env.VERCEL_ENV==="preview"&&user.id==="7b81bdb2-9003-41f7-9066-165fccc3ea38"&&user.email?.toLowerCase()==="xzello777@gmail.com"&&Boolean(user.email_confirmed_at);
}

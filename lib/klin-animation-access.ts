export function isAnimationGalleryOwner(user:{id:string;email_confirmed_at?:string}|null,env=process.env){
 const id=env.KLIN_ANIMATION_OWNER_USER_ID?.trim();
 return env.VERCEL_ENV==="preview"&&!!id&&!!user?.email_confirmed_at&&user.id===id;
}

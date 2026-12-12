// Allow only known local destinations, never user-controlled external redirects.
export function safeLoginReturn(value:unknown):string|undefined{
 if(typeof value!=="string")return undefined;
 if(value==="/admin/qa"||value==="/agreement"||value==="/manga"||value==="/manga/blue-demon"||/^\/manga\/originals\/[a-z0-9-]{1,120}$/.test(value))return value;
 return undefined;
}

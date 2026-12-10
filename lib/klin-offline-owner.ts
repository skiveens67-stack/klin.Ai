const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
export function offlineDraftDbName(owner:unknown){if(!uuid(owner))throw Error("Open your signed-in account before saving local drafts.");return "klin-offline-v2-"+owner.toLowerCase();}
export function offlineDraftSyncAllowed(expectedOwner:unknown,authenticatedOwner:unknown,idempotencyKey:unknown){return uuid(expectedOwner)&&uuid(authenticatedOwner)&&expectedOwner.toLowerCase()===authenticatedOwner.toLowerCase()&&uuid(idempotencyKey);}

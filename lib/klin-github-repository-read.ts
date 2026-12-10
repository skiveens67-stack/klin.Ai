// Read-only, fixed GitHub API host. Never pass arbitrary URLs to a credential-bearing request.
export function repositoryReadUrl(owner:unknown,repository:unknown){
 if(typeof owner!=="string"||! /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(owner)||typeof repository!=="string"||! /^[A-Za-z0-9_.-]{1,100}$/.test(repository)||repository==="."||repository==="..")return null;
 return "https://api.github.com/repos/"+encodeURIComponent(owner)+"/"+encodeURIComponent(repository);
}
export function repositoryMetadata(input:unknown,owner:string,repository:string){
 if(!input||typeof input!=="object"||Array.isArray(input))return null;
 const r=input as Record<string,unknown>;
 if(typeof r.full_name!=="string"||r.full_name.toLowerCase()!==(owner+"/"+repository).toLowerCase()||typeof r.private!=="boolean"||typeof r.default_branch!=="string"||r.default_branch.length>255||typeof r.archived!=="boolean")return null;
 return {name:r.full_name,private:r.private,defaultBranch:r.default_branch,archived:r.archived,description:typeof r.description==="string"?r.description.slice(0,1000):null};
}

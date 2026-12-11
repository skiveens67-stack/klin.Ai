type SearchItem={label:string;href:string;keywords?:string};
const aliases:Record<string,string>={
 "/builder":"build create app website game maker",
 "/creative-studio":"image images photo photos picture video generate art",
 "/art-library":"library saved images photos artwork gallery",
 "/rewards":"gems rewards earn quests tasks",
 "/wallet":"gems balance wallet",
 "/settings":"preferences password email profile face id",
 "/domains":"domain website address email",
 "/shorts":"tiktok reels short videos",
 "/support":"help support contact bug report feedback partnership partner email",
 "/plans":"subscriptions membership plans upgrade",
 "/developer":"api developer keys code",
 "/chat-plugins":"plugins connections connect",
 "/family":"family parents kids",
 "/personal-klin":"personal assistant custom ai build your own klin timed tasks challenge timer",
 "/projects":"projects drafts saved creations"
};
const normal=(value:string)=>value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
export function searchKlinTools<T extends SearchItem>(query:string,items:readonly T[]):T[]{
 const key=normal(query);if(!key)return [];
 const words=key.split(" ");
 const hits=items.flatMap((item,index)=>{
  const label=normal(item.label),haystack=normal(item.label+" "+(item.keywords??"")+" "+(aliases[item.href]??aliases[item.href.split("?")[0]]??""));
  if(!words.every(word=>haystack.includes(word)))return [];
  const score=label===key?100:label.startsWith(key)?80:label.includes(key)?60:words.every(word=>label.includes(word))?40:10;
  return [{item,index,score}];
 }).sort((a,b)=>b.score-a.score||a.index-b.index);
 return [...new Map(hits.reverse().map(h=>[h.item.href,h.item])).values()].reverse();
}

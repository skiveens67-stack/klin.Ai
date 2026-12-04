export type AvatarItem={id:string;name:string;category:"shirt"|"pants"|"skin";color:string;pattern:string;pixels?:string|null;price:number;status:string};
export type Wardrobe=Partial<Record<AvatarItem["category"],AvatarItem>>;
export const DRAW_COLORS=["#397cc6","#ffffff","#111827","#e04c4c","#f19b38","#f4df51","#45b76c","#2fc6ca","#345ad5","#9259d5","#e57cb9","#935a39","#f2c5a3","#a6afbd","#27394b","#000000"];
export function patternStyle(item?:AvatarItem):{backgroundColor?:string;backgroundImage?:string;backgroundSize?:string}{
 if(!item)return {};const color=item.color;
 const images:Record<string,string>={stripe:"repeating-linear-gradient(0deg,transparent 0 5px,#ffffff55 5px 8px)",check:"repeating-conic-gradient(#ffffff55 0% 25%,transparent 0% 50%)",dots:"radial-gradient(circle,#ffffff88 18%,transparent 20%)",diagonal:"repeating-linear-gradient(45deg,transparent 0 6px,#ffffff55 6px 9px)",wave:"repeating-linear-gradient(135deg,#ffffff38 0 3px,transparent 3px 10px)",grid:"linear-gradient(#ffffff55 1px,transparent 1px),linear-gradient(90deg,#ffffff55 1px,transparent 1px)",star:"radial-gradient(ellipse,#fff9 13%,transparent 24%)"};
 if(item.pattern==="pixel"&&item.pixels&&/^[0-9a-f]{256}$/.test(item.pixels)){const rects=Array.from(item.pixels).map((v,i)=>'<rect x="'+i%16+'" y="'+Math.floor(i/16)+'" width="1" height="1" fill="'+DRAW_COLORS[parseInt(v,16)]+'"/>').join("");return {backgroundColor:color,backgroundImage:"url(\"data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">'+rects+'</svg>')+"\")",backgroundSize:"100% 100%"}}
 return {backgroundColor:color,backgroundImage:images[item.pattern]||"none",backgroundSize:["check","dots","grid","star"].includes(item.pattern)?"10px 10px":undefined}
}

// Original procedural facial rig. 5 eye shapes × 5 brow poses × 8 mouth shapes × 6 gaze positions.
export const FACE_VARIANTS=1200;
export function faceExpression(index:number){
 const n=Number.isFinite(index)?((Math.trunc(index)%FACE_VARIANTS)+FACE_VARIANTS)%FACE_VARIANTS:0;
 return {eyes:n%5,brows:Math.floor(n/5)%5,mouth:Math.floor(n/25)%8,gaze:Math.floor(n/200)%6};
}
export const HANDS=["Rock","Paper","Scissors"] as const;
export type Hand=typeof HANDS[number];
export function rockPaperScissors(player:Hand,klin:Hand){
 const a=HANDS.indexOf(player),b=HANDS.indexOf(klin);
 if(a<0||b<0)throw Error("Invalid hand");
 return a===b?"Tie":(a-b+3)%3===1?"You win":"Klin wins";
}
export const HIDING_PLACES=["Sofa","Plant","Door"] as const;
export function randomChoice<T>(choices:readonly T[],random=Math.random):T{
 if(!choices.length)throw Error("Empty choices");return choices[Math.min(choices.length-1,Math.max(0,Math.floor(random()*choices.length)))];
}
export type FaceCommand="run"|"left"|"right"|"closer"|"farther"|"reset"|"hands"|"hide"|"room";
export function faceCommand(text:string):FaceCommand|null{
 const key=text.toLowerCase().trim().replace(/[.!?]+$/,"").replace(/^please\s+/,"");
 const map:Record<string,FaceCommand>={"run":"run","go for a run":"run","move camera left":"left","move your camera left":"left","move camera right":"right","move your camera right":"right","zoom in":"closer","come closer":"closer","zoom out":"farther","move back":"farther","reset camera":"reset","play rock paper scissors":"hands","play rock paper scissors with me":"hands","rock paper scissors":"hands","play find me":"hide","let's play find me":"hide","play hide and seek":"hide","change background":"room"};
 return Object.hasOwn(map,key)?map[key]:null;
}
export function cameraPan(current:number,delta:number){return Math.min(25,Math.max(-25,current+delta))}
export function cameraZoom(current:number,delta:number){return Math.min(1.5,Math.max(.8,Math.round((current+delta)*100)/100))}

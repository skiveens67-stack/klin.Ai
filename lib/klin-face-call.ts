// Original procedural facial rig. 6 eye shapes × 6 brow poses × 10 mouth shapes × 8 gaze positions.
export const FACE_VARIANTS=2880;
export function faceExpression(index:number){
 const n=Number.isFinite(index)?((Math.trunc(index)%FACE_VARIANTS)+FACE_VARIANTS)%FACE_VARIANTS:0;
 return {eyes:n%6,brows:Math.floor(n/6)%6,mouth:Math.floor(n/36)%10,gaze:Math.floor(n/360)%8};
}
const conversationalFaces={
 neutral:[0,0,2,0],happy:[3,1,0,0],sad:[1,3,1,3],angry:[1,4,7,0],
 surprise:[2,1,4,0],uncomfortable:[3,5,7,2],thoughtful:[1,5,2,4],
} as const;
export function callFacePose(emotion:string,thinking=false){
 const requested=emotion==="neutral"&&thinking?"thoughtful":emotion;
 const [eyes,brows,mouth,gaze]=Object.hasOwn(conversationalFaces,requested)?conversationalFaces[requested as keyof typeof conversationalFaces]:conversationalFaces.neutral;
 return eyes+brows*6+mouth*36+gaze*360;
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
export type FaceCommand="nod"|"shake"|"frown"|"angry"|"happy"|"sad"|"run"|"walk"|"glide"|"dance"|"stop"|"left"|"right"|"closer"|"farther"|"reset"|"hands"|"hide"|"room"|"scratch"|"charge"|"pickup"|"pet"|"wave"|"build-website"|"build-app"|"build-game"|"blue"|"green"|"purple";
export function faceCommand(text:string):FaceCommand|null{
 const key=text.toLowerCase().trim().replace(/[.!?]+$/,"").replace(/^(?:hey\s+)?(?:klin|klinie|quinn)[, ]+\s*/,"").replace(/^please\s+/,"");
 const map:Record<string,FaceCommand>={"nod":"nod","nod your head":"nod","shake your head":"shake","frown":"frown","look angry":"angry","get mad":"angry","smile":"happy","look sad":"sad","run":"run","go for a run":"run","walk":"walk","walk around":"walk","go for a walk":"walk","fly":"glide","float":"glide","hover":"glide","use your rocket boosters":"glide","dance":"dance","stop moving":"stop","stand still":"stop","move camera left":"left","move your camera left":"left","move camera right":"right","move your camera right":"right","zoom in":"closer","come closer":"closer","zoom out":"farther","move back":"farther","reset camera":"reset","play rock paper scissors":"hands","play rock paper scissors with me":"hands","rock paper scissors":"hands","play find me":"hide","let's play find me":"hide","play hide and seek":"hide","change background":"room","change your background":"room","scratch yourself":"scratch","charge yourself":"charge","get a battery":"charge","pick up your dog":"pickup","pick up the dog":"pickup","pet your dog":"pet","wave":"wave","build a website":"build-website","make a website":"build-website","build an app":"build-app","make an app":"build-app","build a game":"build-game","make a game":"build-game","make it blue":"blue","make it green":"green","make it purple":"purple"};
 return Object.hasOwn(map,key)?map[key]:null;
}
export function cameraPan(current:number,delta:number){return Math.min(25,Math.max(-25,current+delta))}
export function cameraZoom(current:number,delta:number){return Math.min(1.5,Math.max(.8,Math.round((current+delta)*100)/100))}

export function gemCallLevel(balance:number|null,free:boolean){if(free||balance===null||!Number.isFinite(balance))return "normal";return balance<.7?"empty":balance<2.1?"critical":balance<7?"low":"normal"}

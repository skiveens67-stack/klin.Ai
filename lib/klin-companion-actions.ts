export type CompanionAction="walk"|"walkdog"|"flip"|"glide"|"dance"|"joy"|"wave"|"human"|"doghuman"|"exit"|"sit"|"spin"|"dogsit"|"dogstand"|"dogpaw"|"dogwave"|"dogjump"|"dogspin"|"dogbow"|"dogsleep"|"dogbark"|"doglook"|"dogrun";
export function companionAction(text:string):CompanionAction|null{
 const s=text.toLowerCase().replace(/[’']/g,"").replace(/[^a-z0-9\s]/g," ").replace(/\s+/g," ").trim().replace(/^(?:hey )?klin(?:ie)?\s+/,"").replace(/^(?:please |can you |could you |would you |i want you to )+/,"");
 const dog=s.replace(/^(?:ask |tell |make )?(?:your |ur |the )?(?:dog|puppy|pup)\s+(?:to )?/,"");
 if(dog!==s){const moves: [RegExp,CompanionAction][]=[[/^(?:sit|sit down)$/,"dogsit"],[/^(?:stand|stand up|stand on (?:your |its )?hind legs)$/,"dogstand"],[/^(?:give (?:me )?(?:a |your )?paws?|shake|high five)$/,"dogpaw"],[/^(?:wave|wave your paw)$/,"dogwave"],[/^(?:jump|hop)$/,"dogjump"],[/^(?:spin|twirl)$/,"dogspin"],[/^(?:bow|play bow)$/,"dogbow"],[/^(?:sleep|lie down)$/,"dogsleep"],[/^bark$/,"dogbark"],[/^(?:look at me|look at the camera)$/,"doglook"],[/^run$/,"dogrun"]];for(const [pattern,action] of moves)if(pattern.test(dog))return action;}
 if(!s||s.length>100||/^(?:how|why|what|when|where|dont|do not|explain|tell me|draw|make|create)\b/.test(s))return null;
 if(/^(?:turn|transform|change)\b.*\b(?:dog|puppy)\b.*\b(?:human|person)\b/.test(s))return "doghuman";
 if(/^(?:turn|transform|change|become)\b.*\b(?:human|person)\b/.test(s))return "human";
 if(/^(?:do |perform |try )?(?:a |one )?(?:back\s?flip|flip)(?:\b|$)/.test(s))return "flip";
 if(/^(?:walk|take|run)\b.*\b(?:dog|puppy|pup|pet)\b/.test(s)||/^walks? (?:it|its|ur|your) dog\b/.test(s))return "walkdog";
 if(/^walk(?:s)?(?:\b|$)/.test(s)&&!/^walk (?:me|us) (?:through|thru)\b/.test(s)&&(/^(?:walk|walks)$/.test(s)||/\b(?:screen|around|across|over|here|there|corner|away)\b/.test(s)))return "walk";
 if(/^(?:glide|fly|slide|float)\b/.test(s))return "glide";
 if(/^dance\b/.test(s))return "dance";
 if(/^(?:jump|hop|celebrate|cheer)\b/.test(s))return "joy";
 if(/^(?:wave|say hi with your hand)\b/.test(s))return "wave";
 if(/^(?:exit|leave|go away|disappear|go to the top corner)\b/.test(s))return "exit";
 if(/^sit\b/.test(s))return "sit";
 if(/^(?:spin|twirl)\b/.test(s))return "spin";
 return null;
}

export type CompanionAction="scratch"|"charge"|"battery"|"dogwalk"|"dogroll"|"dogstretch"|"dogfetch"|"dogpet"|"dogfeed"|"dogplay"|"run"|"sleep"|"laugh"|"cry"|"walk"|"walkdog"|"flip"|"glide"|"dance"|"joy"|"wave"|"human"|"exit"|"sit"|"spin"|"dogsit"|"dogstand"|"dogpaw"|"dogwave"|"dogjump"|"dogspin"|"dogbow"|"dogsleep"|"dogbark"|"doglook"|"dogrun";
export function companionAction(text:string):CompanionAction|null{
 const s=text.toLowerCase().replace(/[’']/g,"").replace(/[^a-z0-9\s]/g," ").replace(/\s+/g," ").trim().replace(/^(?:hi|hey|hello)\s+/,"").replace(/^(?:klin(?:ie)?|klinnie)\s+/,"").replace(/^(?:please |can (?:you|u) |could (?:you|u) |would (?:you|u) |i want (?:you|u) to )+/,"");
 const corrected=s.replace(/\b(?:wlak|wakl|wlk|wak|walke|walkk)\b/g,"walk").replace(/\b(?:dgo|dogg|doog)\b/g,"dog");
 if(/^(?:walk|take|run) (?:ur |your |the )?(?:dog|puppy|pup)(?: (?:please|outside|around|on (?:a |the )?leash|for a walk))?$/.test(corrected)||/^(?:take )?(?:ur|your|the) dog (?:for a walk|walking)$/.test(corrected))return "walkdog";
 if(/^(?:pet|stroke|feed|play with) (?:ur |your |the )?(?:dog|puppy|pup)$/.test(corrected))return corrected.startsWith("feed")?"dogfeed":corrected.startsWith("play")?"dogplay":"dogpet";
 const dog=corrected.replace(/^(?:ask |tell |make )?(?:your |ur |the )?(?:dog|puppy|pup)\s+(?:to )?/,"");
 if(dog!==corrected){const moves: [RegExp,CompanionAction][]=[[/^(?:sit|sit down)$/,"dogsit"],[/^(?:stand|stand up|stand on (?:your |its )?hind legs)$/,"dogstand"],[/^(?:give (?:me )?(?:a |your )?paws?|shake|high five)$/,"dogpaw"],[/^(?:wave|wave your paw)$/,"dogwave"],[/^(?:jump|hop)$/,"dogjump"],[/^(?:spin|twirl)$/,"dogspin"],[/^(?:bow|play bow)$/,"dogbow"],[/^(?:sleep|lie down)$/,"dogsleep"],[/^bark$/,"dogbark"],[/^(?:look at me|look at the camera)$/,"doglook"],[/^run$/,"dogrun"],[/^walk$/,"dogwalk"],[/^roll over$/,"dogroll"],[/^stretch$/,"dogstretch"],[/^(?:fetch|fetch the ball)$/,"dogfetch"],[/^(?:play|wag your tail)$/,"dogplay"]];for(const [pattern,action] of moves)if(pattern.test(dog))return action;}
 if(/^(?:run|sleep|laugh|cry)$/.test(s))return s as "run"|"sleep"|"laugh"|"cry";
 if(/^(?:scratch|scratch your head)$/.test(s))return "scratch";
 if(/^(?:charge|recharge|plug in|charge your battery)$/.test(s))return "charge";
 if(/^(?:replace|swap|change) (?:your|the) battery$/.test(s))return "battery";
 if(!s||s.length>100||/^(?:how|why|what|when|where|dont|do not|explain|tell me|draw|make|create)\b/.test(s))return null;
 if(/\b(?:dog|puppy|pup)\b/.test(s)&&/\b(?:human|person)\b/.test(s))return null;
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

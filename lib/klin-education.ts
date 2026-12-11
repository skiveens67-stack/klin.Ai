export const EDU_TOPICS=["Mars","Moon","Solar system","Ocean","Rainforest","Desert","Volcano","Weather","Dinosaurs","Ancient Egypt","Plants","Human body"] as const;
export type EduTopic=typeof EDU_TOPICS[number];
export const EDU_SCENES=EDU_TOPICS.length*10*6*3;
export function educationScene(index:number){
 const id=Math.max(0,Math.min(EDU_SCENES-1,Math.trunc(Number.isFinite(index)?index:0)));
 return {id,topic:EDU_TOPICS[Math.floor(id/180)],terrain:id%10,lighting:Math.floor(id/10)%6,view:Math.floor(id/60)%3};
}
export const EDU_PLANS=[{id:"starter",name:"Starter preview",minutes:5,depth:1},{id:"explorer",name:"Explorer preview",minutes:15,depth:2},{id:"advanced",name:"Advanced preview",minutes:30,depth:3}] as const;
export type EduPlan=typeof EDU_PLANS[number];
type Lesson={title:string;fact:string;detail:string;question:string;answers:readonly [string,string,string];correct:number};
export const LESSONS:Record<EduTopic,Lesson>={
 Mars:{title:"Journey to Mars",fact:"Mars is a rocky planet. Iron-rich dust gives much of its surface a reddish color.",detail:"Mars has a thin atmosphere made mostly of carbon dioxide. Astronauts would need a protected spacecraft and spacesuits.",question:"Why does Mars look red?",answers:["Iron-rich dust","Liquid oceans","Green plants"],correct:0},
 Moon:{title:"Visit the Moon",fact:"The Moon orbits Earth and reflects sunlight.",detail:"Its surface contains impact craters. It has very little atmosphere and much weaker surface gravity than Earth.",question:"What does the Moon orbit?",answers:["Mars","Earth","Jupiter"],correct:1},
 "Solar system":{title:"Explore our solar system",fact:"Eight planets orbit the Sun.",detail:"Gravity holds the planets in orbit. The four inner planets are rocky; the outer planets are giants.",question:"What is at the center of our solar system?",answers:["Earth","The Moon","The Sun"],correct:2},
 Ocean:{title:"Dive into the ocean",fact:"The ocean covers most of Earth's surface.",detail:"Sunlight decreases with depth. Many animals have adaptations that help them survive in darker water.",question:"What generally decreases as you dive deeper?",answers:["Sunlight","Water pressure","Salt"],correct:0},
 Rainforest:{title:"Explore a rainforest",fact:"Rainforests support many kinds of plants and animals.",detail:"Layers of vegetation provide different habitats, from the forest floor to the canopy.",question:"What is a forest canopy?",answers:["An ocean floor","The upper layer of trees","A desert"],correct:1},
 Desert:{title:"Explore a desert",fact:"Deserts receive very little precipitation.",detail:"Some deserts are hot and others are cold. Plants and animals may conserve water through specialized adaptations.",question:"What defines a desert?",answers:["Always being hot","Lots of trees","Very little precipitation"],correct:2},
 Volcano:{title:"Learn about volcanoes",fact:"A volcano can release molten rock, gases and ash.",detail:"Molten rock underground is called magma. Once it reaches the surface it is called lava.",question:"What is molten rock at the surface called?",answers:["Lava","Snow","Sand"],correct:0},
 Weather:{title:"Explore weather",fact:"Weather describes conditions in the atmosphere at a particular time and place.",detail:"Uneven heating, moisture and air movement help shape weather. Climate describes long-term patterns.",question:"Which describes daily atmospheric conditions?",answers:["Geology","Weather","Orbit"],correct:1},
 Dinosaurs:{title:"Discover dinosaurs",fact:"Many different dinosaurs lived millions of years ago.",detail:"Fossils help scientists learn about extinct animals. Modern birds descend from a group of theropod dinosaurs.",question:"What helps scientists study extinct dinosaurs?",answers:["Weather forecasts","Phone calls","Fossils"],correct:2},
 "Ancient Egypt":{title:"Explore ancient Egypt",fact:"The Nile was important to ancient Egyptian civilization.",detail:"People used the river for transport and agriculture. Pyramids are among the surviving ancient monuments.",question:"Which river was important to ancient Egypt?",answers:["Nile","Amazon","Mississippi"],correct:0},
 Plants:{title:"How plants grow",fact:"Many plants use light to make sugars through photosynthesis.",detail:"Photosynthesis uses carbon dioxide and water, with light energy, and releases oxygen.",question:"What provides energy for photosynthesis?",answers:["Sound","Light","Gravity"],correct:1},
 "Human body":{title:"Explore the human body",fact:"The heart pumps blood around the body.",detail:"Blood carries oxygen and nutrients to tissues. The lungs help exchange oxygen and carbon dioxide.",question:"Which organ pumps blood?",answers:["Lungs","Stomach","Heart"],correct:2}
};
export function customEducationScene(topic:EduTopic,description:string){
 const text=description.trim().slice(0,200);let hash=0;for(const c of text)hash=(Math.imul(hash,31)+c.charCodeAt(0))>>>0;
 return educationScene(EDU_TOPICS.indexOf(topic)*180+hash%180);
}

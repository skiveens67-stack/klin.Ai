import approvedStock from "../data/klin-stock/approved.json" with {type:"json"};
// Curated photographs with documented licenses. No arbitrary search-result scraping.
type Photo={id:string;title:string;description:string;author:string;license:string;licenseUrl:string;source:string;url:string;localPath?:string;topic?:string;origin?:"ai-generated";provenance?:string;reviewed?:boolean;photorealistic?:boolean};
const commons="https://commons.wikimedia.org/wiki/File:";
const upload="https://upload.wikimedia.org/wikipedia/commons/";
const seedPhotos:Photo[]=[
 {id:"photo-dog",title:"Golden retriever",description:"A real golden retriever portrait",author:"Ltshears",license:"CC BY 3.0",licenseUrl:"https://creativecommons.org/licenses/by/3.0/",source:commons+"GoldenRetrieverPortrait.jpg",url:upload+"6/6a/GoldenRetrieverPortrait.jpg"},
 {id:"photo-barking-dog",title:"Barking dog",description:"A real chocolate Labrador retriever barking",author:"Wald-Burger8",license:"CC BY-SA 3.0",licenseUrl:"https://creativecommons.org/licenses/by-sa/3.0/",source:commons+"Our_dog_(barking).jpg",url:upload+"c/c2/Our_dog_%28barking%29.jpg"},
 {id:"photo-cat",title:"Sleeping cat",description:"A real sleeping white and orange cat",author:"Jeromi Mikhael",license:"CC0 1.0",licenseUrl:"https://creativecommons.org/publicdomain/zero/1.0/",source:commons+"Sleeping_white_and_orange_cat.jpg",url:upload+"c/c8/Sleeping_white_and_orange_cat.jpg"},
 {id:"photo-mountains",title:"Mountain sunrise",description:"A photographed sunrise in the mountains",author:"Christian.colo",license:"CC0 1.0",licenseUrl:"https://creativecommons.org/publicdomain/zero/1.0/",source:commons+"Sunrise_on_the_Mountain.jpg",url:upload+"6/6f/Sunrise_on_the_Mountain.jpg"},
 {id:"photo-space",title:"Apollo 15 launch",description:"NASA photograph of the Apollo 15 Saturn V launch",author:"NASA",license:"US public domain",licenseUrl:"https://commons.wikimedia.org/wiki/Template:PD-USGov-NASA",source:commons+"Launch_of_Apollo_15_Saturn_V.jpg",url:upload+"b/b7/Launch_of_Apollo_15_Saturn_V.jpg"},
 {id:"photo-flower",title:"Flower garden",description:"A real garden filled with colorful flowers",author:"Mikelesofal",license:"CC0 1.0",licenseUrl:"https://creativecommons.org/publicdomain/zero/1.0/",source:commons+"Flower_garden_in_Wadi_al-Hayaa.jpg",url:upload+"a/aa/Flower_garden_in_Wadi_al-Hayaa.jpg"}
];
const imported:Photo[]=(approvedStock as unknown as Photo[]).filter(p=>/^stock-[a-f0-9]{40}$/.test(p.id)&&p.localPath===p.id+".jpg"&&p.origin==="ai-generated"&&p.reviewed===true&&p.photorealistic===true&&typeof p.provenance==="string"&&p.provenance.trim().length>10&&typeof p.topic==="string"&&p.source.startsWith("https://commons.wikimedia.org/wiki/File:")&&p.url.startsWith("https://upload.wikimedia.org/")&&["CC0 1.0","CC BY 4.0","CC BY 3.0","CC BY-SA 4.0","CC BY-SA 3.0"].includes(p.license)&&p.licenseUrl.startsWith("https://creativecommons.org/")&&!!p.author);
// Camera photos are retained solely for historical messages, not new requests.
export const photoLibrary=imported;
export function photoById(id:string){return [...seedPhotos,...photoLibrary].find(p=>p.id===id)??null}
export function photoMatch(prompt:string):string|null{
 const key=prompt.toLowerCase().trim().replace(/[.!?]+$/,"").replace(/\s+/g," ").replace(/^(?:a|an|the)\s+/,"").replace(/^(?:realistic|photorealistic|real)\s+/,"").replace(/^(?:photo|photograph) of (?:a |an |the )?/,"");
 // No camera-photo fallback. The curated manifest must be reviewed first.
 return imported.find(p=>p.topic===key)?.id??null;
}

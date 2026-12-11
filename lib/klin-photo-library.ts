import approvedStock from "../data/klin-stock/approved.json" with {type:"json"};
import reviewedRemote from "../data/klin-stock/reviewed-remote.json" with {type:"json"};
import {validateStockCatalog,type StockPhoto} from "./klin-stock-catalog.ts";
// Curated photographs with documented licenses. No arbitrary search-result scraping.
type Photo=Omit<StockPhoto,"origin"|"reviewed"|"photorealistic"|"topic"|"provenance"|"sourceSha1">&Partial<Pick<StockPhoto,"origin"|"reviewed"|"photorealistic"|"topic"|"provenance"|"sourceSha1">>;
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
const imported=validateStockCatalog([...approvedStock,...reviewedRemote]);
// Camera photos are retained solely for historical messages, not new requests.
export const photoLibrary=imported;
export function photoById(id:string){return [...seedPhotos,...photoLibrary].find(p=>p.id===id)??null}
export function photoMatch(prompt:string):string|null{
 const key=prompt.toLowerCase().trim().replace(/[.!?]+$/,"").replace(/\s+/g," ").replace(/^(?:a|an|the)\s+/,"").replace(/^(?:realistic|photorealistic|real)\s+/,"").replace(/^(?:photo|photograph) of (?:a |an |the )?/,"");
 // No camera-photo fallback. The curated manifest must be reviewed first.
 return imported.find(p=>p.topic===key||p.aliases?.includes(key))?.id??null;
}

import MusicVideoStudio from "@/components/chat/MusicVideoStudio";
import {CompanionDock} from "@/components/chat/ChatCreation";
import {CompanionAppearance,CompanionAppearanceFields} from "@/components/companion/CompanionAppearance";

export default function MusicFixture(){
 if(process.env.NODE_ENV!=="development")return null;
 return <><CompanionAppearance accountId="music-qa"><CompanionDock/><CompanionAppearanceFields/></CompanionAppearance><MusicVideoStudio/></>;
}

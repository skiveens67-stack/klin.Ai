// Isolated media worker: joins ordered local MP4 clips, never downloads URLs or charges providers.
import {spawnSync} from 'node:child_process';
import {realpathSync,statSync,mkdtempSync,writeFileSync,existsSync,rmSync,copyFileSync,constants} from 'node:fs';
import {join,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
function command(bin,args){const r=spawnSync(bin,args,{encoding:'utf8',timeout:120000,maxBuffer:2*1024*1024,stdio:['ignore','pipe','pipe']});if(r.error||r.status!==0)throw Error(bin+' failed; no finished video published');return r.stdout;}
function probe(file){return JSON.parse(command('ffprobe',['-v','error','-show_entries','format=duration:stream=codec_type','-of','json',file]));}
export function assembleVideo(directory,parts){
 if(!Array.isArray(parts)||!parts.length||parts.length>60)throw Error('Choose 1–60 ordered clips');
 const root=realpathSync(directory),output=join(root,'combined.mp4');if(existsSync(output))throw Error('Output already exists');
 const temp=mkdtempSync(join(tmpdir(),'klin-video-'));let total=0;
 try{const normalized=[];for(let i=0;i<parts.length;i++){
  const p=parts[i];if(!p||p.file!==`part-${String(i+1).padStart(2,'0')}.mp4`||!Number.isFinite(p.seconds)||p.seconds<1||p.seconds>15)throw Error('Invalid ordered clip manifest');
  const input=realpathSync(join(root,p.file));if(!input.startsWith(root+sep)||!statSync(input).isFile()||statSync(input).size>25000000)throw Error('Invalid local clip');
  const info=probe(input),seconds=Number(info.format?.duration);if(!Number.isFinite(seconds)||Math.abs(seconds-p.seconds)>.25||!info.streams?.some(s=>s.codec_type==='video'))throw Error('Clip duration or video stream mismatch');
  total+=p.seconds;if(total>180)throw Error('Maximum three minutes');
  const audio=info.streams.some(s=>s.codec_type==='audio'),dest=join(temp,`clip-${i}.mp4`);
  command('ffmpeg',['-nostdin','-v','error','-y','-protocol_whitelist','file,pipe','-i',input,...(audio?[]:['-f','lavfi','-i','anullsrc=r=48000:cl=stereo']),'-map','0:v:0','-map',audio?'0:a:0':'1:a:0','-vf','scale=640:360:force_original_aspect_ratio=decrease,pad=640:360:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p','-af','aresample=48000,apad','-t',String(p.seconds),'-c:v','libx264','-preset','veryfast','-threads','2','-c:a','aac','-ar','48000','-ac','2','-movflags','+faststart',dest]);normalized.push(dest);
 }
 const list=join(temp,'clips.txt');writeFileSync(list,normalized.map((_,i)=>`file clip-${i}.mp4`).join('\n')+'\n',{mode:0o600});const staged=join(temp,'combined.mp4');
 command('ffmpeg',['-nostdin','-v','error','-y','-f','concat','-safe','1','-i',list,'-c','copy','-movflags','+faststart',staged]);const actual=Number(probe(staged).format?.duration);if(!Number.isFinite(actual)||Math.abs(actual-total)>.35)throw Error('Combined duration mismatch');
 copyFileSync(staged,output,constants.COPYFILE_EXCL);return {parts:parts.length,requestedSeconds:total,actualSeconds:actual,output};
 }finally{rmSync(temp,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const {readFileSync}=await import('node:fs');const directory=process.argv[2];if(!directory)throw Error('Provide a private local clip directory');const manifest=JSON.parse(readFileSync(join(directory,'manifest.json'),'utf8'));console.log(JSON.stringify(assembleVideo(directory,manifest.parts)));}

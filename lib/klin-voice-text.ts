// Internal custom emoji markup is not spoken or exposed as raw text in Voice.
export function voicePlainText(input:string):string{
 return input.replace(/:klin(?:my)?_[a-z0-9_-]{1,160}:/gi," ").replace(/[ \t]{2,}/g," ").replace(/ +([,.!?;:])/g,"$1").trim();
}

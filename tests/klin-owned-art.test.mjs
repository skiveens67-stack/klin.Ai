import test from "node:test";import assert from "node:assert/strict";import {selectOwnedArtwork} from "../lib/klin-owned-art.ts";
const items=[{id:"cartoon",prompt:"a cartoon dog"},{id:"real",prompt:"a realistic dog"},{id:"bark",prompt:"a photorealistic dog barking"}];
test("generic requests prefer saved realistic art, exact requested action is preferred",()=>{assert.equal(selectOwnedArtwork("a dog",items).id,"real");assert.deepEqual(selectOwnedArtwork("a dog barking",items),{id:"bark",edit:false});assert.deepEqual(selectOwnedArtwork("a realistic dog barking",items.slice(0,2)),{id:"real",edit:true});});
test("new or unsafe or complex images are not substituted",()=>{for(const prompt of ["new dog","dog harming a child","a dog in a car","a dog nude","a cat","a puppy"])assert.equal(selectOwnedArtwork(prompt,items),null)});
test("specific style is preserved or proposed as an actual edit",()=>{assert.deepEqual(selectOwnedArtwork("a cartoon dog",items),{id:"cartoon",edit:false});assert.deepEqual(selectOwnedArtwork("a dog running",items),{id:"real",edit:true})});

test("recognizes alternate natural phrasing without losing action or style",()=>{assert.deepEqual(selectOwnedArtwork("a barking dog",items),{id:"bark",edit:false});assert.deepEqual(selectOwnedArtwork("a photo of a dog",items),{id:"real",edit:false});assert.equal(selectOwnedArtwork("a barking dog in a park",items),null);});

test("cartoon and unclassified saved images are not automatically substituted for a photo",()=>{assert.equal(selectOwnedArtwork("a dog",[{id:"cartoon",prompt:"a cartoon dog"},{id:"unknown",prompt:"dog"}]),null)});

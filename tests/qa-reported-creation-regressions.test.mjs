import test from "node:test";import assert from "node:assert/strict";import {creationIntent} from "../lib/klin-creation-intent.ts";import {savedLibraryMatch,librarySvg} from "../lib/klin-art-library.ts";
test("exact reported video request opens video creation",()=>{assert.deepEqual(creationIntent("Hi make me a video of a cat laughing"),{kind:"video",prompt:"a cat laughing"});assert.equal(creationIntent("Hello, can you make a video of a dog")?.kind,"video");assert.equal(creationIntent("Hi how do I make a video?"),null);});
test("reported companion dog request reuses original platform art with actual SVG variation",()=>{const request=creationIntent("Make me a image of ur dog");assert.equal(request?.kind,"image");const id=savedLibraryMatch(request.prompt);assert.equal(id,"dog-fresh");const original=librarySvg("dog"),variation=librarySvg(id);assert.ok(variation.includes("#dcecff"));assert.notEqual(variation,original);assert.ok(variation.includes("scale(.96)"));});
test("no unrelated, personal, unsafe or explicitly new image substitution",()=>{for(const text of ["my dog","a new dog","a blue dog","a cat laughing","a specific person","constructor","dog harming a person","dog with text","dragon"])assert.equal(savedLibraryMatch(text),null);assert.equal(librarySvg("not-found-fresh"),null);});

test("requests to draw a new subject preserve it and bypass unrelated saved artwork",()=>{
 for(const ask of ["Draw a flying lion","Could you please sketch a flying lion","Please paint a flying lion"]){
  const request=creationIntent(ask);
  assert.deepEqual(request,{kind:"image",prompt:"a flying lion"});
  assert.equal(savedLibraryMatch(request.prompt),null);
 }
 for(const text of ["Draw a conclusion from these figures","Draw a card","Draw up a plan","How do I sketch a lion?"]){
  assert.equal(creationIntent(text),null);
 }
});

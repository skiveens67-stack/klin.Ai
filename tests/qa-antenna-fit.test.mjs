import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";
test("desktop and mobile companion headers reserve enough height for the current mesh",()=>{
 const robot=readFileSync(new URL("../components/chat/ChatCreation.tsx",import.meta.url),"utf8");
 const dock=robot.match(/className="klin-dock-robot"[^\n]*?height:(\d+),top:(\d+),left:[-\d]+,transform:"scale\(([.\d]+)\)/);
 const inset=robot.match(/\.klin-mesh-robot\{position:absolute;inset:[-\d]+px [-\d]+px (-?\d+)px/);
 assert(dock&&inset);
 const bottom=Number(dock[2])+(Number(dock[1])-Number(inset[1]))*Number(dock[3]);
 const css=readFileSync(new URL("../app/clean-workspace.css",import.meta.url),"utf8");
 const fits=[...css.matchAll(/\.klin-companion-dock-fit\{height:(\d+)px(?:;overflow:hidden)?\}\.klin-companion-dock-fit>\.klin-companion-dock\{top:0;transform:scale\(([.\d]+)\);transform-origin:100% 0/g)];
 assert.equal(fits.length,2);
 for(const fit of fits)assert.ok(bottom*Number(fit[2])<=Number(fit[1]));
});

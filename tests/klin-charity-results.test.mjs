import test from "node:test";
import assert from "node:assert/strict";
import {easternDate,publishedCharityResults} from "../lib/klin-charity-results.ts";
const rows=Array.from({length:30},(_,i)=>({charity_id:"c"+i,name:"Fixture "+i,category:i<10?"homeless":i<20?"animal":"children",draw_order:i,votes:i===10?100:i===11?90:i===0?80:i===20?70:0}));
test("Eastern date uses actual December cutoff",()=>{assert.equal(easternDate(new Date("2027-12-25T04:59:00Z")),"2027-12-24");assert.equal(easternDate(new Date("2027-12-25T05:00:00Z")),"2027-12-25")});
test("Christmas snapshot is hidden until Christmas and final winners wait until January",()=>{assert.deepEqual(publishedCharityResults(2027,"2027-12-24",rows,rows),{year:2027,christmas:null,winners:null});const x=publishedCharityResults(2027,"2027-12-25",rows,rows);assert.equal(x.christmas.length,15);assert.equal(x.winners,null);const y=publishedCharityResults(2027,"2028-01-01",rows,rows);assert.deepEqual(y.winners.map(r=>[r.charity_id,r.place]),[["c10",1],["c0",2],["c20",3]])});
test("Malformed or unbalanced slates never publish results",()=>{const duplicate=rows.map((r,i)=>i===1?{...r,charity_id:"c0"}:r);assert.equal(publishedCharityResults(2027,"2028-01-01",duplicate,rows.slice(1)).christmas,null);assert.equal(publishedCharityResults(2027,"2028-01-01",rows,duplicate).winners,null)});

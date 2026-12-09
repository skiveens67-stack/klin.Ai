// Klin native engine — experimental 2D core, not a Unity replacement yet.
// Fixed 60 Hz step, world-boundary collision only; no body-body collision.
// No external runtime dependencies; rendering accepts a CanvasRenderingContext2D.
export function createWorld({width=800,height=450,gravity=900}={}) {
  if (![width,height,gravity].every(Number.isFinite)||width<=0||height<=0||width>8192||height>8192||gravity<0||gravity>10000) throw new RangeError("Invalid world");
  return {width,height,gravity,bodies:[],tick:0};
}

export function addBody(world,{id,x=0,y=0,width=32,height=32,color="#596cff",dynamic=true}={}) {
  if (typeof id!=="string"||!id||world.bodies.some(b=>b.id===id)||world.bodies.length>=256) throw new RangeError("Invalid body ID or body limit");
  if (![x,y,width,height].every(Number.isFinite)||width<=0||height<=0||width>world.width||height>world.height||x<0||y<0||x+width>world.width||y+height>world.height) throw new RangeError("Invalid body bounds");
  if (typeof color!=="string"||!/^#[0-9a-f]{6}$/i.test(color)||typeof dynamic!=="boolean") throw new TypeError("Invalid body properties");
  const b={id,x,y,width,height,color,dynamic,vx:0,vy:0,grounded:y+height===world.height}; world.bodies.push(b);return b;
}

export function stepWorld(world,inputs={}) {
  const dt=1/60;
  for(const b of world.bodies) {
    if(!b.dynamic) continue;
    const input=Object.hasOwn(inputs,b.id)?inputs[b.id]:null;
    const direction=input?.left===true?-1:0;
    b.vx=(direction+(input?.right===true?1:0))*180;
    if(input?.jump===true&&b.grounded){b.vy=-360;b.grounded=false;}
    b.vy=Math.min(1200,b.vy+world.gravity*dt);
    b.x=Math.max(0,Math.min(world.width-b.width,b.x+b.vx*dt));
    b.y=Math.max(0,Math.min(world.height-b.height,b.y+b.vy*dt));
    if(b.y===0&&b.vy<0)b.vy=0;
    b.grounded=b.y===world.height-b.height;
    if(b.grounded)b.vy=0;
  }
  world.tick++;
  return world;
}

export function drawWorld(ctx,world) {
  ctx.save();
  try {ctx.fillStyle="#101827";ctx.fillRect(0,0,world.width,world.height);
  for(const b of world.bodies){ctx.fillStyle=b.color;ctx.fillRect(b.x,b.y,b.width,b.height);}}
  finally{ctx.restore();}
}

export function smokeTest() {
 const w=createWorld({width:100,height:100});const b=addBody(w,{id:"player",width:10,height:10});
 const checks=[]; const check=(name,ok)=>{if(!ok)throw Error(name);checks.push(name)};
 for(let i=0;i<60;i++)stepWorld(w);
 check("gravity and floor",b.y===90&&b.vy===0&&b.grounded);
 stepWorld(w,{player:{jump:true,right:true}});
 check("jump and movement",b.y<90&&b.x>0);
 for(let i=0;i<120;i++)stepWorld(w,{player:{right:true}});
 check("world boundary",b.x===90&&b.y===90);
 const fixed=addBody(w,{id:"decoration",x:20,y:20,width:5,height:5,dynamic:false});stepWorld(w);
 check("static body",fixed.x===20&&fixed.y===20);
 let rejected=false;try{addBody(w,{id:"player"})}catch{rejected=true}
 check("duplicate rejection",rejected);
 const calls=[];drawWorld({save(){},restore(){},fillRect(...args){calls.push(args)}},w);
 check("render adapter",calls.length===3);
 return checks;
}

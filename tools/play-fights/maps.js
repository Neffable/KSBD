// The map builder on a phone: paint by touch, the checks, undo, map codes, and
// fights and a resumed fight on a built map; then all-AI fights on copies of every map.
// usage: mkdocs build -d /tmp/site && node tools/play-fights/maps.js /tmp/site [screenshot folder]
const { chromium, devices } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path'),A=require('assert');
const R=process.argv[2],SHOTS=process.argv[3];const shot=(p,n,o)=>SHOTS?p.screenshot({path:path.join(SHOTS,n+'.png'),...o}):null;
const srv=http.createServer((q,s)=>{let p=path.join(R,decodeURIComponent(q.url.split('?')[0]));if(fs.existsSync(p)&&fs.statSync(p).isDirectory())p=path.join(p,'index.html');if(!fs.existsSync(p)){s.writeHead(404);return s.end()}s.writeHead(200,{'content-type':{'.js':'text/javascript','.css':'text/css'}[path.extname(p)]||'text/html'});fs.createReadStream(p).pipe(s)}).listen(0);
(async()=>{const b=await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }),U='http://localhost:'+srv.address().port,errs=[];
const ctx=await b.newContext({...devices['iPhone 13'],defaultBrowserType:undefined});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.stack));
await p.goto(U+'/app/');
// compendium maps: checks
A.deepEqual(await p.evaluate(()=>KSBDPlay.encounters.filter(e=>{const c=KSBDPlay.maps.check(KSBDPlay.maps.clean(e.map));return c.errs.length||c.warns.length}).map(e=>e.id)),[]);
await p.locator('[data-mapset=build]').tap(); await shot(p,'list');
await p.locator('[data-do=new]').tap(); await shot(p,'ed0');
const map=()=>p.evaluate(()=>KSBDPlay.maps.all()[0]);
const cell=(c,r)=>p.locator(`.kpm-cell[data-c="${c}"][data-r="${r}"]`);
// the map is drawn again as you paint, so a cell can be gone for a moment
const ctr=async(c,r)=>{let x=null;for(let i=0;!x&&i<50;i++){x=await cell(c,r).boundingBox();if(!x)await p.waitForTimeout(20)}return [x.x+x.width/2,x.y+x.height/2]};
const cdp=await ctx.newCDPSession(p);
const drag=async cs=>{for(let i=0;i<cs.length;i++){const [x,y]=await ctr(...cs[i]);await cdp.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x,y}]})}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})};
await p.locator('[data-tab=hazard]').tap(); await drag([[2,0],[2,1],[2,2],[2,3]]);
let m=await map(); console.log('fire line',m.map.zones.filter(z=>z.feats).map(z=>z.name),m.ok,m.warn);
A.equal(m.map.zones.filter(z=>z.feats).length,4);A.equal(m.warn.length,1);
await shot(p,'ed1');
await cell(2,1).tap(); m=await map(); A.equal(m.map.zones.filter(z=>z.feats).length,3);A.equal(m.warn.length,0);
await p.locator('[data-do=undo]').tap();A.equal((await map()).warn.length,1);await p.locator('[data-do=redo]').tap();A.equal((await map()).warn.length,0);
await p.locator('[data-tab=terrain]').tap();await cell(1,1).tap();await p.locator('[data-tool="1"]').tap();await cell(3,2).tap();
await p.locator('[data-tab=ground]').tap();await p.locator('[data-tool=erase]').tap();await cell(4,0).tap();
await p.locator('[data-tab=prop]').tap();await cell(0,0).tap();
await p.locator('[data-tab=hex]').tap();await cell(2,2).tap();await p.locator('[data-zname]').fill('Burning <pews>');await p.locator('[data-fdmg][data-by="1"]').tap();await p.locator('[data-ffrom]').selectOption('3');await p.locator('[data-wall]').first().tap();
m=await map();console.log(JSON.stringify(m.map.zones.find(z=>/pews/.test(z.name))),m.map.cut);
await shot(p,'hex');
const code=await p.evaluate(()=>{const M=KSBDPlay.maps,x=M.all()[0];return JSON.stringify(M.fromCode(M.toCode(x)).map)===JSON.stringify(x.map)});A(code);
A.equal(await p.evaluate(()=>KSBDPlay.maps.fromCode('KSBDMAP1:zzz')),null);
// starts removed => blocked
await p.locator('[data-tab=start]').tap();await cell(0,1).tap();await cell(0,2).tap();A.equal((await map()).ok,false);A(await p.locator('[data-do=use]').isDisabled());await shot(p,'err');
await cell(0,2).tap();A((await map()).ok);
await p.locator('[data-do=use]').tap();await shot(p,'setup');
await p.locator('[data-cmd=start]').tap();await p.waitForTimeout(1500);await shot(p,'fight');
console.log(await p.evaluate(()=>[KSBDPlay.state().enc.id,KSBDPlay.state().enc.mapName,KSBDPlay.state().units.map(u=>u.name+'@'+KSBDPlay.state().enc.Z[u.pos].name)]));
await p.evaluate(()=>{localStorage['ksbd-play-maps-v1']='{}'});await p.reload();
if(await p.locator('[data-cmd=resume]').count()){await p.locator('[data-cmd=resume]').tap();await p.waitForTimeout(500);console.log('resumed on',await p.evaluate(()=>KSBDPlay.state().enc.mapName+' '+KSBDPlay.state().enc.Z.length))}else A.fail('no fight to resume');
 // the biggest map on a phone: hexes big enough to tap, painted at both ends, two fingers move and zoom without painting
await p.evaluate(()=>{const M=KSBDPlay.maps,z=[];for(let r=0;r<8;r++)for(let c=0;c<10;c++)z.push({id:'h'+c+'_'+r,auto:1,t:'cobble',h:[c,r]});M.open({id:'m:big',name:'Big',map:M.clean({bg:'sky',grid:[10,8],zones:z,pcs:['h2_3'],foes:['h9_7']})})});
m=await map();A.deepEqual(m.map.grid,[10,8]);A.equal(m.map.zones.length,80);A.match(m.warn.join(),/spaces apart/);A(await p.locator('[data-size="0"][data-by="1"]').isDisabled());
let bx=await cell(0,0).boundingBox();A(bx.width>=44&&bx.height>=44,'small hexes '+JSON.stringify(bx));
await p.locator('[data-tab=ground]').tap();await p.locator('[data-tool=water]').tap();await p.locator('.kpm-view').scrollIntoViewIfNeeded();
await cell(0,0).tap();A.equal((await map()).map.zones.find(z=>z.id==='h0_0').t,'water');
const [gx,gy]=await ctr(1,3),wide=()=>p.evaluate(()=>[document.querySelector('.kpm-board').getBoundingClientRect().width,document.querySelector('.kpm-view').scrollTop]);const w0=await wide();
const tp=(type,ps)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:ps.map((q,id)=>({x:q[0],y:q[1],id}))});
await tp('touchStart',[[gx,gy+60]]);await tp('touchStart',[[gx,gy+60],[gx+50,gy+110]]);for(let i=1;i<=6;i++)await tp('touchMove',[[gx-i*4,gy+60-i*12],[gx+50+i*4,gy+110-i*4]]);await tp('touchEnd',[]);
const w1=await wide();A(w1[0]>w0[0]*1.3&&w1[1]>w0[1]+20,'two fingers '+w0+' '+w1);A.equal((await map()).map.zones.filter(z=>z.t==='water').length,1);
await cell(9,7).scrollIntoViewIfNeeded();await cell(9,7).tap();A.equal((await map()).map.zones.find(z=>z.id==='h9_7').t,'water');await shot(p,'big');
while(await p.locator('[data-zoom="-1"]').isEnabled())await p.locator('[data-zoom="-1"]').tap();A.equal((await wide())[0],w0[0]);
await p.evaluate(()=>{localStorage['ksbd-play-maps-v1']='{}'});
// desktop site page
const c2=await b.newContext({viewport:{width:1366,height:800}}),q=await c2.newPage();q.on('pageerror',e=>errs.push(e.stack));await q.goto(U+'/rules/play/');
await q.evaluate(()=>{const M=KSBDPlay.maps;const e=KSBDPlay.encounters.find(e=>e.id==='prison');M.open({id:'m:a',name:'Prison copy',map:M.clean(e.map)})});
await shot(q,'desk');
await q.evaluate(()=>document.getElementById('ksbd-play').scrollIntoView());await shot(q,'desk2');
// AI fights on own copies of every map and a max-size one
const res=await q.evaluate(async()=>{const M=KSBDPlay.maps,out=[];const big={bg:'roof',grid:[10,8],zones:[],pcs:['a0_2','a0_3'],foes:['a9_2','a9_3']};for(let r=0;r<8;r++)for(let c=0;c<10;c++)big.zones.push({id:'a'+c+'_'+r,t:'roof',h:[c,r],auto:1});
 // a long wall of hazard between the two sides with one way round, at the far end: nobody may get stuck behind it
 const chasm=JSON.parse(JSON.stringify(big));chasm.pcs=['a3_0','a3_1'];chasm.foes=['a6_0','a6_1'];chasm.zones.forEach(z=>{if((z.h[0]===4||z.h[0]===5)&&z.h[1]<7){z.t='void';z.feats=[{type:'hazard',name:'Long drop',dmg:4,tags:['falling']}]}});
 const maps=KSBDPlay.encounters.map(e=>[e.id,e.map]).concat([['big',big],['chasm',chasm]]);
 for(const [n,mp] of maps)for(const enc of ['alley','prison','hell71','hollows']){M.open({id:'m:t'+n,name:n,map:M.clean(mp)});const t0=Date.now();KSBDPlay.setup({party:{cutter:'ai',monk:'ai',angel:'ai',white:'ai'},enc,map:'m:t'+n,ask:false,speed:0});while(!KSBDPlay.state().over&&Date.now()-t0<15000)await new Promise(r=>setTimeout(r,20));const G=KSBDPlay.state();if(G.enc.mapName!==n||!G.over||/Something went wrong|Error:/.test(G.log.map(l=>l.html).join()))out.push([n,enc,G.over,G.round,G.enc.mapName])}return {bad:out,runs:maps.length*4}});
console.log(JSON.stringify(res));A.deepEqual(res.bad,[]);A.deepEqual(errs,[]);console.log('all map builder checks passed');await b.close();srv.close()})().catch(e=>{console.error(e);process.exit(1)});

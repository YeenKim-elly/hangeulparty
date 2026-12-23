const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
(async()=>{
 const server=http.createServer(async(req,res)=>{try{const p=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(p!==root&&!p.startsWith(root+path.sep))throw Error('bad path');const f=p===root?path.join(root,'index.html'):p;res.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end('Not found')}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
  const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.goto('http://127.0.0.1:'+server.address().port+'/');await page.locator('[data-count="4"]').click();await page.locator('[data-preset="full"]').click();
  await page.selectOption('#level','4');await page.selectOption('#adjust','-1');await page.locator('#setupForm button[type=submit]').click();
  assert.equal(await page.locator('.tile').count(),30);assert.equal(await page.locator('.team-creature').count(),4);
  assert.equal(await page.locator('.tile').first().getAttribute('data-question-level'),'3');
  await fs.mkdir(path.join(__dirname,'screenshots'),{recursive:true});
  for(const [width,height] of [[1920,1080],[1280,720],[832,384],[390,844]]){
   await page.setViewportSize({width,height});await page.waitForTimeout(100);
   const fit=await page.evaluate(()=>{const game=document.querySelector('#game'),rect=game.getBoundingClientRect(),tiles=[...document.querySelectorAll('.tile')].map(x=>x.getBoundingClientRect());return {width:document.documentElement.scrollWidth,gameHeight:game.clientHeight,scrollHeight:game.scrollHeight,all:tiles.every(x=>x.width>0&&x.height>0&&x.left>=-1&&x.right<=innerWidth+1&&(innerWidth<innerHeight||x.bottom<=innerHeight+1))}});
   assert.ok(fit.all,JSON.stringify({width,height,fit}));assert.ok(fit.width<=width+1,'horizontal overflow '+width);if(width>height)assert.ok(fit.scrollHeight<=fit.gameHeight+2,'landscape scroll '+width);
   await page.screenshot({path:path.join(__dirname,'screenshots',width+'x'+height+'.png'),fullPage:width<height});
  }
  await page.setViewportSize({width:1280,height:720});
  await page.locator('.tile').first().click();await page.locator('#cancelQuestion').click();assert.equal(await page.locator('.tile').first().isDisabled(),false);
  await page.locator('.tile').first().click();await page.locator('#correctBtn').click();assert.equal(await page.locator('.success-stage[data-guardian=blue] img').count(),1);await page.locator('#bankBtn').click();await page.locator('#continueBtn').click();
  assert.equal(await page.locator('#score-blue').textContent(),'100');
  await page.locator('#scoreAdjustBtn').click();await page.selectOption('#transferFrom','0');await page.selectOption('#transferTo','1');await page.fill('#transferAmount','100');await page.locator('#transferBtn').click();
  assert.equal(await page.locator('#score-blue').textContent(),'0');assert.equal(await page.locator('#score-red').textContent(),'100');
  await page.selectOption('#manualTeam','1');await page.fill('#manualAmount','100');await page.locator('#manualSubtract').click();
  await page.selectOption('#manualTeam','2');await page.fill('#manualAmount','100');await page.locator('#manualAdd').click();assert.equal(await page.locator('#score-white').textContent(),'100');
  await page.locator('#closeTeacherBtn').click();await page.locator('#undoBtn').click();assert.equal(await page.locator('#score-white').textContent(),'0');
  await page.locator('#difficultyBtn').click();await page.selectOption('#liveLevel','0');await page.selectOption('#liveAdjust','0');await page.locator('#applyDifficulty').click();
  assert.equal(await page.locator('.tile:not(.used)').first().getAttribute('data-question-level'),'0');
  await page.locator('.tile:not(.used)').first().click();await page.locator('#partialBtn').click();await page.locator('#continueBtn').click();
  await page.locator('#finishBtn').click();await page.locator('#finalCommitBtn').click();assert.ok(await page.locator('.ranking').isVisible());
  assert.deepEqual(errors,[]);console.log('PASS: classroom flow, transfer, +/- correction, undo, 0–4 adjustment, final, four responsive viewport sizes.');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});

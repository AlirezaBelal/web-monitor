import {chromium,firefox,webkit} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const root=process.env.QA_OUTPUT || 'evidence';
const origin='http://127.0.0.1:8954';
const server=spawn(process.env.QA_PYTHON || 'python3',['-m','http.server','8954','--bind','127.0.0.1','--directory','docs'],{stdio:'ignore'});
const results=[];
await mkdir(root+'/screenshots',{recursive:true});
try {
 for(let i=0;i<30;i++){try{await fetch(origin);break}catch{await new Promise(r=>setTimeout(r,200))}}
 await Promise.all([
  ['chrome',chromium,process.env.QA_CHROME],
  ['firefox',firefox,process.env.QA_FIREFOX],
  ['webkit',webkit,process.env.QA_WEBKIT]
 ].filter(([name]) => !process.env.QA_ENGINE || name === process.env.QA_ENGINE).map(async ([name,engine,exe])=>{
 const browser=await engine.launch({executablePath:exe});
 try {
 for(const width of [320,375,390,768,1024,1440,1920]){
 const context=await browser.newContext({viewport:{width,height:900}}); const page=await context.newPage();
 const errors=[], outbound=[];
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('request',req=>{if(!req.url().startsWith(origin+'/'))outbound.push(req.url());});
 const snap=async key=>{await page.evaluate(()=>document.fonts.ready);assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));if([390,1440].includes(width))await page.screenshot({path:root+'/screenshots/'+name+'-'+width+'-'+key+'.png',fullPage:true});};
 const row={name,width,pages:[],firstTab:{}};
 for(const target of ['index','setup','compare','simulator','about']){
  const response=await page.goto(origin+'/'+target+'.html');assert([200,304].includes(response.status()), `Unexpected HTTP status: ${response.status()}`);
  assert.equal(await page.locator('h1').count(),1);
  await snap(target);
  await page.keyboard.press('Tab');
  row.firstTab[target]=await page.evaluate(()=>document.activeElement?.className);
  await page.evaluate(() => document.activeElement?.blur());
  const a=await new AxeBuilder({page}).analyze();
  row.pages.push({target,violations:a.violations.map(v=>v.id)}); assert.deepEqual(a.violations.map(v=>v.id), []); await page.keyboard.press('Shift+Tab');
  if(target==='setup'){
    for(const platform of ['windows','unix','docker','systemd']){
      await page.locator('#'+platform+' summary').click();assert.equal(await page.locator('details[open]').count(),1);
      const commands=page.locator('#'+platform+' .command');
      for(const command of await commands.all()){
        await command.locator('.copy').click();
        await command.locator('[role=status]').filter({hasText:/کپی/}).waitFor();
      }
      await snap('setup-'+platform);
    }
  }
  if(target==='compare'){
   await page.click('#compare');assert(await page.locator('.error').isVisible());await snap('compare-error');
   await page.click('#sample');await page.click('#compare');assert(await page.locator('#difference').isVisible());await snap('compare-result');
   await page.fill('#before','<img src=x>');
   await page.fill('#after','<script>test</script>');
   await page.click('#compare');assert.equal(await page.locator('#difference img,#difference script').count(),0);
   await page.fill('#before','یک متن');await page.fill('#after','یک   متن');
   await page.click('#compare');assert(!(await page.locator('#difference').isVisible()));await snap('compare-unchanged');
   await page.click('#clear');assert.equal(await page.inputValue('#before'),'');
   await page.fill('#before', 'é');
   await page.fill('#after', 'e\u0301');
   await page.click('#compare');
   assert(await page.locator('#difference').isVisible());
   await page.fill('#before', '👩‍💻'.repeat(501));
   await page.fill('#after', 'متن');
   await page.click('#compare');
   assert.equal(await page.locator('#removed').textContent(), '👩‍💻'.repeat(500)+'…');
   await page.fill('#before', 'synthetic browser history test');
   await page.locator('header a[href="about.html"]').click();
   await page.goBack();
   await page.waitForFunction(() => document.querySelector('#before')?.value === '');
   assert(await page.locator('#difference').isHidden());
   await page.goForward();
   await page.goBack();
   await page.waitForFunction(() => document.querySelector('#after')?.value === '');
   await page.fill('#after', 'synthetic browser reload test');
   await page.reload();
   await page.waitForFunction(() => document.querySelector('#after')?.value === '');

  }
  if(target==='simulator'){
   await page.click('#run');await page.click('#reset');await page.waitForTimeout(500);
   assert.match(await page.locator('#events').innerText(),/هنوز/u);
   for(let i=0;i<5;i++){await page.click('#run');if(i===1)await snap('sim-retry');await page.waitForTimeout(450);await snap('sim-stage-'+(i+1));}
   assert(await page.locator('#run').isDisabled());
  }
 }
 for(const [old,target] of [['install','setup'],['monitor','simulator'],['compare-workbench','compare'],['limitations','about']]){
   await page.goto(origin+'/index.html#'+old);await page.waitForURL('**/'+target+'.html*');
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);
 assert(await page.evaluate(()=>localStorage.length===0 && sessionStorage.length===0));
 results.push(row);await context.close();
 }
 } finally {await browser.close();}
 }));
} finally {server.kill();await writeFile(root+'/browser-results.json',JSON.stringify(results,null,2));}

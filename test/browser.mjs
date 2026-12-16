import {readFile,copyFile,mkdtemp,rm} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {localBrowser} from '../scripts/browser.mjs';
import {examples} from '../src/examples.mjs';
import {inspect,MAX_UINT256} from '../src/typed.mjs';

const dir=await mkdtemp(join(tmpdir(),'inkshift-standalone-'));
const file=join(dir,'Inkshift.html');
await copyFile(process.env.APP_FILE||'Inkshift.html',file);
const browser=await localBrowser();
const faults=[], calls=[];
let checks=0,layouts=0,ax=0;
const check=(v,why)=>{assert.ok(v,why);checks++;};
const eq=(a,b,why)=>{assert.deepEqual(a,b,why); checks++;};
try {
  const ctx=await browser.newContext({offline:true,viewport:{width:1350,height:920},reducedMotion:'reduce'});
  const page=await ctx.newPage();
  page.setDefaultTimeout(4500);
  page.on('pageerror',e=>faults.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url()))calls.push(r.url());});
  page.on('console',m=>{if(m.type()==='error')faults.push(m.text().slice(0,160));});
  await page.goto(pathToFileURL(file).href);
  const loc=id=>page.locator('#'+id);
  const click=id=>loc(id).click();
  const text=id=>loc(id).innerText();
  const data=async i=>page.locator('[data-index="'+i+'"]').click();
  const sample=async i=>{await click('samples');await page.locator('[data-example="'+i+'"]').click();};
  const set=async (a,b)=>{await click('newBtn'); await loc('inputA').fill(a);await loc('inputB').fill(b);await click('apply');};
  const save=async ()=>{
    await click('saveBtn'); const promise=page.waitForEvent('download');await click('download');
    const download=await promise;
    check(/^inkshift-[a-f0-9]{8}\.json$/.test(download.suggestedFilename()),'Download name');
    return JSON.parse(await readFile(await download.path(),'utf8'));
  };
  const checkLayout=async(width,height)=>{
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const errors=await page.evaluate(()=>{
      const bad=[];
      const root=document.documentElement;
      if(root.scrollWidth>root.clientWidth+1)bad.push('Page '+root.scrollWidth+'/'+root.clientWidth);
      for (const el of document.querySelectorAll('dialog[open], .btn, .band, .digits, .data-row, .field, .preview, .long, .nav, #focusPath, .toolbar, .tabs, .bar, .head, .lens, #explanation, .segment')) {
        if(!el.clientWidth)continue;
        if(el.scrollWidth>el.clientWidth+2)bad.push(el.className||el.id);
      }
      return bad;
    });
    eq(errors,[],'No overflow at '+width+' × '+height+': '+errors.join(', '));
    layouts++;
  };
  const widths=[320,352,360,375,390,412,480,499,500,540,600,601,640,730,731,768,820,899,900,960,1024,1120,1121,1280,1440,1920];
  eq(await text('resultTitle'),'3 changes');
  check((await text('explanation')).includes('Digits 19–20 differ'),'Exact address mismatch');
  eq(await page.locator('.digit.hot').allTextContents(),['9','a','e','6']);
  eq(await page.locator('.digit').count(),80);
  for(const width of widths)await checkLayout(width,810);
  await click('next');check((await text('magnifier')).includes(MAX_UINT256),'No truncated allowance');
  await page.keyboard.press('ArrowRight');check((await text('magnifier')).includes('2035-01-01'),'UTC deadline');
  await click('next');check((await text('focusPath')).includes('spender'),'Selection wraps');
  await click('prev');check((await text('focusPath')).includes('deadline'),'Selection wraps back');
  await click('all');eq(await page.locator('.data-row').count(),12);
  await loc('filter').fill('VeRifYing');eq(await page.locator('.data-row').count(),1);
  await loc('filter').fill('none available');check(await loc('lens').isHidden(),'Empty filter clears detail');
  await click('clearFilter');eq(await page.locator('.data-row').count(),12);
  await click('hashes');eq(await page.locator('.data-row').count(),4);
  eq(await page.locator('.digit').count(),128);
  await data(1);check((await text('explanation')).includes('Matching hash'),'Same domain separator');
  await loc('digestInput').fill('0x123');
  eq(await text('digestStatus'),'Use 0x and 64 hex digits');
  await loc('digestInput').fill('0x'+'f'.repeat(64));eq(await text('digestStatus'),'No digest matches');
  await loc('digestInput').fill(inspect(JSON.stringify(examples[0].b)).hashes.digest.toUpperCase());
  eq(await text('digestStatus'),'Matches B only');
  await loc('digestInput').fill(inspect(JSON.stringify(examples[0].a)).hashes.digest);
  eq(await text('digestStatus'),'Matches A only');
  for(const width of [320,390,500,760,900,1200])await checkLayout(width,740);
  const demoExport=await save();
  eq(demoExport.format,'inkshift/v1');
  eq(demoExport.changes.map(r=>r.path),['message.spender','message.value','message.deadline']);
  eq(demoExport.request.payload.message.value,MAX_UINT256);
  for(const s of ['expected','request'])eq(demoExport[s].hashes,inspect(JSON.stringify(demoExport[s].payload)).hashes);
  await click('newBtn');
  const choose=async (side,path)=>{
    const pending=page.waitForEvent('filechooser');await click('load'+side);
    const chooser=await pending;
    await chooser.setFiles(path);
  };
  await choose('B',{name:'empty.json',mimeType:'application/json',buffer:Buffer.from('')});
  await loc('errorB').waitFor({state:'visible'});check(await loc('apply').isDisabled(),'File error blocks stale comparison');
  await choose('A','examples/expected.json'); await choose('B','examples/request.json');
  await page.waitForFunction(()=>document.getElementById('inputB').value.length>5);
  await click('apply');eq(await save(),demoExport,'Comparing the imported files reproduces the report');
  await click('editBtn'); await click('swapBtn'); await click('apply');
  const swapped=await save();eq(swapped.request.hashes,demoExport.expected.hashes);eq(swapped.expected.hashes,demoExport.request.hashes);
  await click('editBtn');await click('emptyBtn'); await click('apply');
  check((await text('errorA')).includes('at least one'),'Requires an input');
  await loc('inputA').fill('{"x":3,"x":4}');await click('apply');
  check((await text('errorA')).includes('Duplicate'),'Rejects duplicate keys');
  await loc('inputA').fill('null');await loc('inputB').fill('{');await click('apply');
  check(!!await text('errorA')&&!!await text('errorB'),'Shows both parse errors');
  await page.keyboard.press('Escape');eq(await save(),swapped,'Cancel preserves last review');
  await set('',JSON.stringify(examples[1].b));
  check(await loc('changed').isHidden(),'No comparison group for single input');
  const one=await save();eq(one.expected,null);eq(one.digestsEqual,null);
  await set(JSON.stringify(examples[0].a),JSON.stringify(examples[0].a));
  eq(await text('resultTitle'),'Matching data'); check(await loc('changed').isDisabled(),'No changes to cycle');
  await click('hashes');eq(await loc('digestInput').inputValue(),'','New comparison clears prior reference');
  await loc('digestInput').fill(demoExport.expected.hashes.digest);eq(await text('digestStatus'),'Matches A and B');
  await sample(1);eq(await text('resultTitle'),'1 change');check((await text('focusPath')).includes('chainId'),'Chain mismatch');
  await sample(2);eq(await text('resultTitle'),'5 changes');
  await data(2);check((await text('magnifier')).includes('\\u200b'),'Invisible character shown');
  await data(3);check((await text('magnifier')).includes('Not present'),'Array addition');
  await sample(3);eq(await text('resultTitle'),'1 change');check((await text('focusPath')).includes('Item'),'Schema order');
  const make=v=>JSON.stringify({types:{Note:[{name:'body',type:'string'}]},primaryType:'Note',domain:{},message:{body:v}});
  await set(make('🪶 & tiny marks'),make('<img src=x onerror="window.mistake = true"><script>bad()</script>\u202e'));
  check((await text('magnifier')).includes('<img src=x'),'Markup rendered as text');
  eq(await page.locator('img,iframe').count(),0);eq(await page.locator('script').count(),1);
  check((await text('magnifier')).includes('\\u202e'),'Bidi marker escaped');
  await set(make('x'.repeat(90000)),make('x'.repeat(90000)+'z'));
  check((await text('magnifier')).includes('z'),'Long string difference shown');
  for(const w of [320,416,600,755,1170])await checkLayout(w,790);
  await click('clearBtn'); await click('confirmClear');
  eq(await text('resultTitle'),'3 changes');
  await click('newBtn');
  for(const w of [320,370,390,608,730,731,1280])await checkLayout(w,700);
  await click('resetDemo');await loc('inputA').press('Control+Enter');eq(await text('resultTitle'),'3 changes');
  // Exercise the manual path without writing to a system clipboard.
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(Error('No access'))}}));
  await page.locator('.copy[data-side="a"]').click();
  await loc('copyHelp').waitFor({state:'visible'});
  check(await loc('copyHelp').isVisible()||await loc('toast').isVisible(),'Copy success or manual fallback');
  if(await loc('copyHelp').isVisible()) {
    eq(await loc('manual').inputValue(),examples[0].a.message.spender);
    await page.keyboard.press('Escape');
  }
  eq(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
  eq(calls,[],'No HTTP requests');
  eq(faults,[],'No runtime or CSP errors');
  // axe creates transient styles for contrast checks. Audit in its own context;
  // the published CSP and network behavior are tested above, without bypassing it.
  const auditCtx=await browser.newContext({offline:true,bypassCSP:true,reducedMotion:'reduce'});
  const audit=await auditCtx.newPage();
  await audit.goto(pathToFileURL(file).href);
  await audit.addScriptTag({path:'node_modules/axe-core/axe.min.js'});
  for (const width of [390,1320]) {
    await audit.setViewportSize({width,height:910});
    for (const id of ['changed','hashes','all','editBtn','newBtn','guideBtn','samples','saveBtn','clearBtn']) {
      await audit.locator('#'+id).click();
      const issues=await audit.evaluate(async()=>{
        const result=await window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
        return result.violations.map(v=>[v.id,v.nodes.map(n=>[n.target,n.failureSummary]).slice(0,2)]);
      });
      eq(issues,[],'axe '+width+' '+id+': '+JSON.stringify(issues));ax++;
      if(await audit.locator('dialog[open]').count())await audit.keyboard.press('Escape');
    }
  }
  console.log(JSON.stringify({checks,layouts,axeScans:ax,network:calls.length,errors:faults.length,browser:browser.version(),sha256:createHash('sha256').update(await readFile(file)).digest('hex')}));
} finally {
  await browser.close();
  await rm(dir,{recursive:true,force:true});
}

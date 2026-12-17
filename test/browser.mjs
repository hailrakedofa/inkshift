import {readFile,copyFile,mkdtemp,rm} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {localBrowser} from '../scripts/browser.mjs';
import {examples} from '../src/examples.mjs';
import {inspect,MAX_UINT256} from '../src/typed.mjs';
import metadata from '../package.json' with {type:'json'};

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
      for (const el of document.querySelectorAll('dialog[open], .btn, .band, .digits, .data-row, .field, .preview, .long, .nav, #focusPath, .toolbar, .tabs, .bar, .head, .lens, #explanation, .segment, #supportPreview')) {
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
  // Synthetic canaries cover every channel used by the two distinct exports.
  const field='syntheticPrivateField42', type='SyntheticPrivateType42';
  const value='synthetic-private-value-42', name='synthetic-private-file-42.json';
  const address='0x'+'12'.repeat(20), reference='0x'+'dc'.repeat(32);
  const parserMarker='synthetic-private-parser-key-42', typeMarker='syntheticPrivateBadField42';
  const readMarker='synthetic/private-upstream-file-error-42';
  const good=v=>JSON.stringify({types:{[type]:[{name:field,type:'string'}]},primaryType:type,
    domain:{verifyingContract:address},message:{[field]:v}});
  const payloadA=good(value),payloadB=good(value+'-changed');
  const canaries=[field,type,value,name,address,reference,parserMarker,typeMarker,readMarker,
    ...Object.values(inspect(payloadA).hashes),...Object.values(inspect(payloadB).hashes)];
  const assertMinimal=(raw,data)=>{
    eq(JSON.parse(raw),{format:'inkshift-support/v1',app:'Inkshift',version:metadata.version,...data},'Exactly the support schema');
    for (const marker of canaries) check(!raw.includes(marker),'Support output excludes a private canary');
  };
  await page.evaluate(()=>{
    window.copyCalls=[];
    window.lastCopy='keep previous clipboard';
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{
      window.copyCalls.push(value);window.lastCopy=value;
    }}});
  });
  const writes=()=>page.evaluate(()=>window.copyCalls.slice());
  const exerciseSupport=async (open,data)=>{
    const before=await writes();
    let downloads=0;
    const onDownload=()=>downloads++;
    page.on('download',onDownload);
    await click(open);
    const preview=await loc('supportPreview').textContent();
    assertMinimal(preview,data);
    eq(await writes(),before,'Preview does not touch clipboard');
    eq(downloads,0,'Preview does not start a download');
    await click('copySupport');await loc('supportStatus').getByText('Support report copied.').waitFor();
    eq(await writes(),[...before,preview],'Copy is exactly the reviewed preview');
    assertMinimal((await writes()).at(-1),data);
    const pending=page.waitForEvent('download');await click('downloadSupport');const file=await pending;
    eq(file.suggestedFilename(),'inkshift-support.json');
    const saved=await readFile(await file.path(),'utf8');
    eq(saved,preview,'Downloaded file is exactly the reviewed preview');
    assertMinimal(saved,data);
    eq(downloads,1,'Only the explicit download action started a download');
    page.off('download',onDownload);
  };
  await click('newBtn');
  await choose('A',{name,mimeType:'application/json',buffer:Buffer.from(payloadA)});
  await loc('inputB').fill(payloadB);
  await page.waitForFunction(()=>!document.getElementById('apply').disabled);
  await click('apply');
  eq(await text('resultTitle'),'1 change');
  await click('hashes');
  await loc('digestInput').fill(reference);
  await click('saveBtn');
  await exerciseSupport('supportResult',{stage:'result',inputMode:'comparison',changedRows:'1-5'});
  for(const [w,h] of [[320,520],[390,740],[500,560],[1000,650],[1320,910]])await checkLayout(w,h);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.getElementById('supportPreview').textContent==='');
  eq(await loc('supportPreview').textContent(),'','Close discards the snapshot');
  check(await loc('export').isVisible(),'Returns to report choices');
  eq(await page.evaluate(()=>document.activeElement.id),'supportResult');
  await click('copyDigests');
  eq((await writes()).at(-1),'Expected: '+inspect(payloadA).hashes.digest+'\nRequest: '+inspect(payloadB).hashes.digest,'Legacy digest-only bytes preserved');
  const full=await save();
  eq(full.expected.payload.message[field],value,'Legacy full report preserves raw payload');
  eq(full.expected.payload.domain.verifyingContract,address);
  check(!JSON.stringify(full).includes(reference),'Full report still omits reference digest');
  await click('newBtn');
  await click('supportEditor');
  assertMinimal(await loc('supportPreview').textContent(),{stage:'input',codes:['NOT_VALIDATED']});
  await page.keyboard.press('Escape');
  await click('apply');
  await click('supportEditor');
  assertMinimal(await loc('supportPreview').textContent(),{stage:'input',codes:['NO_INPUT']});
  await page.keyboard.press('Escape');
  const badJSON=JSON.stringify({[parserMarker]:1}).slice(0,-1)+', "'+parserMarker+'":2}';
  const badType=JSON.parse(payloadB);
  badType.message[typeMarker]='INVALID_JSON';
  await loc('inputA').fill(badJSON);
  await loc('inputB').fill(JSON.stringify(badType));
  await click('apply');
  check((await text('errorA')).includes(parserMarker),'Local parser shows useful exact error');
  check((await text('errorB')).includes(typeMarker),'Local validator shows useful exact error');
  await exerciseSupport('supportEditor',{stage:'input',codes:['INVALID_JSON','INVALID_TYPED_DATA']});
  await page.keyboard.press('Escape');
  check(await loc('editor').isVisible(),'Returns to editor without losing edits');
  eq(await loc('inputA').inputValue(),badJSON);
  eq(await page.evaluate(()=>document.activeElement.id),'supportEditor');
  await choose('A',{name,mimeType:'application/json',buffer:Buffer.alloc(131073,32)});
  await click('supportEditor');
  assertMinimal(await loc('supportPreview').textContent(),{stage:'input',codes:['FILE_LIMIT','INVALID_TYPED_DATA']});
  await page.keyboard.press('Escape');
  await choose('B',{name,mimeType:'application/json',buffer:Buffer.from('')});
  await click('supportEditor');
  assertMinimal(await loc('supportPreview').textContent(),{stage:'input',codes:['FILE_LIMIT','FILE_EMPTY']});
  await page.keyboard.press('Escape');
  // Simulate OS read rejection through the real drop handler; its error string stays local.
  await loc('inputA').evaluate((input,{name,readMarker})=>{
    const doc=new File(['{}'],name,{type:'application/json'});
    Object.defineProperty(doc,'arrayBuffer',{value:()=>Promise.reject(Error(readMarker))});
    const evt=new DragEvent('drop',{bubbles:true,cancelable:true});
    Object.defineProperty(evt,'dataTransfer',{value:{files:[doc]}});
    input.dispatchEvent(evt);
  },{name,readMarker});
  await loc('errorA').getByText(readMarker,{exact:false}).waitFor();
  await exerciseSupport('supportEditor',{stage:'input',codes:['FILE_READ','FILE_EMPTY']});
  await page.keyboard.press('Escape');
  await loc('inputB').evaluate((input,name)=>{
    const doc=new File(['{}'],name);
    Object.defineProperty(doc,'arrayBuffer',{value:()=>new Promise(resolve=>{window.finishTestFile=resolve;})});
    const evt=new DragEvent('drop',{bubbles:true,cancelable:true});
    Object.defineProperty(evt,'dataTransfer',{value:{files:[doc]}});
    input.dispatchEvent(evt);
  },name);
  await click('supportEditor');
  const pendingPreview=await loc('supportPreview').textContent();
  assertMinimal(pendingPreview,{stage:'input',codes:['FILE_PENDING','FILE_READ']});
  await page.evaluate(()=>window.finishTestFile(new TextEncoder().encode('{}').buffer));
  await page.waitForFunction(()=>document.getElementById('inputB').value==='{}');
  eq(await loc('supportPreview').textContent(),pendingPreview,'Preview stays the reviewed snapshot during read completion');
  await page.keyboard.press('Escape');
  await click('emptyBtn');
  await loc('inputA').fill(payloadA);
  await click('apply');
  await click('saveBtn');
  await click('supportResult');
  const single=await loc('supportPreview').textContent();
  assertMinimal(single,{stage:'result',inputMode:'single'});
  // Exercise the manual path without writing to a system clipboard.
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(Error('No access'))}}));
  await click('copySupport');
  await loc('copyHelp').waitFor({state:'visible'});
  eq(await loc('manual').inputValue(),single,'Manual clipboard fallback uses exact support bytes');
  assertMinimal(await loc('manual').inputValue(),{stage:'result',inputMode:'single'});
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.getElementById('manual').value==='');
  eq(await loc('manual').inputValue(),'','Manual text clears when closed');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await sample(0);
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
    for (const ids of [['changed'],['hashes'],['all'],['editBtn'],['newBtn'],['guideBtn'],['samples'],['saveBtn'],
      ['saveBtn','supportResult'],['newBtn','supportEditor'],['clearBtn']]) {
      for(const id of ids)await audit.locator('#'+id).click();
      const issues=await audit.evaluate(async()=>{
        const result=await window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
        return result.violations.map(v=>[v.id,v.nodes.map(n=>[n.target,n.failureSummary]).slice(0,2)]);
      });
      eq(issues,[],'axe '+width+' '+ids.join('/')+': '+JSON.stringify(issues));ax++;
      for(let n=await audit.locator('dialog[open]').count();n>0;n--)await audit.keyboard.press('Escape');
    }
  }
  console.log(JSON.stringify({checks,layouts,axeScans:ax,network:calls.length,errors:faults.length,browser:browser.version(),sha256:createHash('sha256').update(await readFile(file)).digest('hex')}));
} finally {
  await browser.close();
  await rm(dir,{recursive:true,force:true});
}

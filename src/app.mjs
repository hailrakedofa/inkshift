import {compare, inspect, report, MAX_UINT256} from './typed.mjs';
import {examples} from './examples.mjs';
import {icon} from './icons.mjs';
import {escape as h, visible, rawText, markup, spans, positions, describePositions, explanation, insight, shortText} from './display.mjs';
import {JSONReadError} from './json.mjs';
import {comparisonSupport, editorSupport} from './support.mjs';

const $ = id => document.getElementById(id);
const click = (id, callback) => $(id).addEventListener('click', callback);
const pad = n => String(n).padStart(2,'0');
const labels = {a:'Expected', b:'Request'};
const sideNames = {a:'expected', b:'request'};
const statusText = {added:'Added',removed:'Removed',retyped:'Type changed',changed:'Changed',same:'Same',present:'Present'};
const hashNames = {digest:'Signing digest', domainSeparator:'Domain separator', messageHash:'Message hash', typeHash:'Type hash'};
const screens = [matchMedia('(max-width: 899px)'),matchMedia('(max-width: 499px)')];
let source, result, mode, selected, list, toastTimer;
const sides = () => ['a','b'].filter(k => result[sideNames[k]]);
const bySide = k => result[sideNames[k]];
const badge = k => `<b class="side ${k}">${k.toUpperCase()}</b>`;
const sideLabel = k => `${badge(k)}<span>${labels[k]}</span>`;
const copyButton = k => `<button class="copy" data-side="${k}" title="Copy ${sideNames[k]} value" aria-label="Copy ${sideNames[k]} value">${icon('copy')}</button>`;
const json = obj => JSON.stringify(obj, null, 2);
function alertUser(text) {
  clearTimeout(toastTimer);
  $('toast').hidden = false; $('toast').textContent = text;
  toastTimer=setTimeout(()=>{$('toast').hidden=true;},2200);
}
async function copy(text, message = 'Value copied', status = null) {
  try {
    await navigator.clipboard.writeText(text);
    if (status) status.textContent=message;
    else {
      if ($('export').open) $('export').close();
      alertUser(message);
    }
  } catch {
    $('manual').value=text;
    $('copyHelp').showModal(); $('manual').select();
  }
}
function hashRows() {
  return Object.keys(hashNames).map(name=>{
    const value=k=>bySide(k)?{value:bySide(k).hashes[name],type:'bytes32'}:undefined;
    const a=value('a'), b=value('b');
    return {path:'hashes.'+name, a,b,status:result.pair?(a.value===b.value?'same':'changed'):'present'};
  });
}
function example(index) {
  const chosen = examples[index];
  const text = {a:json(chosen.a),b:json(chosen.b)};
  update(text, compare(inspect(text.a), inspect(text.b)),index);
}
function update(text,data,index=null) {
  source=text; result=data;
  mode=result.changes.length?'changed':'all';
  $('filter').value=''; $('digestInput').value=''; checkDigest();
  $('sampleText').textContent=index!==null?'Example: '+examples[index].label:'Load an example';
  const n=result.changes.length;
  $('resultTitle').textContent=result.pair?(n?`${n} ${n===1?'change':'changes'}`:'Matching data'):'Inspect typed data';
  const details=sides().map(k=>bySide(k).permit?'ERC-2612 permit':bySide(k).payload.primaryType);
  const shape=[...new Set(details)].join(' → ');
  const digest=result.pair?(result.equal?'Digests match':'Different digests'):'One input';
  $('subtitle').textContent=shape+'  ·  '+digest;
  $('changed').hidden=!result.pair;
  $('changed').querySelector('span').textContent=String(n);
  $('all').querySelector('span').textContent=String(result.rows.length);
  $('changed').disabled=!n;
  $('notes').replaceChildren();
  const notes=new Map();
  for (const key of sides()) for (const note of bySide(key).notes) {
    // The exact maximum is already called out in its selected row.
    if (note==='Allowance is the maximum uint256.' && result.changes.some(r=>r.path==='message.value')) continue;
    notes.set(note,[...(notes.get(note)??[]),key.toUpperCase()]);
  }
  for(const [note,keys] of notes) {
    const span=document.createElement('span');
    span.textContent=keys.join(' + ')+': '+note; $('notes').append(span);
  }
  $('notes').hidden=notes.size===0;
  selected=null;
  renderList();
  $('announce').textContent=$('resultTitle').textContent+'. '+$('subtitle').textContent+'.';
}
function titleFor(row) {
  const parts=row.path.split('.'), name=parts.pop();
  return {name:row.path.startsWith('hashes.')?hashNames[name]:name, group:parts.join('.')};
}
function kind(row) {
  const types=[...new Set([row.a?.type,row.b?.type].filter(Boolean))];
  return types.join(' → ');
}
function brief(row,k) {
  const cell=row[k];
  if(!cell) return '<span class="dim">Not present</span>';
  const aText=shortText(result.expected,row.path,row.a), bText=shortText(result.request,row.path,row.b);
  let value=k==='a'?aText:bText;
  if(value==='Max uint256'&&bySide(k).permit&&row.path==='message.value') return '<span class="max">Max uint256</span>';
  if(cell.type==='address') {
    const other=row.status==='changed'?row[k==='a'?'b':'a'].value:value;
    const digits=Array.from(value).map((c,i)=>c===other[i]?c:`<mark>${c}</mark>`);
    return [digits.slice(0,22),digits.slice(22)].map(half=>'<span class="half-address">'+half.join('')+'</span>').join('<wbr>');
  }
  if(value.length>48) return markup(spans(aText,bText)[k==='a'?0:1],true);
  return h(value);
}
function listItem(row,index) {
  const {name,group}=titleFor(row);
  const cell=k=>`<span class="preview mono">${badge(k)}<span>${brief(row,k)}</span></span>`;
  const status = result.pair && row.status!=='same' && (mode!=='changed'||row.status!=='changed');
  return `<li><button class="data-row ${result.pair?'pair':'single'}" data-index="${index}" aria-current="${selected===row}">
    <span class="field"><strong>${h(name)}</strong> <small>${h([group,kind(row)].filter(Boolean).join(' · '))}</small></span>
    ${sides().map(cell).join('')}
    <span class="row-state">${status?`<span class="tag">${statusText[row.status]}</span>`:''}${icon('right')}</span>
    <span class="sr">${statusText[row.status]}. Inspect field</span>
  </button></li>`;
}
function checkDigest() {
  const input=$('digestInput'), status=$('digestStatus');
  const value=input.value.trim().toLowerCase();
  const error=!!value&&!/^0x[a-f0-9]{64}$/.test(value);
  const matches=sides().filter(k=>bySide(k).hashes.digest===value);
  input.setAttribute('aria-invalid',String(error));
  status.textContent=!value?'Optional · not in reports':error?'Use 0x and 64 hex digits':
    matches.length===2?'Matches A and B':matches.length?'Matches '+matches[0].toUpperCase()+(result.pair?' only':''):'No digest matches';
  status.classList.toggle('mismatch',!!value&&!matches.length);
}
function renderList() {
  $('digestBox').hidden=mode!=='hashes';
  for(const id of ['changed','all','hashes']) $(id).setAttribute('aria-pressed',String(mode===id));
  const query=$('filter').value.trim().toLowerCase();
  const pool=mode==='hashes'?hashRows():mode==='all'?result.rows:result.changes;
  list=pool.filter(r=>[r.path,kind(r),titleFor(r).name,r.status].some(s=>s.toLowerCase().includes(query)));
  selected=list.find(r=>r.path===selected?.path)??list[0];
  const headings=`<div class="columns ${result.pair?'pair':'single'}" aria-hidden="true">
    <span>${mode==='hashes'?'Hash':'Field'}</span>
    ${sides().map(k=>`<span>${sideLabel(k)}</span>`).join('')}<span></span></div>`;
  $('results').innerHTML=list.length ?
    headings+'<ol>'+list.map(listItem).join('')+'</ol>' :
    '<div class="empty">No fields match this filter. <button class="link" id="clearFilter">Clear filter</button></div>';
  if(!list.length) click('clearFilter',()=>{$('filter').value='';renderList();$('filter').focus();});
  renderLens();
}
function select(index,fromList=false) {
  if(!list.length) return;
  selected=list[(index+list.length)%list.length];
  const current=$('results').querySelector('[aria-current=true]');
  if(current) current.setAttribute('aria-current','false');
  $('results').querySelector(`[data-index="${list.indexOf(selected)}"]`).setAttribute('aria-current','true');
  renderLens();
  $('announce').textContent=selected.path+' · '+statusText[selected.status]+'. '+$('explanation').textContent;
  if(fromList && $('lens').getBoundingClientRect().top<0) {
    $('lens').focus({preventScroll:true});
    $('lens').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
}
function grid(row) {
  const size=(row.a??row.b).value.length-2;
  const run=size===40?(screens[1].matches?10:screens[0].matches?20:40):(screens[1].matches?8:screens[0].matches?16:32);
  const chunks=[];
  for(let off=0;off<size;off+=run) {
    const slice=k=>row[k]?.value.slice(2+off,2+off+run);
    const mismatch=i=>row.a && row.b && slice('a')[i]!==slice('b')[i];
    const numbers=Array.from({length:run},(_,i)=>i+off+1);
    const step=run===10?5:4;
    const tick=n=>n===off+1||n%step===0;
    const ruler=numbers.map((n,i)=>`<span class="${mismatch(i)?'hot':''}">${tick(n)?pad(n):''}</span>`).join('');
    const line=k=>{
      if(!row[k]) return '';
      const digits=[...slice(k)].map((char,i)=>`<span class="digit ${mismatch(i)?'hot':''}">${char}</span>`).join('');
      return `<div class="band" aria-hidden="true">
        <div class="key">${sideLabel(k)}</div><span class="prefix">${off?'':'0x'}</span>
        <div class="digits r${run}">${digits}</div></div>`;
    };
    chunks.push(`<div class="segment">
      <div class="ruler" aria-hidden="true"><span></span><span></span><div class="ticks r${run}">${ruler}</div></div>
      ${sides().map(line).join('')}
    </div>`);
  }
  const alt=sides().map(k=>`<span class="sr">${labels[k]}: ${h(row[k]?.value??'Not present')}.</span>`).join('');
  return `<div class="number-grid">${alt}${chunks.join('')}</div>`;
}
function rowsView(row) {
  const a=row.a?rawText(row.a):'', b=row.b?rawText(row.b):'';
  const delta=spans(a,b);
  return `<div class="lines">${sides().map(k=>{
    const cell=row[k];
    const missing='<span class="absent">Not present</span>';
    const value=cell?markup(delta[k==='a'?0:1]):missing;
    const extra=insight(cell,bySide(k),row.path);
    return `<div class="line"><div class="key">${sideLabel(k)}</div>
       <div class="long"><code dir="ltr">${value}</code>${extra?`<small>${h(extra)}</small>`:''}</div></div>`;
  }).join('')}</div>`;
}
function renderLens() {
  const row=selected;
  $('lens').hidden=!row;
  if(!row) return;
  $('position').textContent=pad(list.indexOf(row)+1)+' / '+pad(list.length);
  $('prev').disabled=$('next').disabled=list.length<2;
  const {name,group}=titleFor(row);
  const tag=row.status==='same'||row.status==='changed'||row.status==='present'?'':`<span class="status">${statusText[row.status]}</span>`;
  $('focusPath').innerHTML=`<h2 class="mono">${group?`<span>${h(group)}.</span>`:''}${h(name)}</h2><span class="type">${h(kind(row))}</span>${tag}`;
  const isAddress=sides().every(k=>row[k]?.type==='address');
  const isHash=row.path.startsWith('hashes.');
  $('magnifier').innerHTML=isAddress||isHash?grid(row):rowsView(row);
  for(const box of $('magnifier').querySelectorAll('.long')) if(box.scrollHeight>box.clientHeight) box.tabIndex=0;
  let summary='';
  if(isAddress && result.pair) summary=describePositions(positions(row.a.value,row.b.value));
  if(row.path==='message.value' && sides().some(k=>bySide(k).permit&&row[k]?.value===MAX_UINT256)) summary='Max uint256';
  if(isHash && result.pair) summary=row.a.value===row.b.value?'Matching hash':'Different hashes';
  const copyControls=sides().filter(k=>row[k]).map(k=>copyButton(k).replace('</button>',`<span>Copy ${k.toUpperCase()}</span></button>`)).join('');
  $('explanation').innerHTML=`<p>${summary?`<strong>${h(summary)}</strong> `:''}${h(explanation(row,result))}</p><div class="copy-controls">${copyControls}</div>`;
}

// Input dialog keeps edits separate from the last successful comparison.
const inputs = {a:$('inputA'),b:$('inputB')};
let epoch=0;
const fileVersion={a:0,b:0};
const reading=new Set();
const fileProblems=new Set();
const supportIssues={a:null,b:null};
function unlock(k) {
  reading.delete(k);
  fileProblems.delete(k);
  $('swapBtn').disabled=$('apply').disabled=reading.size>0 || fileProblems.size>0;
}
function error(k,text='',code=null) {
  supportIssues[k]=code;
  $('error'+k.toUpperCase()).textContent=visible(text);
  inputs[k].setAttribute('aria-invalid',String(!!text));
}
function resetInputs(values={a:'',b:''}) {
  epoch++;
  for(const k of ['a','b']) { inputs[k].value=values[k]; inputs[k].setSelectionRange(0,0); error(k); unlock(k); }
  applyLabel();
}
function applyLabel() {
  $('apply').innerHTML=(inputs.a.value.trim()&&inputs.b.value.trim()?'Compare':'Inspect')+icon('arrow');
}
function openEditor(fresh) {
  resetInputs(fresh?undefined:source);
  $('editorTitle').textContent=fresh?'New comparison':'Edit inputs';
  $('editor').showModal();
  inputs.a.focus();
}
function applyInputs() {
  if ($('apply').disabled) return;
  const text={},parsed={a:null,b:null};
  let invalid;
  for(const k of ['a','b']) {
    error(k); text[k]=inputs[k].value;
    if(!text[k].trim()) continue;
    try { parsed[k]=inspect(text[k]); }
    catch(err) {
      error(k,err.message,err instanceof JSONReadError?'INVALID_JSON':'INVALID_TYPED_DATA');
      invalid??=k;
    }
  }
  if(!invalid&&!parsed.a&&!parsed.b) { error('a','Enter at least one JSON object.','NO_INPUT'); invalid='a'; }
  if(invalid) { inputs[invalid].focus(); return; }
  update(text,compare(parsed.a,parsed.b));
  $('editor').close();
  $('lens').focus();
}
async function loadFile(k, files) {
  if(!files.length) return;
  const token=++fileVersion[k], stamp=epoch;
  reading.add(k); $('swapBtn').disabled=$('apply').disabled=true;
  error(k,'','FILE_PENDING'); inputs[k].value=''; applyLabel();
  let code='FILE_LIMIT';
  try {
    if(files.length!==1||files[0].size>131072) throw Error('Choose one UTF-8 JSON file up to 128 KiB.');
    code='FILE_READ';
    const text=new TextDecoder('utf-8',{fatal:true}).decode(await files[0].arrayBuffer());
    if(token!==fileVersion[k]||stamp!==epoch||!$('editor').open) return;
    code='FILE_EMPTY';
    if(!text.trim()) throw Error('This file is empty.');
    inputs[k].value=text; inputs[k].setSelectionRange(0,0); unlock(k); error(k); applyLabel();
  } catch(err) {
    if(token===fileVersion[k]&&stamp===epoch) {
      reading.delete(k); fileProblems.add(k);
      error(k,err.message+' Load another file, edit this input or clear both.',code);
    }
  }
}
for(const k of ['a','b']) {
  click('load'+k.toUpperCase(),()=>{
    const picker=document.createElement('input');
    picker.type='file'; picker.accept='.json,.txt,application/json,text/plain';
    picker.addEventListener('change',()=>loadFile(k,picker.files),{once:true});
    picker.click();
  });
  inputs[k].addEventListener('input',()=>{fileVersion[k]++; unlock(k); error(k); applyLabel();});
  inputs[k].addEventListener('dragover',e=>e.preventDefault());
  inputs[k].addEventListener('drop',e=>{e.preventDefault();loadFile(k,e.dataTransfer.files);});
}
function downloadFile(text, name) {
  const output=new Blob([text],{type:'application/json'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(output);
  link.download=name;
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function download() {
  const tag=(result.request??result.expected).hashes.digest.slice(2,10);
  downloadFile(json(report(result))+'\n','inkshift-'+tag+'.json');
  $('export').close();
}
function openSupport(report) {
  $('supportStatus').textContent='';
  $('supportPreview').textContent=json(report)+'\n';
  $('support').showModal();
}
document.querySelectorAll('[data-icon]').forEach(el=>el.replaceWith(document.createRange().createContextualFragment(icon(el.dataset.icon))));
document.querySelectorAll('dialog .close').forEach(btn=>btn.addEventListener('click',()=>btn.closest('dialog').close()));
$('exampleList').innerHTML=examples.map((item,i)=>`<button data-example="${i}"><span><strong>${h(item.label)}</strong><small>${h(item.summary)}</small></span>${icon('right')}</button>`).join('');
click('exampleList',e=>{
  const btn=e.target.closest('[data-example]');
  if(btn){$('examples').close();example(+btn.dataset.example);}
});
click('samples',()=>$('examples').showModal());
click('guideBtn',()=>$('guide').showModal());
click('saveBtn',()=>{
  $('exportSummary').textContent=$('resultTitle').textContent+' · '+$('subtitle').textContent;
  $('export').showModal();
});
click('copyDigests',()=>copy(sides().map(k=>labels[k]+': '+bySide(k).hashes.digest).join('\n'),'Digests copied'));
click('download',download);
click('supportResult',()=>openSupport(comparisonSupport(sides().length,result.changes.length)));
click('supportEditor',()=>openSupport(editorSupport(supportIssues.a,supportIssues.b)));
click('copySupport',()=>copy($('supportPreview').textContent,'Support report copied.',$('supportStatus')));
click('downloadSupport',()=>{
  downloadFile($('supportPreview').textContent,'inkshift-support.json');
  $('supportStatus').textContent='Download started.';
});
click('newBtn',()=>openEditor(true));
click('editBtn',()=>openEditor(false));
click('swapBtn',()=>{if(!$('apply').disabled) resetInputs({a:inputs.b.value,b:inputs.a.value});});
click('emptyBtn',()=>{resetInputs();inputs.a.focus();});
click('apply',applyInputs);
click('resetDemo',()=>resetInputs({a:json(examples[0].a),b:json(examples[0].b)}));
$('editor').addEventListener('close',()=>resetInputs());
$('editor').addEventListener('keydown',e=>{
  if(!$('support').open&&!$('copyHelp').open&&(e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();applyInputs();}
});
$('copyHelp').addEventListener('close',()=>{$('manual').value='';});
$('support').addEventListener('close',()=>{
  if(!$('support').open){$('supportPreview').textContent='';$('supportStatus').textContent='';}
});
click('clearBtn',()=>$('clear').showModal());
click('cancelClear',()=>$('clear').close());
click('confirmClear',()=>{resetInputs();example(0);$('clear').close();$('newBtn').focus();});
click('prev',()=>select(list.indexOf(selected)-1));
click('next',()=>select(list.indexOf(selected)+1));
click('explanation',e=>{
  const k=e.target.closest('[data-side]')?.dataset.side;
  if(k&&selected?.[k]) copy(selected[k].value);
});
click('results',e=>{
  const btn=e.target.closest('[data-index]');
  if(btn) select(Number(btn.dataset.index),true);
});
for(const id of ['changed','all','hashes']) click(id,()=>{mode=id;$('filter').value='';renderList();});
$('digestInput').addEventListener('input',checkDigest);
$('filter').addEventListener('input',()=>{
  renderList();
  $('announce').textContent=list.length+' fields match.';
});
$('lens').addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();
    select(list.indexOf(selected)+(e.key==='ArrowLeft'?-1:1));
  }
});
screens.forEach(screen=>screen.addEventListener('change',renderLens));
example(0);

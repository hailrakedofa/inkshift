import {pathToFileURL} from 'node:url';
import {mkdir} from 'node:fs/promises';
import {localBrowser} from './browser.mjs';
import {examples} from '../src/examples.mjs';

await mkdir('docs',{recursive:true});
const browser=await localBrowser();
try{
  const page=await browser.newPage({offline:true,viewport:{width:1344,height:940},reducedMotion:'reduce'});
  await page.goto(pathToFileURL('Inkshift.html').href);
  await page.locator('.digit.hot').first().waitFor();
  const width=await page.evaluate(()=>document.documentElement.clientWidth);
  await page.screenshot({path:'docs/compare.png',clip:{x:0,y:0,width,height:940}});
  await page.locator('#hashes').click();
  await page.locator('.copy[data-side="b"]').waitFor();
  const digest=await page.locator('#magnifier .sr').last().innerText();
  await page.locator('#digestInput').fill(digest.match(/0x[0-9a-f]{64}/)[0]);
  await page.locator('#digestInput').blur();
  await page.locator('#digestStatus').getByText('Matches B only').waitFor();
  const height=await page.evaluate(()=>document.body.scrollHeight);
  await page.setViewportSize({width:1344,height:height+50});
  await page.screenshot({path:'docs/hashes.png',clip:{x:0,y:0,width,height:height+45}});

  const promo=await browser.newPage({offline:true,viewport:{width:1280,height:640}});
  const a=examples[0].a.message.spender.slice(2), b=examples[0].b.message.spender.slice(2);
  const row=(digits,label)=>`<div class="band"><span>${label}</span>${[...digits].map((digit,i)=>`<b class="${a[i]!==b[i]?'diff':''}">${digit}</b>`).join('')}</div>`;
  await promo.setContent(`<!doctype html><html lang="en"><meta charset="utf-8">
  <style>
  *{box-sizing:border-box}
  body{background:#10312c;color:#f4f8ed;margin:0;padding:57px 76px;font-family:Arial,sans-serif}
  header{display:flex;align-items:center;font-size:35px;font-weight:700;letter-spacing:-1.7px;gap:14px}
  header i{margin-left:auto;color:#c2ddd4;font:500 21px 'Liberation Mono',monospace;letter-spacing:.6px}
  main{font-size:82px;font-weight:700;letter-spacing:-4.8px;line-height:1.04;margin:52px 0 38px}
  main span{color:#ffaf73}
  .band{display:grid;grid-template-columns:38px repeat(40,1fr);align-items:center;gap:3px;font:22px 'Liberation Mono',monospace;margin:9px 0}
  b{display:grid;place-items:center;height:46px;border-radius:5px;color:#def0e7;background:#234d44;font-weight:500}
  .diff{color:#301605;background:#ffb37d;font-weight:700}
  .band:last-of-type .diff{background:#ff9c5e}
  .band span{color:#9ae0c9;font-weight:700}
  .band:last-of-type span{color:#ffaf73}
  footer{font-size:26px;letter-spacing:-.5px;margin-top:38px;color:#c7ded3}
  </style>
  <header><svg width="52" height="52" viewBox="0 0 40 40"><rect width="40" height="40" rx="10" fill="#244e46"/><path d="M7 23 17 7h10L17 23Z" fill="#a7e9d6"/><path d="m13 33 10-16h10L23 33Z" fill="#ffae76"/></svg>Inkshift <i>EIP-712  /  OFFLINE</i></header>
  <main>Same ends.<br><span>Different spender.</span></main>
  ${row(a,'A')}${row(b,'B')}
  <footer>Compare Ethereum typed data, digit by digit.</footer>
  </html>`);
  await promo.screenshot({path:'docs/social.png'});
}finally{await browser.close();}

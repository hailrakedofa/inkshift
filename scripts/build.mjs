import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {examples} from '../src/examples.mjs';

const source = await readFile('src/page.html','utf8');
const css = await readFile('src/styles.css','utf8');
const license = await readFile('node_modules/@noble/hashes/LICENSE','utf8');
const js = (await build({
  entryPoints:['src/app.mjs'], bundle:true, minify:true, format:'iife',
  platform:'browser', target:'es2022', charset:'utf8', write:false,
  legalComments:'none', banner:{js:'/* @noble/hashes\n'+license.trim()+'\n*/'}
})).outputFiles[0].text;
const pin = content => "'sha256-"+createHash('sha256').update(content).digest('base64')+"'";
const policy = `default-src 'none'; script-src ${pin(js)}; style-src ${pin(css)}; img-src data:; base-uri 'none'; form-action 'none'; object-src 'none'; connect-src 'none'`;
const app=source.replace('__CSP__',()=>policy).replace('__STYLES__',()=>css).replace('__SCRIPT__',()=>js);
await writeFile('Inkshift.html',app);
await mkdir('examples',{recursive:true});
for (const [label,key] of [['expected','a'],['request','b']]) {
  await writeFile('examples/'+label+'.json',JSON.stringify(examples[0][key],null,2)+'\n');
}
console.log('Inkshift.html:',Buffer.byteLength(app),'bytes, SHA-256',createHash('sha256').update(app).digest('hex'));

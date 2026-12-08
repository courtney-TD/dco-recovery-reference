import { readFile, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const assets = {};
// Generate the private register from the frozen JSON sources; never include it in browser assets.
await writeFile(new URL('../worker/core-release.js',import.meta.url),
  'const CORE_RELEASE = '+await readFile(new URL('../release/DCO_Transmission_Configuration_v1.json',import.meta.url),'utf8')+
  ';\nconst CORE_MEDIA_MANIFEST = '+await readFile(new URL('../release/DCO_Media_Manifest_v1.json',import.meta.url),'utf8')+';\nconst CORE_CATALOGUE_RELEASE = '+JSON.stringify({version:'3.2',count:90,sha256:createHash('sha256').update(await readFile(new URL('../release/DCO_Mission_Library_v3.2_release_candidate.csv',import.meta.url))).digest('hex'),csv:await readFile(new URL('../release/DCO_Mission_Library_v3.2_release_candidate.csv',import.meta.url),'utf8')})+';\n');
const archive = await readdir(new URL('../worker/archive/',import.meta.url));

for (const [path,type,file] of [
 ['/terminal.css','text/css','terminal.css'],
 ['/terminal.js','text/javascript','terminal.js'],
 ['/hq.webp','image/webp','hq.webp'],
 ...archive.filter(file => /^[a-z-]+\.webp$/.test(file)).map(file => ['/archive/'+file,'image/webp','archive/'+file])
]) {
 try {
  let data = await readFile(new URL('../worker/'+file,import.meta.url));
  if(file==='terminal.js')data=Buffer.concat([data,...await Promise.all(['terminal-interface.js','terminal-archive.js','terminal-audio.js','terminal-video.js','terminal-transmissions.js','terminal-core.js','terminal-core-transmissions.js','terminal-protocol-actions.js','terminal-practice.js','terminal-slack.js'].map(async name=>Buffer.from('\n'+await readFile(new URL('../worker/'+name,import.meta.url),'utf8'))))]);
  const version = createHash('sha256').update(data).digest('hex').slice(0,12);
  assets[path] = {type, version, data: data.toString(type.startsWith('image/') ? 'base64' : 'utf8')};
 } catch (error) {
  if (file !== 'hq.webp' || error.code !== 'ENOENT') throw error;
 }
}
const parts = await Promise.all(['security.js','admin.js','transmission.js','delivery-scheduler.js','core-bootstrap.js','core-calendar.js','core-catalogue.js','core-release.js','core-transmissions.js','core-media.js','core-archive.js','core-game.js','core-tactics.js','core-resupply.js','core-commands.js','core-practice.js','slack.js','core-store.js','core-projection.js','index.js'].map(file => readFile(new URL('../worker/'+file,import.meta.url),'utf8')));
await writeFile(new URL('../dist/server/index.js',import.meta.url),'const assets = '+JSON.stringify(assets)+';\n'+parts.join('\n'));

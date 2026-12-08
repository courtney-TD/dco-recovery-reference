// Local private persistence only. Never bundled into the hosted Worker.
import {mkdir,readFile,writeFile,rename,rm,stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {Readable} from 'node:stream';
import path from 'node:path';
export function fileBucket(root){
 const location=key=>{if(!/^[a-zA-Z0-9_/-]+$/.test(key)||key.includes('..'))throw Error('Invalid local object key');return path.join(root,key)};
 const json=async file=>JSON.parse(await readFile(file,'utf8'));
 async function put(key,bytes,options={}){const dest=location(key);await mkdir(path.dirname(dest),{recursive:true});await writeFile(dest,typeof bytes==='string'?bytes:new Uint8Array(bytes));await writeFile(dest+'.json',JSON.stringify(options))}
 function multipart(key,id){const dir=location('uploads/'+id);return {uploadId:id,
  async uploadPart(partNumber,bytes){await writeFile(path.join(dir,String(partNumber)),new Uint8Array(bytes));return {partNumber,etag:'local-'+partNumber+'-'+bytes.byteLength}},
  async complete(parts){const dest=location(key);await mkdir(path.dirname(dest),{recursive:true});const {open}=await import('node:fs/promises');const file=await open(dest+'.pending','w');try{for(const p of parts){const b=await readFile(path.join(dir,String(p.partNumber)));await file.write(b)}}finally{await file.close()};await rename(dest+'.pending',dest);await writeFile(dest+'.json',JSON.stringify(await json(path.join(dir,'options.json'))));await rm(dir,{recursive:true,force:true});return {key}},
  async abort(){await rm(dir,{recursive:true,force:true})}}}
 return {put,
  async head(key){try{const s=await stat(location(key));const o=await json(location(key)+'.json');return {size:s.size,httpMetadata:o.httpMetadata}}catch(e){if(e.code==='ENOENT')return null;throw e}},
  async get(key,options={}){const head=await this.head(key);if(!head)return null;const r=options.range;return {...head,body:Readable.toWeb(createReadStream(location(key),r?{start:r.offset,end:r.offset+r.length-1}:{}))}},
  async delete(key){await rm(location(key),{force:true});await rm(location(key)+'.json',{force:true})},
  async createMultipartUpload(key,options={}){const id=crypto.randomUUID(),dir=location('uploads/'+id);await mkdir(dir,{recursive:true});await writeFile(path.join(dir,'options.json'),JSON.stringify(options));return multipart(key,id)},
  resumeMultipartUpload:multipart};
}

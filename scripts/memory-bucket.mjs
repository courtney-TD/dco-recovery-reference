// Disposable local R2-compatible adapter. Never imported by the hosted Worker.
export function memoryBucket(){
  const files=new Map(),uploads=new Map();
  const stream=b=>new ReadableStream({start(c){c.enqueue(b);c.close()}});
  function multipart(key,id){
    const record=uploads.get(id);
    if(!record)throw Error('Upload unavailable');
    return {uploadId:id,async uploadPart(partNumber,bytes){
      const value=new Uint8Array(bytes);record.parts.set(partNumber,value);
      return {partNumber,etag:'local-part-'+partNumber+'-'+value.length};
    },async complete(parts){
      const buffers=parts.map(p=>record.parts.get(p.partNumber));
      const joined=new Uint8Array(buffers.reduce((n,b)=>n+b.length,0));let at=0;
      for(const b of buffers){joined.set(b,at);at+=b.length}
      files.set(key,{bytes:joined,httpMetadata:record.httpMetadata});uploads.delete(id);return {key};
    },async abort(){uploads.delete(id)}};
  }
  return {async put(key,bytes,options={}){files.set(key,{bytes:new Uint8Array(bytes),...options})},
    async head(key){const f=files.get(key);return f?{size:f.bytes.length,httpMetadata:f.httpMetadata}:null},
    async get(key,options={}){const f=files.get(key);if(!f)return null;const range=options.range;
      const bytes=range?f.bytes.slice(range.offset,range.offset+range.length):f.bytes;
      return {body:stream(bytes),httpMetadata:f.httpMetadata,size:bytes.length}},
    async delete(key){files.delete(key)},
    async createMultipartUpload(key,options={}){const id=crypto.randomUUID();uploads.set(id,{parts:new Map(),...options});return multipart(key,id)},
    resumeMultipartUpload:multipart};
}

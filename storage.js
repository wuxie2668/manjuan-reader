import {getDocument,PDFDataRangeTransport,GlobalWorkerOptions} from './lib/pdf.js';
GlobalWorkerOptions.workerSrc=new URL('./lib/worker.js',import.meta.url).href;
let resources;
class BinaryDataFactory{
 async fetch({filename}){
  resources??=fetch('./lib/assets.json').then(r=>r.json());
  const bytes=atob((await resources)[filename]);
  return Uint8Array.from(bytes,c=>c.charCodeAt(0));
 }
}
const block=2**21;
const db=new Promise((resolve,reject)=>{
 const request=indexedDB.open('manjuan.local',1);
 request.onupgradeneeded=()=>{for(const name of ['books','pages'])request.result.createObjectStore(name)};
 request.onsuccess=()=>resolve(request.result);
 request.onerror=()=>reject(request.error);
});
async function run(store,method,...args){
 const conn=await db;
 return new Promise((resolve,reject)=>{
  const tx=conn.transaction(store,method.startsWith('get')?'readonly':'readwrite');
  const request=tx.objectStore(store)[method](...args);
  tx.oncomplete=()=>resolve(request.result);
  tx.onabort=()=>reject(tx.error||Error('数据库写入中断'));
 });
}
export const list=()=>run('books','getAll');
export const put=b=>run('books','put',b,b.id);
const erase=key=>run('pages','delete',IDBKeyRange.bound([key,0],[key,Number.MAX_SAFE_INTEGER]));
export async function remove(b){
 await run('books','delete',b.id);await erase(b.key);localStorage.removeItem('p:'+b.id);
}
export function progress(b){
 return JSON.parse(localStorage.getItem('p:'+b.id)||'null')||{n:1,at:b.added,zoom:1,mode:'auto',rtl:false,x:.5,y:0};
}
export const save=(b,p)=>localStorage.setItem('p:'+b.id,JSON.stringify(p));
class Source extends PDFDataRangeTransport{
 constructor(book,first){super(book.size,first,true);this.book=book}
 async requestDataRange(begin,end){
  const out=new Uint8Array(end-begin);
  try{
   for(let i=Math.floor(begin/block);i*block<end;i++){
    const part=await run('pages','get',[this.book.key,i]);
    if(!part)throw Error('missing block');
    out.set(new Uint8Array(part).subarray(Math.max(0,begin-i*block),end-i*block),Math.max(0,i*block-begin));
   }
   if(!this.stopped)this.onDataRange(begin,out);
  }catch{if(!this.stopped)this.onDataRange(begin,new Uint8Array(end-begin))}
 }
 abort(){this.stopped=true}
}
export async function openPdf(b){
 const first=new Uint8Array(await run('pages','get',[b.key,0]));
 if(!first.length)throw Error('无法读取本机文件，请从原件重新导入。');
 const input=b.size<=block?{data:first}:{range:new Source(b,first),rangeChunkSize:block,disableAutoFetch:true,disableStream:true};
 const task=getDocument({...input,BinaryDataFactory,useWorkerFetch:false,isEvalSupported:false,useSystemFonts:false,enableXfa:false,canvasMaxAreaInBytes:32000000});
 try{const pdf=await task.promise;pdf.disposeReader=()=>task.destroy();return pdf}catch(err){await task.destroy();throw err}
}
export async function add(file,report){
 const key=crypto.randomUUID(),hashes=[];
 let pdf,ok=false;
 try{
  if(!file.size)throw Error('空文件');
  for(let i=0;i*block<file.size;i++){
   const data=await file.slice(i*block,(i+1)*block).arrayBuffer();
   hashes.push(...new Uint8Array(await crypto.subtle.digest('SHA-256',data)));
   await run('pages','put',data,[key,i]);
   report(Math.min(100,Math.round((i+1)*block*100/file.size)));
  }
  const hash=await crypto.subtle.digest('SHA-256',new Uint8Array(hashes));
  const id=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
  const existing=await run('books','get',id);
  if(existing)return existing;
  const b={id,key,size:file.size,name:file.name.replace(/\.pdf$/i,'').slice(0,150)||'未命名漫画',added:Date.now()};
  pdf=await openPdf(b);b.total=pdf.numPages;
  const page=await pdf.getPage(1),canvas=document.createElement('canvas'),v=page.getViewport({scale:1});
  const viewport=page.getViewport({scale:Math.min(420/v.width,700/v.height)});
  canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
  await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
  b.cover=canvas.toDataURL('image/jpeg',.84);canvas.width=0;
  await put(b);ok=true;return b;
 }finally{if(pdf)await pdf.disposeReader();if(!ok)await erase(key)}
}



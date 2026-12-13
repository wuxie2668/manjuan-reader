import {openPdf,progress,save} from './storage.js';
const $=s=>document.querySelector(s),modes={auto:'自动',single:'单页',double:'双页',strip:'竖滑'};
export async function read(b,{panel,toast,exit}){
 const pdf=await openPdf(b),p=progress(b),ratios=new Map(),first=await pdf.getPage(p.n);
 function ratio(page){let v=page.getViewport({scale:1});return v.height/v.width}
 const estimate=ratio(first);ratios.set(p.n,estimate);
 const reader=$('#reader'),view=$('#view'),strip=$('#strip'),target=$('#target'),slider=$('#slider');
 let gen=0,busy=false,closed=false,drag=false,rows=[],lastWidth=0,lastHeight=0,task=null,tapTimer,resizeTimer,frame,active;
 const homeY=window.scrollY;
 $('#home').hidden=true;reader.hidden=false;reader.className='';document.body.style.overflow='hidden';
 $('#title').textContent=b.name;slider.max=b.total;target.hidden=true;
 function mode(){return p.mode==='auto'?(view.clientWidth>view.clientHeight?'double':'single'):p.mode}
 const isStrip=()=>mode()==='strip';
 function persist(){p.at=Date.now();try{save(b,p)}catch{toast('无法保存进度，请检查本机存储')}}
 function labels(){
  if(!drag)slider.value=p.n;
  $('#number').textContent=p.n+' / '+b.total+' 页';
  $('#mode').textContent=modes[p.mode];
  $('#scale').textContent=Math.round(p.zoom*100)+'%';
  $('#prev').disabled=p.n<=1;$('#next').disabled=p.n>=b.total;
 }
 function release(row){
  if(row.canvas){row.canvas.remove();row.canvas.width=row.canvas.height=0;row.canvas=null}
 }
 function measure(row){
  const r=ratios.get(row.n)||estimate;
  const w=isStrip()?lastWidth:Math.min(lastWidth/(mode()==='double'?2:1),lastHeight/r);
  row.w=w*p.zoom;row.h=row.w*r;row.el.style.width=row.w+'px';row.el.style.height=row.h+'px';
 }
 function rowAt(y){
  let l=0,h=rows.length-1;
  while(l<h){const mid=(l+h+1)>>1;if(rows[mid].el.offsetTop<=y)l=mid;else h=mid-1}
  return rows[l];
 }
 function position(){
  if(closed||!rows.length)return;
  if(isStrip()){
   const row=rowAt(view.scrollTop+0.5);
   p.n=row.n;p.y=Math.max(0,Math.min(.999,(view.scrollTop-row.el.offsetTop)/row.h));
  }else p.y=view.scrollTop/Math.max(1,view.scrollHeight-lastHeight);
  p.x=(view.scrollLeft+lastWidth/2)/Math.max(1,view.scrollWidth);
  persist();labels();
 }
 function restore(){
  view.scrollLeft=p.x*view.scrollWidth-lastWidth/2;
  view.scrollTop=isStrip()?rows[p.n-1].el.offsetTop+p.y*rows[p.n-1].h:p.y*(view.scrollHeight-lastHeight);
 }
 function layout(){
  ++gen;task?.cancel();rows.forEach(release);rows=[];
  lastWidth=view.clientWidth;lastHeight=view.clientHeight;
  view.style.touchAction=p.zoom===1?(isStrip()?'pan-y':'none'):'pan-x pan-y';strip.className=isStrip()?'':'spread';
  strip.style.paddingBottom='0';strip.style.width=(lastWidth*p.zoom)+'px';
  const frag=document.createDocumentFragment();
  let start=isStrip()?1:p.n,end=isStrip()?b.total:Math.min(b.total,start+(mode()==='double'?1:0));
  for(let n=start;n<=end;n++){
   const el=document.createElement('div');el.className='sheet';el.textContent='第 '+n+' 页';
   const row={el,n};measure(row);rows.push(row);
   if(!isStrip()&&p.rtl)frag.prepend(el);else frag.append(el);
  }
  strip.replaceChildren(frag);
  if(!isStrip())strip.style.width=Math.max(lastWidth,rows.reduce((s,r)=>s+r.w,0))+'px';
  else strip.style.paddingBottom=Math.max(0,lastHeight-rows.at(-1).h)+'px';
  restore();labels();persist();paint();
 }
 function visible(){
  if(!isStrip())return rows;
  const top=view.scrollTop,from=rowAt(top).n-1,to=rowAt(top+lastHeight-1).n-1;
  return rows.slice(from,to+1).concat(rows[to+1]||[],rows[from-1]||[]);
 }
 let cached=new Set();
 async function paint(){
  if(closed||busy)return;
  const want=visible();
  for(const row of cached)if(!want.includes(row)){release(row);cached.delete(row)}
  const row=want.find(r=>!r.canvas&&!r.failed);
  if(!row)return;
  const token=gen;busy=true;active=row;
  try{
   const page=await pdf.getPage(row.n);
   if(token!==gen||closed)return;
   const r=ratio(page);
   if(!ratios.has(row.n)){
    ratios.set(row.n,r);
    if(Math.abs(r-estimate)>.0001){
     const before=isStrip()&&row.n<p.n?row.el.offsetHeight:0;
     measure(row);
     if(!isStrip())strip.style.width=Math.max(lastWidth,rows.reduce((s,a)=>s+a.w,0))+'px';
     if(before)view.scrollTop+=row.el.offsetHeight-before;
     if(isStrip()&&row.n===b.total)strip.style.paddingBottom=Math.max(0,lastHeight-row.h)+'px';
    }
   }
   const canvas=document.createElement('canvas'),v=page.getViewport({scale:1});
   const scale=Math.min((devicePixelRatio||1)*row.w/v.width,Math.sqrt(5000000/v.width/v.height),8192/Math.max(v.width,v.height));
   const viewport=page.getViewport({scale});canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   row.canvas=canvas;cached.add(row);
   task=page.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport});
   await task.promise;
   if(token===gen&&!closed)row.el.append(canvas);
   page.cleanup();
  }catch(e){
   if(e.name!=='RenderingCancelledException'&&!closed&&token===gen){console.error(e);row.failed=true;row.el.textContent='第 '+row.n+' 页无法显示'}
   release(row);
  }finally{task=null;active=null;busy=false;if(!closed)requestAnimationFrame(paint)}
 }
 function jump(n,reset=true){
  p.n=Math.max(1,Math.min(b.total,n));p.y=0;p.x=.5;if(reset)p.zoom=1;
  if(isStrip()&&strip.style.width===lastWidth+'px'&&p.zoom===1&&rows.length===b.total&&strip.className===''){restore();labels();persist();paint()}
  else layout();
 }
 function step(dir){
  if(dir<0&&p.n===1||dir>0&&p.n===b.total)return;
  jump(p.n+dir*(mode()==='double'?2:1));
 }
 function zoom(value,x=lastWidth/2,y=lastHeight/2){
  const z=Math.min(4,Math.max(1,value)),mult=z/p.zoom;
  if(Math.abs(mult-1)<.001)return;
  const left=(view.scrollLeft+x)*mult-x,top=(view.scrollTop+y)*mult-y;
  const anchor=isStrip()?rowAt(view.scrollTop+y):null;
  const rel=anchor?(view.scrollTop+y-anchor.el.offsetTop)/anchor.h:0;
  p.zoom=z;layout();
  view.scrollLeft=left;
  view.scrollTop=anchor?rows[anchor.n-1].el.offsetTop+rel*rows[anchor.n-1].h-y:top;
  position();
 }
 function settings(){
  panel('阅读设置','自动模式下，竖屏单页，横屏双页。轻点屏幕中间收起菜单，双击放大或还原。',[
   ...Object.entries(modes).map(([id,name])=>[id==='strip'?'连续竖滑':name,()=>{p.mode=id;jump(p.n)},p.mode===id?'chosen':'']),
   [p.rtl?'翻页方向 · 从右向左':'翻页方向 · 从左向右',()=>{p.rtl=!p.rtl;layout();toast(p.rtl?'已切换为日漫方向':'已切换为从左向右')}]
  ]);
 }
 $('#mode').onclick=$('#prefs').onclick=settings;
 $('#prev').onclick=()=>step(-1);$('#next').onclick=()=>step(1);
 $('#minus').onclick=()=>zoom(p.zoom-.5);$('#plus').onclick=()=>zoom(p.zoom+.5);$('#scale').onclick=()=>zoom(1);
 $('#number').onclick=()=>panel('跳转页码','请输入 1 到 '+b.total+' 之间的页码。',[['跳转',v=>{const n=Number(v);if(Number.isInteger(n)&&n>0&&n<=b.total)jump(n);else toast('页码超出范围')},'chosen']],['number',p.n]);
 slider.oninput=()=>{drag=true;target.hidden=false;target.textContent=slider.value+' / '+b.total};
 slider.onchange=()=>{drag=false;target.hidden=true;jump(+slider.value)};
 slider.onpointercancel=()=>{drag=false;target.hidden=true;labels()};
 view.onscroll=()=>{
  if(closed||frame)return;
  frame=requestAnimationFrame(()=>{frame=0;if(closed||resizeTimer)return;position();if(active&&task&&!visible().includes(active))task.cancel();paint()});
 };
 let down,prevTap=0,pinch;
 view.onpointerdown=e=>{down=e.isPrimary?[e.clientX,e.clientY,performance.now()]:null};
 view.onpointercancel=()=>down=null;
 view.onpointerup=e=>{
  if(!down||pinch)return;
  const dx=e.clientX-down[0],dy=e.clientY-down[1],dt=performance.now()-down[2];down=null;
  if(!isStrip()&&p.zoom===1&&Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)){step(Math.sign(-dx)*(p.rtl?-1:1));return}
  if(Math.abs(dx)+Math.abs(dy)>12||dt>500)return;
  if(prevTap&&performance.now()-prevTap<270){clearTimeout(tapTimer);prevTap=0;zoom(p.zoom>1?1:2,e.clientX,e.clientY);return}
  prevTap=performance.now();tapTimer=setTimeout(()=>{
   const f=e.clientX/lastWidth;
   if(f<.22||f>.78)step((f>.78?1:-1)*(p.rtl?-1:1));else reader.classList.toggle('clean');
  },275);
 };
 const distance=(a,b)=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
 const controller=new AbortController(),signal=controller.signal;
 view.addEventListener('touchstart',e=>{
  if(e.touches.length===2){
   e.preventDefault();clearTimeout(tapTimer);down=null;
   const [a,b]=e.touches;pinch={d:distance(a,b),x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,z:p.zoom};
  }
 },{passive:false,signal});
 view.addEventListener('touchmove',e=>{
  if(pinch&&e.touches.length===2){
   e.preventDefault();pinch.z=Math.min(4,Math.max(1,p.zoom*distance(e.touches[0],e.touches[1])/pinch.d));
   strip.style.transformOrigin=(view.scrollLeft+pinch.x)+'px '+(view.scrollTop+pinch.y)+'px';strip.style.transform='scale('+pinch.z/p.zoom+')';
  }
 },{passive:false,signal});
 function endPinch(){if(pinch){strip.style.transform='';zoom(pinch.z,pinch.x,pinch.y);pinch=null}}
 for(const name of ['touchend','touchcancel'])view.addEventListener(name,endPinch,{signal});
 function back(){
  position();closed=true;gen++;controller.abort();clearTimeout(tapTimer);clearTimeout(resizeTimer);
  view.onscroll=view.onpointerdown=view.onpointerup=view.onpointercancel=null;
  task?.cancel();rows.forEach(release);strip.replaceChildren();strip.style.cssText='';pdf.disposeReader();
  for(const el of reader.querySelectorAll('button,input'))el.onclick=el.oninput=el.onchange=el.onpointercancel=null;
  reader.hidden=true;$('#home').hidden=false;document.body.style.overflow='';exit();window.scrollTo(0,homeY);
 }
 $('#back').onclick=back;
 window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{resizeTimer=0;layout()},140)},{signal});
 window.addEventListener('pagehide',position,{signal});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)position()},{signal});
 window.addEventListener('keydown',e=>{
  if($('#modal').open||e.target===slider)return;
  if(e.key==='Escape')back();
  if(['ArrowRight','ArrowLeft'].includes(e.key))step((e.key==='ArrowRight'?1:-1)*(p.rtl?-1:1));
 },{signal});
 layout();
}



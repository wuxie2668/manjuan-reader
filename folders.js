// A move changes only this index. The PDF chunks and reading position keep their IDs.
const key='manjuan.folders.v1';
export const loadFolders=()=>JSON.parse(localStorage.getItem(key)||'{"items":[],"locations":{}}');
export function updateFolders(edit){
 const data=loadFolders();
 edit(data);
 localStorage.setItem(key,JSON.stringify(data));
 return data;
}
export function restoreFolders(matches){
 updateFolders(data=>{
  for(const [book,,name] of matches){
   if(typeof name!=='string'||name.length>48)continue;
   const label=name.trim();
   if(!label){delete data.locations[book.id];continue}
   let folder=data.items.find(f=>f.name===label);
   if(!folder){
    folder={id:crypto.randomUUID(),name:label};
    data.items.push(folder);
   }
   data.locations[book.id]=folder.id;
  }
 });
}

// Let ordinary swipes scroll. Only take over after the hold has completed.
export function enableDrag({bar,move,choose,toast}){
 let press=null,suppressUntil=0;
 const stop=e=>{if(e.cancelable)e.preventDefault()};
 function start(button,book,x,y,kind){
  cancel();
  const d=press={button,book,x,y,kind};
  d.timer=setTimeout(()=>{
   if(!button.isConnected||document.hidden)return cancel();
   d.active=true;
   if(bar.hidden)return;
   document.getElementById('toast').hidden=true;
   const ghost=document.createElement('div');
   ghost.id='dragBook';
   const img=document.createElement('img');
   img.src=book.cover;img.alt='';
   d.label=document.createElement('span');
   ghost.append(img,d.label);document.body.append(ghost);
   d.ghost=ghost;
   d.side=x>innerWidth/2?-1:1;
   button.classList.add('lifting');
   document.body.classList.add('organizing');
   track(x,y);
  },430);
 }
 function focusTarget(){
  const d=press;
  const hit=document.elementFromPoint(d.x,d.y)?.closest('[data-drop]')||null;
  if(hit===d.hit)return;
  d.hit?.classList.remove('dropOver');
  d.hit=hit;
  hit?.classList.add('dropOver');
  d.label.textContent=hit?'松手移至「'+hit.dataset.name+'」':'拖到文件夹';
 }
 function pan(){
  const d=press;
  if(!d?.ghost)return;
  const box=bar.getBoundingClientRect();
  if(d.y>=box.top-8&&d.y<=box.bottom+8){
   const dx=d.x<box.left+26?-8:d.x>box.right-26?8:0;
   if(dx){bar.scrollLeft+=dx;focusTarget()}
  }else if(box.top>12&&d.y<box.top&&d.y<64){
   window.scrollBy(0,-10);focusTarget();
  }
  d.frame=requestAnimationFrame(pan);
 }
 function track(x,y){
  const d=press;
  if(!d)return;
  if(Math.hypot(x-d.x,y-d.y)>10&&!d.active)return cancel();
  if(!d.ghost)return;
  d.x=x;d.y=y;
  // Keep the destination name visible, even when the bar is pinned to the top.
  if(x<145)d.side=1;
  else if(x>innerWidth-145)d.side=-1;
  const gy=Math.max(102,Math.min(innerHeight-72,y-14));
  const gx=Math.max(108,Math.min(innerWidth-108,x+d.side*114));
  d.ghost.style.transform='translate('+gx+'px,'+gy+'px)';
  focusTarget();
  if(!d.frame)d.frame=requestAnimationFrame(pan);
 }
 function cancel(){
  const d=press;if(!d)return;
  clearTimeout(d.timer);cancelAnimationFrame(d.frame);
  d.ghost?.remove();d.hit?.classList.remove('dropOver');
  d.button.classList.remove('lifting');
  document.body.classList.remove('organizing');
  if(d.active)suppressUntil=performance.now()+420;
  press=null;
 }
 function finish(e,x,y){
  const d=press;
  if(!d?.active)return cancel();
  stop(e);track(x,y);cancel();
  if(!d.ghost)return choose(d.book);
  if(d.hit)move(d.book,d.hit.dataset.drop).catch(()=>toast('移动失败，请检查本机存储'));
  else toast('已取消移动');
 }
 // iPadOS can synthesize a click at the release point after a long touch.
 document.addEventListener('click',e=>{
  if(performance.now()<suppressUntil&&e.detail&&e.target.closest('#home')){
   stop(e);e.stopImmediatePropagation();
  }
 },true);
 document.addEventListener('touchstart',e=>{if(e.touches.length>1)cancel()},{capture:true,passive:true});
 document.addEventListener('touchmove',e=>{
  if(press?.kind!=='touch')return;
  if(press.active)stop(e);
  const t=e.touches[0];track(t.clientX,t.clientY);
 },{passive:false,capture:true});
 document.addEventListener('touchend',e=>{
  if(press?.kind!=='touch')return;
  const t=e.changedTouches[0];finish(e,t.clientX,t.clientY);
 },{passive:false,capture:true});
 document.addEventListener('touchcancel',cancel);
 document.addEventListener('pointermove',e=>{
  if(press?.kind==='pointer')track(e.clientX,e.clientY);
 });
 document.addEventListener('pointerup',e=>{
  if(press?.kind==='pointer')finish(e,e.clientX,e.clientY);
 });
 document.addEventListener('pointercancel',()=>{if(press?.kind==='pointer')cancel()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')cancel()});
 window.addEventListener('blur',cancel);
 document.addEventListener('visibilitychange',cancel);
 return (button,book)=>{
  button.classList.add('movable');
  button.ondragstart=button.oncontextmenu=stop;
  button.addEventListener('touchstart',e=>{
   if(e.touches.length!==1)return;
   const t=e.touches[0];start(button,book,t.clientX,t.clientY,'touch');
  },{passive:true});
  button.onpointerdown=e=>{
   if(e.pointerType==='touch'||e.button!==0)return;
   button.setPointerCapture(e.pointerId);
   start(button,book,e.clientX,e.clientY,'pointer');
  };
 };
}

import {add,list,put,remove,progress,save} from './storage.js';
import {read} from './reader.js';
const $=s=>document.querySelector(s),on=(id,fn)=>$('#'+id).onclick=fn;
const paths={plus:'M12 4v16M4 12h16',minus:'M4 12h16',back:'M15 5l-7 7 7 7',prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',close:'M6 6l12 12M18 6L6 18',sort:'M3 6h18M3 12h13M3 18h8',book:'M12 6Q7 3 2 5v15q5-2 10 0 5-2 10 0V5q-5-2-10 1v14',search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0m-2 6 5 5',settings:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',tablet:'M6 2h12q2 0 2 2v16q0 2-2 2H6q-2 0-2-2V4q0-2 2-2M10 18h4',file:'M5 2h9l6 6v14H5zM14 2v6h6M9 13h7m-7 4h5',cloud:'M6 18a5 5 0 0 1-1-10 7 7 0 0 1 13-1 5.5 5.5 0 0 1 0 11M9 16l3 3 5-6'};
for(const el of document.querySelectorAll('[data-icon]'))el.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[el.dataset.icon]+'"/></svg>');
let timer,books=[],sort=false,ready=false;
const modal=$('#modal'),content=$('#content');
function toast(text){clearTimeout(timer);$('#toast').textContent=text;$('#toast').hidden=false;timer=setTimeout(()=>$('#toast').hidden=true,2700)}
function busy(text){$('#busy span').textContent=text||'';$('#busy').hidden=!text}
function el(parent,tag,txt){const node=document.createElement(tag);if(txt!=null)node.textContent=txt;parent.append(node);return node}
function panel(title,text,actions=[],input){
 $('#modal h2').textContent=title;content.replaceChildren();
 if(text)el(content,'p',text);
 let field;
 if(input){field=el(content,'input');field.type=input[0];field.value=input[1];field.maxLength=150;field.onkeydown=e=>{if(e.key==='Enter')content.querySelector('button').click()}}
 for(const [name,fn,cls] of actions){
  const btn=el(content,'button',name);btn.className=cls||'';
  btn.onclick=()=>{modal.close();Promise.resolve().then(()=>fn(field?.value)).catch(()=>toast('操作未完成，请检查本机存储'))};
 }
 if(!modal.open)modal.showModal();
 if(field){field.focus();field.select()}
}
$('#modal .heading button').onclick=()=>modal.close();
modal.onclick=e=>{if(e.target===modal)modal.close()};
async function offline(){
 const status=$('#state'),label=$('#state span');
 try{
  if(!navigator.serviceWorker)throw Error();
  const sw=navigator.serviceWorker;
  const reg=await sw.getRegistration();
  if(!reg?.active||reg.scope!==new URL('./',location.href).href)await sw.register('./sw.js');
  else if(navigator.onLine)reg.update().catch(()=>{});
  const check=async()=>{
   const active=(await sw.ready).active;
   if(!sw.controller)await new Promise(resolve=>sw.addEventListener('controllerchange',resolve,{once:true}));
   const channel=new MessageChannel();
   return new Promise(resolve=>{channel.port1.onmessage=e=>resolve(e.data);active.postMessage('check',[channel.port2])});
  };
  ready=!!await Promise.race([check(),new Promise(r=>setTimeout(()=>r(false),60000))]);
 }catch{ready=false}
 status.classList.toggle('ok',ready);label.textContent=ready?'离线就绪':'需检查离线包';
}
offline();
const mb=n=>n>1073741824?(n/1073741824).toFixed(2)+' GB':(n/1048576).toFixed(1)+' MB';
async function info(){
 const keep=await navigator.storage?.persisted?.().catch(()=>false);
 panel('离线阅读', (ready?'已缓存阅读程序、解码组件和示例。':'尚未完成缓存。请联网从主屏幕打开并重试。')+'\n书架共 '+books.length+' 本，PDF 占用 '+mb(books.reduce((s,b)=>s+b.size,0))+'。\n'+(keep?'本机已授予持久存储。':'系统尚未确认持久存储。')+'请保留原 PDF 和进度备份。\n\n出发前，打开飞行模式，关闭漫卷后从主屏幕重开一本漫画，确认能翻页。',[['重新检查离线包',async()=>{await offline();toast($('#state span').textContent)}],['申请持久存储',persist]]);
}
async function persist(){try{toast(await navigator.storage?.persist?.()?'已获得持久存储':'系统暂未授予，请定期备份')}catch{toast('请定期备份')}}
on('offline',info);on('state',info);
on('install',()=>panel('装到主屏幕','用 Safari 打开此网址，点「分享」，找到「添加到主屏幕」。如有「作为网页 App 打开」请开启，然后点「添加」。\n\n回桌面点「漫卷」，等待右上角出现「离线就绪」，再从这里导入漫画。Safari 标签页与桌面版的书架可能独立。'));
on('wechat',()=>panel('从微信导入','先在微信里下载 PDF，点右上角菜单，选择「用其他应用打开」或「分享」，再点「存储到文件」。\n\n选择「我的 iPad」下的文件夹。回到桌面版漫卷，点「导入 PDF」并选中刚保存的文件。',[['选择 PDF',()=>$('#files').click(),'chosen']]));
function exportProgress(){
 const data=JSON.stringify({format:'manjuan-1',items:books.map(b=>({id:b.id,name:b.name,p:progress(b)}))});
 const a=el(document.body,'a');a.download='漫卷进度-'+new Date().toISOString().slice(0,10)+'.json';
 a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
$('#backup').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 try{
  const data=JSON.parse(await f.text());if(data.format!=='manjuan-1'||!Array.isArray(data.items))throw Error();
  const matches=[];
  for(const b of books){
   const p=data.items.find(t=>t.id===b.id)?.p;
   if(!p||!Number.isInteger(p.n)||p.n<1||p.n>b.total||!['auto','strip','single','double'].includes(p.mode))continue;
   const clamp=(v,min,max)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):min;
   matches.push([b,{n:p.n,x:clamp(p.x,0,1),y:clamp(p.y,0,1),zoom:clamp(p.zoom,1,4),rtl:!!p.rtl,at:clamp(p.at,0,Date.now()),mode:p.mode}]);
  }
  if(!matches.length)return toast('没有匹配的漫画，请先导入相同的 PDF');
  panel('恢复进度','将覆盖 '+matches.length+' 本匹配漫画的阅读记录。',[['确认恢复',()=>{matches.forEach(([b,p])=>save(b,p));shelf();toast('已恢复阅读进度')},'chosen']]);
 }catch{toast('请选择漫卷导出的 JSON 文件')}
};
on('manage',()=>panel('设置与备份','漫卷 1.0 · 本地版\n备份只保存进度，不包含 PDF。恢复时先导入原文件，再选择备份。',[['导出进度备份',exportProgress,'chosen'],['恢复进度备份',()=>$('#backup').click()],['离线与存储',info],['安装说明',()=>$('#install').click()],['阅读操作',()=>panel('阅读操作','点中间隐藏或显示工具栏。拖动进度条跳页，轻点页码可直接输入。\n\n默认竖屏单页、横屏双页。左右滑动或点两侧翻页。点右下角切换连续竖滑、单页、双页与日漫方向。双击或双指缩放，放大后拖动画面。')]]));
function options(b){
 panel(b.name,b.total+' 页 · '+mb(b.size),[
 ['重命名',()=>panel('重命名','',[['保存',async s=>{if(s.trim()){b.name=s.trim();await put(b);shelf()}},'chosen']],['text',b.name])],
 ['从头阅读',()=>{save(b,{...progress(b),n:1,x:.5,y:0,zoom:1});launch(b)}],
 ['移出书架',()=>panel('移出书架？','将删除漫卷内的副本及进度，保留「文件」里的原件。',[['确认移出',async()=>{await remove(b);await shelf()},'danger']]),'danger']]);
}
async function shelf(){
 books=await list();books.sort((a,b)=>progress(b).at-progress(a).at);
 const has=!!books.length,q=$('#search').value.trim().toLowerCase();
 $('#count').textContent=has?books.length+' 本':'';
 $('#hero').hidden=has;$('#resume').hidden=!has||!!q;
 for(const id of ['topAdd','sortBar','searchBtn'])$('#'+id).hidden=!has;
 if(!has)$('#search').hidden=true;
 const deck=$('#books'),resume=$('#resume');deck.replaceChildren();resume.replaceChildren();
 if(!has)return;
 const top=books[0],p=progress(top);
 el(resume,'img').src=top.cover;
 const meta=el(resume,'div');el(meta,'b','最近阅读');el(meta,'h2',top.name);
 el(meta,'small','第 '+p.n+' / '+top.total+' 页');const line=el(meta,'progress');line.max=top.total;line.value=p.n;
 el(meta,'button','继续阅读').className='primary';resume.onclick=()=>launch(top);
 const filtered=books.filter(b=>b.name.toLowerCase().includes(q));
 if(sort)filtered.sort((a,b)=>a.name.localeCompare(b.name,'zh-Hans',{numeric:true}));
 if(!filtered.length)el(deck,'p','没有匹配的漫画');
 for(const b of filtered){
  const card=el(deck,'article');card.className='card';
  const button=el(card,'button'),img=el(button,'img');img.loading='lazy';img.src=b.cover;
  el(button,'b',b.name);el(button,'small',progress(b).n+' / '+b.total+' 页');
  button.onclick=()=>launch(b);
  const more=el(card,'button','•••');more.className='more';more.ariaLabel='管理 '+b.name;more.onclick=()=>options(b);
 }
}
on('order',()=>{sort=!sort;$('#order').lastChild.textContent=sort?'按名称':'最近阅读';shelf()});
on('searchBtn',()=>{const s=$('#search');s.hidden=!s.hidden;if(s.hidden){s.value='';shelf()}else s.focus()});
$('#search').oninput=shelf;
async function launch(b){
 busy('打开漫画…');
 try{await read(b,{panel,toast,exit:shelf})}catch(e){console.error(e);toast('打开失败，请检查文件或重新导入')}finally{busy()}
}
async function importBooks(files){
 if(!files.length)return;
 navigator.storage?.persist?.().catch(()=>{});
 const fails=[];let last,i=0;
 for(const file of files){
  const msg='正在导入 '+(++i)+' / '+files.length;
  busy(msg);
  try{last=await add(file,n=>busy(msg+' · '+n+'%'))}
  catch(e){console.error(e);fails.push(file.name+'：'+(e.name==='QuotaExceededError'?'空间不足':e.name==='PasswordException'?'暂不支持加密文件':'请检查 PDF 是否完整、已下载'))}
 }
 busy();$('#search').value='';await shelf();
 if(fails.length)panel('部分文件未导入',fails.join('\n'));
 else if(files.length===1)launch(last);else toast('导入完成，相同文件已合并');
}
for(const btn of document.querySelectorAll('.import'))btn.onclick=()=>$('#files').click();
$('#files').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';importBooks(files)};
on('sample',async()=>{
 try{busy('准备示例…');const r=await fetch('./sample.pdf');await importBooks([new File([await r.blob()],'月亮末班车.pdf',{type:'application/pdf'})])}
 catch{busy();toast('请检查离线包后重试')}
});
shelf().catch(()=>panel('本机存储不可用','请使用普通 Safari 窗口并允许网站数据，再重新打开漫卷。'));

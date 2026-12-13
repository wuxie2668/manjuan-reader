import {add,list,put,remove,progress,save} from './storage.js';
import {read} from './reader.js';
import {loadFolders,updateFolders,restoreFolders,enableDrag} from './folders.js';
const $=s=>document.querySelector(s),on=(id,fn)=>$('#'+id).onclick=fn;
const paths={plus:'M12 4v16M4 12h16',minus:'M4 12h16',back:'M15 5l-7 7 7 7',prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',close:'M6 6l12 12M18 6L6 18',sort:'M3 6h18M3 12h13M3 18h8',book:'M12 6Q7 3 2 5v15q5-2 10 0 5-2 10 0V5q-5-2-10 1v14',search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0m-2 6 5 5',settings:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',tablet:'M6 2h12q2 0 2 2v16q0 2-2 2H6q-2 0-2-2V4q0-2 2-2M10 18h4',file:'M5 2h9l6 6v14H5zM14 2v6h6M9 13h7m-7 4h5',cloud:'M6 18a5 5 0 0 1-1-10 7 7 0 0 1 13-1 5.5 5.5 0 0 1 0 11M9 16l3 3 5-6'};
paths.folder='M2 7V5a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7ZM12 10v6M9 13h6';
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
 const data=JSON.stringify({format:'manjuan-1',items:books.map(b=>({id:b.id,name:b.name,p:progress(b),folder:folderName(locationOf(b))}))});
 const a=el(document.body,'a');a.download='漫卷进度-'+new Date().toISOString().slice(0,10)+'.json';
 a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
$('#backup').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 try{
  const data=JSON.parse(await f.text());if(data.format!=='manjuan-1'||!Array.isArray(data.items))throw Error();
  const matches=[];
  for(const b of books){
   const item=data.items.find(t=>t.id===b.id),p=item?.p;
   if(!p||!Number.isInteger(p.n)||p.n<1||p.n>b.total||!['auto','strip','single','double'].includes(p.mode))continue;
   const clamp=(v,min,max)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):min;
   matches.push([b,{n:p.n,x:clamp(p.x,0,1),y:clamp(p.y,0,1),zoom:clamp(p.zoom,1,4),rtl:!!p.rtl,at:clamp(p.at,0,Date.now()),mode:p.mode},item.folder]);
  }
  if(!matches.length)return toast('没有匹配的漫画，请先导入相同的 PDF');
  const grouped=matches.some(m=>typeof m[2]==='string');
  panel('恢复进度','将覆盖 '+matches.length+' 本匹配漫画的阅读记录'+(grouped?'和文件夹归属':'')+'。',[['确认恢复',()=>{if(grouped)restoreFolders(matches);matches.forEach(([b,p])=>save(b,p));shelf();toast('已恢复阅读进度')},'chosen']]);
 }catch{toast('请选择漫卷导出的 JSON 文件')}
};
on('manage',()=>panel('设置与备份','漫卷 1.1 · 本地版\n备份保存阅读进度和每本漫画的文件夹归属，不包含 PDF。恢复时先导入原文件，再选择备份。',[['导出进度备份',exportProgress,'chosen'],['恢复进度备份',()=>$('#backup').click()],['离线与存储',info],['安装说明',()=>$('#install').click()],['阅读操作',()=>panel('阅读操作','点中间隐藏或显示工具栏。拖动进度条跳页，轻点页码可直接输入。\n\n默认竖屏单页、横屏双页。左右滑动或点两侧翻页。点右下角切换连续竖滑、单页、双页与日漫方向。双击或双指缩放，放大后拖动画面。')]]));
const bar=$('#folders');
let folders={items:[],locations:{}},current='';
const locationOf=b=>folders.locations[b.id]||'';
const folderName=id=>folders.items.find(f=>f.id===id)?.name||'';
const drag=enableDrag({bar,move:moveBook,choose:chooseFolder,toast});
function editFolder(folder,book){
 const name=folder?.name||'';
 panel(folder?'重命名文件夹':'新建文件夹','',[[folder?'保存':'创建',async value=>{
  const label=value.trim();
  if(!label||label.length>48)return toast('请输入 1 到 48 个字符');
  const id=folder?.id||crypto.randomUUID();
  if(['全部漫画','未分类'].includes(label)||folders.items.some(f=>f.id!==id&&f.name===label))return toast('名称已使用，请换个名字');
  folders=updateFolders(data=>{
   if(folder)data.items.find(f=>f.id===id).name=label;
   else data.items.unshift({id,name:label});
   if(book)data.locations[book.id]=id;
  });
  if(!folder){
   $('#search').value='';bar.scrollLeft=0;
   if(!book)current='';
  }
  await shelf();
  if(!folder)toast(book?'已移入「'+label+'」':'已创建「'+label+'」，长按封面即可拖入');
 },'chosen']],['text',name]);
 const field=$('#content input');field.placeholder='例如：周末读物';field.maxLength=48;
}
on('newFolder',()=>editFolder());
on('folderMenu',()=>{
 const folder=folders.items.find(f=>f.id===current);
 if(!folder)return;
 panel(folder.name,'',[
  ['重命名文件夹',()=>editFolder(folder)],
  ['删除文件夹',()=>panel('删除「'+folder.name+'」？','里面的漫画将回到未分类，PDF 和阅读进度都会保留。',[
   ['确认删除',async()=>{
    updateFolders(data=>{
     data.items=data.items.filter(f=>f.id!==folder.id);
     for(const [id,value] of Object.entries(data.locations))if(value===folder.id)delete data.locations[id];
    });
    current='';await shelf();toast('已删除文件夹，漫画和进度已保留');
   },'danger']
  ]),'danger']
 ]);
});
async function moveBook(book,id){
 const label=folderName(id)||'未分类';
 if(locationOf(book)===id)return toast('已在「'+label+'」中');
 updateFolders(data=>{
  if(id&&data.items.some(f=>f.id===id))data.locations[book.id]=id;
  else delete data.locations[book.id];
 });
 await shelf();toast('已移至「'+label+'」');
}
function chooseFolder(b){
 if(!folders.items.length)return editFolder(null,b);
 const targets=[{id:'',name:'未分类'},...folders.items].filter(f=>f.id!==locationOf(b));
 panel('移动到文件夹',b.name,[
  ...targets.map(f=>[f.name,()=>moveBook(b,f.id)]),
  ['新建文件夹并移入',()=>editFolder(null,b),'chosen']
 ]);
}
function renderFolders(){
 const scroll=bar.scrollLeft;
 bar.replaceChildren();bar.hidden=!folders.items.length;
 if(bar.hidden)return;
 const counts=new Map();
 for(const book of books){
  const id=locationOf(book);
  counts.set(id,(counts.get(id)||0)+1);
 }
 for(const f of [{id:'',name:'未分类'},...folders.items,{id:'*',name:'全部漫画'}]){
  const tab=el(bar,'button');tab.setAttribute('aria-pressed',String(f.id===current));
  if(f.id!=='*'){tab.dataset.drop=f.id;tab.dataset.name=f.name}
  const icon=el(tab,'i');icon.ariaHidden='true';
  if(!f.id||f.id==='*')icon.className=f.id?'gridIcon':'trayIcon';
  const label=el(tab,'span');el(label,'b',f.name);el(label,'small',(f.id==='*'?books.length:counts.get(f.id)||0)+' 本');
  tab.title=f.name;
  tab.onclick=async()=>{
   current=f.id;$('#search').value='';
   const top=bar.getBoundingClientRect().top;
   await shelf();
   if(top<30)bar.scrollIntoView({block:'start'});
   bar.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
  };
 }
 bar.scrollLeft=scroll;
}
function options(b){
 panel(b.name,b.total+' 页 · '+mb(b.size),[
 ['移动到文件夹',()=>chooseFolder(b)],
 ['重命名',()=>panel('重命名','',[['保存',async s=>{if(s.trim()){b.name=s.trim();await put(b);shelf()}},'chosen']],['text',b.name])],
 ['从头阅读',()=>{save(b,{...progress(b),n:1,x:.5,y:0,zoom:1});launch(b)}],
 ['移出书架',()=>panel('移出书架？','将删除漫卷内的副本及进度，保留「文件」里的原件。',[['确认移出',async()=>{await remove(b);updateFolders(data=>delete data.locations[b.id]);await shelf()},'danger']]),'danger']]);
}
async function shelf(){
 books=await list();books.sort((a,b)=>progress(b).at-progress(a).at);
 folders=loadFolders();
 if(!folders.items.length||(current!=='*'&&!folderName(current)))current='';
 const grouped=folders.items.length>0,has=!!books.length;
 if(!has)$('#search').value='';
 const q=$('#search').value.trim().toLowerCase();
 $('#count').textContent=has?books.length+' 本':'';
 $('#hero').hidden=has||grouped;$('#resume').hidden=!has||!!q;
 $('#topAdd').hidden=$('#sortBar').hidden=!has&&!grouped;
 $('#searchBtn').hidden=!has;
 $('#folderMenu').hidden=!folderName(current)||!!q;
 $('#sortBar h2').textContent=q?'搜索结果':!grouped||current==='*'?'全部漫画':folderName(current)||'未分类';
 $('#dragTip').hidden=!grouped||!has;
 renderFolders();
 if(!has)$('#search').hidden=true;
 const deck=$('#books'),resume=$('#resume');deck.replaceChildren();resume.replaceChildren();
 if(!has&&!grouped)return;
 if(has){
 const top=books[0],p=progress(top);
 const cover=el(resume,'img');cover.src=top.cover;drag(cover,top);
 const meta=el(resume,'div');el(meta,'b','最近阅读');el(meta,'h2',top.name);
 el(meta,'small','第 '+p.n+' / '+top.total+' 页');const line=el(meta,'progress');line.max=top.total;line.value=p.n;
 el(meta,'button','继续阅读').className='primary';resume.onclick=()=>launch(top);
 }
 const filtered=books.filter(b=>q?b.name.toLowerCase().includes(q):!grouped||current==='*'||locationOf(b)===current);
 if(sort)filtered.sort((a,b)=>a.name.localeCompare(b.name,'zh-Hans',{numeric:true}));
 if(!filtered.length){
  $('#dragTip').hidden=true;
  const empty=el(deck,'div');empty.className='emptyGroup';
  el(empty,'p',q?'没有匹配的漫画':current?'文件夹还是空的':'这里还没有未分类的漫画');
  if(!q){
   const action=el(empty,'button',has?'查看全部漫画':'导入 PDF');
   action.onclick=()=>has?bar.lastElementChild.click():$('#files').click();
   if(!has)el(empty,'button','试读示例').onclick=()=>$('#sample').click();
  }
 }
 for(const b of filtered){
  const card=el(deck,'article');card.className='card';
  const button=el(card,'button'),img=el(button,'img');img.loading='lazy';img.src=b.cover;
  el(button,'b',b.name);el(button,'small',progress(b).n+' / '+b.total+' 页');
  if((q||current==='*')&&grouped)el(button,'small',folderName(locationOf(b))||'未分类').className='groupLabel';
  drag(button,b);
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
  try{
   last=await add(file,n=>busy(msg+' · '+n+'%'));
   if(folderName(current)&&!books.some(b=>b.id===last.id))updateFolders(data=>{data.locations[last.id]=current});
  }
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

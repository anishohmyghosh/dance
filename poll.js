// Practice times poll. Runs inside the unlocked page. The store only ever sees scrambled names and answers.
const STORE='https://api.npoint.io/b5df7bff2de58a8af10f',SECRET='8jbR4uF+BXzmAl/8yvDQqNOLG66dsJemMQhDl00EeuM=';
const WEEKS=[['Practice 1','January',2,3],['Practice 2','January',9,10],['Practice 3','January',16,17]],DAYS=['Saturday','Sunday'],HOURS=[1,2,3,4,5],SIZE=30;
const box=document.querySelector('#poll'),enc=new TextEncoder(),dec=new TextDecoder(),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const b64=u=>btoa(String.fromCharCode(...new Uint8Array(u))),un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),tidy=s=>s.trim().replace(/\s+/g,' ').slice(0,30),norm=s=>tidy(s).toLowerCase();
const key=crypto.subtle.importKey('raw',un64(SECRET),'AES-GCM',false,['encrypt','decrypt']);
const idOf=async name=>b64(await crypto.subtle.digest('SHA-256',enc.encode(SECRET+norm(name)))).replace(/[^a-z0-9]/gi,'').slice(0,20);
const lock=async o=>{const iv=crypto.getRandomValues(new Uint8Array(12)),d=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key,enc.encode(JSON.stringify(o)));return b64(iv)+'.'+b64(d)};
const unlock=async s=>{try{const [iv,d]=s.split('.').map(un64),o=JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},await key,d)));return /^[01]{30}$/.test(o.slots)&&typeof o.name==='string'?o:null}catch{return null}};
async function net(opt){const c=new AbortController(),t=setTimeout(()=>c.abort(),12000);try{const r=await fetch(opt?STORE:STORE+'?t='+Date.now()+Math.random(),{cache:'no-store',signal:c.signal,...opt});if(!r.ok)throw Error('store '+r.status);return await r.json().catch(e=>{if(opt)return;throw e})}finally{clearTimeout(t)}}
// A failed or odd read must throw: treating it as empty would let the next save wipe everyone.
async function read(){const d=await net();if(!d||typeof d.people!=='object'||!d.people)throw Error('bad store');return d}
const latest={};
// slots with nothing colored = take this person out of the store
async function save(name,slots){const id=await idOf(name),t=latest[id]=Date.now(),gone=!slots.includes('1'),mine=await lock({name,slots,t});
  const lost=async(d,id,t)=>{const o=d.people[id]&&await unlock(d.people[id]);return gone?!!d.people[id]&&(!o||o.t<=t):!o||o.t<t};
  const put=async()=>{for(let i=0;i<6;i++){const d=await read();if(!await lost(d,id,gone?t:t+1))return d;if(gone)delete d.people[id];else d.people[id]=mine;await net({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});await sleep(500+Math.random()*700);const c=await read();if(!await lost(c,id,t))return c}throw Error('not saved')};
  const d=await put();setTimeout(async()=>{try{if(latest[id]===t&&await lost(await read(),id,t))await put()}catch{}},6000);return d}    // two people saving in the same second: look again and put it back
const everyone=async d=>(await Promise.all(Object.values(d.people).map(unlock))).filter(Boolean).sort((a,b)=>a.name.localeCompare(b.name));

const el=(tag,props={},...kids)=>{const e=Object.assign(document.createElement(tag),props);for(const [k,v] of Object.entries(props))if(k.startsWith('aria-'))e.setAttribute(k,v);e.append(...kids);return e};
const button=(text,fn,alt)=>el('button',{type:'button',className:'btn'+(alt?' alt':''),textContent:text,onclick:fn});
const say=el('p',{className:'say'});say.setAttribute('role','status');let mode='',me=null;
function show(...kids){box.replaceChildren(...kids,say);say.textContent=''}
function grid(cell){return WEEKS.map(([title,month,...dates],w)=>{const head=el('tr',{},el('th',{scope:'col',textContent:'Day'}),...HOURS.map(h=>{const t=el('th',{scope:'col'});t.append(`${h} to ${h+1}`,el('br'),'PM');return t}));
  const rows=DAYS.map((day,d)=>el('tr',{},el('th',{scope:'row'},day.slice(0,3),el('br'),`${month.slice(0,3)} ${dates[d]}`),...HOURS.map((h,i)=>el('td',{},cell(w*10+d*5+i,`${day} ${month} ${dates[d]}, ${h} to ${h+1} PM`)))));
  return el('div',{className:'week'},el('h3',{textContent:title}),el('table',{},el('thead',{},head),el('tbody',{},...rows)))})}
function askName(text=''){mode='name';me=null;const input=el('input',{id:'who',maxLength:30,autocomplete:'given-name',value:text}),go=el('button',{className:'btn',textContent:'Next'});
  const form=el('form',{onsubmit:async e=>{e.preventDefault();const name=tidy(input.value);if(!name){say.textContent='Type your name first.';input.focus();return}go.disabled=true;say.textContent='One second...';
    try{const d=await read(),old=d.people[await idOf(name)],o=old&&await unlock(old);if(o){me=o;await results(d)}else{me={name,slots:'0'.repeat(SIZE)};edit()}}catch{say.textContent="That didn't load. Check your internet and press Next again.";go.disabled=false}}},el('label',{htmlFor:'who',textContent:'Your name'}),input,go);show(form)}
function edit(){mode='edit';const on=[...me.slots].map(Number),isNew=!me.t,cells=[];let paint=null;
  const set=(i,v)=>{on[i]=v;cells[i].setAttribute('aria-pressed',!!v)};
  const weeks=grid((i,label)=>cells[i]=el('button',{type:'button',className:'slot','aria-label':label,'aria-pressed':!!on[i],onclick:e=>{if(!e.detail)set(i,on[i]?0:1)}}));    // detail 0 = keyboard or screen reader
  const area=el('div',{className:'grid paint'},...weeks),at=e=>cells.indexOf(document.elementFromPoint(e.clientX,e.clientY));
  area.onpointerdown=e=>{const i=cells.indexOf(e.target);if(i<0||e.button||!e.isPrimary)return;if(e.target.hasPointerCapture?.(e.pointerId))e.target.releasePointerCapture(e.pointerId);paint={v:on[i]?0:1,before:[...on],id:e.pointerId};set(i,paint.v)};
  area.onpointermove=e=>{if(!paint||e.pointerId!==paint.id)return;const i=at(e);if(i>=0&&on[i]!==paint.v)set(i,paint.v)};
  area.onpointercancel=()=>{if(paint)paint.before.forEach((v,i)=>set(i,v));paint=null};                       // it turned into a scroll: undo the accidental color
  onpointerup=()=>paint=null;
  const done=button('Save my times',async()=>{done.disabled=true;area.inert=true;say.textContent='Saving...';const slots=on.join(''),blank=!on.includes(1);try{if(blank&&isNew)return askName();const d=await save(me.name,slots);if(blank){const gone=me.name;askName();say.textContent=`${gone} is removed.`;return}me={name:me.name,slots,t:Date.now()};await results(d);say.textContent='Saved. Come back any time to change it.'}catch{say.textContent="That didn't save. Your colors are still here, so check your internet and press Save again.";done.disabled=false;area.inert=false}});
  show(el('p',{},isNew?`Hi ${me.name}! `:'',"Color in every hour you're free. Tap a box, or slide across a row."),area,el('p',{className:'small',textContent:isNew?'':'To take your name off, clear every box and save.'}),el('div',{className:'row'},done,button('Use a different name',()=>askName(),1)))}
async function results(d){const all=await everyone(d),names=i=>all.filter(p=>p.slots[i]==='1').map(p=>p.name),n=all.length;mode='all';
  const weeks=grid((i,label)=>{const who=names(i),k=who.length/n||0,c=el('button',{type:'button',className:'slot',textContent:who.length||'','aria-label':`${label}: ${who.length} of ${n} free`,onclick:e=>{const p=e.currentTarget.closest('.week').querySelector('.who');p.textContent=`${label}: ${who.length?who.join(', '):'nobody yet'}`}});c.style.background=`color-mix(in srgb,#b81c5c ${Math.round(k*100)}%,#fff)`;if(k>.55)c.style.color='#fff';return c});
  weeks.forEach((g,w)=>{let best=0,top=[];for(let i=w*10;i<w*10+10;i++){const c=names(i).length;if(c>best){best=c;top=[i]}else if(c&&c===best)top.push(i)}
    const t=i=>`${DAYS[Math.floor(i%10/5)].slice(0,3)} ${HOURS[i%5]} to ${HOURS[i%5]+1} PM`;g.append(el('p',{className:'who',textContent:best?`Best so far: ${top.slice(0,3).map(t).join(', ')}${top.length>3?' and more':''} (${best} of ${n})`:'No times yet'}))});
  show(el('p',{textContent:`Everyone's times. The number is how many people are free. Darker is better. Tap a box to see who.`}),el('div',{className:'grid'},...weeks),el('p',{className:'small',textContent:`Answered so far: ${all.map(p=>p.name).join(', ')||'nobody yet'}`}),el('div',{className:'row'},button('Edit my times',edit),button('Use a different name',()=>askName(),1)))}
document.addEventListener('visibilitychange',async()=>{if(document.hidden||mode!=='all')return;try{const d=await read();if(mode==='all')await results(d)}catch{}});
askName();

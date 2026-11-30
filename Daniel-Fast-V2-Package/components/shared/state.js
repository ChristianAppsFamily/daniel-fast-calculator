
const $=s=>document.querySelector(s), H=3600000, now=Date.now(), key='dfc-studio-preview-3';
const day=t=>{let d=new Date(t);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const fmt=t=>new Date(t).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const local=t=>day(t)+'T'+new Date(t).toTimeString().slice(0,5);
const sample={active:{type:'Food',start:now-6*H,end:now+10*H},history:[1,3,5].map((n,i)=>({type:['TV','Food','Social media'][i],start:now-(24*n+8+i)*H,end:now-24*n*H})),notes:{},plan:null};
let db;try{db=JSON.parse(localStorage.getItem(key))}catch{}db??=sample;
function persist(){try{localStorage.setItem(key,JSON.stringify(db))}catch{}}persist();
let tab='Today',picked=day(now),month=new Date(new Date(now).getFullYear(),new Date(now).getMonth(),1),draft,editing=false;
const tabs=['Today','Calculator','Calendar','History'],icons=['◉','⊞','▦','≡'],types=['Food','TV','Sports','Alcohol','Social media','Other'];

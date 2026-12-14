// Расписание: единый источник для сервера и страницы.
const NAMES=["Хамдия","Ханифа","Хаммад","Аят"];
const DEFHUE=[215,330,32,125];
const HUES=[215,330,32,125,265,198,0,55,172];
const TASKS={
  dishAM:["Мытьё посуды до обеда",3], dishPM:["Мытьё посуды после обеда",3], trash:["Выброс мусора: выбросить один пакет",1],
  water:["Принести воды: одну бутылку",2], vac:["Пылесос",2], cat:["Уход за кошкой",1], table:["Уборка стола и столешниц на кухне",4], stove:["Мытьё плиты",2],
  sink:["Мытьё раковин, туалета, зеркал, сантехники",3], laundry:["Стирка и развешивание белья",1], cook:["Готовка еды",2], bread:["Печь хлеб",1], fridge:["Мытьё холодильника",4]};
const ORDER=["dishAM","dishPM","cook","bread","trash","water","cat","table","stove","sink","laundry","fridge","vac"];
const FREQ={dishAM:["1 человек","каждый день"],dishPM:["1 человек","каждый день"],cook:["1 человек","каждый день"],bread:["1 человек","каждый день"],
  trash:["2 человека вместе","каждый день"],water:["2 человека вместе","через день"],cat:["1 человек","каждый день"],
  table:["1 человек","каждый день"],stove:["1 человек","каждый день"],
  sink:["1 человек","раз в 4 дня"],laundry:["1 человек","раз в 4 дня"],fridge:["1 человек","раз в 4 дня"],vac:["1 человек","каждый день"]};
// Срок выполнения (час дня), после которого невыполненное задание считается просроченным
const DEADLINE={dishAM:13};
const DEFAULT_DEADLINE=20;
// Цикл из 4 дней. В каждом дне 4 набора по 6 баллов. Набор переходит к следующему человеку каждый день.
const CYCLE=[
 [['dishAM','cook','cat'],['dishPM','sink'],['stove','vac','trash','laundry'],['table','trash','bread']],
 [['dishAM','cook','cat'],['dishPM','water','trash'],['table','stove'],['vac','water','trash','bread']],
 [['dishAM','cook','cat'],['dishPM','vac','trash'],['fridge','trash','bread'],['table','stove']],
 [['dishAM','cook','cat'],['dishPM','water','trash'],['table','stove'],['vac','water','trash','bread']]];
// Справка к заданиям (значок «i» рядом с названием)
const INFO={cook:"Либо готовишь еду, либо, если еда уже есть, разогреваешь её и кормишь всех. Если кто-то остался не накормлен, готовка не засчитывается."};
const DAYS=["Понедельник","Вторник","Среда","Четверг","Пятница","Суббота","Воскресенье"];
const SHORT=["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];
const MONTHS=["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
const REF=new Date(2026,10,16);

const iso=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const addDays=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
const dow=d=>(d.getDay()+6)%7;
const monday=d=>addDays(d,-dow(d));
const dayN=d=>Math.round((d-REF)/864e5);
const fmt=d=>d.getDate()+" "+MONTHS[d.getMonth()];
function assign(d){
  const n=dayN(d),c=Math.floor(n/4),day=CYCLE[((n%4)+4)%4];
  return NAMES.map((_,p)=>day[(((p-n-c)%4)+4)%4]);
}
const sumPts=l=>l.reduce((a,k)=>a+TASKS[k][1],0);
const key=(d,p,t)=>iso(d)+"_"+p+"_"+t;
// Невыполненные дела прошлых дней (до 7 дней назад) переходят к тому же человеку. Считается с этой даты.
const CARRY_FROM=new Date(2026,10,26);
function carried(done,d,p,doneAt){
  const out=[], ds=iso(d);
  for(let k=1;k<=7;k++){
    const o=addDays(d,-k); if(o<CARRY_FROM)continue;
    for(const t of assign(o)[p]){
      const kk=key(o,p,t); let show,on;
      if(doneAt){ const dd=doneAt[kk]; show=!dd||dd>=ds; on=!!dd&&dd<=ds; }  // дело видно на каждом дне, пока оно не сделано
      else { show=!done.has(kk); on=false; }
      if(show) out.push({t,o,key:kk,on});
    }
  }
  return out;
}
// Очередь по типу дела: пока не сделано такое же дело за более раннюю дату, никто не может отметить более позднее.
// Возвращает людей, у кого висит самое раннее несделанное такое дело (может включать самого p).
const grp=t=>t==='dishAM'||t==='dishPM'?'dish':t;  // посуда до и после обеда — одно дело
function lockedBy(done,now,o,t){
  if(o>now)return [];
  const from=addDays(now,-7), start=from<CARRY_FROM?CARRY_FROM:from;
  for(let x=start;x<o;x=addDays(x,1)){
    const who=[];
    assign(x).forEach((l,q)=>l.forEach(u=>{if(grp(u)===grp(t)&&!done.has(key(x,q,u))&&!who.includes(q))who.push(q)}));
    if(who.length)return who;
  }
  // посуда после обеда ждёт посуду до обеда того же дня
  if(t==="dishPM"){
    const who=[];
    assign(o).forEach((l,q)=>{if(l.includes("dishAM")&&!done.has(key(o,q,"dishAM")))who.push(q)});
    if(who.length)return who;
  }
  return [];
}

// Надзиратель недели: каждую неделю следующий по кругу
function overseer(d){const w=Math.round((monday(d)-monday(REF))/6048e5);return ((w%4)+4)%4}
// Итоги за период [from,to]; считаются только закрытые дни (раньше today)
function stats(done,doneAt,from,to,today){
  const st=NAMES.map(()=>({tot:0,ok:0,late:0,open:0,cnt:0,miss:0}));
  const start=from<CARRY_FROM?CARRY_FROM:from;
  for(let x=start;x<=to&&x<today;x=addDays(x,1)) assign(x).forEach((l,p)=>l.forEach(t=>{
    const k=key(x,p,t),w=TASKS[t][1],q=st[p],dd=doneAt[k];
    q.tot+=w;q.cnt++;
    if(!dd&&!done.has(k)){q.open+=w;q.miss++}
    else if(!dd||dd<=iso(x))q.ok+=w;
    else{q.late+=w;q.miss++}
  }));
  return st;
}
function overseerStats(done,doneAt,from,to,today){
  const start=from<CARRY_FROM?CARRY_FROM:from, res=NAMES.map(()=>({tot:0,miss:0,weeks:0}));
  for(let m=monday(start);m<=to&&m<today;m=addDays(m,7)){
    const a=m<start?start:m, e=addDays(m,6), b=e>to?to:e;
    const w=stats(done,doneAt,a,b,today);
    const tot=w.reduce((s,x)=>s+x.tot,0), miss=w.reduce((s,x)=>s+x.late+x.open,0);
    if(!tot)continue;
    const o=res[overseer(m)]; o.tot+=tot;o.miss+=miss;o.weeks++;
  }
  return res;
}
// Звания за период. people — индексы победителей. Если звание получили все четверо, его не выдаём.
// Подписи без рода («сделал/сделала»), чтобы подходили всем; для разнообразия подпись выбирается по периоду.
const bl=n=>n+" "+((n%10===1&&n%100!==11)?"балл":(n%10>=2&&n%10<=4&&(n%100<10||n%100>=20))?"балла":"баллов");
const ROAST={
  work:["Пашет, пока остальные говорят «потом».","Рабочая лошадь семьи. Овёс не предлагаем, зато есть уважение.","Если бы пылесос умел любить, он выбрал бы это имя."],
  fast:["Не успеешь сказать «сейчас» — уже сделано.","Скорость света, только с тряпкой.","Дела боятся и сами выстраиваются в очередь."],
  clean:["Благодарим родителей за такое воспитание.","Родители, можете выдохнуть: вырастили не зря.","Золото, а не дети. Берегите, таких мало."],
  later:["«Сделаю потом» — и действительно сделано. На следующий день.","Дедлайн для таких людей — это рекомендация.","Каждый день в долг, каждый день с извинениями."],
  ghost:["Дела были, человека не было. Дела так и остались.","Стёрлось из памяти всё, кроме слова «отдых».","Пылесос ждёт до сих пор. Он уже не злится, он грустит."],
  couch:["Знает всё о диване и ничего о тряпке.","Больше всех бережёт силы. Для чего, пока неизвестно.","Диван обязан отметить такую преданность."],
  bestov:["Железная рука, бархатный голос, чистая кухня.","Под таким надзором даже пыль сама себя собирает.","Надзирать — искусство. Вот настоящий мастер."],
  worstov:["Надзиратель в отпуске: все видели, никто не боялся.","Следил так, что дела не заметили.","С таким надзором можно просто ничего не делать. Все так и сделали."],
  worst:["Позор семьи вручается с почётом. Родителям — валерьянка.","Тут уж либо исправляться, либо привыкать к титулу.","Каждая семья должна знать своего героя. Вот он."]
};
function awards(done,doneAt,from,to,today){
  const st=stats(done,doneAt,from,to,today), ov=overseerStats(done,doneAt,from,to,today), out=[];
  const seed=Math.max(0,dayN(from));
  const pick=(vals,max,cond)=>{
    const idx=vals.map((v,i)=>[v,i]).filter(([v])=>v!==null&&cond(v));
    if(!idx.length)return [];
    const best=(max?Math.max:Math.min)(...idx.map(x=>x[0]));
    return idx.filter(x=>x[0]===best).map(x=>x[1]);
  };
  let n=0;
  const add=(icon,title,people,detail,roast,allowAll)=>{
    if(!people.length||(!allowAll&&people.length>=NAMES.length))return;
    const r=ROAST[roast]; out.push({icon,title,people,detail,roast:r[(seed+n++)%r.length]});
  };
  const doneP=st.map(x=>x.ok+x.late), miss=st.map(x=>x.late+x.open), rate=st.map(x=>x.tot?x.ok/x.tot:null);
  let w=pick(doneP,true,v=>v>0); add("🐴","Рабочая лошадь",w,w.length?bl(doneP[w[0]])+" сделано":"","work");
  w=pick(rate,true,v=>v>0); add("⚡","Мистер Молния",w,w.length?Math.round(rate[w[0]]*100)+"% дел сделано вовремя":"","fast");
  w=NAMES.map((_,i)=>i).filter(i=>st[i].tot>0&&miss[i]===0); add("💎","Гордость родителей",w,"ни одного пропуска","clean",true);
  const late=st.map(x=>x.late);
  w=pick(late,true,v=>v>0); add("🐢","Герой «потом»",w,w.length?bl(late[w[0]])+" сделано с опозданием":"","later");
  const open=st.map(x=>x.open);
  w=pick(open,true,v=>v>0); add("👻","Призрак недели",w,w.length?bl(open[w[0]])+" так и не сделано":"","ghost");
  const lowDone=st.map((x,i)=>x.tot?doneP[i]:null);
  w=pick(lowDone,false,v=>true); if(w.length&&doneP[w[0]]<Math.max(...doneP)) add("🛋️","Диванный эксперт",w,bl(doneP[w[0]])+" сделано, меньше всех","couch");
  const orate=ov.map(x=>x.tot?x.miss/x.tot:null), have=orate.filter(v=>v!==null).length;
  w=have>1?pick(orate,false,v=>true):[]; add("🕵️","Лучший надзиратель",w,w.length?"в недели этого надзирателя пропущено "+Math.round(orate[w[0]]*100)+"% дел":"","bestov",true);
  if(have>1){const bw=w; w=pick(orate,true,v=>true).filter(i=>!bw.includes(i)); add("🤡","Худший надзиратель",w,w.length?"в недели этого надзирателя пропущено "+Math.round(orate[w[0]]*100)+"% дел":"","worstov")}
  w=pick(miss,true,v=>v>0); add("💩","Худший из худших",w,w.length?bl(miss[w[0]])+" не сделано вовремя":"","worst");
  return {st,ov,orate,titles:out};
}
if(typeof module!=="undefined")module.exports={NAMES,DEFHUE,HUES,TASKS,ORDER,FREQ,DEADLINE,DEFAULT_DEADLINE,CYCLE,DAYS,SHORT,MONTHS,REF,iso,addDays,dow,monday,dayN,fmt,assign,sumPts,key,CARRY_FROM,carried,lockedBy,INFO,overseer,stats,overseerStats,awards};

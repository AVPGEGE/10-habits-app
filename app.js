(() => {
"use strict";
const $ = id => document.getElementById(id);
// Same records key as the first version, so check-ins you already saved still load.
const STORAGE_KEY = "gde-habit-tracker-v1";
const HABITS_KEY = "habits-v2";
const WEEKS = 26; // how many weeks each Insights grid shows
const MONTHS = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
const DAYS = ["Minggu","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu"];
// Starting list. Ids h0..h9 match the old fixed list, so old check-ins map onto them.
const DEFAULT_HABITS = [
 ["Workout","Minimum 15 menit"],["Tidur","Minimum 6 jam"],["Reading","Minimum 5 halaman"],
 ["Deep work","Minimum 30 menit"],["Screen time","Di bawah 6 jam"],null,
 ["Meditasi pagi","5–15 menit"],["Journaling","Menulis di buku"],["EF self-study","Minimum 1 lesson"],
 ["Mini research","Minimum 60 menit"]
].map((d,i)=>d&&{id:"h"+i,name:d[0],goal:d[1],target:1}).filter(Boolean);

let records = {};   // { "2026-12-14": { c: { h0: 1, h3: 2 }, ...old fields kept } }
let habits = DEFAULT_HABITS.map(h=>({...h}));
let selected = todayISO();
let editing = null; // habit being edited, or null for a new one
let toastTimer;

function iso(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`}
function todayISO(){return iso(new Date())}
function dateAt(s){return new Date(s+"T12:00:00")}
function addDays(s,n){const d=dateAt(s);d.setDate(d.getDate()+n);return iso(d)}
function mondayOf(s){return addDays(s,-((dateAt(s).getDay()+6)%7))}
function val(date,id){const r=records[date];return r&&r.c?Number(r.c[id])||0:0}
function full(date,h){return val(date,h.id)>=h.target}
function fullCount(date){return habits.filter(h=>full(date,h)).length}
function anyDone(date){return habits.some(h=>val(date,h.id)>0)}
function escapeHTML(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function notify(msg){const el=$("toast");el.textContent=msg;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2400)}
function save(){
 try{
  localStorage.setItem(STORAGE_KEY,JSON.stringify(records));
  localStorage.setItem(HABITS_KEY,JSON.stringify(habits));
  $("storageStatus").textContent="Tersimpan di browser ini.";
 }catch(e){$("storageStatus").textContent="Gagal menyimpan. Segera Export CSV sebagai backup."}
}
function newId(){return "x"+Date.now().toString(36)+Math.random().toString(36).slice(2,5)}

// Streak = consecutive days ending today (or yesterday, if today isn't done yet).
function streakFrom(test){
 let d=todayISO();if(!test(d))d=addDays(d,-1);
 let n=0;while(test(d)){n++;d=addDays(d,-1)}
 return n;
}
function bestStreak(test){
 let best=0,run=0,prev=null;
 for(const d of Object.keys(records).filter(test).sort()){run=prev&&addDays(prev,1)===d?run+1:1;best=Math.max(best,run);prev=d}
 return best;
}

// ---------- Hari ini ----------
function renderToday(){
 const t=todayISO(),n=fullCount(selected),d=dateAt(selected);
 $("dateLabel").textContent=selected===t?"Hari ini":selected===addDays(t,-1)?"Kemarin":`${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
 $("doneCount").textContent=n;
 $("habitTotal").textContent=habits.length;
 $("streakNow").textContent=streakFrom(anyDone);
 $("ringFill").setAttribute("stroke-dasharray",`${habits.length?n/habits.length*100:0} 100`);

 const mon=mondayOf(selected);
 $("week").innerHTML=`<button class="arrow" data-shift="-7" aria-label="Minggu sebelumnya">‹</button>`+
  Array.from({length:7},(_,i)=>{
   const day=addDays(mon,i),p=habits.length?Math.round(fullCount(day)/habits.length*100):0;
   return `<button data-day="${day}" class="${day===selected?"sel":""} ${day>t?"fut":""}" aria-label="${day}">
    <span class="d">${DAYS[dateAt(day).getDay()].slice(0,3)}</span>
    <span class="n" style="--p:${p}"><span>${dateAt(day).getDate()}</span></span></button>`;
  }).join("")+
  `<button class="arrow" data-shift="7" aria-label="Minggu berikutnya">›</button>`;

 $("tiles").innerHTML=habits.length?habits.map(h=>{
  const v=val(selected,h.id),p=Math.min(100,v/h.target*100);
  return `<button class="tile${v>=h.target?" full":""}" data-habit="${h.id}" style="--p:${p}" aria-label="${escapeHTML(h.name)}, ${v} dari ${h.target}">
   <span class="cnt">${v}<small>/${h.target}</small></span>
   <span class="marks" aria-hidden="true">${h.target<=12?Array.from({length:h.target},(_,k)=>`<i class="${k<v?"on":""}"></i>`).join(""):""}</span>
   <span><span class="name">${escapeHTML(h.name)}</span><span class="goal">${escapeHTML(h.goal)}</span></span>
  </button>`;
 }).join(""):`<p class="empty">Belum ada habit. <a href="#setup">Tambah di menu Atur</a>.</p>`;
}
$("tiles").addEventListener("click",e=>{
 const tile=e.target.closest("[data-habit]");if(!tile)return;
 const h=habits.find(x=>x.id===tile.dataset.habit);
 const r=records[selected]||(records[selected]={});
 r.c=r.c||{};
 const v=val(selected,h.id);
 r.c[h.id]=v>=h.target?0:v+1; // tap = +1, tap a full tile = back to 0
 save();renderToday();
});
$("week").addEventListener("click",e=>{
 const b=e.target.closest("button");if(!b)return;
 selected=b.dataset.day||addDays(selected,Number(b.dataset.shift));
 renderToday();
});

// ---------- Insights ----------
function gridDates(){
 const start=addDays(mondayOf(todayISO()),-(WEEKS-1)*7);
 return Array.from({length:WEEKS*7},(_,i)=>addDays(start,i));
}
function monthRow(dates){
 let last=-1;
 return Array.from({length:WEEKS},(_,w)=>{const m=dateAt(dates[w*7]).getMonth(),l=m!==last?MONTHS[m]:"";last=m;return `<span>${l}</span>`}).join("");
}
function level(f){return f<=0?"":f<.34?"l1":f<.67?"l2":f<1?"l3":"l4"}
function grid(dates,months,frac){
 const t=todayISO();
 return `<div class="months" style="--weeks:${WEEKS}">${months}</div><div class="grid" style="--weeks:${WEEKS}">`+
  dates.map(d=>d>t?`<button class="future" tabindex="-1" aria-hidden="true"></button>`
   :`<button class="${level(frac(d))}${d===t?" today":""}" data-date="${d}" title="${d}" aria-label="${d}"></button>`).join("")+`</div>`;
}
function renderInsights(){
 const dates=gridDates(),months=monthRow(dates),all=Object.keys(records);
 const totalFull=all.reduce((s,d)=>s+fullCount(d),0);
 $("summary").innerHTML=[
  [totalFull,"target tercapai"],[all.filter(anyDone).length,"hari aktif"],
  [streakFrom(anyDone),"streak sekarang"],[bestStreak(anyDone),"streak terbaik"]
 ].map(([v,l])=>`<div><b>${v}</b><small>${l}</small></div>`).join("");

 const overall=`<article class="card"><h2>Semua habit</h2><p class="muted">Makin terang, makin banyak target tercapai hari itu.</p>${grid(dates,months,d=>habits.length?fullCount(d)/habits.length:0)}</article>`;
 $("habitGrids").innerHTML=overall+habits.map(h=>{
  const hit=d=>full(d,h),now=streakFrom(hit);
  return `<article class="card"><h2>${escapeHTML(h.name)}</h2>
   <div class="hstats">
    <div><b>${all.filter(hit).length}</b><small>entri</small></div>
    <div class="${now?"hot":""}"><b>${now}</b><small>streak</small></div>
    <div><b>${bestStreak(hit)}</b><small>terbaik</small></div>
   </div>${grid(dates,months,d=>val(d,h.id)/h.target)}</article>`;
 }).join("");
}
// Tap a square to open that day and fill it in.
$("habitGrids").addEventListener("click",e=>{
 const c=e.target.closest("[data-date]");if(!c)return;
 selected=c.dataset.date;location.hash="today";
});

// ---------- Atur (habits) ----------
function renderSetup(){
 $("habitList").innerHTML=habits.map((h,i)=>`<div class="hrow">
  <div class="info"><b>${escapeHTML(h.name)}</b><small>${h.target}× per hari${h.goal?" · "+escapeHTML(h.goal):""}</small></div>
  <button data-move="-1" data-i="${i}" ${i===0?"disabled":""} aria-label="Naikkan">↑</button>
  <button data-move="1" data-i="${i}" ${i===habits.length-1?"disabled":""} aria-label="Turunkan">↓</button>
  <button data-edit="${i}" aria-label="Ubah">✎</button></div>`).join("");
}
$("habitList").addEventListener("click",e=>{
 const b=e.target.closest("button");if(!b)return;
 if(b.dataset.move){const i=Number(b.dataset.i),j=i+Number(b.dataset.move);[habits[i],habits[j]]=[habits[j],habits[i]];save();renderSetup()}
 if(b.dataset.edit)openEditor(habits[Number(b.dataset.edit)]);
});
function openEditor(h){
 editing=h||null;
 $("editTitle").textContent=h?"Ubah habit":"Habit baru";
 $("fName").value=h?h.name:"";$("fGoal").value=h?h.goal:"";$("fTarget").value=h?h.target:1;
 $("fDelete").hidden=!h;$("fDelete").textContent="Hapus";
 $("editor").showModal();
}
$("addHabit").onclick=()=>openEditor(null);
// Delete asks twice: first tap changes the label, second tap deletes.
$("fDelete").addEventListener("click",e=>{
 if($("fDelete").textContent==="Hapus"){e.preventDefault();$("fDelete").textContent="Yakin hapus?"}
});
$("editor").addEventListener("close",()=>{
 const action=$("editor").returnValue;
 if(action==="save"){
  const name=$("fName").value.trim();if(!name)return;
  const data={name,goal:$("fGoal").value.trim(),target:Math.max(1,Math.min(99,parseInt($("fTarget").value)||1))};
  if(editing)Object.assign(editing,data);else habits.push({id:newId(),...data});
  notify("Habit disimpan.");
 }
 if(action==="delete"&&editing){
  habits=habits.filter(h=>h!==editing); // its old check-ins stay in storage, just hidden
  notify("Habit dihapus.");
 }
 $("editor").returnValue="";
 save();renderSetup();
});

// ---------- Data (CSV) ----------
function csvCell(v){return '"'+String(v??"").replace(/"/g,'""')+'"'}
function exportCSV(){
 const head=["date",...habits.map(h=>`habit_${h.id}_${h.name}`),"targets_met","habit_note"];
 const rows=Object.keys(records).sort().map(d=>[d,...habits.map(h=>val(d,h.id)),fullCount(d),records[d].note||""]);
 const csv="﻿"+[head,...rows].map(r=>r.map(csvCell).join(",")).join("\r\n");
 const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
 const a=document.createElement("a");a.href=url;a.download="Habit_Track_Record_"+todayISO()+".csv";
 document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
 notify("CSV berhasil diekspor.");
}
function parseCSV(text){
 const rows=[];let row=[],field="",quoted=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'&&text[i+1]==='"'){field+='"';i++}else if(c==='"')quoted=false;else field+=c}
  else if(c==='"')quoted=true;
  else if(c===","){row.push(field);field=""}
  else if(c==="\n"){row.push(field.replace(/\r$/,""));rows.push(row);row=[];field=""}
  else field+=c;
 }
 if(field.length||row.length){row.push(field.replace(/\r$/,""));rows.push(row)}
 return rows.filter(r=>r.some(v=>v!==""));
}
// Accepts both this version's CSV (habit_<id>_<name>) and the old one (habit_<1-10>_<name>).
function importCSV(file){
 const reader=new FileReader();
 reader.onload=()=>{
  try{
   const rows=parseCSV(String(reader.result).replace(/^﻿/,""));
   if(rows.length<2)throw Error("CSV tidak memiliki data.");
   const head=rows[0].map(x=>x.trim()),dateCol=head.indexOf("date"),noteCol=head.indexOf("habit_note");
   if(dateCol<0)throw Error("Kolom date tidak ditemukan.");
   const cols=[];
   head.forEach((x,c)=>{
    const m=x.match(/^habit_([^_]+)_(.*)$/);if(!m)return;
    const id=/^\d+$/.test(m[1])?"h"+(Number(m[1])-1):m[1];
    // Unknown habit: create it, guessing its daily target from the highest count in the file.
    const most=Math.max(1,...rows.slice(1).map(r=>parseInt(r[c])||0));
    if(!habits.some(h=>h.id===id))habits.push({id,name:m[2]||"Habit",goal:"",target:Math.min(99,most)});
    cols.push([c,id]);
   });
   let imported=0;
   for(const row of rows.slice(1)){
    const date=(row[dateCol]||"").trim();
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date))continue;
    const r=records[date]||(records[date]={});r.c=r.c||{};
    for(const [c,id] of cols){const v=String(row[c]||"").trim().toLowerCase();r.c[id]=v==="true"||v==="yes"?1:Math.max(0,parseInt(v)||0)}
    if(noteCol>=0&&row[noteCol])r.note=row[noteCol];
    imported++;
   }
   if(!imported)throw Error("Tidak ada baris tanggal yang valid.");
   save();render();notify(`${imported} hari berhasil diimpor.`);
  }catch(err){notify("Gagal import: "+err.message)}
 };
 reader.readAsText(file,"UTF-8");
}
$("exportCsv").onclick=exportCSV;
$("importCsv").addEventListener("change",e=>{const f=e.target.files[0];if(f)importCSV(f);e.target.value=""});

// ---------- Navigation ----------
function render(){
 const view=["today","insights","setup"].includes(location.hash.slice(1))?location.hash.slice(1):"today";
 document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id==="view-"+view));
 document.querySelectorAll(".tabs a").forEach(a=>a.classList.toggle("active",a.dataset.tab===view));
 ({today:renderToday,insights:renderInsights,setup:renderSetup})[view]();
 window.scrollTo(0,0);
}
window.addEventListener("hashchange",render);

// ---------- Load ----------
try{
 const raw=localStorage.getItem(STORAGE_KEY);
 if(raw){const p=JSON.parse(raw);if(p&&typeof p==="object"&&!Array.isArray(p))records=p}
 const hs=JSON.parse(localStorage.getItem(HABITS_KEY)||"null");
 if(Array.isArray(hs))habits=hs;
}catch(e){console.warn("Local data could not be read",e)}
// Old versions stored done:[true,false,...]. Copy those into counts once; the old field is left as-is.
for(const r of Object.values(records)){
 if(r&&Array.isArray(r.done)&&!r.c){r.c={};r.done.forEach((v,i)=>{if(v)r.c["h"+i]=1})}
}
render();
})();

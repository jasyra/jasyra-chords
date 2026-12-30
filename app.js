const DEMO_SONGS = [
  { id:"1", title:"Selamat Pagi Dunia", artist:"Jasyra Demo", key:"C", bpm:86, duration:"4:12", favorite:true, lyrics:`[Verse]\nC     G       Am        F\nAku berjalan menyambut pagi\nC     G       Am        F\nMatahari hadir bawa harapan\n\n[Chorus]\nF       C       G       Am\nHari ini aku akan bernyanyi\nF       C       G       C\nSelamat pagi, dunia yang indah\n\n[Verse]\nC     G       Am        F\nLangkah kaki menuju asa\nC     G       Am        F\nHati ini tetap penuh cinta\n\n[Chorus]\nF       C       G       Am\nAku bersyukur atas semua\nF       C       G       C\nSelamat pagi, dunia yang indah` },
  { id:"2", title:"Di Tengah Hujan", artist:"Jasyra Demo", key:"G", bpm:72, duration:"3:48", favorite:false, lyrics:`[Verse]\nG          D          Em          C\nDenting hujan menyentuh jendela\nG          D          Em          C\nAku menunggu kau pulang kembali\n\n[Chorus]\nC       G       D       Em\nDi tengah hujan aku bernyanyi\nC       G       D       G\nUntuk rindu yang tak pernah mati\n\n[Bridge]\nAm      C       G       D\nPeluk malam dengan semua cerita\nAm      C       G       D\nSampai pagi membawa jawaban` },
  { id:"3", title:"Langkah Pulang", artist:"Jasyra Demo", key:"D", bpm:94, duration:"4:05", favorite:true, lyrics:`[Verse]\nD       A       Bm      G\nAda jalan yang selalu kutuju\nD       A       Bm      G\nWalau jauh aku akan pulang\n\n[Chorus]\nG       D       A       Bm\nLangkah ini tetap melangkah\nG       D       A       D\nMenuju rumah tempatku berteduh\n\n[Verse]\nD       A       Bm      G\nKisah lama takkan ku lupakan\nD       A       Bm      G\nSemua telah menjadi bagian diri` },
  { id:"4", title:"Mentari Kecil", artist:"Jasyra Demo", key:"A", bpm:78, duration:"3:36", favorite:false, lyrics:`[Verse]\nA       E       F#m     D\nMentari kecil di ujung jendela\nA       E       F#m     D\nMenyapa hari yang penuh warna\n\n[Chorus]\nD       A       E       F#m\nBiar dunia terus berputar\nD       A       E       A\nAku akan selalu menemukanmu\n\n[Verse]\nA       E       F#m     D\nDalam senyum yang sederhana\nA       E       F#m     D\nAda bahagia yang tak terhingga` },
  { id:"5", title:"Satu Malam", artist:"Jasyra Demo", key:"E", bpm:68, duration:"4:20", favorite:false, lyrics:`[Verse]\nE       B       C#m     A\nSatu malam untuk kita berdua\nE       B       C#m     A\nMenyimpan semua kata yang tak terucap\n\n[Chorus]\nA       E       B       C#m\nKita berjalan dalam diam\nA       E       B       E\nMencari arti dalam waktu\n\n[Bridge]\nF#m     A       E       B\nJika semua harus berakhir\nF#m     A       E       B\nKenangan ini tetap bersinar` },
  { id:"6", title:"Ruang Untukmu", artist:"Jasyra Demo", key:"F", bpm:82, duration:"3:54", favorite:false, lyrics:`[Verse]\nF       C       Dm      Bb\nAda ruang untukmu di dalam hati\nF       C       Dm      Bb\nTakkan hilang meski waktu berlalu\n\n[Chorus]\nBb      F       C       Dm\nKita akan selalu mengenang\nBb      F       C       F\nSemua yang pernah kita lalui\n\n[Verse]\nF       C       Dm      Bb\nCerita ini milik kita berdua\nF       C       Dm      Bb\nKisah sederhana namun berarti` }
];

const state = { view:"dashboard", query:"", songs:[], setlists:[], activeSong:null, transpose:0, autoScroll:false, scrollSpeed:25, paused:false, wakeLock:null, scrollTimer:null };
const $ = s => document.querySelector(s);
const content = $("#content");
const modalRoot = $("#modalRoot");
const CHORDS=["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];
const FLATS=["C","Db","D","Eb","E","F","Gb","G","Ab","A","Bb","B"];
let db;
let supabaseClient = null;
function configureSupabase(){
  const url = window.JASYRA_SUPABASE_URL || localStorage.getItem("jasyra-supabase-url");
  const key = window.JASYRA_SUPABASE_ANON_KEY || localStorage.getItem("jasyra-supabase-key");
  if(window.supabase && url && key){
    const normalizedUrl=url.replace(/\/+$/,"");
    supabaseClient = window.supabase.createClient(normalizedUrl,key);
    supabaseClient.auth.onAuthStateChange(async(event,session)=>{
      if(session && ["SIGNED_IN","TOKEN_REFRESHED","INITIAL_SESSION"].includes(event)){
        await syncSupabase();
      }
    });
  }
}

async function openDB(){
  return new Promise((resolve,reject)=>{
    const r=indexedDB.open("JasyraChords",1);
    r.onupgradeneeded=()=>r.result.createObjectStore("songs",{keyPath:"id"});
    r.onsuccess=()=>resolve(r.result); r.onerror=()=>reject(r.error);
  });
}
async function cacheSongs(songs){
  if(!db)return;
  const tx=db.transaction("songs","readwrite");
  songs.forEach(s=>tx.objectStore("songs").put(s));
  await new Promise((res,rej)=>{tx.oncomplete=res;tx.onerror=()=>rej(tx.error)});
}
async function loadCachedSongs(){
  if(!db)return [];
  return new Promise((resolve,reject)=>{
    const r=db.transaction("songs").objectStore("songs").getAll();
    r.onsuccess=()=>resolve(r.result||[]);r.onerror=()=>reject(r.error);
  });
}
async function deleteCachedSong(id){
  if(!db)return;
  await new Promise((resolve,reject)=>{
    const tx=db.transaction("songs","readwrite");
    tx.objectStore("songs").delete(id);
    tx.oncomplete=resolve;
    tx.onerror=()=>reject(tx.error);
  });
}
function persist(){localStorage.setItem("jasyra-songs",JSON.stringify(state.songs));localStorage.setItem("jasyra-setlists",JSON.stringify(state.setlists));}
function load(){
  try{state.songs=JSON.parse(localStorage.getItem("jasyra-songs"))||DEMO_SONGS;state.setlists=JSON.parse(localStorage.getItem("jasyra-setlists"))||[]}catch{state.songs=DEMO_SONGS}
}
function toast(message){const t=document.createElement("div");t.className="toast";t.textContent=message;$("#toastRoot").appendChild(t);setTimeout(()=>t.remove(),2600)}
function iconText(s){return s[0]?.toUpper? s[0]: "♫"}
function filteredSongs(){
  const q=state.query.trim().toLowerCase();
  return state.songs.filter(s=>!q||((s.title||"")+" "+(s.artist||"")).toLowerCase().includes(q));
}
function escapeHTML(v=""){return String(v).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]))}
function renderDashboard(){
  const fav=state.songs.filter(s=>s.favorite).length;
  content.innerHTML=`<section class="page-title"><div><div class="eyebrow">Panggung & Persiapan</div><h1>Selamat datang kembali</h1><p>Semua lagu dan setlist favoritmu dalam satu tempat.</p></div></section>
  <section class="hero"><div class="hero-copy"><div class="eyebrow">Siap tampil</div><h2>Musikmu. Tangga nada. Panggungmu.</h2><p>Temukan lagu, sesuaikan kunci, dan tampilkan lirik serta kord dalam tampilan panggung yang nyaman.</p><div class="hero-actions"><button class="primary" id="heroPerformance">Mulai tampil →</button><button class="secondary" data-view="library">Lihat perpustakaan</button></div></div></section>
  <div class="stats"><div class="stat"><strong>${state.songs.length}</strong><span>Lagu tersimpan</span></div><div class="stat"><strong>${fav}</strong><span>Lagu favorit</span></div><div class="stat"><strong>${state.setlists.length}</strong><span>Setlist aktif</span></div><div class="stat"><strong>${state.songs.filter(s=>s.lyrics).length}</strong><span>Aransemen siap</span></div></div>
  <div class="section-head"><h2>Lagu terbaru</h2><button data-view="library">Lihat semua →</button></div><div class="song-grid">${filteredSongs().slice(0,3).map(songCard).join("")||'<div class="empty">Belum ada lagu.</div>'}</div>`;
  $("#heroPerformance")?.addEventListener("click",()=>openPerformance(state.songs[0]));
}
function songCard(s){
  return `<article class="song-card"><button class="favorite-btn ${s.favorite?"on":""}" data-favorite="${s.id}" title="Favorit">${s.favorite?"♥":"♡"}</button><div class="cover">♫</div><h3>${escapeHTML(s.title)}</h3><p>${escapeHTML(s.artist)}</p><div class="card-meta"><span class="pill">Kunci ${escapeHTML(s.key)}</span><span class="pill">${escapeHTML(s.bpm)} BPM</span></div><div class="card-actions"><button class="primary" data-open="${s.id}">Buka lagu</button><button class="secondary" data-performance="${s.id}" title="Mode panggung">▶</button></div></article>`
}
function renderLibrary(view="library"){
  const songs=filteredSongs().filter(s=>view!=="favorites"||s.favorite);
  content.innerHTML=`<section class="page-title"><div><div class="eyebrow">${view==="favorites"?"Koleksi pribadi":"Perpustakaan musik"}</div><h1>${view==="favorites"?"Lagu favorit":"Perpustakaan lagu"}</h1><p>${songs.length} lagu tersedia secara lokal.</p></div><button class="primary" id="newSongBtn2">＋ Tambah lagu</button></section><div class="song-toolbar"><button class="chip active" data-filter="all">Semua lagu</button><button class="chip" data-filter="favorites">Favorit</button><button class="chip" data-filter="mine">Lagu saya</button></div><div>${songs.length?songs.map(s=>`<div class="song-row"><div class="cover-small">♫</div><div><strong>${escapeHTML(s.title)}</strong><small>${escapeHTML(s.artist)} · ${escapeHTML(s.key)}</small></div><span>${escapeHTML(s.bpm)} BPM</span><span>${escapeHTML(s.duration||"--:--")}</span><button data-favorite="${s.id}">${s.favorite?"♥":"♡"}</button><button data-open="${s.id}" title="Buka">›</button></div>`).join(""):'<div class="empty">Tidak ada lagu yang cocok.</div>'}</div>`;
  $("#newSongBtn2")?.addEventListener("click",()=>openEditor(null));
  document.querySelectorAll("[data-filter]").forEach(button=>{
    button.classList.toggle("active",button.dataset.filter==="all");
  });
  content.querySelectorAll("[data-filter]").forEach(button=>{
    button.onclick=()=>{
      content.querySelectorAll("[data-filter]").forEach(b=>b.classList.toggle("active",b===button));
      const rows=Array.from(content.querySelectorAll(".song-row"));
      rows.forEach(row=>{
        const open=row.querySelector("[data-open]");
        const song=state.songs.find(s=>s.id===open?.dataset.open);
        row.style.display=!song||button.dataset.filter==="all"||
          (button.dataset.filter==="favorites"&&song.favorite)||
          (button.dataset.filter==="mine"&&song.id===String(Number(song.id)||song.id)&&!DEMO_SONGS.some(d=>d.id===song.id))
          ?"" :"none";
      });
    };
  });
}
function renderSetlists(){
  content.innerHTML=`<section class="page-title"><div><div class="eyebrow">Persiapan panggung</div><h1>Setlist</h1><p>Susun urutan lagu untuk pertunjukan berikutnya.</p></div><button class="primary" id="newSetlistBtn">＋ Setlist baru</button></section><div class="setlist-list">${state.setlists.length?state.setlists.map((sl,i)=>`<article class="setlist-card"><h3>${escapeHTML(sl.name)}</h3><p>${sl.songs.length} lagu · dibuat lokal</p><div class="card-actions"><button class="primary" data-setlist="${i}">Buka setlist</button><button class="secondary" data-delete-setlist="${i}">Hapus</button></div></article>`).join(""):'<div class="empty">Belum ada setlist. Buat setlist untuk mulai menyusun panggung.</div>'}</div>`;
  $("#newSetlistBtn")?.addEventListener("click",()=>{
    modal(`<h2>Setlist baru</h2><div class="editor-panel"><label>Nama setlist</label><input id="setlistName" placeholder="Acoustic Night"><div class="modal-actions"><button class="secondary" data-close>Batal</button><button class="primary" id="saveSetlist">Simpan</button></div></div>`);
    $("#saveSetlist").onclick=()=>{const name=$("#setlistName").value.trim();if(!name)return;state.setlists.push({name,songs:[]});persist();closeModal();renderSetlists();toast("Setlist disimpan")};
  });
}
function modal(html){modalRoot.innerHTML=`<div class="modal-backdrop"><div class="modal">${html}</div></div>`;modalRoot.querySelector("[data-close]")?.addEventListener("click",closeModal);modalRoot.querySelector(".modal-backdrop").addEventListener("click",e=>{if(e.target.classList.contains("modal-backdrop"))closeModal()})}
function closeModal(){modalRoot.innerHTML=""}
function openEditor(song){
  if(song && typeof song==="object" && typeof song.preventDefault==="function"){
    song=null;
  }
  const s=song||{title:"",artist:"",key:"C",bpm:80,duration:"",lyrics:""};
  modal(`<h2>${song?"Edit aransemen":"Lagu baru"}</h2><div class="editor-panel"><div class="form-grid"><div><label>Judul lagu</label><input id="songTitle" value="${escapeHTML(s.title)}"></div><div><label>Artis</label><input id="songArtist" value="${escapeHTML(s.artist)}"></div><div><label>Kunci</label><select id="songKey">${CHORDS.map(k=>`<option ${k===s.key?"selected":""}>${k}</option>`).join("")}</select></div><div><label>BPM</label><input id="songBpm" type="number" value="${s.bpm||80}" min="30" max="240"></div><div><label>Durasi</label><input id="songDuration" placeholder="Contoh: 4:12" value="${escapeHTML(s.duration&&s.duration!=="--:--"?s.duration:"")}"></div><div><label>Catatan kunci</label><input id="songKeyNote" placeholder="Contoh: Capo fret 2 / intro C" value="${escapeHTML(s.keyNote||"")}"></div></div><label>Impor PDF (teks/lirik dan kord)</label><input id="pdfImport" type="file" accept="application/pdf"><small id="pdfStatus" style="color:#888">PDF diproses di browser. PDF berbasis teks diproses langsung; PDF hasil scan menggunakan OCR otomatis.</small><label>Lirik dan kord</label><textarea id="songLyrics" placeholder="[Verse]&#10;C        G&#10;Tulis lirik dan kord di sini">${escapeHTML(s.lyrics||"")}</textarea><small style="color:#888">Periksa hasil impor sebelum menyimpan. Data disimpan lokal.</small><div class="modal-actions"><button class="secondary" data-close>Batal</button><button class="primary" id="saveSong">Simpan lagu</button></div></div>`);
  $("#pdfImport").onchange=async e=>{
    const file=e.target.files[0];
    if(!file)return;
    $("#pdfStatus").textContent="Mengekstrak teks PDF...";
    try{
      const text=await extractPdfText(file);
      $("#songLyrics").value=text;
      const fileName=file.name.replace(/\.pdf$/i,"").trim();
      const nameParts=fileName.split(/\s+-\s+|–|—/);
      if(!$("#songTitle").value){
        $("#songTitle").value=(nameParts[0]||fileName).trim();
      }
      if(!$("#songArtist").value){
        $("#songArtist").value=(nameParts.length>1?nameParts.slice(1).join(" - ").trim(): "Artis lokal");
      }
      $("#pdfStatus").textContent=text.length
        ? `Berhasil mengimpor ${text.length.toLocaleString("id-ID")} karakter. Periksa susunan lirik/chord.`
        : "Teks tidak ditemukan. Pastikan PDF dapat dibaca dan coba lagi.";
    }catch(error){
      console.error(error);
      $("#pdfStatus").textContent="PDF tidak dapat dibaca atau OCR gagal. Periksa koneksi internet, gunakan PDF berbasis teks, atau tempel lirik secara manual.";
      toast("Impor PDF/OCR gagal");
    }
  };
  $("#saveSong").onclick=async()=>{
    const title=$("#songTitle").value.trim();
    if(!title){toast("Judul lagu wajib diisi");$("#songTitle").focus();return}
    const durationInput=$("#songDuration").value.trim();
    const duration=/^\d{1,3}:[0-5]\d$/.test(durationInput)?durationInput:(s.duration||"--:--");
    const newSong={...s,id:s.id||String(Date.now()),title,artist:$("#songArtist").value.trim()||"Artis lokal",key:$("#songKey").value,keyNote:$("#songKeyNote").value.trim(),bpm:Number($("#songBpm").value)||80,duration,favorite:s.favorite||false,lyrics:$("#songLyrics").value};
    state.songs=state.songs.filter(x=>x.id!==newSong.id);
    state.songs.unshift(newSong);
    persist();
    try{await cacheSongs([newSong])}catch(error){console.error(error)}
    closeModal();
    render();
    toast("Lagu tersimpan dan siap offline");
  };
}
async function extractPdfText(file){
  if(!window.pdfjsLib){
    const module=await import("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs");
    window.pdfjsLib=module;
  }
  window.pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs";
  const buffer=await file.arrayBuffer();
  const pdf=await window.pdfjsLib.getDocument({data:buffer}).promise;
  const pages=[];
  let hasMeaningfulText=false;
  for(let i=1;i<=pdf.numPages;i++){
    const page=await pdf.getPage(i);
    const content=await page.getTextContent();
    const items=content.items
      .filter(item=>item.str && item.str.trim())
      .map(item=>({
        text:item.str,
        x:item.transform[4],
        y:item.transform[5],
        width:item.width,
        height:Math.abs(item.height||item.transform[3])||10
      }))
      .sort((a,b)=>b.y-a.y || a.x-b.x);

    const rows=[];
    for(const item of items){
      const row=rows.find(r=>{
        const tolerance=Math.max(1.2,r.height*.12,item.height*.12);
        return Math.abs(r.y-item.y)<=tolerance;
      });
      if(row){
        row.items.push(item);
        row.y=row.items.reduce((sum,v)=>sum+v.y,0)/row.items.length;
        row.height=Math.max(row.height,item.height);
      }else rows.push({y:item.y,height:item.height,items:[item]});
    }
    rows.sort((a,b)=>b.y-a.y);

    const lines=[];
    let previousY=null;
    let previousHeight=null;
    for(const row of rows){
      row.items.sort((a,b)=>a.x-b.x);
      let line="";
      let previousEnd=null;
      let previousWidth=null;
      for(const item of row.items){
        if(previousEnd!==null){
          const gap=item.x-previousEnd;
          const charWidth=Math.max(previousWidth||item.width, item.width)/Math.max(item.text.length,1);
          const spaces=Math.max(0,Math.round(gap/Math.max(charWidth,1))-1);
          if(spaces>0)line+=" ".repeat(Math.min(spaces,80));
          else if(!line.endsWith(" "))line+=" ";
        }
        line+=item.text;
        previousEnd=item.x+item.width;
        previousWidth=item.width/Math.max(item.text.length,1);
      }
      if(previousY!==null){
        const verticalGap=previousY-row.y;
        const estimatedLineHeight=Math.max(row.height,previousHeight||row.height,12);
        if(verticalGap>estimatedLineHeight*1.65)lines.push("");
      }
      lines.push(line.trimEnd());
      previousY=row.y;
      previousHeight=row.height;
    }
    const pageText=lines.join("\n").trim();
    pages.push(pageText);
    if(pageText.replace(/\s/g,"").length>30)hasMeaningfulText=true;
  }
  const text=pages.join("\n\n").trim();
  if(hasMeaningfulText)return text;
  return await extractPdfTextWithOcr(pdf);
}

async function extractPdfTextWithOcr(pdf){
  if(!window.Tesseract){
    await loadExternalScript("https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js");
  }
  const recognizedPages=[];
  for(let i=1;i<=pdf.numPages;i++){
    const page=await pdf.getPage(i);
    const viewport=page.getViewport({scale:2.2});
    const canvas=document.createElement("canvas");
    canvas.width=Math.ceil(viewport.width);
    canvas.height=Math.ceil(viewport.height);
    const context=canvas.getContext("2d");
    await page.render({canvasContext:context,viewport}).promise;
    const result=await window.Tesseract.recognize(canvas,"eng+ind",{
      logger:message=>{
        if(message.status==="recognizing text"&&$("#pdfStatus")){
          $("#pdfStatus").textContent=`OCR halaman ${i}/${pdf.numPages}: ${Math.round((message.progress||0)*100)}%`;
        }
      }
    });
    recognizedPages.push((result.data.text||"").trim());
  }
  return recognizedPages.join("\n\n").trim();
}

function loadExternalScript(src){
  return new Promise((resolve,reject)=>{
    const existing=document.querySelector(`script[src="${src}"]`);
    if(existing){
      if(existing.dataset.loaded==="true")return resolve();
      existing.addEventListener("load",resolve,{once:true});
      existing.addEventListener("error",reject,{once:true});
      return;
    }
    const script=document.createElement("script");
    script.src=src;
    script.onload=()=>{script.dataset.loaded="true";resolve()};
    script.onerror=reject;
    document.head.appendChild(script);
  });
}
function transposeChord(chord,amount){
  const m=chord.match(/^([A-G][#b]?)(.*)$/);if(!m)return chord;
  let idx=CHORDS.indexOf(m[1]);if(idx<0)idx=FLATS.indexOf(m[1]);if(idx<0)return chord;
  return CHORDS[(idx+amount+120)%12]+m[2];
}
function renderViewer(s){
  state.activeSong=s;state.transpose=0;
  content.innerHTML=`<section class="viewer-layout"><div class="viewer-main"><div class="viewer-head"><div><div class="eyebrow">Aransemen personal</div><h1>${escapeHTML(s.title)}</h1><p>${escapeHTML(s.artist)} · Kunci ${escapeHTML(s.key)} · ${escapeHTML(s.bpm)} BPM${s.keyNote?` · Catatan: ${escapeHTML(s.keyNote)}`:""}</p></div><div class="viewer-controls"><button class="secondary" id="editSong">Edit</button><button class="secondary" id="performanceSong">Panggung</button><button class="secondary" id="deleteSong">Hapus</button></div></div><div class="song-toolbar"><div class="transpose-control"><button id="transposeDown">−</button><strong id="transposeValue">0</strong><button id="transposeUp">＋</button></div><button class="secondary" id="capoCalc">Capo</button><button class="secondary" id="addSetlist">＋ Setlist</button><button class="secondary" id="cacheSong">Offline</button></div><div class="lyrics" id="lyrics"></div></div><aside class="diagram-panel"><h3 style="margin-top:0">Diagram kord</h3><div class="diagram-grid" id="diagramGrid"></div></aside></section>`;
  updateLyrics(s);updateDiagrams(s);
  $("#transposeDown").onclick=()=>changeTranspose(-1);$("#transposeUp").onclick=()=>changeTranspose(1);
  $("#editSong").onclick=()=>openEditor(s);$("#performanceSong").onclick=()=>openPerformance(s);
  $("#capoCalc").onclick=()=>openCapo(s);$("#addSetlist").onclick=()=>openSetlistPicker(s);
  $("#cacheSong").onclick=async()=>{await cacheSongs([s]);toast("Lagu tersimpan untuk akses offline")};
  $("#deleteSong").onclick=()=>deleteSong(s);
}
async function deleteSong(song){
  if(!window.confirm(`Hapus lagu "${song.title}"? Tindakan ini tidak dapat dibatalkan.`))return;
  state.songs=state.songs.filter(s=>s.id!==song.id);
  state.setlists=state.setlists.map(setlist=>({...setlist,songs:setlist.songs.filter(id=>id!==song.id)}));
  persist();
  try{await deleteCachedSong(song.id)}catch(error){console.error(error)}
  state.activeSong=null;
  setView("library");
  toast("Lagu berhasil dihapus");
}
function updateLyrics(s){
  const lines=s.lyrics.split("\n").map(line=>{
    const parts=line.split(/(\b[A-G][#b]?(?:m|maj7|m7|sus2|sus4|dim|aug|add9|6|7|9|11|13)?\b)/g);
    const rendered=parts.map(p=>/^[A-G][#b]?(?:m|maj7|m7|sus2|sus4|dim|aug|add9|6|7|9|11|13)?$/.test(p)?`<span class="chord-line">${escapeHTML(transposeChord(p,state.transpose))}</span>`:escapeHTML(p)).join("");
    return `<div class="${/^[A-G]/.test(line.trim())?"chord-line":"plain-line"}">${rendered||"&nbsp;"}</div>`;
  }).join("");
  $("#lyrics").innerHTML=lines;
  $("#transposeValue").textContent=state.transpose>0?`+${state.transpose}`:state.transpose;
}
function updateDiagrams(s){
  const chords=[...new Set((s.lyrics.match(/\b[A-G][#b]?(?:m|maj7|m7|sus2|sus4|dim|aug|add9|6|7|9|11|13)?\b/g)||[]))].slice(0,8);
  $("#diagramGrid").innerHTML=chords.map(c=>`<div class="diagram"><strong>${escapeHTML(transposeChord(c,state.transpose))}</strong>${diagramSVG(transposeChord(c,state.transpose))}</div>`).join("")||'<p style="color:#888">Tambahkan kord pada lirik.</p>';
}
function changeTranspose(n){state.transpose=(state.transpose+n+120)%12-((state.transpose+n+120)%12>6?12:0);updateLyrics(state.activeSong);updateDiagrams(state.activeSong)}
function diagramSVG(chord){
  const fret=chord.includes("m")?2:1;
  const dots={C:[[3,1],[2,2],[1,3]],G:[[3,1],[2,2],[1,3]],D:[[3,1],[2,2],[1,3]],A:[[3,1],[2,2],[1,3]],E:[[3,1],[2,2],[1,3]],F:[[3,1],[2,2],[1,3]]};
  let html='<svg viewBox="0 0 90 105"><rect x="10" y="15" width="70" height="70" fill="none" stroke="#777" stroke-width="2"/>';
  for(let i=1;i<6;i++)html+=`<line x1="10" y1="${15+i*14}" x2="80" y2="${15+i*14}" stroke="#555"/>`;
  for(let i=1;i<6;i++)html+=`<line x1="${10+i*14}" y1="15" x2="${10+i*14}" y2="85" stroke="#555"/>`;
  [[15,1],[29,2],[43,3],[57,4],[71,5]].forEach((p,i)=>html+=`<text x="${p[0]}" y="10" fill="#aaa" font-size="8" text-anchor="middle">${i===0?"x":"o"}</text>`);
  for(let i=0;i<3;i++)html+=`<circle cx="${24+i*14}" cy="${28+i*14}" r="5" fill="#ff6b2c"/>`;
  html+="</svg>";return html;
}
function openCapo(s){
  modal(`<h2>Hitung capo</h2><p style="color:#888">Masukkan capo dan target kunci untuk menghitung transposisi praktis.</p><div class="form-grid"><div><label>Fret capo</label><input id="capoFret" type="number" min="0" max="11" value="2"></div><div><label>Kunci target</label><select id="targetKey">${CHORDS.map(k=>`<option ${k===s.key?"selected":""}>${k}</option>`).join("")}</select></div></div><div class="modal-actions"><button class="secondary" data-close>Tutup</button><button class="primary" id="applyCapo">Terapkan</button></div><p id="capoResult" style="color:#ff8652;margin-top:18px"></p>`);
  const calc=()=>{const f=+$("#capoFret").value||0;const target=$("#targetKey").value;const diff=(CHORDS.indexOf(target)-CHORDS.indexOf(s.key)+12)%12;$("#capoResult").textContent=`Capo fret ${f}: ubah ${diff} setengah nada. Kunci asal ${s.key} menjadi ${target}.`};$("#applyCapo").onclick=()=>{calc();const f=+$("#capoFret").value||0;state.transpose=(state.transpose+f)%12;updateLyrics(s);updateDiagrams(s);closeModal();toast("Transposisi diterapkan")};calc();
}
function openSetlistPicker(s){
  if(!state.setlists.length){toast("Buat setlist terlebih dahulu");return}
  modal(`<h2>Tambah ke setlist</h2><div class="editor-panel"><label>Pilih setlist</label><select id="pickSetlist">${state.setlists.map((sl,i)=>`<option value="${i}">${escapeHTML(sl.name)}</option>`).join("")}</select><div class="modal-actions"><button class="secondary" data-close>Batal</button><button class="primary" id="confirmSetlist">Tambahkan</button></div></div>`);
  $("#confirmSetlist").onclick=()=>{const i=+$("#pickSetlist").value;if(!state.setlists[i].songs.includes(s.id))state.setlists[i].songs.push(s.id);persist();closeModal();toast("Lagu ditambahkan")};
}
function openPerformance(s){
  if(!s){toast("Tambahkan lagu terlebih dahulu");return}
  state.autoScroll=false;
  clearInterval(state.scrollTimer);
  state.scrollTimer=null;
  $(".performance")?.remove();
  state.activeSong=s;state.transpose=0;
  const perf=document.createElement("div");perf.className="performance";perf.innerHTML=`<div class="performance-header"><div class="performance-title"><h1>${escapeHTML(s.title)}</h1><p>${escapeHTML(s.artist)} · <span id="perfKey">${escapeHTML(s.key)}</span></p></div><div class="performance-tools"><button id="perfPrev" title="Lagu sebelumnya">‹</button><button id="perfNext" title="Lagu berikutnya">›</button><button id="perfDown">−</button><button id="perfKeyValue">0</button><button id="perfUp">＋</button><button id="perfScroll">▶ <span>Scroll</span></button><button id="perfSpeed">25</button><button id="perfFullscreen">⛶ <span>Layar penuh</span></button><button id="perfClose">× <span>Tutup</span></button></div></div><div class="performance-scroll" id="perfScrollArea"><div class="lyrics" id="perfLyrics"></div></div><div class="performance-progress" id="perfProgress"></div>`;
  document.body.append(perf);document.body.classList.add("performance-open");$("#perfLyrics").innerHTML=s.lyrics.split("\n").map(line=>`<div class="${/^[A-G]/.test(line.trim())?"chord-line":"plain-line"}">${escapeHTML(line)||"&nbsp;"}</div>`).join("");
  $("#perfClose").onclick=closePerformance;$("#perfDown").onclick=()=>changePerf(-1);$("#perfUp").onclick=()=>changePerf(1);
  $("#perfPrev").onclick=()=>navigatePerformance(-1);$("#perfNext").onclick=()=>navigatePerformance(1);
  $("#perfScroll").onclick=toggleScroll;$("#perfSpeed").onclick=()=>{state.scrollSpeed=state.scrollSpeed===25?50:state.scrollSpeed===50?10:25;$("#perfSpeed").textContent=state.scrollSpeed;toast(`Kecepatan scroll ${state.scrollSpeed}`)};
  $("#perfFullscreen").onclick=async()=>{try{await perf.requestFullscreen();}catch{toast("Layar penuh tidak didukung browser ini")} };
  requestWakeLock();state.autoScroll=false;state.paused=false;
  perf.querySelector("#perfScrollArea").addEventListener("scroll",()=>{const el=$("#perfScrollArea");$("#perfProgress").style.width=(el.scrollTop/(el.scrollHeight-el.clientHeight)*100)+"%"});
}
function navigatePerformance(direction){
  const index=state.songs.findIndex(s=>s.id===state.activeSong?.id);
  if(index<0||state.songs.length<2)return;
  const next=(index+direction+state.songs.length)%state.songs.length;
  openPerformance(state.songs[next]);
}
function changePerf(n){state.transpose=(state.transpose+n+12)%12;if(state.transpose>6)state.transpose-=12;$("#perfKeyValue").textContent=state.transpose>0?`+${state.transpose}`:state.transpose;const s=state.activeSong;$("#perfLyrics").innerHTML=s.lyrics.split("\n").map(line=>{const out=line.split(/(\b[A-G][#b]?(?:m|maj7|m7|sus2|sus4|dim|aug|add9|6|7|9|11|13)?\b)/g).map(p=>/^[A-G][#b]?(?:m|maj7|m7|sus2|sus4|dim|aug|add9|6|7|9|11|13)?$/.test(p)?transposeChord(p,state.transpose):p).join("");return `<div class="${/^[A-G]/.test(line.trim())?"chord-line":"plain-line"}">${escapeHTML(out)||"&nbsp;"}</div>`}).join("")}
function toggleScroll(){
  state.autoScroll=!state.autoScroll;
  state.paused=!state.autoScroll;
  $("#perfScroll").innerHTML=state.autoScroll?"Ⅱ <span>Jeda</span>":"▶ <span>Scroll</span>";
  if(state.autoScroll){
    clearInterval(state.scrollTimer);
    state.scrollTimer=setInterval(autoScrollTick,16);
  }else{
    clearInterval(state.scrollTimer);
    state.scrollTimer=null;
  }
}
function autoScrollTick(){
  if(!state.autoScroll)return;
  const el=$("#perfScrollArea");
  if(!el)return;
  const pixelsPerTick=state.scrollSpeed/16;
  el.scrollTop+=pixelsPerTick;
}
async function requestWakeLock(){try{if("wakeLock"in navigator){state.wakeLock=await navigator.wakeLock.request("screen")}}catch{}}
async function closePerformance(){state.autoScroll=false;clearInterval(state.scrollTimer);state.scrollTimer=null;await state.wakeLock?.release();state.wakeLock=null;$(".performance")?.remove();document.body.classList.remove("performance-open");if(document.fullscreenElement)await document.exitFullscreen()}
function openSettings(){
  modal(`<h2>Pengaturan</h2><div class="settings-row"><div><strong>Kecepatan scroll awal</strong><small>Nilai digunakan saat mode panggung dibuka</small></div><input id="settingSpeed" type="number" min="5" max="100" value="${state.scrollSpeed}"></div><div class="settings-row"><div><strong>Sinkron Supabase</strong><small>Opsional; isi URL dan kunci anon dari proyek Anda</small></div><button class="secondary" id="supabaseInfo">Konfigurasi</button></div><div class="settings-row"><div><strong>Data lokal</strong><small>Lagu disimpan di browser untuk akses offline</small></div><button class="secondary" id="clearLocal">Hapus cache</button></div><div class="modal-actions"><button class="secondary" data-close>Tutup</button><button class="primary" id="saveSettings">Simpan</button></div>`);
  $("#saveSettings").onclick=()=>{state.scrollSpeed=+$("#settingSpeed").value||25;localStorage.setItem("jasyra-speed",state.scrollSpeed);closeModal();toast("Pengaturan disimpan")};
  $("#clearLocal").onclick=async()=>{localStorage.removeItem("jasyra-songs");if(db)await new Promise(r=>{const tx=db.transaction("songs","readwrite");tx.objectStore("songs").clear();tx.oncomplete=r});state.songs=DEMO_SONGS;persist();closeModal();render();toast("Cache lokal dihapus")};
  $("#supabaseInfo").onclick=()=>{
    closeModal();
    modal(`<h2>Konfigurasi Supabase</h2><p style="color:#888">Masukkan kredensial proyek untuk mengaktifkan sinkronisasi cloud.</p><div class="editor-panel"><label>Project URL</label><input id="supabaseUrl" type="url" placeholder="https://proyek.supabase.co" value="${escapeHTML(localStorage.getItem("jasyra-supabase-url")||"")}"><label>Anon key</label><input id="supabaseKey" type="password" value="${escapeHTML(localStorage.getItem("jasyra-supabase-key")||"")}"><label>Email akun</label><input id="supabaseEmail" type="email" value="${escapeHTML(localStorage.getItem("jasyra-supabase-email")||"")}"><label>Password akun</label><input id="supabasePassword" type="password" autocomplete="current-password"><small style="color:#888">Gunakan email dan password akun Supabase. Fitur ini tidak membutuhkan email magic link.</small><div class="modal-actions"><button class="secondary" data-close>Batal</button><button class="primary" id="saveSupabase">Masuk & sinkronkan</button></div></div>`);
    $("#saveSupabase").onclick=async()=>{
      const url=$("#supabaseUrl").value.trim(),key=$("#supabaseKey").value.trim(),email=$("#supabaseEmail").value.trim(),password=$("#supabasePassword").value;
      if(!url||!key)return toast("URL dan anon key wajib diisi");
      if(!email||!password)return toast("Email dan password wajib diisi");
        if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)){
          toast("Project URL harus berbentuk https://PROJECT-REF.supabase.co");
          $("#supabaseUrl").focus();
          return;
        }
        const normalizedUrl=url.replace(/\/+$/,"");
        localStorage.setItem("jasyra-supabase-url",normalizedUrl);localStorage.setItem("jasyra-supabase-key",key);
        localStorage.setItem("jasyra-supabase-email",email);
      configureSupabase();
      if(!supabaseClient)return toast("Pustaka Supabase belum tersedia");
      const {error}=await supabaseClient.auth.signInWithPassword({email,password});
      if(error)return toast("Login gagal: "+error.message);
      await syncSupabase();
      closeModal();toast("Login dan sinkronisasi selesai");
    };
  };
}
async function syncSupabase(){
  if(!supabaseClient)return;
  const {data:{user}}=await supabaseClient.auth.getUser();
  const userId=user?.id;
  if(!userId)return toast("Silakan login terlebih dahulu");
  const payload=state.songs.map(s=>({id:s.id,user_id:userId,title:s.title,artist:s.artist,key:s.key,key_note:s.keyNote||null,bpm:s.bpm,duration:s.duration,lyrics:s.lyrics,favorite:s.favorite}));
  const {error}=await supabaseClient.from("jasyra_songs").upsert(payload,{onConflict:"id"});
  if(error)toast("Sinkronisasi cloud gagal: "+error.message);
  else toast("Data lagu tersinkron ke Supabase");
}
function setView(view){state.view=view;document.querySelectorAll(".nav-item[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===view));render()}
function render(){if(state.view==="dashboard")renderDashboard();else if(state.view==="library")renderLibrary("library");else if(state.view==="favorites")renderLibrary("favorites");else if(state.view==="setlists")renderSetlists()}

document.addEventListener("click",async e=>{
  const view=e.target.closest("[data-view]");if(view){e.preventDefault?.();setView(view.dataset.view)}
  const open=e.target.closest("[data-open]");if(open){const s=state.songs.find(x=>x.id===open.dataset.open);if(s)renderViewer(s)}
  const perf=e.target.closest("[data-performance]");if(perf)openPerformance(state.songs.find(x=>x.id===perf.dataset.performance));
  const fav=e.target.closest("[data-favorite]");if(fav){const s=state.songs.find(x=>x.id===fav.dataset.favorite);s.favorite=!s.favorite;persist();render();toast(s.favorite?"Ditambahkan ke favorit":"Dihapus dari favorit")}
  const set=e.target.closest("[data-setlist]");if(set){const i=+set.dataset.setlist;const sl=state.setlists[i];modal(`<h2>${escapeHTML(sl.name)}</h2><div>${sl.songs.length?sl.songs.map(id=>{const s=state.songs.find(x=>x.id===id);return s?`<div class="song-row"><div class="cover-small">♫</div><div><strong>${escapeHTML(s.title)}</strong><small>${escapeHTML(s.artist)}</small></div><button data-open="${s.id}">Buka</button></div>`:""}).join(""):'<div class="empty">Setlist masih kosong.</div>'}</div>`)}
  const del=e.target.closest("[data-delete-setlist]");if(del){state.setlists.splice(+del.dataset.deleteSetlist,1);persist();renderSetlists()}
  if(e.target.closest("#settingsBtn"))openSettings();
  if(e.target.closest("#newSongBtn"))openEditor();
  if(e.target.closest("#notificationBtn"))toast("Semua lagu tersinkron secara lokal");
  if(e.target.closest("[data-close]"))closeModal();
});
$("#searchInput").addEventListener("input",e=>{state.query=e.target.value;setView(state.view==="dashboard"?"library":state.view)});
document.addEventListener("keydown",e=>{if(e.key==="/"&&!["INPUT","TEXTAREA"].includes(document.activeElement.tagName)){e.preventDefault();$("#searchInput").focus()}if(e.key==="Escape"){closeModal();closePerformance()}});
$("#menuBtn").onclick=()=>$("#sidebar").classList.toggle("open");

load();configureSupabase();state.scrollSpeed=+localStorage.getItem("jasyra-speed")||25;
openDB().then(async d=>{db=d;const cached=await loadCachedSongs();if(cached.length){const ids=new Set(state.songs.map(s=>s.id));cached.forEach(s=>{if(!ids.has(s.id))state.songs.push(s)});persist()}await cacheSongs(state.songs)}).finally(render);

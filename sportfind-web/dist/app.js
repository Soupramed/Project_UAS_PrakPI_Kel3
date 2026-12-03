(() => {
  "use strict";
  const data = window.SPORT_DATA;
  if (!data) return;
  const documents = data.documents;
  const stop = new Set(data.stopwords || []);
  const own = (obj, key) => Object.hasOwn(obj, key) ? obj[key] : 0;
  const models = {
    bm25_custom: "BM25 Custom",
    lm_custom: "LM Dirichlet",
    bm25_standard: "BM25 Standard",
    "bm25_custom+QE": "Custom + QE"
  };
  const pairs = new Map();
  Object.entries(data.synonyms || {}).forEach(([word, synonyms]) => {
    for (const synonym of synonyms) {
      if (!pairs.has(word)) pairs.set(word, new Set());
      if (!pairs.has(synonym)) pairs.set(synonym, new Set());
      pairs.get(word).add(synonym);
      pairs.get(synonym).add(word);
    }
  });

  function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  function expansion(query) {
    const q = query.toLowerCase();
    const words = [];
    for (const key of Array.from(pairs.keys()).sort((a,b)=>b.length-a.length)) {
      const regex = new RegExp("(^|[^a-z])" + escapeRegex(key) + "($|[^a-z])", "i");
      if (regex.test(q)) {
        for (const synonym of [...pairs.get(key)].sort()) {
          if (!q.includes(synonym) && !words.includes(synonym)) words.push(synonym);
        }
      }
    }
    return {query: [query, ...words].join(" ").trim(), extra: words};
  }
  function tokenize(query, custom) {
    let q = query.toLowerCase();
    if (!custom) return q.match(/[\p{L}\p{N}]+/gu) || [];
    q = q.replace(/\d+\s*[-–]\s*\d+/g, s=>s.replace(/\s/g,"").replace("–","-"));
    return (q.match(/\d+-\d+|[a-z]+|\d+/g) || [])
      .filter(t=>!stop.has(t) && (!/^[a-z]$/.test(t)))
      .map(t=>data.stemMap?.[t] || t)
      .filter(t=>!stop.has(t));
  }
  function buildStats(field) {
    const df = new Map(), cf = new Map(), lengths = [];
    let total = 0;
    for (const doc of documents) {
      let len = 0;
      for (const [term, freq] of Object.entries(doc[field])) {
        df.set(term,(df.get(term)||0)+1);
        cf.set(term,(cf.get(term)||0)+freq);
        len += freq;
      }
      lengths.push(len); total += len;
    }
    return {df,cf,lengths,total,avg:total/documents.length};
  }
  const stats = {raw:buildStats("raw"),clean:buildStats("clean")};
  function retrieve(query, config="bm25_custom", k=10, expand=false) {
    const expanded = expand ? expansion(query) : {query,extra:[]};
    const custom = config !== "bm25_standard";
    const field = custom ? "clean" : "raw";
    const terms = [...new Set(tokenize(expanded.query,custom))];
    const st = stats[field];
    const found = [];
    const N = documents.length;
    if (!terms.length) return {hits:[], total:0, terms,extra:expanded.extra};
    documents.forEach((doc,i)=>{
      const counts = doc[field], dl = st.lengths[i];
      let score = 0, matches = 0;
      for (const term of terms) {
        const f = own(counts,term);
        if (!f) continue;
        matches++;
        if (config === "lm_custom") {
          const p = (st.cf.get(term)||0)/st.total, mu = 2000;
          if (p) score += Math.max(0,Math.log(1+f/(mu*p))+Math.log(mu/(dl+mu)));
        } else {
          const n = st.df.get(term)||0, k1=1.2, b=.75;
          const idf = Math.log(1+(N-n+.5)/(n+.5));
          score += idf*f/(f+k1*(1-b+b*dl/st.avg));
        }
      }
      if(matches) found.push({doc,score,matches});
    });
    found.sort((a,b)=>b.score-a.score || b.matches-a.matches || a.doc.id.localeCompare(b.doc.id));
    return {hits:found.slice(0,k),total:found.length,terms,extra:expanded.extra};
  }
  window.SPORT_ENGINE = {retrieve, expansion, tokenize, stats};
  if (typeof document === "undefined") return;

  const $ = selector => document.querySelector(selector);
  function elem(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  const categoryMap = {"sepakbola":"Sepak bola","moto-gp":"MotoGP","raket":"Raket","basket":"Basket","sport-lain":"Sport lain","f1":"Formula 1","foto-sport":"Foto","sport":"Olahraga","racing":"Balap"};
  const images=window.SPORT_IMAGES || {
    stadium:"images/stadium.jpg",football:"images/football.jpg",
    badminton:"images/badminton.jpg",racing:"images/racing.jpg",basketball:"images/basketball.jpg"
  };
  const sports = [
    {key:"football",label:"Sepak bola",query:"sepak bola",desc:"Pertandingan & klub"},
    {key:"badminton",label:"Bulu tangkis",query:"turnamen bulu tangkis",desc:"Turnamen & atlet"},
    {key:"racing",label:"MotoGP",query:"juara dunia MotoGP",desc:"Balapan & sirkuit"},
    {key:"basketball",label:"Basket",query:"timnas basket",desc:"Liga & timnas"}
  ];
  function articleSport(d){
    const title=d.title.toLowerCase();
    if(d.cat==="moto-gp" || title.includes("motogp"))return sports[2];
    if(d.cat==="basket" || /basket|fiba/.test(title))return sports[3];
    if(d.cat==="raket" && /bwf|bulu.?tangkis|badminton|thomas|uber|hylo|fajar|fikri|open|ganda/.test(title))return sports[1];
    if(d.cat==="sepakbola" || /sepak bola|sepakbola|pertandingan bola|persija|persib|fifa/.test(title))return sports[0];
    return {key:"stadium",label:categoryMap[d.cat]||"Olahraga"};
  }
  function sportImage(sport,className){
    const img=elem("img",className);
    img.src=images[sport.key]||images.stadium;
    img.alt="Ilustrasi "+sport.label.toLowerCase();
    img.loading="lazy";img.decoding="async";
    return img;
  }
  const publishedPhotos=window.ARTICLE_IMAGES||{};
  function photoUnavailable(){
    const box=elem("div","no-article-photo");
    box.append(elem("span","photo-placeholder-icon","▧"),elem("span","","Foto tidak tersedia"));
    return box;
  }
  function articlePhoto(doc,className,badge){
    let url=null;
    try{
      const raw=publishedPhotos[doc.id];
      if(raw){
        const parsed=new URL(raw);
        if(parsed.protocol==="https:"&&parsed.hostname.endsWith(".detik.net.id")&&parsed.pathname.includes("/community/media/visual/"))url=parsed.href;
      }
    }catch{}
    if(!url){badge.textContent="Tidak ada foto";badge.hidden=true;return photoUnavailable();}
    const img=elem("img",className);
    img.alt="Foto artikel DetikSport: "+doc.title;
    img.loading="lazy";img.decoding="async";img.referrerPolicy="no-referrer";
    img.addEventListener("error",()=>{badge.hidden=true;img.replaceWith(photoUnavailable());},{once:true});
    img.src=url;
    badge.textContent="Foto DetikSport";
    return img;
  }
  const metricFormat = v => Number(v).toFixed(4).replace(".",",");
  const input = $("#query"), results = $("#results"), expansionBox = $("#expansion");
  let state = {model:"bm25_custom", k:10, history:[], metric:"MAP"};
  function validArticle(url) {
    try { const x = new URL(url); return x.protocol==="https:" && x.hostname==="sport.detik.com" ? x.href : "#"; }
    catch { return "#"; }
  }
  function markText(target, value, queryTerms) {
    const text = String(value);
    const candidates = [...new Set(queryTerms.filter(x=>x.length>2))].sort((a,b)=>b.length-a.length);
    if(!candidates.length){ target.textContent=text; return; }
    const re = new RegExp("("+candidates.map(escapeRegex).join("|")+")","gi");
    let offset=0;
    for(const m of text.matchAll(re)){
      target.append(document.createTextNode(text.slice(offset,m.index)),elem("mark","",m[0]));
      offset=m.index+m[0].length;
    }
    target.append(document.createTextNode(text.slice(offset)));
  }
  function resultCard(item, rank, queryWords) {
    const {doc,score}=item;
    const card=elem("article","result");
    const rankEl=elem("div","rank",String(rank).padStart(2,"0"));
    const media=elem("div","result-media");
    const photoBadge=elem("span","image-disclaimer");
    media.append(articlePhoto(doc,"result-image",photoBadge),rankEl,photoBadge);
    const body=elem("div","result-body");
    const top=elem("div","result-top");
    top.append(elem("span","category",categoryMap[doc.cat] || String(doc.cat).replace(/-/g," ")),elem("span","","DetikSport"));
    const title=elem("a","result-title");
    title.href=validArticle(doc.url);title.target="_blank";title.rel="noopener noreferrer";
    markText(title,doc.title,queryWords);
    const snippet=elem("p","snippet");
    markText(snippet,doc.snippet+"…",queryWords);
    body.append(top,title,snippet);
    const scoreEl=elem("div","score");
    const shown=score<.0005?"0,000":score.toFixed(3).replace(".",",");
    scoreEl.append(elem("b","",shown),elem("small","","SKOR DEMO"));
    card.append(media,body,scoreEl);
    return card;
  }
  function updateHistory(query) {
    if(!query) return;
    state.history=state.history.filter(x=>x!==query);
    state.history.unshift(query);state.history=state.history.slice(0,5);
    const box=$("#history-list");
    box.replaceChildren();
    for(const q of state.history) {
      const b=elem("button","",q); b.type="button";
      b.addEventListener("click",()=>{input.value=q; search(false);});
      box.append(b);
    }
  }
  function search(addHistory=true) {
    const query=input.value.trim();
    const t=performance.now();
    const data=retrieve(query,state.model,state.k,expansionBox.checked);
    const time=Math.max(0,performance.now()-t);
    $("#result-title").textContent=query?'Hasil untuk "'+query+'"':"Berita terkait";
    $("#result-meta").textContent=query ? data.hits.length+" dari "+data.total+" dokumen yang cocok · "+time.toFixed(1).replace(".",",")+" ms" : "Ketik kata kunci untuk memulai pencarian.";
    $("#model-label").textContent=models[state.model]+(expansionBox.checked?" + QE":"");
    $("#processed").textContent=data.terms.join(" ")||"—";
    const box=$("#expansion-summary");
    box.hidden=!expansionBox.checked;
    box.textContent=data.extra.length?"Sinonim ditambahkan: "+data.extra.join(", "):"Query expansion aktif · belum ada sinonim tambahan untuk query ini.";
    results.replaceChildren();
    if(data.hits.length===0){
      const empty=elem("div","empty");
      empty.append(elem("h3","",query?"Belum ada hasil":"Mulai pencarian"),elem("p","",query?"Coba kata kunci yang lebih umum, misalnya MotoGP atau bulu tangkis.":"Gunakan kotak pencarian atau salah satu contoh di atas."));
      results.append(empty);
    } else {
      const words=(query.toLowerCase().match(/[a-z0-9]+/g)||[]).concat(data.extra.flatMap(x=>x.split(" ")));
      data.hits.forEach((x,i)=>results.append(resultCard(x,i+1,words)));
    }
    if(addHistory)updateHistory(query);
  }
  function searchAndShow(query) {
    if(query!==undefined)input.value=query;
    search();
    document.querySelectorAll("nav a").forEach(a=>a.classList.toggle("active",a.getAttribute("href")==="#hasil"));
    $("#hasil").scrollIntoView({behavior:"smooth",block:"start"});
  }
  function articleNumber(d){
    return Number(d.url.match(/\/d-(\d+)/)?.[1]||0);
  }
  const latest=documents.slice().sort((a,b)=>articleNumber(b)-articleNumber(a)).slice(0,3);
  for(const doc of latest){
    const sport=articleSport(doc);
    const card=elem("article","news-card");
    const link=elem("a","news-image-link");
    link.href=validArticle(doc.url);link.target="_blank";link.rel="noopener noreferrer";
    const media=elem("div","news-media");
    const photoBadge=elem("span","news-image-label");
    media.append(articlePhoto(doc,"news-image",photoBadge),photoBadge);
    link.append(media);
    const body=elem("div","news-copy");
    const meta=elem("div","news-meta");
    meta.append(elem("span","news-sport",sport.label),elem("span","","DetikSport"));
    const title=elem("a","news-title",doc.title);
    title.href=validArticle(doc.url);title.target="_blank";title.rel="noopener noreferrer";
    body.append(meta,title,elem("p","news-snippet",doc.snippet+"…"));
    const read=elem("a","news-read","Baca artikel asli");
    read.href=validArticle(doc.url);read.target="_blank";read.rel="noopener noreferrer";
    body.append(read);
    card.append(link,body);
    $("#latest-news").append(card);
  }
  for(const sport of sports){
    const button=elem("button","sport-category");
    button.type="button";
    const info=elem("span","sport-category-copy");
    info.append(elem("strong","",sport.label),elem("small","",sport.desc));
    button.append(sportImage(sport,"sport-category-image"),info);
    button.addEventListener("click",()=>searchAndShow(sport.query));
    $("#sport-categories").append(button);
  }
  $("#search-form").addEventListener("submit",e=>{e.preventDefault();searchAndShow();});
  document.querySelectorAll("[data-query]").forEach(b=>b.addEventListener("click",()=>{searchAndShow(b.dataset.query);}));
  document.querySelectorAll("[data-model]").forEach(b=>b.addEventListener("click",()=>{
    state.model=b.dataset.model;
    document.querySelectorAll("[data-model]").forEach(x=>{x.classList.toggle("active",x===b);x.setAttribute("aria-pressed",String(x===b));});
    search(false);
  }));
  document.querySelectorAll("[data-count]").forEach(b=>b.addEventListener("click",()=>{
    state.k=Number(b.dataset.count);
    document.querySelectorAll("[data-count]").forEach(x=>{x.classList.toggle("active",x===b);x.setAttribute("aria-pressed",String(x===b));});
    search(false);
  }));
  expansionBox.addEventListener("change",()=>search(false));
  const presentation=$("#presentation");
  presentation.addEventListener("click",()=>{
    const active=document.body.classList.toggle("presentation-mode");
    presentation.classList.toggle("on",active);
    presentation.textContent=active?"Mode presentasi aktif":"Mode presentasi";
    presentation.setAttribute("aria-pressed",String(active));
  });
  const metrics=data.metrics;
  function chart() {
    const bars=$("#bars");
    bars.replaceChildren();
    const best=Math.max(...metrics.map(m=>Number(m[state.metric])));
    for(const m of metrics){
      const val=Number(m[state.metric]), active=val===best;
      const row=elem("div","bar-row");
      const label=elem("div","bar-label"+(active?" best":""));
      label.append(elem("span","",models[m.model]),elem("strong","",metricFormat(val)));
      const track=elem("div","bar-track"),fill=elem("div","bar-fill"+(active?" best":""));
      fill.style.width=(100*val)+"%";
      track.append(fill);row.append(label,track);bars.append(row);
    }
  }
  for(const m of metrics){
    const tr=elem("tr",m.model==="bm25_standard"?"best":"");
    tr.append(elem("td","",models[m.model]));
    for(const key of ["Precision@10","Recall","F1","MAP"])tr.append(elem("td","",metricFormat(m[key])));
    $("#metric-table").append(tr);
  }
  const querySelect=$("#query-eval");
  for(const q of data.queries||[]){
    const option=elem("option","",q.id.toUpperCase()+" · "+q.text);
    option.value=q.id;querySelect.append(option);
  }
  function queryEvaluation(){
    const rows=(data.perQuery||[]).filter(r=>r.query_id===querySelect.value);
    const best=Math.max(...rows.map(r=>Number(r.AP)));
    $("#query-table").replaceChildren();
    for(const r of rows){
      const tr=elem("tr",Number(r.AP)===best?"best":"");
      tr.append(elem("td","",models[r.model]),elem("td","",metricFormat(r["P@10"])),elem("td","",metricFormat(r.AP)));
      $("#query-table").append(tr);
    }
  }
  querySelect.value="q2";
  querySelect.addEventListener("change",queryEvaluation);
  queryEvaluation();
  document.querySelectorAll("[data-metric]").forEach(b=>b.addEventListener("click",()=>{
    state.metric=b.dataset.metric;
    document.querySelectorAll("[data-metric]").forEach(x=>{x.classList.toggle("active",x===b);x.setAttribute("aria-pressed",String(x===b));});
    chart();
  }));
  document.querySelectorAll('nav a').forEach(a=>a.addEventListener('click',()=>{
    document.querySelectorAll('nav a').forEach(n=>n.classList.toggle("active",n===a));
  }));
  for(const button of document.querySelectorAll("[data-model], [data-count], [data-metric]"))
    button.setAttribute("aria-pressed", String(button.classList.contains("active")));
  chart();
  search();
})();

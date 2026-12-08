import {indexMetric} from './analysis.mjs';
import {createWorldBankClient} from './world-bank.mjs';
import {createStory} from './story.mjs?v=combined-schooling-lines';

const $=id=>document.getElementById(id);
const client=createWorldBankClient({perPage:10000});
let data,story,metadataDate,refreshing=false;

async function refresh(){
  if(refreshing)return;
  refreshing=true;
  const refreshButton=$('map-refresh');
  const statusLine=$('map-live-status');
  refreshButton.disabled=true;
  statusLine.textContent='Contacting the World Bank API. Showing the available data while it loads.';
  try{
    client.clearCache();
    const next=structuredClone(data),requests=[];
    // Two source-specific requests; sequential to keep upstream load bounded.
    for(const source of ['2','12']){
      const metrics=Object.entries(data.metrics).filter(([,m])=>m.sourceId===source);
      statusLine.textContent=`Refreshing ${source==='2'?'WDI literacy and spending':'historical EdStats attainment'}… Current data remains visible.`;
      const pulled=await client.observations({source,indicators:metrics.map(([,m])=>m.code),date:'1990:2025'});
      requests.push(...pulled.requests);
      const countries=new Set(data.countries.map(c=>c.id));
      for(const [key,m] of metrics){
        const rows=pulled.rows.filter(r=>r.indicatorId===m.code&&countries.has(r.iso3)&&typeof r.value==='number'&&Number.isFinite(r.value)&&Number.isInteger(r.year)).map(r=>[r.iso3,r.year,r.value]);
        if(!rows.length)throw new Error(`The API returned no usable observations for ${m.code}; the current extract was retained.`);
        next.metrics[key]={...m,rows,firstYear:Math.min(...rows.map(r=>r[1])),lastYear:Math.max(...rows.map(r=>r[1])),sourceUpdated:pulled.meta.lastupdated};
        indexMetric(next.metrics[key]);
      }
    }
    next.metadataRetrievedAt=metadataDate;next.retrievedAt=new Date().toISOString();next.requests=requests;next.sessionLive=true;
    data=next;
    story.render();
    statusLine.textContent='World Bank data refreshed in this session.';
  }catch{
    statusLine.textContent='Live refresh failed. Showing the previous API data. Try refreshing again.';
  }finally{
    refreshButton.disabled=false;
    refreshing=false;
  }
}

async function loadJSON(name){
  const response=await fetch(`./data/${name}`);
  if(!response.ok)throw new Error(`${name}: HTTP ${response.status}`);
  return response.json();
}
async function init(){
  const [apiPayload,notebookPayload,world]=await Promise.all(['research.json','notebook-findings.json','world-map.json'].map(loadJSON));
  data=apiPayload;
  metadataDate=data.metadataRetrievedAt??data.retrievedAt;
  story=createStory({getData:()=>data,notebook:notebookPayload,world});
  story.render();
  if(location.hash==='#chapter-noSchool'){
    $('chapter-noSchool').scrollIntoView({behavior:'instant',block:'start'});
  }
  $('map-refresh').addEventListener('click',()=>{
    document.querySelector('.map-basis [data-basis="api"]').click();
    refresh();
  });
  document.querySelectorAll('[data-basis="api"]').forEach(button=>button.addEventListener('click',()=>{if(!data.sessionLive)refresh();}));
  window.addEventListener('popstate',()=>story.restore());
  let resizeTimer;
  window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>story.render(),150);});
  if(new URLSearchParams(location.search).get('basis')!=='notebook')refresh();
}
init().catch(()=>{
  $('map-live-status').textContent='The saved extract could not be loaded. Reload the page to try again.';
});

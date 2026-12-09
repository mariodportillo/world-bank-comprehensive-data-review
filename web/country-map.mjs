import {MAP_COLORS,WORLD_VIEW,readMapOptions,mapColor,mapData,locatedMapRows,clampMapView,zoomMapView,countryMapView} from './map-model.mjs?v=map-pinch';
import {CLUSTERS,SCHOOLING_YEARS,readRegionOptions,regionalValues,clusterIds,clusterSummary} from './map-regions.mjs?v=regions';
import {CLUSTER_CONTEXT} from './map-region-context.mjs?v=regions';

const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const f=(v,n=2)=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n}):'—';
const mapIndicators = {
  youth: {name:'Literacy among people age 15–24', description:'of people age 15–24 could read and write'},
  adult: {name:'Literacy among people age 15+', description:'of people age 15+ could read and write'},
  noSchool: {name:'People age 15+ with no formal schooling', description:'of people age 15+ had no formal schooling'},
  spending: {name:'Government education spending as a share of GDP', description:'of GDP went to government spending on education'}
};

export function createCountryMap({world,getData,getOptions,notebook,onSelect,onThresholds}) {
  let state={...readMapOptions(location.search,getData()),...readRegionOptions(location.search)},view=[...WORLD_VIEW],popupCountry=null, rowsById=new Map(),drag=null,suppressClick=false;
  const host=$('country-map');
  const popup=$('map-popup');
  const locations=new Map([...world.locators,...world.features.filter(feature=>feature.id)].map(place=>[place.id,place]));
  if(state.view==='regions')view=clusterView();
  $('map-popup-close').addEventListener('click',()=>{
    const id=popupCountry;
    popupCountry=null;
    updatePopup();
    host.querySelector(`[data-map-country="${id}"]`)?.focus({preventScroll:true});
  });
  // Expand the visible world around the camera center to fit the entire map frame.
  function frameView(camera){
    const unitsPerPixel=Math.max(camera[2]/host.clientWidth,camera[3]/host.clientHeight);
    const width=host.clientWidth*unitsPerPixel,height=host.clientHeight*unitsPerPixel;
    return [camera[0]+(camera[2]-width)/2,camera[1]+(camera[3]-height)/2,width,height];
  }
  function updatePopup(){
    const row=rowsById.get(popupCountry),point=locations.get(popupCountry)?.point;
    if(state.view==='regions')return updateRegionPopup(row,point);
    const [left,topEdge,width,height]=frameView(view);
    const x=point?(point[0]-left)/width:-1,y=point?(point[1]-topEdge)/height:-1;
    popup.hidden=!row||x<0||x>1||y<0||y>1;
    if(popup.hidden)return;
    $('map-popup-name').textContent=row.name;
    $('map-popup-value').textContent=`${row.value==null?`${metricName()} · ${valueLabel(row)}`:valueLabel(row)}`;
    $('map-popup-scope').textContent=row.noPair?'No matched spending and outcome observations in 2000–2025.':
      getOptions().basis==='notebook'?'Original notebook averages':
      (metric()==='adult'?row.adultYears:row.years).length
        ? `Reporting years: ${(metric()==='adult'?row.adultYears:row.years).join(', ')}`
        : 'No reporting years for this measure.';
    const half=popup.offsetWidth/2+6;
    popup.style.left=`${Math.min(host.clientWidth-half,Math.max(half,x*host.clientWidth))}px`;
    const top=y*host.clientHeight;
    popup.classList.toggle('map-popup-below',top<popup.offsetHeight+18);
    popup.style.top=`${top}px`;
  }
  const regions=[...new Map(getData().countries.map(c=>[c.regionId,c.region.trim()])).entries()].sort((a,b)=>a[1].localeCompare(b[1]));
  $('map-region').insertAdjacentHTML('beforeend',regions.map(([id,name])=>`<option value="${id}">${esc(name)}</option>`).join(''));
  function persist(){
    const url=new URL(location.href);
    for(const [key,value] of Object.entries({mapQuestion:state.question,mapMetric:state.metric,mapRegion:state.region,mapCountry:state.country??'',mapMatches:state.onlyMatches,mapView:state.view,mapCluster:state.cluster,mapYear:state.year}))url.searchParams.set(key,value);
    history.replaceState(null,'',url);
  }
  function metric(){return state.metric==='adult'&&state.question!=='noSchool'?'outcome':state.metric;}
  function valueLabel(row){
    if(row.noPair)return 'No matched estimate';
    return row.value==null?'No value reported':`${f(row.value)}% ${indicator().description}`;
  }
  function indicator(){return mapIndicators[metric()==='outcome'?state.question:metric()];}
  function metricName(){return indicator().name;}
  function readout(r){
    if(r.noPair)return `${r.name} · No matched spending and outcome observations`;
    return `${r.name} · ${valueLabel(r)} · ${r.state==='below'?'Below at least one cutoff · ':r.state==='missing'?'No value for this measure · ':''}${getOptions().basis==='notebook'?'Saved notebook averages; reporting years unavailable':metric()==='adult'?`${r.adultYears.length} context ${r.adultYears.length===1?'year':'years'}: ${r.adultYears.join(', ')||'none reported'}`:`${r.n} matched ${r.n===1?'year':'years'}: ${r.years.join(', ')}`}`;
  }
  function rowFill(r){return !r?'#d4dce2':r.state==='below'?'#fff0c8':r.state==='missing'?'url(#map-missing-pattern)':mapColor(r.value,metric());}
  function render(){
    syncViewControls();
    if(state.view==='regions')return renderRegions();
    const options=getOptions(),data=getData();
    const context=mapData(data,notebook,options,{...state,metric:metric()});
    rowsById=new Map(context.rows.map(row=>[row.id,row]));
    if(options.basis==='api'){
      for(const country of data.countries){
        if((state.region==='all'||country.regionId===state.region)&&!rowsById.has(country.id)){
          rowsById.set(country.id,{...country,x:null,y:null,adult:null,value:null,state:'missing',noPair:true});
        }
      }
    }
    const selectedId=state.country;
    host.replaceChildren(popup);
    $('map-question').value=state.question;$('map-region').value=state.region;$('map-matches').checked=state.onlyMatches;
    $('map-metric').innerHTML=`<option value="outcome">${mapIndicators[state.question].name}</option><option value="spending">${mapIndicators.spending.name}</option>${state.question==='noSchool'?`<option value="adult">${mapIndicators.adult.name}</option>`:''}`;
    $('map-metric').value=metric();
    $('map-threshold-controls').hidden=state.question!=='noSchool';
    $('map-spending').value=options.spending;$('map-schooling').value=options.noSchool;
    $('map-spending-value').textContent=f(options.spending,options.spending%1?1:0);$('map-schooling-value').textContent=f(options.noSchool,0);
    const groupTitles = {
      youth: options.basis === 'notebook' ? 'The five youth-literacy leaders' : 'Countries reporting youth literacy',
      adult: options.basis === 'notebook' ? 'The ten lowest adult-literacy averages' : 'Countries reporting adult literacy',
      noSchool: options.basis === 'notebook' ? 'Where spending and missed schooling overlap' : 'Education spending and access to schooling'
    };
    $('map-heading').textContent = groupTitles[state.question];
    $('map-source').textContent=options.basis==='notebook'?`${context.total} countries in the original notebook result. Each indicator is averaged over its available years.`:`${data.sessionLive?'Live World Bank API':'Saved World Bank API snapshot'} · ${context.total} eligible countries · Same-year pairs in 2000–2025 · Extract ${data.retrievedAt.slice(0,10)}`;
    const base=world.features.map(feature=>{
      const row=rowsById.get(feature.id),active=row&&row.id===selectedId;
      const description=row?readout(row):`${feature.name} · Outside this result or selected region; no value is assigned.`;
      return `<path d="${feature.path}" fill="${rowFill(row)}" fill-rule="evenodd" class="map-country-shape ${row?'map-interactive':''} ${active?'map-selected':''}" ${row?`data-map-country="${row.id}" role="button" tabindex="0" aria-pressed="${Boolean(active)}" aria-label="${esc(description)}"`:''}></path>`;
    }).join('');
    const markers=world.locators.filter(p=>rowsById.has(p.id)).map(point=>{
      const row=rowsById.get(point.id),active=row.id===selectedId,description=`${readout(row)} · Capital locator: ${point.capital||point.name}`;
      return `<g class="map-interactive" data-map-country="${row.id}" role="button" tabindex="0" aria-pressed="${active}" aria-label="${esc(description)}"><circle data-marker-hit cx="${point.point[0]}" cy="${point.point[1]}" r="12" fill="transparent"/><circle data-map-marker class="map-marker ${active?'map-marker-selected':''}" cx="${point.point[0]}" cy="${point.point[1]}" r="${active?7:5}" fill="${rowFill(row)}"/></g>`;
    }).join('');
    const selectedRow=rowsById.get(selectedId),selectedLocation=world.features.find(p=>p.id===selectedId)??world.locators.find(p=>p.id===selectedId);
    const label=selectedRow&&selectedLocation?`<text x="${selectedLocation.point[0]}" y="${selectedLocation.point[1]-10/(1000/view[2])}" data-map-label fill="#002244" stroke="#ffffff" stroke-width="3" paint-order="stroke" text-anchor="middle" font-size="${13/(1000/view[2])}" font-family="Arial, Helvetica, sans-serif" font-weight="700" pointer-events="none">${selectedId}</text>`:'';
    host.insertAdjacentHTML('afterbegin',`<svg viewBox="${view.join(' ')}" role="group" aria-label="Interactive Equal Earth world map. Colors show ${esc(metricName().toLowerCase())}. Gray means outside the selected result or region. Use country buttons or the country finder; navigation buttons zoom and pan."><defs><pattern id="map-missing-pattern" patternUnits="userSpaceOnUse" width="5" height="5"><rect width="5" height="5" fill="#f8fafc"/><path d="M0 5L5 0" stroke="#8496a4" stroke-width="1"/></pattern></defs><rect class="map-ocean" x="0" y="0" width="1000" height="520"/>${base}${markers}${label}</svg>`);
    updateView();renderLegend();renderCountries();renderDetail();
  }
  // ---- Regional patterns view: every country with a Barro–Lee estimate, no spending pairing ----
  function syncViewControls(){
    const regions=state.view==='regions';
    document.querySelectorAll('[data-map-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mapView===state.view)));
    $('map-region-controls').hidden=!regions;
    $('map-cluster-card').hidden=!regions;
    document.querySelector('.map-settings').hidden=regions;
    $('map-live-controls').hidden=regions;
    if(!regions)return;
    $('map-clusters').innerHTML=[{id:'all',short:'All five'},...CLUSTERS].map(c=>`<button type="button" data-map-cluster="${c.id}" aria-pressed="${state.cluster===c.id}">${esc(c.short)}</button>`).join('');
    $('map-years').innerHTML=`<span>Estimate year</span>${SCHOOLING_YEARS.map(y=>`<button type="button" data-map-year="${y}" aria-pressed="${state.year===y}">${y}</button>`).join('')}`;
  }
  function clusterView(){
    const bounds=[...clusterIds(state.cluster)].map(id=>world.features.find(f=>f.id===id)?.focusBounds).filter(Boolean);
    if(!bounds.length)return [...WORLD_VIEW];
    const b=[Math.min(...bounds.map(v=>v[0])),Math.min(...bounds.map(v=>v[1])),Math.max(...bounds.map(v=>v[2])),Math.max(...bounds.map(v=>v[3]))];
    const width=Math.max(160,(b[2]-b[0])*1.25,(b[3]-b[1])*1.25/.52);
    return clampMapView([(b[0]+b[2]-width)/2,(b[1]+b[3]-width*.52)/2,width]);
  }
  function regionMembership(id){
    return CLUSTERS.filter(c=>c.members.includes(id)).map(c=>c.title);
  }
  function updateRegionPopup(row,point){
    const [left,topEdge,width,height]=frameView(view);
    const x=point?(point[0]-left)/width:-1,y=point?(point[1]-topEdge)/height:-1;
    popup.hidden=!row||x<0||x>1||y<0||y>1;
    if(popup.hidden)return;
    $('map-popup-name').textContent=row.name;
    $('map-popup-value').textContent=row.value==null?`No Barro–Lee estimate for ${state.year}`:`${f(row.value)}% of people age 15+ had no formal schooling in ${state.year}`;
    const trend=row.start!=null&&row.end!=null?`1990: ${f(row.start,1)}% → 2010: ${f(row.end,1)}%`:'No 1990–2010 trend in this extract';
    const member=regionMembership(row.id);
    $('map-popup-scope').textContent=`${trend}${member.length?` · ${member.join(', ')}`:''}`;
    const half=popup.offsetWidth/2+6;
    popup.style.left=`${Math.min(host.clientWidth-half,Math.max(half,x*host.clientWidth))}px`;
    const top=y*host.clientHeight;
    popup.classList.toggle('map-popup-below',top<popup.offsetHeight+18);
    popup.style.top=`${top}px`;
  }
  function regionDescription(row,name){
    if(!row)return `${name} · No Barro–Lee estimate in this extract`;
    const member=regionMembership(row.id);
    return `${row.name} · ${row.value==null?`No estimate for ${state.year}`:`${f(row.value)}% with no formal schooling in ${state.year}`}${member.length?` · Part of ${member.join(', ')}`:''}`;
  }
  function renderRegions(){
    const data=getData(),values=regionalValues(data,state.year),highlighted=clusterIds(state.cluster),focused=state.cluster!=='all';
    rowsById=new Map();
    for(const feature of world.features)if(feature.id)rowsById.set(feature.id,values.get(feature.id)??{id:feature.id,name:feature.name,value:null,start:null,end:null});
    for(const point of world.locators)if(values.has(point.id))rowsById.set(point.id,values.get(point.id));
    host.replaceChildren(popup);
    const fill=row=>row?.value==null?'url(#map-missing-pattern)':mapColor(row.value);
    const base=world.features.map(feature=>{
      const row=rowsById.get(feature.id),selected=feature.id&&feature.id===state.country;
      const dim=focused&&!highlighted.has(feature.id);
      return `<path d="${feature.path}" fill="${fill(row)}" fill-rule="evenodd" class="map-country-shape ${feature.id?'map-interactive':''} ${dim?'map-cluster-dim':''} ${selected?'map-selected':''}" ${feature.id?`data-map-country="${feature.id}" role="button" tabindex="0" aria-pressed="${Boolean(selected)}" aria-label="${esc(regionDescription(values.get(feature.id),feature.name))}"`:''}></path>`;
    }).join('');
    // Outlines go on top so neighboring fills cannot cover them.
    const outlines=world.features.filter(f=>highlighted.has(f.id)).map(feature=>`<path d="${feature.path}" fill="none" class="map-cluster-outline ${values.get(feature.id)?.value==null?'map-cluster-outline-missing':''}" pointer-events="none"></path>`).join('');
    const markers=world.locators.filter(p=>values.has(p.id)&&!world.features.some(f=>f.id===p.id)).map(point=>{
      const row=values.get(point.id);
      return `<g class="map-interactive ${focused&&!highlighted.has(point.id)?'map-cluster-dim':''}" data-map-country="${row.id}" role="button" tabindex="0" aria-label="${esc(regionDescription(row,row.name))}"><circle data-marker-hit cx="${point.point[0]}" cy="${point.point[1]}" r="12" fill="transparent"/><circle data-map-marker class="map-marker" cx="${point.point[0]}" cy="${point.point[1]}" r="5" fill="${fill(row)}"/></g>`;
    }).join('');
    const reported=[...values.values()].filter(r=>r.value!=null).length;
    $('map-heading').textContent='Where missed schooling clusters';
    $('map-source').textContent=`Barro–Lee estimates via the World Bank · ${reported} countries with a ${state.year} estimate · Every estimate is shown, including countries without a matched spending year · Extract ${data.retrievedAt.slice(0,10)}`;
    host.insertAdjacentHTML('afterbegin',`<svg viewBox="${view.join(' ')}" role="group" aria-label="Equal Earth world map. Colors show the share of people age 15 and older with no formal schooling in ${state.year}. Thick orange outlines mark the highlighted regional cluster; dashed outlines mark cluster countries with no estimate."><defs><pattern id="map-missing-pattern" patternUnits="userSpaceOnUse" width="5" height="5"><rect width="5" height="5" fill="#f8fafc"/><path d="M0 5L5 0" stroke="#8496a4" stroke-width="1"/></pattern></defs><rect class="map-ocean" x="0" y="0" width="1000" height="520"/>${base}${outlines}${markers}</svg>`);
    updateView();
    $('map-legend').innerHTML=`<span class="map-legend-title">People age 15+ with no formal schooling, ${state.year} (%) · Higher values are darker</span>${[0,20,40,60,80].map((n,i)=>`<span><i style="background:${MAP_COLORS[i]}"></i>${n}${i===4?'–100':`–<${n+20}`}</span>`).join('')}<span><i class="map-missing"></i>No Barro–Lee estimate</span><span><i class="map-outline-swatch"></i>Highlighted cluster</span><span><i class="map-outline-swatch map-outline-swatch-missing"></i>Cluster country, no estimate</span>`;
    renderClusterCard(data);
  }
  function countryButtons(rows){
    return rows.map(r=>`<button type="button" class="map-cluster-country" data-map-pick="${r.id}">${esc(r.name)} <b>${r.value==null?'—':f(r.value,1)+'%'}</b></button>`).join('');
  }
  function renderClusterCard(data){
    const card=$('map-cluster-card');
    if(state.cluster==='all'){
      const rows=CLUSTERS.map(c=>({c,s:clusterSummary(data,c,state.year)}));
      card.innerHTML=`<p class="eyebrow">Five regional patterns · ${state.year}</p><h3>Missed schooling is concentrated, not scattered</h3><p>${esc(CLUSTER_CONTEXT.all)}</p><ul class="map-cluster-list">${rows.map(({c,s})=>`<li><button type="button" class="text-button" data-map-cluster="${c.id}">${esc(c.title)}</button><span>${s.reported.length===1?`${f(s.median,1)}%`:`median ${f(s.median,1)}% · range ${f(s.min,1)}–${f(s.max,1)}%`}</span></li>`).join('')}</ul><p class="chart-note">Medians use the ${state.year} estimate of each outlined country that has one. Select a cluster to zoom in and read its context.</p>`;
      return;
    }
    const cluster=CLUSTERS.find(c=>c.id===state.cluster),s=clusterSummary(data,cluster,state.year),ctx=CLUSTER_CONTEXT[cluster.id];
    const stat=s.reported.length===1?`${f(s.median,1)}%`:`${f(s.median,1)}%`;
    card.innerHTML=`<p class="eyebrow">Regional pattern · ${state.year}</p><h3>${esc(cluster.title)}</h3>
      <div class="country-values"><div><span>${stat}</span><small>${s.reported.length===1?`of people age 15+ in ${esc(s.reported[0].name)} had no formal schooling`:`median share with no formal schooling across ${s.reported.length} countries`}</small></div><div><span>${f(s.start,1)}% → ${f(s.end,1)}%</span><small>average share, 1990 to 2010</small></div>${s.contrast.length?`<div><span>${f(s.contrastMedian,1)}%</span><small>median for the nearby comparison countries</small></div>`:''}</div>
      ${ctx.map(p=>`<p>${p}</p>`).join('')}
      <p class="map-cluster-caption">Outlined countries, highest share first</p><div class="map-cluster-countries">${countryButtons(s.reported)}${s.missing.map(m=>`<button type="button" class="map-cluster-country map-cluster-country-missing" data-map-pick="${m.id}">${esc(m.name)} <b>no estimate</b></button>`).join('')}</div>
      ${s.contrast.length?`<p class="map-cluster-caption">Nearby for comparison</p><div class="map-cluster-countries">${countryButtons(s.contrast)}</div>`:''}`;
  }
  function renderLegend(){
    const breaks=metric()==='spending'?[0,2,4,6,8]:[0,20,40,60,80];
    $('map-legend').innerHTML=`<span class="map-legend-title">${metricName()} (%) · Higher values are darker</span>${breaks.map((n,i)=>`<span><i style="background:${MAP_COLORS[i]}"></i>${n}${i===4?(metric()==='spending'?'+':'–100'):`–<${breaks[i+1]}`}</span>`).join('')}<span><i class="map-neutral"></i>Outside result / region</span>${state.question==='noSchool'&&state.onlyMatches?'<span><i class="map-below"></i>Below cutoff</span>':''}${getOptions().basis==='api'?'<span><i class="map-missing"></i>No value or no matched years</span>':''}`;
  }
  function renderCountries(){
    const search=$('map-search').value.trim().toLowerCase();
    const rows=[...rowsById.values()].filter(r=>`${r.name} ${r.id}`.toLowerCase().includes(search)).sort((a,b)=>a.name.localeCompare(b.name));
    $('map-country').innerHTML=`<option value="">${rows.length?'Choose a country…':'No countries in this search / region'}</option>`+rows.map(r=>`<option value="${r.id}">${esc(r.name)} · ${r.noPair?'No matched estimate':r.value==null?'No value reported':f(r.value)}${r.state==='below'?' · Below cutoff':''}</option>`).join('');
    $('map-country').value=rows.some(r=>r.id===state.country)?state.country:'';
  }
  function renderDetail(){
    const row=rowsById.get(state.country),located=locatedMapRows(world,row?[row]:[]);
    $('map-focus').disabled=!row||Boolean(located.unlocated.length);
    if(!row){$('map-country-detail').innerHTML='<p class="empty">Choose a country in this result and region to inspect its values.</p>';return;}
    if(row.noPair){
      $('map-country-detail').innerHTML=`<h3>${esc(row.name)}</h3><p>No matched spending and outcome observations in 2000–2025.</p>`;
      return;
    }
    const scope=getOptions().basis==='notebook'?'Saved notebook averages. Reporting-year ranges were not saved.':`Matched reporting years: ${row.years.join(', ')}. Values average the same years for spending and the outcome.`;
    const primary=metric()==='outcome'?state.question:metric();
    const indicators=[['spending',row.x],[state.question,row.y]];
    if(state.question==='noSchool')indicators.push(['adult',row.adult]);
    const secondary=indicators.filter(([key])=>key!==primary).map(([key,value])=>
      `<div><span>${value==null?'No value reported':f(value)+'%'}</span><small>${value==null?mapIndicators[key].name:mapIndicators[key].description}</small></div>`
    ).join('');
    let context='';
    if(state.question==='noSchool'){
      const years=getOptions().basis==='api' && row.adultYears.length
        ? `Adult literacy reporting years: ${row.adultYears.join(', ')}. `:'';
      context=`<p class="chart-note">${years}${row.qualifies?'Above both current cutoffs.':'Below at least one current cutoff.'}</p>`;
    }
    $('map-country-detail').innerHTML=`<p class="eyebrow">Selected country / ${row.id}</p><h3>${esc(row.name)}</h3><p class="map-selection-region">${esc(row.region)}</p><p class="map-value-number">${row.value==null?'No value reported':`${f(row.value)}%`}</p><p class="map-value-label">${row.value==null?metricName():indicator().description}</p><div class="country-values">${secondary}</div>${context}<p class="chart-note">${esc(scope)}</p>${located.points.length?'<p class="chart-note">Circle position: World Bank capital coordinates. The country’s outline is absent at this map scale.</p>':''}${located.unlocated.length?'<p class="chart-note map-unlocated">No location available in this basemap. Country values remain available here.</p>':''}`;
  }
  function updateView(){
    const svg=host.querySelector('svg');if(!svg)return;
    const frame=frameView(view);
    svg.setAttribute('viewBox',frame.join(' '));
    const zoom=1000/view[2],pixelScale=frame[2]*zoom/host.clientWidth;$('map-zoom').textContent=`${f(zoom,1)}×`;
    document.querySelector('[data-map-action="zoom-in"]').disabled=zoom>=8;
    document.querySelector('[data-map-action="zoom-out"]').disabled=zoom<=1;
    for(const direction of ['north','south','east','west'])document.querySelector(`[data-map-action="${direction}"]`).disabled=zoom<=1;
    for(const circle of svg.querySelectorAll('[data-map-marker]'))circle.setAttribute('r',(circle.classList.contains('map-marker-selected')?7:5)*pixelScale/zoom);
    for(const circle of svg.querySelectorAll('[data-marker-hit]'))circle.setAttribute('r',12*pixelScale/zoom);
    updatePopup();
    const label=svg.querySelector('[data-map-label]');
    if(label){label.setAttribute('font-size',12*pixelScale/zoom);const point=(world.features.find(p=>p.id===state.country)??world.locators.find(p=>p.id===state.country))?.point;if(point)label.setAttribute('y',point[1]-11*pixelScale/zoom);}
  }
  function choose(id,showPopup=false,keyboard=false){
    if(id&&!rowsById.has(id))return;
    state.country=id||null;
    popupCountry=showPopup?id:null;
    persist();
    if(state.view==='regions'){render();if(keyboard)host.querySelector(`[data-map-country="${id}"]`)?.focus({preventScroll:true});return;}
    if(id&&!rowsById.get(id).noPair)onSelect(state.question,id);
    else render();
    if(keyboard)host.querySelector(`[data-map-country="${id}"]`)?.focus({preventScroll:true});
  }
  host.addEventListener('click',event=>{
    if(event.target.closest('#map-popup'))return;
    if(suppressClick){suppressClick=false;return;}
    const country=event.target.closest('[data-map-country]');
    if(country)choose(country.dataset.mapCountry,true);
    else {popupCountry=null;updatePopup();}
  });
  host.addEventListener('keydown',event=>{
    const country=event.target.closest('[data-map-country]');
    if(country&&['Enter',' '].includes(event.key)){event.preventDefault();choose(country.dataset.mapCountry,true,true);}
    if(event.key==='Escape'&&!popup.hidden)$('map-popup-close').click();
  });
  let pinch=null,trackpadGesture=null;
  host.addEventListener('pointerdown',event=>{if(pinch)return;suppressClick=false;if(event.button!==0||event.target.closest('#map-popup'))return;drag={x:event.clientX,y:event.clientY,view:[...view],pointer:event.pointerId,svg:host.querySelector('svg'),moving:false};});
  host.addEventListener('pointermove',event=>{
    if(!drag||event.pointerId!==drag.pointer)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(!drag.moving&&Math.hypot(dx,dy)<5)return;
    if(!drag.moving){drag.moving=true;drag.svg.setPointerCapture(event.pointerId);drag.svg.classList.add('is-panning');}
    const rect=drag.svg.getBoundingClientRect(),frame=frameView(drag.view);view=clampMapView([drag.view[0]-dx/rect.width*frame[2],drag.view[1]-dy/rect.height*frame[3],drag.view[2]]);updateView();
  });
  function endDrag(){if(!drag)return;suppressClick=drag.moving;drag.svg.classList.remove('is-panning');if(drag.svg.hasPointerCapture(drag.pointer))drag.svg.releasePointerCapture(drag.pointer);drag=null;}
  host.addEventListener('pointerup',endDrag);host.addEventListener('pointercancel',endDrag);host.addEventListener('pointerleave',()=>{if(drag&&!drag.moving)drag=null;});
  function mapAnchor(clientX,clientY){
    const rect=host.querySelector('svg').getBoundingClientRect();
    const frame=frameView(view);
    return Number.isFinite(clientX)&&Number.isFinite(clientY)
      ? [.5+((clientX-rect.left)/rect.width-.5)*frame[2]/view[2],.5+((clientY-rect.top)/rect.height-.5)*frame[3]/view[3]]
      : [.5,.5];
  }
  function trackpadZoom(event){
    // Chromium and Firefox expose trackpad pinch as a Ctrl-modified wheel event.
    if(!event.ctrlKey||!host.querySelector('svg'))return;
    event.preventDefault();
    if(trackpadGesture)return;
    const scale=event.deltaMode===1?16:event.deltaMode===2?host.clientHeight:1;
    view=zoomMapView(view,Math.exp(-event.deltaY*scale*.01),mapAnchor(event.clientX,event.clientY));
    updateView();
  }
  host.addEventListener('wheel',trackpadZoom,{passive:false});

  function touchGeometry(touches){
    const [first,second]=touches;
    return {
      distance:Math.max(1,Math.hypot(second.clientX-first.clientX,second.clientY-first.clientY)),
      anchor:mapAnchor((first.clientX+second.clientX)/2,(first.clientY+second.clientY)/2)
    };
  }
  host.addEventListener('touchstart',event=>{
    if(event.touches.length!==2||!host.querySelector('svg')||event.target.closest('#map-popup'))return;
    event.preventDefault();
    endDrag();
    suppressClick=true;
    pinch={view:[...view],...touchGeometry(event.touches)};
  },{passive:false});
  host.addEventListener('touchmove',event=>{
    if(!pinch||event.touches.length!==2)return;
    event.preventDefault();
    const {distance,anchor}=touchGeometry(event.touches);
    view=zoomMapView(pinch.view,distance/pinch.distance,pinch.anchor,anchor);
    updateView();
  },{passive:false});
  for(const type of ['touchend','touchcancel']){
    host.addEventListener(type,event=>{if(event.touches.length<2)pinch=null;});
  }

  // Safari on macOS sends gesture events for trackpad pinches.
  host.addEventListener('gesturestart',event=>{
    if(pinch||!host.querySelector('svg'))return;
    event.preventDefault();
    trackpadGesture={view:[...view],anchor:mapAnchor(event.clientX,event.clientY)};
  },{passive:false});
  host.addEventListener('gesturechange',event=>{
    if(!trackpadGesture)return;
    event.preventDefault();
    view=zoomMapView(trackpadGesture.view,event.scale,trackpadGesture.anchor);
    updateView();
  },{passive:false});
  host.addEventListener('gestureend',()=>{trackpadGesture=null;});

  document.querySelectorAll('[data-map-action]').forEach(button=>button.addEventListener('click',()=>{
    const action=button.dataset.mapAction;
    if(action==='reset')view=[...WORLD_VIEW];else if(action==='zoom-in'||action==='zoom-out')view=zoomMapView(view,action==='zoom-in'?1.6:1/1.6);
    else view=clampMapView([view[0]+(action==='east'?1:action==='west'?-1:0)*view[2]*.22,view[1]+(action==='south'?1:action==='north'?-1:0)*view[3]*.22,view[2]]);
    updateView();
  }));
  document.querySelectorAll('[data-map-view]').forEach(button=>button.addEventListener('click',()=>{
    if(state.view===button.dataset.mapView)return;
    state.view=button.dataset.mapView;popupCountry=null;
    view=state.view==='regions'?clusterView():[...WORLD_VIEW];
    persist();render();
  }));
  $('map-figure-controls').addEventListener('click',event=>{
    const cluster=event.target.closest('[data-map-cluster]'),year=event.target.closest('[data-map-year]');
    if(cluster){state.cluster=cluster.dataset.mapCluster;popupCountry=null;view=clusterView();persist();render();}
    if(year){state.year=Number(year.dataset.mapYear);persist();render();}
  });
  $('map-cluster-card').addEventListener('click',event=>{
    const cluster=event.target.closest('[data-map-cluster]'),pick=event.target.closest('[data-map-pick]');
    if(cluster){state.cluster=cluster.dataset.mapCluster;popupCountry=null;view=clusterView();persist();render();}
    if(pick){choose(pick.dataset.mapPick,true);}
  });
  document.querySelectorAll('[data-show-cluster]').forEach(button=>button.addEventListener('click',()=>{
    state.view='regions';state.cluster=button.dataset.showCluster;popupCountry=null;view=clusterView();persist();render();
    $('map-heading').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
  }));
  $('map-question').addEventListener('change',()=>{state.question=$('map-question').value;render();persist();});
  $('map-metric').addEventListener('change',()=>{state.metric=$('map-metric').value;persist();render();});
  $('map-region').addEventListener('change',()=>{state.region=$('map-region').value;render();persist();});
  $('map-matches').addEventListener('change',()=>{state.onlyMatches=$('map-matches').checked;persist();render();});
  $('map-search').addEventListener('input',renderCountries);$('map-country').addEventListener('change',()=>choose($('map-country').value));
  for(const id of ['map-spending','map-schooling'])$(id).addEventListener('input',()=>onThresholds(Number($('map-spending').value),Number($('map-schooling').value)));
  $('map-focus').addEventListener('click',()=>{view=countryMapView(world,state.country);popupCountry=state.country;updateView();host.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});host.querySelector(`[data-map-country="${state.country}"]`)?.focus({preventScroll:true});});
  return {
    render,
    selectChapter(question,id){
      if(state.question!==question)return;
      state.country=id;
      if(popupCountry!==id)popupCountry=null;
      persist();
    },
    initial:state,
    restore(){state={...readMapOptions(location.search,getData()),...readRegionOptions(location.search)};popupCountry=null;view=state.view==='regions'?clusterView():[...WORLD_VIEW];return state;}
  };
}

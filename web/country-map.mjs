import {MAP_COLORS,WORLD_VIEW,readMapOptions,mapColor,mapData,locatedMapRows,clampMapView,zoomMapView,countryMapView} from './map-model.mjs?v=map-pinch';

const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const f=(v,n=2)=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n}):'—';
const mapIndicators = {
  youth: {name:'Literacy among people age 15–24', description:'of people age 15–24 could read and write'},
  adult: {name:'Literacy among people age 15+', description:'of people age 15+ could read and write'},
  noSchool: {name:'People age 15+ with no formal schooling', description:'of people age 15+ had no formal schooling'},
  spending: {name:'Government education spending as a share of GDP', description:'of GDP went to government spending on education'}
};

export function createCountryMap({world,getData,getOptions,notebook,onSelect,onInspect,onThresholds}) {
  let state=readMapOptions(location.search,getData()),view=[...WORLD_VIEW],context, popupCountry=null, rowsById=new Map(),drag=null,suppressClick=false;
  const host=$('country-map');
  const popup=$('map-popup');
  const locations=new Map([...world.locators,...world.features.filter(feature=>feature.id)].map(place=>[place.id,place]));
  $('map-popup-close').addEventListener('click',()=>{
    const id=popupCountry;
    popupCountry=null;
    updatePopup();
    host.querySelector(`[data-map-country="${id}"]`)?.focus({preventScroll:true});
  });
  function updatePopup(){
    const row=rowsById.get(popupCountry),point=locations.get(popupCountry)?.point;
    const x=point?(point[0]-view[0])/view[2]:-1,y=point?(point[1]-view[1])/view[3]:-1;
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
    for(const [key,value] of Object.entries({mapQuestion:state.question,mapMetric:state.metric,mapRegion:state.region,mapCountry:state.country??'',mapMatches:state.onlyMatches}))url.searchParams.set(key,value);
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
    const options=getOptions(),data=getData();
    context=mapData(data,notebook,options,{...state,metric:metric()});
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
    const located=locatedMapRows(world,context.colored);
    const withoutPairs=[...rowsById.values()].filter(row=>row.noPair).length;
    $('map-coverage').textContent=`${context.colored.length} colored countries in this region/result: ${located.polygons.length} outlines and ${located.points.length} capital ${located.points.length===1?'locator':'locators'}.${withoutPairs?` ${withoutPairs} have no matched years.`:''}${context.missing.length?` ${context.missing.length} lack this measure.`:''}${context.below.length?` ${context.below.length} are muted below a cutoff.`:''}${located.unlocated.length?` ${located.unlocated.length} have no map location and remain available in the country finder.`:''}`;
    $('map-scope-note').textContent=options.basis==='notebook'?`This map contains the notebook’s saved ${state.question==='youth'?'five youth-literacy leaders':state.question==='adult'?'ten lowest adult-literacy results':'35 original spending/no-schooling matches'}. Gray countries are outside this result or region, not zero. The full 192/194-group correlation inputs were not saved. ${state.question==='noSchool'?'Lowering cutoffs cannot add countries omitted from the original query; experiments use rounded saved averages.':''}`:`Only countries with a spending–${{youth:'youth literacy',adult:'adult literacy',noSchool:'schooling attainment'}[state.question]} same-year pair in 2000–2025 are included. Color compares their country averages; reporting years can differ between countries. ${state.question==='noSchool'?'No-schooling observations end in 2010; adult literacy is optional context from those matched years.':''} Hatching marks countries with no matched years or no value for the selected measure. Gray areas are outside the region or country catalog.`;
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
    $('map-focus').disabled=!row||Boolean(located.unlocated.length);$('map-history').disabled=!row;
    if(!row){$('map-country-detail').innerHTML='<p class="empty">Choose a country in this result and region to inspect its values.</p>';return;}
    if(row.noPair){
      $('map-country-detail').innerHTML=`<h3>${esc(row.name)}</h3><p>No matched spending and outcome observations in 2000–2025. Individual series may still have observations in the API history.</p>`;
      $('map-history').textContent=`Compare ${row.name} with API history →`;
      return;
    }
    const scope=getOptions().basis==='notebook'?'Saved notebook averages. Reporting-year ranges were not saved.':`Matched reporting years: ${row.years.join(', ')}. Values average the same years for spending and the outcome.`;
    $('map-country-detail').innerHTML=`<p class="eyebrow">Selected country / ${row.id}</p><h3>${esc(row.name)}</h3><p class="map-selection-region">${esc(row.region)}</p><p class="map-value-number">${row.value==null?'No value reported':`${f(row.value)}%`}</p><p class="map-value-label">${row.value==null?metricName():indicator().description}</p><div class="country-values"><div><span>${f(row.x)}%</span><small>${mapIndicators.spending.description}</small></div><div><span>${f(row.y)}%</span><small>${mapIndicators[state.question].description}</small></div></div>${state.question==='noSchool'?`<p class="chart-note">Adult literacy context: ${row.adult==null?'No value reported':`${f(row.adult)}%`}${getOptions().basis==='api'&&row.adultYears.length?` · ${row.adultYears.join(', ')}`:''}. ${row.qualifies?'Above both current cutoffs.':'Below at least one current cutoff.'}</p>`:''}<p class="chart-note">${esc(scope)}</p>${located.points.length?'<p class="chart-note">Circle position: World Bank capital coordinates. The country’s outline is absent at this map scale.</p>':''}${located.unlocated.length?'<p class="chart-note map-unlocated">No location available in this basemap. Country values remain available here.</p>':''}`;
    $('map-history').textContent=`Compare ${row.name} with API history →`;
  }
  function updateView(){
    const svg=host.querySelector('svg');if(!svg)return;
    svg.setAttribute('viewBox',view.join(' '));
    const zoom=1000/view[2],pixelScale=1000/Math.max(250,host.clientWidth);$('map-zoom').textContent=`${f(zoom,1)}×`;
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
    const rect=drag.svg.getBoundingClientRect();view=clampMapView([drag.view[0]-dx/rect.width*drag.view[2],drag.view[1]-dy/rect.height*drag.view[3],drag.view[2]]);updateView();
  });
  function endDrag(){if(!drag)return;suppressClick=drag.moving;drag.svg.classList.remove('is-panning');if(drag.svg.hasPointerCapture(drag.pointer))drag.svg.releasePointerCapture(drag.pointer);drag=null;}
  host.addEventListener('pointerup',endDrag);host.addEventListener('pointercancel',endDrag);host.addEventListener('pointerleave',()=>{if(drag&&!drag.moving)drag=null;});
  function mapAnchor(clientX,clientY){
    const rect=host.querySelector('svg').getBoundingClientRect();
    return Number.isFinite(clientX)&&Number.isFinite(clientY)
      ? [(clientX-rect.left)/rect.width,(clientY-rect.top)/rect.height]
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
  $('map-question').addEventListener('change',()=>{state.question=$('map-question').value;render();persist();});
  $('map-metric').addEventListener('change',()=>{state.metric=$('map-metric').value;persist();render();});
  $('map-region').addEventListener('change',()=>{state.region=$('map-region').value;render();persist();});
  $('map-matches').addEventListener('change',()=>{state.onlyMatches=$('map-matches').checked;persist();render();});
  $('map-search').addEventListener('input',renderCountries);$('map-country').addEventListener('change',()=>choose($('map-country').value));
  for(const id of ['map-spending','map-schooling'])$(id).addEventListener('input',()=>onThresholds(Number($('map-spending').value),Number($('map-schooling').value)));
  $('map-focus').addEventListener('click',()=>{view=countryMapView(world,state.country);popupCountry=state.country;updateView();host.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});host.querySelector(`[data-map-country="${state.country}"]`)?.focus({preventScroll:true});});
  $('map-history').addEventListener('click',()=>{if(rowsById.has(state.country))onInspect(state.question,state.country,getOptions(),true);});
  return {
    render,
    selectChapter(question,id){
      if(state.question!==question)return;
      state.country=id;
      if(popupCountry!==id)popupCountry=null;
      persist();
    },
    initial:state,
    restore(){state=readMapOptions(location.search,getData());popupCountry=null;view=[...WORLD_VIEW];return state;}
  };
}

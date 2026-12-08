import {indexMetric, leastSquares, trajectories, TRAJECTORIES} from './analysis.mjs?v=trajectories';
import {readStoryOptions,storyResult,matrixRows,savedRowsCSV} from './notebook-model.mjs?v=schooling-groups';
import {createCountryMap} from './country-map.mjs?v=full-map-frame';

const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const f=(v,n=2)=>v===null||v===undefined?'—':Number(v).toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n});
const avg=rows=>rows.reduce((sum,r)=>sum+r.x,0)/rows.length;
const label={youth:'Youth literacy',adult:'Adult literacy',noSchool:'No schooling'};
const text=(x,y,value,attr='')=>`<text x="${x}" y="${y}" fill="#4f6273" font-family="Arial, Helvetica, sans-serif" font-size="11" ${attr}>${esc(value)}</text>`;
function download(name,content){const url=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}

export function createStory({getData,notebook,world}) {
  let countryMap;
  let youthGroupSelected=false;
  let options=readStoryOptions(location.search);
  const selected={youth:'UZB',adult:'SOM',noSchool:'YEM'};
  const results={};
  function persist(){
    const url=new URL(location.href);
    for(const [key,value] of Object.entries({basis:options.basis,storySpending:options.spending,storySchooling:options.noSchool,storySort:options.sort}))url.searchParams.set(key,value);
    history.replaceState(null,'',url);
  }
  function pointLabel(r,q){return `${r.name} · Spending ${f(r.x)}% GDP · ${label[q]} ${f(r.y)}%${q==='noSchool'?` · Adult literacy ${r.adult==null?'not reported':`${f(r.adult)}%`}`:''} · ${options.basis==='notebook'?'Saved notebook averages; reporting years unavailable':`Matched years: ${r.years.join(', ')}`}`;}
  function render(){
    const data=getData(),archived=options.basis==='notebook';
    document.querySelectorAll('[data-basis]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.basis===options.basis)));
    $('story-youth-chart-title').textContent=archived?'How the five leaders compare':'Youth literacy & spending across countries';
    const youth=storyResult(data,notebook,'youth',options),adult=storyResult(data,notebook,'adult',options);
    for(const q of ['youth','adult','noSchool']){
      const result=q==='youth'?youth:q==='adult'?adult:storyResult(data,notebook,q,options);
      results[q]=result;
      if(!(q==='adult'?result.featured:result.rows).some(r=>r.id===selected[q]))selected[q]=result.featured[0]?.id??result.rows[0]?.id;
      const r=result.rows.find(r=>r.id===selected[q]);
      if(q==='adult' || (q==='youth' && !youthGroupSelected)){
        const ages=q==='adult'?'15+':'15–24';
        const region=r && data.countries.find(country=>country.id===r.id)?.region;
        $(`story-${q}-readout`).innerHTML=r?`
          <p class="eyebrow">Selected country / ${esc(r.id)}</p>
          <h3>${esc(r.name)}</h3><p class="map-selection-region">${esc(region??'Region unavailable')}</p>
          <p class="map-value-number">${f(r.y)}%</p><p class="map-value-label">of people ages ${ages} could read and write</p>
          <div class="country-values">
            <div><span>${f(r.x)}%</span><small>of GDP went to government spending on education</small></div>
          </div><p class="chart-note">${archived?'Saved notebook averages. Reporting years are unavailable.':'Matched reporting years · '+r.years.join(', ')}</p>`:'No observations in this view.';
      }
      const evidencePanel=$(`story-${q}-evidence`);
      if(evidencePanel)evidencePanel.innerHTML=evidence(q,result);
      $(`story-${q}-scope`).textContent=archived?`Original notebook · ${result.rows.length} saved country rows${q==='noSchool'?' · Threshold experiments use the saved rounded averages':''}`:`API extract · ${result.rows.length} countries with matched observations · ${q==='noSchool'?`Historical schooling data through ${data.metrics.noSchool.lastYear}`:'2000–2025'}`;
    }
    const top=youth.featured[0],low=adult.featured[0];
    $('story-youth-finding').textContent=archived?`Uzbekistan leads the notebook’s top five at 99.98% youth literacy and 5.95% of GDP spent on education. These five countries average ${f(avg(youth.rows),3)}% of GDP in spending.`:`Among ${youth.rows.length} eligible countries, the five highest youth-literacy averages span spending of ${f(Math.min(...youth.featured.map(r=>r.x)))}–${f(Math.max(...youth.featured.map(r=>r.x)))}% of GDP. ${youth.featured.filter(r=>r.n===1).length} of those five have just one matched year.`;
    $('story-youth-correlation').textContent=`Pearson r = ${f(youth.r,4)} · ${youth.correlationN} ${archived?'country-code groups in the original correlation query; the chart shows only the five saved leaders.':'countries in the API matched-year sample.'}`;
    $('story-youth-caution').textContent=archived?'The five literacy averages differ by only 0.11 percentage points. The magnified axis makes that small difference visible; switch to the full scale to see its size.':'Matched-year averages can rest on a single observation. Inspect the reporting years before drawing comparisons.';
    $('story-adult-finding').textContent=archived?`Somalia has the lowest saved adult-literacy average, 5.40%, alongside education spending of 1.23% of GDP. Across the bottom ten, average spending is ${f(avg(adult.rows),3)}% of GDP.`:`${low.name} has the lowest matched-period average in this API sample: ${f(low.y)}% adult literacy, paired with ${f(low.x)}% of GDP in spending across ${low.n} matched years.`;
    $('story-adult-correlation').textContent=`Pearson r = ${f(adult.r,4)} · ${adult.correlationN} ${archived?'country-code groups in the original adult-literacy correlation query.':'countries with matched data.'}`;
    $('story-adult-caution').textContent=archived?'The notebook’s two selected groups average 4.700% and 2.369% of GDP in spending. They involve different countries and age groups; this is a descriptive comparison, not an estimate of spending’s effect.':'This is the lowest-ranked group among countries with matched data in this window. Missing countries are not assigned a zero literacy rate.';
    const schooling=results.noSchool;
    $('story-spending').value=options.spending;$('story-schooling').value=options.noSchool;
    $('story-spending-value').textContent=f(options.spending,options.spending%1?1:0);$('story-schooling-value').textContent=f(options.noSchool,0);
    $('story-noSchool-finding').textContent=archived?`The original query returned 35 countries with spending above 4% of GDP and no schooling above 10%. At your cutoffs, ${schooling.featured.length} of those 35 saved countries qualify. Yemen’s original averages are 8.01% spending, 82.22% no schooling and 45.59% adult literacy.`:`${schooling.featured.length} of ${schooling.rows.length} eligible API countries exceed both cutoffs. Their comparisons use same-year observations within 2000–${Math.min(2025,data.metrics.noSchool.lastYear)}.`;
    $('story-noSchool-caution').textContent=archived?'The 35 rows are the original filtered result, not all countries. Lowering cutoffs cannot reveal countries excluded by the original SQL. Experiments use rounded saved values; the full original result remains available below.':'The API’s Barro-Lee no-schooling series ends in 2010. This is a historical attainment comparison, not a description of today’s schooling.';
    $('story-youth-shortcuts').textContent=archived
      ? 'Select one of the five countries in the original notebook’s youth-literacy ranking.'
      : 'These shortcuts show the five highest youth-literacy averages. Exact ties are listed alphabetically. Select any dot to inspect another country.';
    $('story-youth-countries').innerHTML=youth.featured.map(r=>`<button type="button" data-story-country="${r.id}" data-story-question="youth" aria-pressed="${!youthGroupSelected && r.id===selected.youth}">${esc(r.name)}</button>`).join('');
    renderScatter(youth);renderBars(adult);renderSchooling(schooling);renderSchoolingHistory();countryMap?.render();
  }
  function evidence(q,result){
    return `<table><caption class="sr-only">${options.basis==='notebook'?'Original notebook':'API comparison'} ${label[q]} result</caption><thead><tr><th scope="col">Country</th><th scope="col">Spending<br><small>% GDP</small></th><th scope="col">${label[q]}<br><small>%</small></th>${q==='noSchool'?'<th scope="col">Adult literacy<br><small>% ages 15+</small></th>':''}</tr></thead><tbody>${(q==='noSchool'?result.rows:options.basis==='notebook'?result.rows:result.featured).map(r=>`<tr><td>${esc(r.name)}<small>${r.id}</small></td><td>${f(r.x)}</td><td>${f(r.y)}</td>${q==='noSchool'?`<td>${f(r.adult)}</td>`:''}</tr>`).join('')}</tbody></table>`;
  }
  function renderScatter(result){
    const target=$('story-youth-chart');
    const W=Math.max(360,target.clientWidth||600), plotHeight=Math.max(261,Math.min(391,W*.35-79));
    const L=53,R=24,T=62,B=49,pw=W-L-R,ph=plotHeight,H=T+ph+B;
    const full=$('youth-full-scale').checked,rows=result.rows,notebookMode=options.basis==='notebook';
    const min=full?0:notebookMode?99.8:Math.floor(Math.min(...rows.map(r=>r.y))/10)*10;
    const xmax=Math.max(8,Math.ceil(Math.max(...rows.map(r=>r.x))/2)*2),x=v=>L+v/xmax*pw,y=v=>T+ph-(v-min)/(100-min)*ph;
    const featured=new Set(result.featured.map(r=>r.id));
    let svg=`<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Youth literacy versus education spending. ${rows.length} countries. Literacy axis ${min} to 100 percent. Select a country with Enter or Space.">`;
    for(let i=0;i<=4;i++){const n=min+(100-min)*i/4;svg+=`<line x1="${L}" y1="${y(n)}" x2="${W-R}" y2="${y(n)}" stroke="#d6e1e7"/>`+text(L-10,y(n)+3,f(n,min>99?2:0),'text-anchor="end"');}
    for(let i=0;i<=4;i++)svg+=text(x(xmax*i/4),H-B+21,f(xmax*i/4,1),'text-anchor="middle"');
    svg+=text(L,13,`Youth literacy (%)${min>0?' · magnified axis':''}`)+text(L+pw/2,H-5,'Education spending (% of GDP)','text-anchor="middle"');
    const fit=leastSquares(rows);
    const legend=$('youth-fit');
    legend.textContent=fit
      ? `Least-squares line · Pearson r = ${fit.r===null?'undefined':f(fit.r,4)} · ${rows.length} ${notebookMode?'saved leaders':'countries'}`
      : 'A trend line requires at least two distinct spending values.';
    legend.classList.toggle('has-fit',Boolean(fit));
    if(fit){
      const spending=rows.map(row=>row.x);
      const left=Math.min(...spending),right=Math.max(...spending);
      svg+=`<defs><clipPath id="youth-fit-bounds"><rect x="${L}" y="${T}" width="${pw}" height="${ph}"/></clipPath></defs>
        <line x1="${x(left)}" x2="${x(right)}" y1="${y(fit.intercept+fit.slope*left)}" y2="${y(fit.intercept+fit.slope*right)}" stroke="#002244" stroke-width="2.5" stroke-dasharray="8 4" clip-path="url(#youth-fit-bounds)" pointer-events="none"/> `;
    }
    const grouped=rows.filter(r=>r.y>=95 && r.y<=100).sort((a,b)=>b.y-a.y||a.name.localeCompare(b.name));
    const individual=rows.filter(r=>r.y<95 || r.y>100);
    for(const r of individual.sort((a,b)=>Number(a.id===selected.youth)-Number(b.id===selected.youth))){const active=!youthGroupSelected && r.id===selected.youth;svg+=`<circle class="chart-point" cx="${x(r.x)}" cy="${y(r.y)}" r="${active?7:notebookMode?6:4}" fill="${featured.has(r.id)?'#0076a3':'#00638b'}" fill-opacity="${featured.has(r.id)?1:.5}" stroke="${active?'#002244':'#ffffff'}" stroke-width="${active?2:.7}" data-story-country="${r.id}" data-story-question="youth" role="button" tabindex="0" aria-pressed="${active}" aria-label="${esc(pointLabel(r,'youth'))}"><title>${esc(pointLabel(r,'youth'))}</title></circle>`;
    }
    if(grouped.length){
      const cx=x(avg(grouped)),cy=y(grouped.reduce((sum,r)=>sum+r.y,0)/grouped.length);
      const groupLabel=`95–100% literacy · ${grouped.length} countries`;
      svg+=`<g class="chart-point" role="button" tabindex="0" data-youth-group aria-pressed="${youthGroupSelected}" aria-label="${groupLabel}. Show countries ranked by literacy."><title>${groupLabel}. Select for the country table.</title><circle cx="${cx}" cy="${cy}" r="9" fill="#0076a3" stroke="#002244" stroke-width="${youthGroupSelected?3:1.5}"/>${text(Math.max(L+58,Math.min(W-R-58,cx)),cy-13,groupLabel,'text-anchor="middle" font-weight="bold"')}</g>`;
      if(youthGroupSelected){
        $('story-youth-readout').innerHTML=`<p class="eyebrow">Selected group</p><h3>95–100% youth literacy</h3><div class="table-scroll" tabindex="0" role="region" aria-label="Countries with 95–100% youth literacy"><table><caption>${groupLabel}, highest literacy first</caption><thead><tr><th scope="col">Country</th><th scope="col">Youth literacy (%)</th><th scope="col">Education spending (% of GDP)</th><th scope="col">Matched years</th></tr></thead><tbody>${grouped.map(r=>`<tr><th scope="row">${esc(r.name)}</th><td>${f(r.y).replace(/^100\.00$/, '100')}</td><td>${f(r.x)}</td><td>${r.years?.join(', ')??'Unavailable in notebook'}</td></tr>`).join('')}</tbody></table></div>`;
      }
    }
    const selectedCountry=!youthGroupSelected && individual.find(row=>row.id===selected.youth);
    if(selectedCountry){
      const cx=x(selectedCountry.x),cy=y(selectedCountry.y);
      const placeLeft=cx>W-R-40;
      const labelX=cx+(placeLeft?-15:15);
      svg+=text(labelX,cy+4,selectedCountry.id,`data-youth-country-label text-anchor="${placeLeft?'end':'start'}" font-weight="700" stroke="#fff" stroke-width="5" stroke-linejoin="round" paint-order="stroke" pointer-events="none"`);
    }
    target.innerHTML=svg+'</svg>';
    $('youth-axis-note').textContent=`Select the 95–100% dot to see its countries. Its position shows their mean spending and literacy, with equal weight per country. The line and Pearson’s r use all ${rows.length} individual country averages.`;

  }
  function renderBars(result){
    const target=$('story-adult-chart'),W=Math.max(360,target.clientWidth||600);
    const L=W<450?116:W<800?148:208,R=88,T=33,H=374,pw=W-L-R;
    const sort=$('adult-sort').value;
    const rows=[...result.featured].sort((a,b)=>sort==='spending'?b.x-a.x:sort==='name'?a.name.localeCompare(b.name):a.y-b.y||a.name.localeCompare(b.name));
    let svg=`<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Ten lowest adult-literacy averages. Bars encode literacy from 0 to 100 percent. Education spending appears as a separate numeric column. Select a country with Enter or Space.">`;
    for(const v of [0,25,50,75,100])svg+=`<line x1="${L+v/100*pw}" y1="${T-5}" x2="${L+v/100*pw}" y2="${T+300}" stroke="#d6e1e7"/>`+text(L+v/100*pw,H-13,`${v}%`,'text-anchor="middle"');
    svg+=text(L,13,'Adult literacy (%)')+text(W-3,13,'Spend % GDP','text-anchor="end"');
    rows.forEach((r,i)=>{const y=T+i*30,active=r.id===selected.adult,maxName=W<450?17:W<800?23:32,name=r.name.length>maxName?r.name.slice(0,maxName-1)+'…':r.name;svg+=`<g class="story-bar" data-story-country="${r.id}" data-story-question="adult" role="button" tabindex="0" aria-pressed="${active}" aria-label="${esc(pointLabel(r,'adult'))}"><title>${esc(pointLabel(r,'adult'))}</title><rect x="0" y="${y-4}" width="${W}" height="29" fill="${active?'#e6f6fc':'transparent'}"/><rect x="${L}" y="${y+2}" width="${r.y/100*pw}" height="13" fill="${active?'#002244':'#0076a3'}"/>${text(L-8,y+13,name,'text-anchor="end" pointer-events="none"')}${text(L+r.y/100*pw+5,y+13,f(r.y,1),'pointer-events="none"')}${text(W-7,y+13,f(r.x),'text-anchor="end" pointer-events="none"')}</g>`;});
    target.innerHTML=svg+'</svg>';
  }
  const CASE_STUDIES=['MOZ','YEM','BDI','RWA','SWZ'];
  function syncHistoryOptions(){
    const select=$('schooling-history-country');
    const data=getData(),names=new Map(data.countries.map(c=>[c.id,c.name]));
    const others=matrixRows(results.noSchool??{rows:[]}).map(r=>r.id).filter(id=>!CASE_STUDIES.includes(id)&&names.has(id));
    const signature=others.join(',');
    if(select.dataset.others===signature)return;
    const current=select.value||'MOZ';
    const option=id=>`<option value="${id}">${esc(names.get(id)??id)}</option>`;
    select.innerHTML=`<optgroup label="Five case studies">${CASE_STUDIES.map(option).join('')}</optgroup>${others.length?`<optgroup label="Other countries above both cutoffs">${others.map(option).join('')}</optgroup>`:''}`;
    select.dataset.others=signature;
    select.value=[...select.options].some(o=>o.value===current)?current:'MOZ';
  }
  function trajectorySentence(name,t){
    if(!t)return '';
    const decades=t.decades.filter(d=>d.n);
    const spend=decades.length>1
      ? `education spending averaged ${f(decades[0].mean)}% of GDP in the ${decades[0].label} and ${f(decades.at(-1).mean)}% in the ${decades.at(-1).label}`
      : decades.length?`education spending was reported only in the ${decades[0].label}, averaging ${f(decades[0].mean)}% of GDP`:'no education spending was reported';
    const school=t.schoolingEnd
      ? `the share of people age 15+ with no formal schooling went from ${f(t.schoolingStart[1],1)}% in ${t.schoolingStart[0]} to ${f(t.schoolingEnd[1],1)}% in ${t.schoolingEnd[0]}`
      : 'the no-schooling series has too few estimates to measure a change';
    return `${TRAJECTORIES[t.group].label}. In ${name}, ${school}, while ${spend}.`;
  }
  function renderSchoolingHistory(){
    syncHistoryOptions();
    const country=$('schooling-history-country');
    const name=country.selectedOptions[0]?.textContent??country.value;
    const data=getData();
    const series=[
      {key:'spending',title:'Education spending (% of GDP, right axis)',color:'#005a9c',axis:'right'},
      {key:'noSchool',title:'People age 15+ with no formal schooling (%)',color:'#a34512',axis:'left'},
      {key:'youth',title:'Youth literacy, ages 15–24 (%)',color:'#087855',axis:'left'}
    ].map(metric=>({...metric,years:indexMetric(data.metrics[metric.key]).get(country.value)??new Map()}));
    const [spending,schooling]=series;
    const years=[...new Set(series.flatMap(metric=>[...metric.years.keys()]))].sort((a,b)=>a-b);
    const matched=years.filter(year=>year>=2000&&spending.years.has(year)&&schooling.years.has(year));
    const pairs=matched.map(year=>`${year} (${f(spending.years.get(year))}% of GDP, ${f(schooling.years.get(year))}% no schooling)`);
    const t=trajectories(data,[country.value]).get(country.value);
    $('schooling-history-trajectory').innerHTML=t?`<span class="trajectory-chip" style="--chip:${TRAJECTORIES[t.group].color}">${esc(TRAJECTORIES[t.group].label)}</span> ${esc(trajectorySentence(name,t).replace(/^[^.]+\.\s*/,''))}`:'';
    $('schooling-history-matches').textContent=pairs.length
      ? `Years used in the ranking for ${name}: ${pairs.join(' · ')}.`
      : `No matched spending and no-schooling observations since 2000 for ${name}.`;
    $('schooling-history-legend').innerHTML=series.map(metric=>
      `<li><span aria-hidden="true" style="color:${metric.color}"></span>${metric.title}</li>`
    ).join('')+'<li><span class="shared-year-key" aria-hidden="true"></span>Year with two or more reported measures</li>';
    const chart=$('schooling-history-chart');
    const width=Math.max(250,chart.clientWidth||600);
    const narrow=width<520;
    const height=400,left=narrow?38:48,right=narrow?38:52,top=30,bottom=height-56;
    const x=year=>left+(year-1990)/35*(width-left-right);
    const y=value=>bottom-value/100*(bottom-top);
    const spendMax=Math.max(12,Math.ceil(Math.max(0,...spending.years.values())/4)*4);
    const ySpend=value=>bottom-value/spendMax*(bottom-top);
    const yFor=metric=>metric.axis==='right'?ySpend:y;
    let svg=`<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Reported spending, adult no schooling, and youth literacy over time for ${esc(name)} on one chart. Spending uses the right axis. Dotted guides mark years with two or more reported measures. Exact values are in the reporting-year table below.">`;
    svg+=text(left-(narrow?34:44),14,'Share of people (%)','font-weight="700"');
    svg+=`<text x="${width-2}" y="14" fill="#005a9c" font-family="Arial, Helvetica, sans-serif" font-size="11" font-weight="700" text-anchor="end">Spending (% of GDP)</text>`;
    for(let i=0;i<=4;i++){
      const tick=i*25,py=y(tick);
      svg+=`<line x1="${left}" x2="${width-right}" y1="${py}" y2="${py}" stroke="#d6e1e7"/>`;
      svg+=text(left-7,py+4,`${tick}%`,'text-anchor="end"');
      svg+=`<text x="${width-right+7}" y="${py+4}" fill="#005a9c" font-family="Arial, Helvetica, sans-serif" font-size="11">${f(spendMax*i/4,spendMax%4?1:0)}%</text>`;
    }
    for(const year of years){
      const reported=series.filter(metric=>metric.years.has(year));
      if(reported.length<2)continue;
      const label=`${year}: ${reported.map(metric=>`${metric.title.replace(/ \(.*$/,'')} ${f(metric.years.get(year))}%`).join(' · ')}`;
      svg+=`<line data-shared-year="${year}" x1="${x(year)}" x2="${x(year)}" y1="${top}" y2="${bottom}" stroke="#607787" stroke-width="1.2" stroke-dasharray="2 3"><title>${esc(label)}</title></line>`;
      svg+=`<circle data-shared-marker="${year}" cx="${x(year)}" cy="${bottom}" r="2.6" fill="#607787"><title>${esc(label)}</title></circle>`;
    }
    for(const metric of series){
      const observations=[...metric.years].sort(([a],[b])=>a-b),py=yFor(metric);
      if(observations.length>1){
        const points=observations.map(([year,value])=>`${x(year)},${py(value)}`).join(' ');
        svg+=`<polyline points="${points}" fill="none" stroke="${metric.color}" stroke-width="2.5" stroke-linejoin="round"/>`;
      }
      for(const [year,value] of observations){
        const paired=metric.key!=='youth'&&matched.includes(year);
        svg+=`<circle cx="${x(year)}" cy="${py(value)}" r="${paired?5:3.5}" fill="${metric.color}" stroke="${paired?'#002244':'white'}" stroke-width="${paired?1.5:1}"><title>${year} · ${esc(metric.title.replace(/ \(.*$/,''))} ${f(value)}%${paired?' · Included in ranking':''}</title></circle>`;
      }
    }
    for(let year=1990;year<=2025;year++){
      const px=x(year);
      const showLabel=width>=700||year%5===0;
      svg+=`<line data-year-tick="${year}" x1="${px}" x2="${px}" y1="${bottom}" y2="${bottom+(showLabel?6:3)}" stroke="#607787"/>`;
      if(showLabel)svg+=text(px+3,bottom+12,year,`text-anchor="end" transform="rotate(-55 ${px+3} ${bottom+12})"`);
    }
    chart.innerHTML=svg+'</svg>';
    $('schooling-history-table').innerHTML=`<table><caption class="sr-only">${esc(name)} reporting years. A dash means no observation was reported.</caption>
      <thead><tr><th scope="col">Year</th>${series.map(metric=>`<th scope="col">${metric.title.replace(', right axis','')}</th>`).join('')}<th scope="col">Used in ranking</th></tr></thead>
      <tbody>${years.map(year=>`<tr><th scope="row">${year}</th>${series.map(metric=>`<td>${f(metric.years.get(year))}</td>`).join('')}<td>${matched.includes(year)?'Yes':'—'}</td></tr>`).join('')}</tbody></table>`;
  }
  function renderSchooling(result){
    const region=$('schooling-region'),groupFilter=$('schooling-trajectory');
    const countries=new Map(getData().countries.map(c=>[c.id,c]));
    if(region.options.length===1){
      const regions=new Map(getData().countries.map(c=>[c.regionId,c.region]));
      for(const [id,name] of [...regions].sort((a,b)=>a[1].localeCompare(b[1])))region.add(new Option(name,id));
    }
    if(groupFilter.options.length===1)for(const [id,g] of Object.entries(TRAJECTORIES))groupFilter.add(new Option(g.label,id));
    const inRegion=matrixRows(result).filter(r=>region.value==='all'||countries.get(r.id)?.regionId===region.value);
    const paths=trajectories(getData(),inRegion.map(r=>r.id));
    const counts=Object.fromEntries(Object.keys(TRAJECTORIES).map(k=>[k,0]));
    for(const t of paths.values())counts[t.group]++;
    $('trajectory-summary').innerHTML=inRegion.length?Object.entries(TRAJECTORIES).map(([id,g])=>
      `<button type="button" data-trajectory="${id}" aria-pressed="${groupFilter.value===id}" style="--chip:${g.color}"><strong>${counts[id]}</strong> ${esc(g.label)}</button>`).join(''):'';
    const rows=inRegion.filter(r=>groupFilter.value==='all'||paths.get(r.id)?.group===groupFilter.value);
    $('rank-status').textContent=rows.length?`${rows.length} ${rows.length===1?'country meets':'countries meet'} these filters. Ranked by the average no-schooling share in matched years, highest first. Select a country to see its history below.`:'No countries meet these filters. Lower a cutoff or choose another region or trajectory.';
    const selectedHistory=$('schooling-history-country').value;
    $('schooling-ranks').innerHTML=rows.map((r,i)=>{
      const t=paths.get(r.id),g=TRAJECTORIES[t.group];
      const from=t.schoolingStart?.[1],to=t.schoolingEnd?.[1];
      const lo=Math.min(from??r.y,to??r.y),hi=Math.max(from??r.y,to??r.y);
      const change=t.schoolingChange===null?'Too few estimates':`${t.schoolingStart[0]} ${f(from,1)}% → ${t.schoolingEnd[0]} ${f(to,1)}%`;
      const decadeMax=Math.max(12,...t.decades.map(d=>d.mean??0));
      const spark=t.decades.map(d=>`<i title="${d.label}: ${d.n?`${f(d.mean)}% of GDP (${d.n} ${d.n===1?'year':'years'})`:'not reported'}" class="${d.n?'':'empty'}" style="height:${d.n?Math.max(8,d.mean/decadeMax*100):22}%"></i>`).join('');
      const label=`${r.name}. ${g.label}. No schooling ${change}. Average in matched years ${f(r.y,1)}%. Spending by decade: ${t.decades.map(d=>`${d.label} ${d.n?f(d.mean)+'%':'not reported'}`).join(', ')}.`;
      return `<button type="button" class="rank-row" role="listitem" data-history-country="${r.id}" aria-pressed="${r.id===selectedHistory}" aria-label="${esc(label)}" title="${esc(label)}">
        <span class="rank-name"><small>${i+1}</small><span>${esc(r.name)}<em class="trajectory-chip" style="--chip:${g.color}">${esc(g.label)}</em></span></span>
        <span class="rank-track"><span class="rank-change" style="left:${lo}%;width:${hi-lo}%;--chip:${g.color}"></span>${from!=null&&to!=null?`<span class="rank-from" style="left:${from}%"></span>`:''}<span class="rank-to" style="left:${to??r.y}%;--chip:${g.color}"></span><b style="left:${hi}%" class="${hi>70?'near-end':''}">${esc(change)}</b></span>
        <span class="rank-spend"><span class="decade-spark" aria-hidden="true">${spark}</span><small>${t.spendingChange===null?'—':`${t.spendingChange>0?'+':''}${f(t.spendingChange,1)} pts`}</small></span></button>`;
    }).join('');
  }
  function select(q,id,keyboard=false){
    if(q==='youth')youthGroupSelected=false;
    selected[q]=id;
    countryMap?.selectChapter(q,id);render();
    if(keyboard)document.querySelector(`[data-story-question="${q}"][data-story-country="${id}"]`)?.focus({preventScroll:true});
  }
  document.querySelectorAll('[data-basis]').forEach(button=>button.addEventListener('click',()=>{if(options.basis===button.dataset.basis)return;options.basis=button.dataset.basis;$('youth-full-scale').checked=options.basis==='api';persist();render();}));
  function openYouthGroup(event){
    if(!event.target.closest('[data-youth-group]'))return;
    if(event.type==='keydown' && !['Enter',' '].includes(event.key))return;
    event.preventDefault();
    youthGroupSelected=true;
    render();
    if(event.type==='keydown')$('story-youth-chart').querySelector('[data-youth-group]')?.focus({preventScroll:true});
  }
  $('story-youth-chart').addEventListener('click',openYouthGroup);
  $('story-youth-chart').addEventListener('keydown',openYouthGroup);
  document.querySelectorAll('.story-chapter').forEach(chapter=>{
    const choose=e=>{const point=e.target.closest('[data-story-country]');if(!point)return;if(e.type==='keydown'&&(!['Enter',' '].includes(e.key)||point.tagName==='BUTTON'))return;e.preventDefault();select(point.dataset.storyQuestion,point.dataset.storyCountry,e.type==='keydown'||point.tagName==='BUTTON');};
    chapter.addEventListener('click',choose);chapter.addEventListener('keydown',choose);
  });
  for(const id of ['story-spending','story-schooling'])$(id).addEventListener('input',()=>{options.spending=Number($('story-spending').value);options.noSchool=Number($('story-schooling').value);persist();render();});
  $('schooling-history-country').addEventListener('change',()=>{renderSchoolingHistory();renderSchooling(results.noSchool);});
  $('schooling-region').addEventListener('change',()=>renderSchooling(results.noSchool));
  $('schooling-trajectory').addEventListener('change',()=>renderSchooling(results.noSchool));
  $('trajectory-summary').addEventListener('click',e=>{const b=e.target.closest('[data-trajectory]');if(!b)return;const g=$('schooling-trajectory');g.value=g.value===b.dataset.trajectory?'all':b.dataset.trajectory;renderSchooling(results.noSchool);});
  $('schooling-ranks').addEventListener('click',e=>{const row=e.target.closest('[data-history-country]');if(!row)return;const select=$('schooling-history-country');syncHistoryOptions();select.value=row.dataset.historyCountry;renderSchoolingHistory();renderSchooling(results.noSchool);$('schooling-history-figure').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});});
  $('adult-sort').addEventListener('change',()=>renderBars(results.adult));$('youth-full-scale').addEventListener('change',()=>renderScatter(results.youth));
  document.querySelectorAll('[data-story-csv]').forEach(button=>button.addEventListener('click',()=>{const q=button.dataset.storyCsv,result=results[q];if(options.basis==='notebook'){const rows=notebook.tables[q],columns=Object.keys(rows[0]);download(`notebook-${q}-original.csv`,savedRowsCSV(columns,rows.map(r=>columns.map(c=>r[c]))));}else{const rows=q==='noSchool'?result.rows:result.featured;download(`api-${q}-story.csv`,savedRowsCSV(['country','iso3','spending_pct_GDP','outcome_pct','matched_years','adult_literacy_context','adult_context_years','retrieved_at'],rows.map(r=>[r.name,r.id,r.x,r.y,r.years.join(';'),r.adult,r.adultYears.join(';'),getData().retrievedAt])));}}));
  countryMap=createCountryMap({world,getData,getOptions:()=>options,notebook,onSelect:(q,id)=>select(q,id),onThresholds:(spending,noSchool)=>{options.spending=spending;options.noSchool=noSchool;persist();render();}});
  if(countryMap.initial.country){
    selected[countryMap.initial.question]=countryMap.initial.country;

  }
  $('youth-full-scale').checked=options.basis==='api';
  return {render,restore(){options=readStoryOptions(location.search);const mapState=countryMap.restore();if(mapState.country)selected[mapState.question]=mapState.country;$('youth-full-scale').checked=options.basis==='api';render();}};
}

// Regional patterns in the Barro–Lee no-schooling estimates (BAR.NOED.15UP.ZS).
// Unlike the cutoff view, this view does not require a matched spending year, so every
// country with an estimate is colored. That is what lets neighboring countries read as a block.
import {indexMetric} from './analysis.mjs';

export const SCHOOLING_YEARS=[1990,1995,2000,2005,2010];

/**
 * members: countries outlined as part of the cluster (including ones with no estimate).
 * contrast: nearby countries named in the card for comparison; they are not outlined.
 */
export const CLUSTERS=[
  {id:'west',title:'West Africa: the Sahel and the Atlantic coast',short:'West Africa',
    members:['MLI','NER','SEN','GMB','SLE','BEN','LBR','TGO','CIV','MRT','GHA','BFA','TCD','GIN','GNB','NGA']},
  {id:'central',title:'Central Africa and the Great Lakes',short:'Central Africa',
    members:['SDN','SSD','CAF','COD','RWA','BDI'],contrast:['COG','CMR','UGA','TZA']},
  {id:'mena',title:'North Africa and the Middle East',short:'North Africa & Middle East',
    members:['MAR','DZA','TUN','LBY','EGY','YEM','IRQ'],contrast:['QAT','KWT','JOR','SAU']},
  {id:'southAsia',title:'From Afghanistan to Bangladesh',short:'South Asia',
    members:['AFG','PAK','IND','NPL','BGD'],contrast:['LKA','IRN']},
  {id:'mozambique',title:'Mozambique and its neighbors',short:'Mozambique',
    members:['MOZ'],contrast:['MWI','TZA','ZMB','ZWE','ZAF','SWZ']}
];

export function readRegionOptions(search) {
  const p=new URLSearchParams(search),year=Number(p.get('mapYear'));
  return {
    view:p.get('mapView')==='regions'?'regions':'cutoffs',
    cluster:CLUSTERS.some(c=>c.id===p.get('mapCluster'))?p.get('mapCluster'):'all',
    year:SCHOOLING_YEARS.includes(year)?year:2010
  };
}

/** Every country's estimate in `year`, plus its first and last estimates for context. */
export function regionalValues(data,year=2010) {
  const names=new Map(data.countries.map(c=>[c.id,c]));
  const out=new Map();
  for(const [id,years] of indexMetric(data.metrics.noSchool)){
    const country=names.get(id);
    if(!country)continue;
    out.set(id,{id,name:country.name,region:country.region.trim(),value:years.get(year)??null,start:years.get(1990)??null,end:years.get(2010)??null});
  }
  return out;
}

export function clusterIds(clusterId) {
  return new Set((clusterId==='all'?CLUSTERS:CLUSTERS.filter(c=>c.id===clusterId)).flatMap(c=>c.members));
}

const median=values=>{
  if(!values.length)return null;
  const s=[...values].sort((a,b)=>a-b),m=s.length>>1;
  return s.length%2?s[m]:(s[m-1]+s[m])/2;
};
const mean=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;

export function clusterSummary(data,cluster,year=2010) {
  const values=regionalValues(data,year);
  const reported=cluster.members.map(id=>values.get(id)).filter(r=>r&&r.value!=null).sort((a,b)=>b.value-a.value);
  const names=new Map(data.countries.map(c=>[c.id,c.name]));
  const missing=cluster.members.filter(id=>!values.get(id)||values.get(id).value==null).map(id=>({id,name:names.get(id)??id}));
  const paired=reported.filter(r=>r.start!=null&&r.end!=null);
  const contrast=(cluster.contrast??[]).map(id=>values.get(id)).filter(r=>r&&r.value!=null);
  return {
    reported,missing,contrast,
    median:median(reported.map(r=>r.value)),
    min:reported.length?reported.at(-1).value:null,
    max:reported.length?reported[0].value:null,
    start:mean(paired.map(r=>r.start)),end:mean(paired.map(r=>r.end)),
    contrastMedian:median(contrast.map(r=>r.value))
  };
}

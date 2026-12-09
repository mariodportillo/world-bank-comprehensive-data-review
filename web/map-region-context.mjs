// Short, cited context for each regional cluster. Reference numbers match the list in index.html.
const ref=n=>`<a href="#reference-${n}" aria-label="Reference ${n}">[${n}]</a>`;
export const CLUSTER_CONTEXT={
  all:'Seen without the spending cutoffs, the highest shares of adults with no formal schooling sit next to one another in four connected blocks: West Africa, Central Africa and the Great Lakes, North Africa and the Middle East, and South Asia. Mozambique is the exception that proves the point, a high share surrounded by much lower ones.',
  west:[
    `In 1960, gross primary enrollment was about 3% in Niger and 6% in Mali, compared with 34% in Ghana. The oldest adults counted in 2010 were of school age in those years. ${ref(23)}`,
    `It is worth noting that Koranic schools, which no Sahel education ministry includes in its annual statistics, serve a large share of children outside formal school, and that 71% of Sahelians still live in rural areas. ${ref(24)}`,
    'Burkina Faso, Chad, Guinea, Guinea-Bissau and Nigeria have no Barro–Lee estimate, so the dashed outlines mark where the cluster most likely continues rather than where it ends.'
  ],
  central:[
    `Several countries outlined here went through large-scale conflict while the adults in the 2010 estimate were of school age. In Burundi, enrollment fell sharply after the 1993 crisis, and in Rwanda more than two-thirds of primary and secondary teachers were killed or fled in 1994. ${ref(26)}`,
    `In the Democratic Republic of Congo, total enrollment in 2001/02 had still not recovered to its 1995/96 level. Neighboring Cameroon, the Republic of Congo, Uganda and Tanzania sit far lower. ${ref(27)}`
  ],
  mena:[
    `Here the gap is concentrated among older adults, and especially older women. Because women tend to live longer, more of them grew up in years of low school coverage. In 1970, Morocco enrolled only about 39% of primary-age children. ${ref(28)}`,
    `The oil-exporting Gulf states fell much faster. However, expatriate workers make up about three-fourths of the workforce in most Gulf countries, so their estimates describe a very different adult population. ${ref(28)}`
  ],
  southAsia:[
    `Fifty years ago, fewer than half as many women as men in Southern Asia were literate, and that gap is still carried by the oldest adults today. ${ref(30)}`,
    `Under Taliban rule from 1996 to 2001, Afghan girls were officially excluded from school, and their net enrollment rate was estimated at 3%. ${ref(29)}`
  ],
  mozambique:[
    `Mozambique is not part of a block. Its 2010 share is roughly four times the median of its neighbors, which points to its own history rather than to the region. By 1990, the civil war had destroyed over half of all primary schools. ${ref(25)}`,
    'Eswatini is the one neighbor that also stays above 30%, and its estimate barely moves between 1990 and 2010.'
  ]
};

// Rob's own listings, built only from his own brochures. Used by the Featured Listings cards (featured-listings.js)
// and by property.html?own=<id> (property-details.js), so each card opens a details page even before it is on MLS.
window.RGJOwnListings=[
 {id:'18-hedgedale-road',match:x=>/\b18\s+hedgedale\b/i.test(x.address||''),
  address:'18 Hedgedale Road',city:'Brampton',type:'Industrial',transaction:'For Sub-Lease',transactionLabel:'For sublease',label:'INDUSTRIAL · FOR SUBLEASE',deal:'Lease',
  image:'18-hedgedale-cover.webp',alt:'18 Hedgedale Road, Brampton – freestanding industrial building',
  size:'18,824 SF',price:'Contact for tenant incentives',specs:"Freestanding · 18' clear · 2 truck-level + 1 drive-in door · 600V / 400A",
  brochure:'18-hedgedale-road-brochure.pdf',
  photos:[1,2,3,4,5,6,7,8,9].map(n=>'18-hedgedale-photo-'+n+'.webp'),
  overview:'Well-maintained 18,824 SF freestanding building in a prestigious industrial business park. Updated T5 lighting throughout the interior and exterior, a functional warehouse, shipping that accommodates 53’ trailers, and excellent connectivity to all 400-series highways.',
  sections:[
   {title:'Building & space',rows:[['Available size','18,824 SF'],['Office / industrial','15% / 85%'],['Clear height',"18'"],['Shipping','2 truck-level doors · 1 drive-in door'],['Power','600 volts · 400 amps'],['Zoning','M3-2677']]},
   {title:'Costs & terms',rows:[['Net rent','$16.95 PSF'],['TMI (taxes, maintenance, insurance)','$5.42 PSF'],['Availability','Immediately'],['Sublease expiry','July 31, 2029']]}
  ]},
 // No public street number on MLS, so it is matched as the Land listing in Amaranth (the same rule as api/featured.mjs).
 {id:'2nd-line-amaranth',match:x=>x.type==='Land'&&/\bamaranth\b/i.test((x.city||'')+' '+(x.address||'')),
  address:'2nd Line',city:'Amaranth',type:'Land',transaction:'For Sale',transactionLabel:'For sale',label:'LAND · FOR SALE',deal:'Sale',
  image:'2nd-line-amaranth-cover.webp',alt:'Aerial view of 45.582 acres of farmland along 2nd Line, Amaranth',
  size:'45.582 acres',price:'$1,800,000',specs:'Just outside Orangeville · Rural zoning · Available immediately',
  brochure:'2nd-line-amaranth-land-brochure.pdf',
  photos:[1,2,3,4,5,6,7,8].map(n=>'2nd-line-amaranth-photo-'+n+'.webp'),
  overview:'45.582 acres of land along 2nd Line, just outside Orangeville, zoned Rural (RU) under the Township of Amaranth Zoning By-law. Permitted rural uses include agricultural uses, greenhouses, agricultural produce storage and sales, home industry and home occupation, kennels on lots of at least 38 hectares, riding schools or boarding stables, a single detached dwelling, a veterinary clinic, and resource management.',
  sections:[
   {title:'Land & location',rows:[['Lot area','45.582 acres'],['Zoning','Rural (RU), Township of Amaranth'],['Location','2nd Line, just outside Orangeville']]},
   {title:'Costs & terms',rows:[['Asking price','$1,800,000'],['Per acre','$39,500'],['Annual taxes','$1,880 (2024)'],['Availability','Immediate']]}
  ]}
];

(() => {
 const section=document.getElementById('featured-listings');if(!section)return;
 const grid=document.getElementById('featured-results'),status=document.getElementById('featured-status');
 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
  function card(x){
    const article=el('article',undefined,'listing-card featured-listing-card'),copy=el('div',undefined,'property-copy');
    if(x.image){const image=el('img');image.src=x.image;image.alt=x.address?'Property at '+x.address:'Property listing';image.loading='lazy';image.referrerPolicy='no-referrer';image.className='listing-photo';image.addEventListener('error',()=>image.remove(),{once:true});article.append(image);}
    copy.append(el('div',`${(x.type||'Industrial').toUpperCase()} · ${x.transactionLabel||x.transaction}`,'demo-label'),el('h3',x.address||'Address available on inquiry'),el('p',x.city));
    const meta=el('div',undefined,'property-meta');
    meta.append(el('span',x.area!==null?`${Number(x.area).toLocaleString('en-CA',{maximumFractionDigits:x.type==='Land'?4:2})} ${x.areaUnits||''}`:'Area not supplied'));
    const price=x.price===null?'Contact for asking price':new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD',maximumFractionDigits:2}).format(x.price);
    meta.append(el('span',price+(x.priceUnit?' · '+x.priceUnit:'')));copy.append(meta);
    copy.append(el('p','Listed by: '+x.brokerage,'listing-brokerage'),el('p','MLS® '+x.key));
    const link=el('a','View property details →','listing-inquiry');
    link.href='property.html?'+new URLSearchParams({listing:x.key,back:location.search.slice(1)});
    copy.append(link);const own=MANUAL.find(m=>matches(m,x));if(own){const b=brochureLink(own);b.style.display='block';b.style.marginTop='8px';copy.append(b);}
    article.append(copy);article.classList.add('clickable-listing');
    article.addEventListener('click',e=>{if(!e.target.closest('a')&&!window.getSelection()?.toString())link.click();});return article;
  }

 // Rob's own listings that are not (yet) in the IDX feed, built only from his own brochure. Hidden automatically
 // once the same listing arrives from MLS, so it never shows twice; the MLS card then carries the brochure link.
 const MANUAL=[
  {match:/\b18\s+hedgedale\b/i,address:'18 Hedgedale Road',city:'Brampton',label:'INDUSTRIAL · FOR SUBLEASE',image:'18-hedgedale-cover.webp',alt:'18 Hedgedale Road, Brampton – freestanding industrial building',size:'18,824 SF',price:'Contact for tenant incentives',specs:"Freestanding · 18' clear · 2 truck-level + 1 drive-in door · 600V / 400A",brochure:'18-hedgedale-road-brochure.pdf',deal:'Lease'},
  // No public street number on MLS, so it is matched as the Land listing in Amaranth (the same rule as api/featured.mjs).
  {matchListing:x=>x.type==='Land'&&/\bamaranth\b/i.test((x.city||'')+' '+(x.address||'')),address:'2nd Line',city:'Amaranth',label:'LAND · FOR SALE',image:'2nd-line-amaranth-cover.webp',alt:'Aerial view of 45.582 acres of farmland along 2nd Line, Amaranth',size:'45.582 acres',price:'$1,800,000',specs:'Just outside Orangeville · Rural zoning · Available immediately',brochure:'2nd-line-amaranth-land-brochure.pdf',deal:'Sale'}
 ];
 const matches=(m,x)=>m.matchListing?m.matchListing(x):m.match.test(x.address||'');
 const brochureLink=m=>{const link=el('a','View brochure (PDF) →','listing-inquiry');link.href=m.brochure;link.target='_blank';link.rel='noopener';return link;};
 function manualCard(m){
  const article=el('article',undefined,'listing-card featured-listing-card'),copy=el('div',undefined,'property-copy');
  const image=el('img');image.src=m.image;image.alt=m.alt;image.loading='lazy';image.className='listing-photo';article.append(image);
  copy.append(el('div',m.label,'demo-label'),el('h3',m.address),el('p',m.city),el('p',m.specs));
  const meta=el('div',undefined,'property-meta');meta.append(el('span',m.size),el('span',m.price));copy.append(meta);
  copy.append(el('p','Listed by: RE/MAX Realty Enterprises Inc., Brokerage','listing-brokerage'));
  const link=brochureLink(m);
  const ask=el('a','Ask about this property →','listing-inquiry');ask.href='contact.html?'+new URLSearchParams({deal:m.deal,address:m.address+', '+m.city});ask.style.display='block';ask.style.marginTop='8px';
  copy.append(link,ask);article.append(copy);return article;
 }
 const withManual=listings=>[...MANUAL.filter(m=>!listings.some(x=>matches(m,x))).map(manualCard),...listings.map(card)];

 let loading=false;
 async function refresh(){
  if(loading)return;loading=true;grid.setAttribute('aria-busy','true');
  try{
   const r=await fetch('/api/featured',{cache:'no-store'}),data=await r.json();
   if(!r.ok||data.status!=='connected'||!Array.isArray(data.listings))throw Error();
   const cards=withManual(data.listings);grid.replaceChildren(...cards);
   status.textContent=cards.length?(data.hasMore?'Showing the latest 20 featured listings. Contact us for the full list.':cards.length+' current '+(cards.length===1?'listing':'listings')):'No featured listings are currently available in the active public feed. Contact us for current or off-market opportunities.';
   document.getElementById('featured-checked').textContent='Last checked: '+new Date(data.checkedAt).toLocaleString('en-CA',{timeZone:'America/Toronto'})+' ET';
  }catch{
   grid.replaceChildren(...withManual([]));status.textContent='Some featured listings are temporarily unavailable. Please contact RGJ Commercial for current opportunities.';
   document.getElementById('featured-checked').textContent='';
  }finally{loading=false;grid.setAttribute('aria-busy','false');}
 }
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh();});
 setInterval(()=>{if(document.visibilityState==='visible')refresh();},15*60*1000);
 refresh();
})();

// Server-only IDX highlights: Rob's own active listings, curated by address.
import {queryFor,normalize} from './proptx.mjs';
import {loadCoverPhotos} from './idx-media.mjs';
// Brokerage: RE/MAX Realty Enterprises Inc., Brokerage (since Dec 2026).
// IDX omits agent identity fields; never substitute all brokerage listings.
// Add Rob's listings here as {address:'123 Example',match:/\b123\s+example\b/i}.
// A listing with no public street address can be curated as {city:'Town',subtype:'Land'}; it shows only while it is the ONLY
// active listing of that type in that town from Rob's office, so a colleague's listing can never appear by mistake.
export const OFFICE='Realty Enterprises';
export const TARGETS=[{address:'18 Hedgedale',match:/\b18\s+hedgedale\b/i},{city:'Amaranth',subtype:'Land'}];
const officeMatch=new RegExp('\\b'+OFFICE.replace(/\s+/g,'\\s+')+'\\b','i');
const inTown=(x,t)=>x.City===t.city||typeof x.UnparsedAddress==='string'&&x.UnparsedAddress.toLowerCase().includes(t.city.toLowerCase());
const hits=(x,t)=>t.match?typeof x.UnparsedAddress==='string'&&t.match.test(x.UnparsedAddress):x.PropertySubType===t.subtype&&inTown(x,t);
export const isFeatured=(x,targets=TARGETS)=>typeof x.ListOfficeName==='string'&&officeMatch.test(x.ListOfficeName)&&targets.some(t=>hits(x,t));
// Town targets are kept only when exactly one record matches them.
export const curate=(rows,targets=TARGETS)=>rows.filter(x=>isFeatured(x,targets)&&targets.some(t=>hits(x,t)&&(t.match||rows.filter(y=>isFeatured(y,targets)&&hits(y,t)).length===1)));
export function featuredQuery(targets=TARGETS){
 const q=queryFor(new URLSearchParams(),{allTypes:true});
 q.set('$filter',"StandardStatus eq 'Active' and InternetEntireListingDisplayYN eq true and contains(ListOfficeName,'"+OFFICE+"') and ("+targets.map(t=>t.match?"contains(UnparsedAddress,'"+t.address+"')":"(PropertySubType eq '"+t.subtype+"' and (City eq '"+t.city+"' or contains(UnparsedAddress,'"+t.city+"')))").join(' or ')+')');
 return q;
}
export async function handle(request,env=process.env,fetcher=fetch,targets=TARGETS){
 const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':status===200&&Array.isArray(body.listings)?'public, max-age=0, s-maxage=300, stale-while-revalidate=60':'no-store','X-Content-Type-Options':'nosniff'}});
 const params=new URL(request.url).searchParams;
 if(request.method!=='GET')return json({error:'Method not allowed'},405);
 if([...params.keys()].some(k=>!['check','diag'].includes(k)||params.getAll(k).length!==1)||params.has('check')&&params.get('check')!=='1'||params.has('diag')&&(params.get('diag')!=='1'||!params.has('check')))return json({error:'Invalid request'},400);
 if(!targets.length)return json(params.has('check')?{status:'connected',returned:0,displayable:0,allCurated:true,allActive:true,allPublic:true}:{status:'connected',listings:[],hasMore:false,checkedAt:new Date().toISOString()});
 if(!env.PROPTX_TOKEN)return json({error:'Featured listings are temporarily unavailable.'},503);
 if(params.has('diag'))return json(await diagnose(env,fetcher));
 try{
  const r=await fetcher('https://query.ampre.ca/odata/Property?'+featuredQuery(targets).toString().replaceAll('+','%20'),{headers:{Authorization:'Bearer '+env.PROPTX_TOKEN,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(30000)});
  if(!r.ok)return json({error:'Featured listings are temporarily unavailable.',...(params.has('check')?{upstreamStatus:r.status}: {})},502);
  const data=await r.json();if(!Array.isArray(data.value))throw Error();
  const rows=data.value.slice(0,20),listings=curate(rows,targets).map(x=>normalize(x,{anyCity:true})).filter(Boolean);
  if(params.has('check'))return json({status:'connected',returned:rows.length,displayable:listings.length,curated:curate(rows,targets).length,allCurated:rows.every(x=>isFeatured(x,targets)),allActive:rows.every(x=>x.StandardStatus==='Active'),allPublic:rows.every(x=>x.InternetEntireListingDisplayYN===true)});
  try{const covers=await loadCoverPhotos(listings.filter(x=>x.address).map(x=>x.key),env,fetcher);for(const x of listings)if(x.address)x.image=covers.get(x.key)||null;}catch{console.info('featured_cover_photos_unavailable');}
  return json({status:'connected',listings,hasMore:rows.length===20,checkedAt:new Date().toISOString()});
 }catch{return json({error:'Featured listings are temporarily unavailable.'},502);}
}
// Counts-only diagnostic (?check=1&diag=1): how many records match each filter. No listing fields are returned.
export async function diagnose(env,fetcher=fetch){
 const count=async filter=>{try{const q=new URLSearchParams({'$filter':filter,'$top':'20','$select':'ListingKey'});const r=await fetcher('https://query.ampre.ca/odata/Property?'+q.toString().replaceAll('+','%20'),{headers:{Authorization:'Bearer '+env.PROPTX_TOKEN,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(30000)});if(!r.ok)return 'error '+r.status;const d=await r.json();return Array.isArray(d.value)?d.value.length:'error';}catch{return 'error';}};
 const act="StandardStatus eq 'Active'",office="contains(ListOfficeName,'"+OFFICE+"')",officeUp="contains(ListOfficeName,'"+OFFICE.toUpperCase()+"')";
 const checks={
  hedgedaleMixed:"contains(UnparsedAddress,'Hedgedale')",
  hedgedaleUpper:"contains(UnparsedAddress,'HEDGEDALE')",
  hedgedaleStreetName:"StreetName eq 'Hedgedale'",
  hedgedaleStreetNameUpper:"StreetName eq 'HEDGEDALE'",
  hedgedaleActive:"(contains(UnparsedAddress,'Hedgedale') or contains(UnparsedAddress,'HEDGEDALE')) and "+act,
  hedgedaleActiveOffice:"(contains(UnparsedAddress,'Hedgedale') or contains(UnparsedAddress,'HEDGEDALE')) and "+act+" and ("+office+" or "+officeUp+")",
  officeActiveMixed:act+" and "+office,
  officeActiveUpper:act+" and "+officeUp,
  amaranthActive:"(City eq 'Amaranth' or contains(UnparsedAddress,'Amaranth')) and "+act,
  amaranthActiveOffice:"(City eq 'Amaranth' or contains(UnparsedAddress,'Amaranth')) and "+act+" and ("+office+" or "+officeUp+")",
  amaranthActiveOfficeLand:"(City eq 'Amaranth' or contains(UnparsedAddress,'Amaranth')) and "+act+" and ("+office+" or "+officeUp+") and PropertySubType eq 'Land'"
 };
 const out={};for(const [k,f] of Object.entries(checks))out[k]=await count(f);
 return {status:'diagnostic',counts:out};
}
export default {fetch(request){return handle(request)}};

// Server-only PropTx IDX connector. Credentials are read only at runtime.
import { createHash } from 'node:crypto';
import {loadCoverPhotos} from './idx-media.mjs';
const BASE='https://query.ampre.ca/odata/Property';
export const CITIES=['Mississauga','Brampton','Oakville','Burlington','Vaughan','Etobicoke','Toronto','Ajax','Aurora','Bradford West Gwillimbury','Caledon','Cambridge','Clarington','East Gwillimbury','Georgina','Guelph','Halton Hills','Hamilton','King','Kitchener','Markham','Milton','New Tecumseth','Newmarket','Orangeville','Oshawa','Pickering','Richmond Hill','Scugog','Uxbridge','Waterloo','Whitby','Whitchurch-Stouffville'];
export const TYPES=['Industrial','Land','Investment'];
const TRANSACTIONS=['For Sale','For Lease','For Sub-Lease'];
const LAND_UNITS=[['Acres',1],['Hectares',1/2.471053814671653],['Square Feet',43560],['Sq. Ft. Divisible',43560],['Square Meters',4046.8564224],['Sq. M. Divisible',4046.8564224]];
export function landAcres(x){const unit=LAND_UNITS.find(([name])=>name===x.LotSizeAreaUnits);return unit&&Number.isFinite(x.LotSizeArea)?x.LotSizeArea/unit[1]:null;}
const BANDS=['10000-20000','20000-30000','30000-50000','50000-70000','70000-100000','100000-120000','120000-150000','150000-'];
const INVESTMENT_FILTER="(PropertyType eq 'Commercial' and (PropertySubType eq 'Investment' or contains(PublicRemarks,'investment')))";
export const isInvestment=x=>x.PropertyType==='Commercial'&&(x.PropertySubType==='Investment'||typeof x.PublicRemarks==='string'&&x.PublicRemarks.toLowerCase().includes('investment'));
const quote=s=>"'"+s.replaceAll("'","''")+"'";
const cityFilter=city=>city==='Etobicoke'?"(City eq 'Etobicoke' or City eq 'Toronto W06' or City eq 'Toronto W07' or City eq 'Toronto W08' or City eq 'Toronto W09' or City eq 'Toronto W10' or (City eq 'Toronto' and CityRegion eq 'Etobicoke'))":city==='Toronto'?"(City eq 'Toronto' or startswith(City,'Toronto '))":`City eq ${quote(city)}`;
export function queryFor(p,{allTypes=false}={}){
 for(const key of p.keys())if(!['city','deal','type','size','min','max','height','truck','drive','building','sort','page','check'].includes(key)||(key!=='city'&&p.getAll(key).length!==1))throw Error('Invalid filter');
 const type=p.get('type')||'Industrial';if(!TYPES.includes(type))throw Error('Invalid type');
 const cities=p.getAll('city').filter(Boolean),deal=p.get('deal')||'',size=p.get('size')||'',page=Number(p.get('page')||1);
 if(cities.length>CITIES.length||new Set(cities).size!==cities.length||cities.some(city=>!CITIES.includes(city))||deal&&!['Sale','Lease'].includes(deal)||size&&!BANDS.includes(size)||!Number.isInteger(page)||page<1||page>5)throw Error('Invalid filter');
 const building=p.get('building')||'',sort=p.get('sort')||'';
 if(building&&!['freestanding','multi-tenant'].includes(building)||building&&type==='Land'||sort&&!['size-desc','size-asc','price-desc','price-asc'].includes(sort))throw Error('Invalid building type or sort');
 const min=p.get('min')||'',max=p.get('max')||'';
 for(const n of [min,max])if(n&&(!(type==='Land'?/^\d+(\.\d{1,4})?$/:/^\d+(\.\d{1,2})?$/).test(n)||Number(n)>100000000))throw Error('Invalid size');
 if(type==='Land'&&size||size&&(min||max)||min&&max&&Number(min)>Number(max))throw Error('Invalid size');
 for(const name of ['height','truck','drive']){const n=p.get(name)||'';if(n&&(!(name==='height'?/^\d+(\.\d{1,2})?$/:/^\d+$/).test(n)||Number(n)>1000))throw Error('Invalid industrial filter');}
 const filters=["StandardStatus eq 'Active'",allTypes?`(PropertySubType eq 'Industrial' or PropertySubType eq 'Land' or ${INVESTMENT_FILTER})`:type==='Investment'?INVESTMENT_FILTER:`PropertySubType eq ${quote(type)}`,"InternetEntireListingDisplayYN eq true","(TransactionType eq 'For Sale' or TransactionType eq 'For Lease' or TransactionType eq 'For Sub-Lease')",'('+CITIES.map(cityFilter).join(' or ')+')'];
 if(cities.length)filters.push('('+cities.map(cityFilter).join(' or ')+')');if(deal)filters.push(deal==='Sale'?"TransactionType eq 'For Sale'":"(TransactionType eq 'For Lease' or TransactionType eq 'For Sub-Lease')");
 if(size){const [min,max]=size.split('-');filters.push("BuildingAreaUnits eq 'Square Feet'",`BuildingAreaTotal ge ${min}`);if(max)filters.push(`BuildingAreaTotal lt ${max}`);}
 if(min||max){if(type==='Land'){filters.push('('+LAND_UNITS.map(([unit,factor])=>{const terms=[`LotSizeAreaUnits eq ${quote(unit)}`];if(min)terms.push(`LotSizeArea ge ${Number((Number(min)*factor).toFixed(8))}`);if(max)terms.push(`LotSizeArea le ${Number((Number(max)*factor).toFixed(8))}`);return '('+terms.join(' and ')+')';}).join(' or ')+')');}else{filters.push("BuildingAreaUnits eq 'Square Feet'");if(min)filters.push(`BuildingAreaTotal ge ${Number(min)}`);if(max)filters.push(`BuildingAreaTotal le ${Number(max)}`);}}
 if(p.get('height')){const height=Number(p.get('height')),feet=Math.floor(height),inches=Math.ceil((height-feet)*12-1e-8);filters.push(inches?`(ClearHeightFeet gt ${feet} or (ClearHeightFeet eq ${feet} and ClearHeightInches ge ${inches}))`:`ClearHeightFeet ge ${feet}`);}
 if(p.get('truck'))filters.push(`TruckLevelShippingDoors ge ${Number(p.get('truck'))}`);if(p.get('drive'))filters.push(`DriveInLevelShippingDoors ge ${Number(p.get('drive'))}`);
 if(building)filters.push('FreestandingYN eq '+(building==='freestanding'?'true':'false'));
 let order='ModificationTimestamp desc,ListingKey desc';
 if(sort.startsWith('size-')){const field=type==='Land'?'LotSizeArea':'BuildingAreaTotal';filters.push(type==='Land'?"LotSizeAreaUnits eq 'Acres'":"BuildingAreaUnits eq 'Square Feet'",field+' ne null');order=field+' '+(sort==='size-asc'?'asc':'desc')+',ListingKey desc';}
 if(sort.startsWith('price-')){filters.push('ListPrice ne null');order='ListPrice '+(sort==='price-asc'?'asc':'desc')+',ListingKey desc';}
 return new URLSearchParams({'$filter':filters.map(s=>'('+s+')').join(' and '),'$top':'20','$skip':String((page-1)*20),'$select':'ListingKey,UnparsedAddress,City,CityRegion,TransactionType,BuildingAreaTotal,BuildingAreaUnits,LotSizeArea,LotSizeAreaUnits,ListPrice,ListPriceUnit,ListOfficeName,ModificationTimestamp,InternetAddressDisplayYN,InternetEntireListingDisplayYN,StandardStatus,PropertySubType,PropertyType,PublicRemarks,ClearHeightFeet,ClearHeightInches,TruckLevelShippingDoors,DriveInLevelShippingDoors,FreestandingYN,Latitude,Longitude','$orderby':order});
}
export function normalize(x,opts){const anyCity=opts&&opts.anyCity===true;
 if(x.StandardStatus!=='Active'||!(['Industrial','Land'].includes(x.PropertySubType)||isInvestment(x))||x.InternetEntireListingDisplayYN!==true||!TRANSACTIONS.includes(x.TransactionType)||!x.ListOfficeName)return null;
 const city=x.City||'';if(!anyCity&&!CITIES.includes(city)&&!city.startsWith('Toronto '))return null;
 const photo=(Array.isArray(x.Media)?x.Media:[]).find(m=>m.MediaType==='image/jpeg'&&typeof m.MediaURL==='string'&&m.MediaURL.startsWith('https://'));
 const text=v=>typeof v==='string'?v.slice(0,500):'';
 // Map pins only for listings whose address may be displayed, and only for plausible Ontario coordinates.
 const located=x.InternetAddressDisplayYN===true&&Number.isFinite(x.Latitude)&&Number.isFinite(x.Longitude)&&x.Latitude>41.5&&x.Latitude<57&&x.Longitude>-95.5&&x.Longitude<-74;
 return {lat:located?Math.round(x.Latitude*1e5)/1e5:null,lng:located?Math.round(x.Longitude*1e5)/1e5:null,image:x.InternetAddressDisplayYN===true&&photo?photo.MediaURL:null,key:text(x.ListingKey),address:x.InternetAddressDisplayYN===true?text(x.UnparsedAddress):'',city:text(city),type:text(x.PropertySubType),transactionLabel:x.TransactionType==='For Sub-Lease'?'For sublease':text(x.TransactionType),transaction:text(x.TransactionType),area:x.PropertySubType==='Land'?landAcres(x):Number.isFinite(x.BuildingAreaTotal)?x.BuildingAreaTotal:null,areaUnits:x.PropertySubType==='Land'?'Acres':text(x.BuildingAreaUnits),price:Number.isFinite(x.ListPrice)?x.ListPrice:null,priceUnit:text(x.ListPriceUnit),brokerage:text(x.ListOfficeName),clearFt:Number.isFinite(x.ClearHeightFeet)&&x.ClearHeightFeet>0?x.ClearHeightFeet:null,clearIn:Number.isFinite(x.ClearHeightInches)&&x.ClearHeightInches>0&&x.ClearHeightInches<12?x.ClearHeightInches:null,truckDoors:Number.isFinite(x.TruckLevelShippingDoors)?x.TruckLevelShippingDoors:null,driveDoors:Number.isFinite(x.DriveInLevelShippingDoors)?x.DriveInLevelShippingDoors:null};
}
export async function handle(request,env=process.env,fetcher=fetch){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 const json=(body,status=200)=>Response.json(body,{status,headers});
 if(request.method!=='GET')return json({error:'Method not allowed'},405);
 if(!env.PROPTX_TOKEN)return json({status:'not-configured',error:'Live search is not connected yet. Please contact RGJ Commercial.'},503);
 const params=new URL(request.url).searchParams;
 let query;try{query=queryFor(params)}catch{return json({error:'Choose a supported city, transaction, size range and page.'},400)}
 try{
  const call=q=>fetcher(BASE+'?'+q.toString().replaceAll('+','%20'),{headers:{Authorization:'Bearer '+env.PROPTX_TOKEN,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(30000)});
  let r=await call(query),coordinatesSelected=true;
  // If the feed rejects the map coordinate fields, search again without them so the list view keeps working.
  if(r.status===400){const fallback=new URLSearchParams(query);fallback.set('$select',fallback.get('$select').replace(',Latitude,Longitude',''));console.info('proptx_coordinates_unavailable');r=await call(fallback);coordinatesSelected=false;}
  if(!r.ok){console.error('proptx_upstream_status',r.status);return json({error:'Property search is temporarily unavailable. Please contact RGJ Commercial.',...(params.get('check')==='1'?{upstreamStatus:r.status}:{} )},502)}
  const data=await r.json();if(!Array.isArray(data.value))throw Error('Unexpected response');
  const rows=data.value.slice(0,20),listings=rows.map(normalize).filter(Boolean);
  try{const covers=await loadCoverPhotos(listings.filter(x=>x.address).map(x=>x.key),env,fetcher);for(const listing of listings)if(listing.address)listing.image=covers.get(listing.key)||null;}catch{console.info('idx_cover_photos_unavailable');}
  const page=Number(params.get('page')||1);
  // Pseudonymous access trail, with no token, listing content or consumer contact data.
  const ip=request.headers.get('x-forwarded-for')?.split(',')[0]||'unknown';
  const viewer=createHash('sha256').update(new Date().toISOString().slice(0,10)+ip).digest('hex').slice(0,16);
  console.info(JSON.stringify({event:'idx_search',viewer,page,city:params.get('city')||'',deal:params.get('deal')||'',size:params.get('size')||'',returned:listings.length}));
  if(params.get('check')==='1')return json({status:'connected',returned:rows.length,displayable:listings.length,withPhotos:listings.filter(x=>x.image).length,coordinatesSelected,withCoordinates:listings.filter(x=>x.lat!==null).length,withinCities:rows.every(x=>{const cities=params.getAll('city').filter(Boolean);return !cities.length||cities.some(city=>city==='Toronto'?(x.City==='Toronto'||x.City?.startsWith('Toronto ')):city==='Etobicoke'?(['Etobicoke','Toronto W06','Toronto W07','Toronto W08','Toronto W09','Toronto W10'].includes(x.City)||x.City==='Toronto'&&x.CityRegion==='Etobicoke'):x.City===city)}),allActive:rows.every(x=>x.StandardStatus==='Active'),withinBuilding:rows.every(x=>!params.get('building')||x.FreestandingYN===(params.get('building')==='freestanding')),sortOrdered:rows.every((x,i)=>{if(!i||!params.get('sort'))return true;const sort=params.get('sort'),field=sort.startsWith('price-')?'ListPrice':params.get('type')==='Land'?'LotSizeArea':'BuildingAreaTotal';return Number.isFinite(x[field])&&Number.isFinite(rows[i-1][field])&&(sort.endsWith('-asc')?rows[i-1][field]<=x[field]:rows[i-1][field]>=x[field]);}),allIndustrial:rows.every(x=>x.PropertySubType==='Industrial'),withinType:rows.every(x=>params.get('type')==='Investment'?isInvestment(x):x.PropertySubType===(params.get('type')||'Industrial')),expandedInvestmentMatches:rows.filter(x=>isInvestment(x)&&x.PropertySubType!=='Investment').length,caseInsensitiveKeywordMatches:rows.filter(x=>isInvestment(x)&&x.PropertySubType!=='Investment'&&typeof x.PublicRemarks==='string'&&!x.PublicRemarks.includes('investment')).length,subleasesReturned:rows.filter(x=>x.TransactionType==='For Sub-Lease').length,withinTransaction:rows.every(x=>!params.get('deal')||(params.get('deal')==='Sale'?x.TransactionType==='For Sale':['For Lease','For Sub-Lease'].includes(x.TransactionType))),allBrokerage:rows.every(x=>!!x.ListOfficeName),withinAdditional:rows.every(x=>(!params.get('height')||(Number.isFinite(x.ClearHeightFeet)&&x.ClearHeightFeet+(Number.isFinite(x.ClearHeightInches)?x.ClearHeightInches:0)/12>=Number(params.get('height'))))&&(!params.get('truck')||Number.isFinite(x.TruckLevelShippingDoors)&&x.TruckLevelShippingDoors>=Number(params.get('truck')))&&(!params.get('drive')||Number.isFinite(x.DriveInLevelShippingDoors)&&x.DriveInLevelShippingDoors>=Number(params.get('drive')))),sizeUnits:rows.every(x=>x.BuildingAreaUnits==='Square Feet'),sizeBasis:params.get('type')==='Land'?'acres':'square-feet',withinSize:rows.every(x=>{if(params.get('type')==='Land'){const area=landAcres(x);return (!params.get('min')&&!params.get('max'))||(area!==null&&(!params.get('min')||area>=Number(params.get('min'))-0.00000001)&&(!params.get('max')||area<=Number(params.get('max'))+0.00000001));}if(params.has('min')||params.has('max'))return (!params.get('min')||x.BuildingAreaTotal>=Number(params.get('min')))&&(!params.get('max')||x.BuildingAreaTotal<=Number(params.get('max')));if(!params.get('size'))return true;const[a,b]=params.get('size').split('-').map(Number);return x.BuildingAreaTotal>=a&&(!b||x.BuildingAreaTotal<b)}),hasMore:rows.length===20&&page<5});
  return json({status:'connected',listings,hasMore:rows.length===20&&page<5,checkedAt:new Date().toISOString()});
 }catch{console.error('proptx_request_failed');return json({error:'Property search is temporarily unavailable. Please contact RGJ Commercial.'},502)}
}
export default {fetch(request){return handle(request)}};

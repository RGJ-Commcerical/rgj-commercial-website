(() => {
  const form=document.getElementById('live-filters');
  if(!form)return;
  const status=document.getElementById('live-status'),grid=document.getElementById('live-results'),limitNote=document.getElementById('results-limit');
  let controller;
  const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
  // Compact result row: address, size, price, clear height and shipping doors only. Selecting a row opens
  // the property page, which shows every other detail including the listing brokerage.
  const clear=x=>x.clearFt===null||x.clearFt===undefined?'—':x.clearFt+"'"+(x.clearIn?' '+x.clearIn+'"':'');
  const doors=x=>x.truckDoors==null&&x.driveDoors==null?'—':`${x.truckDoors??0} TL · ${x.driveDoors??0} DI`;
  function row(x,i){
    const tr=el('tr',undefined,'listing-row');tr.dataset.key=x.key;
    const link=el('a',(x.address||'Address available on inquiry')+(x.city?', '+x.city.replace(/^Toronto [A-Z]\d+$/,'Toronto'):''));
    link.href='property.html?'+new URLSearchParams({listing:x.key,back:location.search.slice(1)});
    const num=el('td',undefined,'row-number');num.append(el('span',String(i+1),'row-pin'));
    const addr=el('td',undefined,'row-address');addr.append(link);
    const price=x.price===null?'Contact for price':new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD',maximumFractionDigits:2}).format(x.price)+(x.priceUnit?' '+x.priceUnit:'');
    const cell=(label,text,cls)=>{const td=el('td',text,cls);td.dataset.label=label;return td;};
    tr.append(num,addr,cell('Size',x.area!==null?`${Number(x.area).toLocaleString('en-CA',{maximumFractionDigits:x.type==='Land'?4:2})} ${x.areaUnits==='Square Feet'?'SF':x.areaUnits||''}`:'—'),cell('Price',price,'row-price'),cell('Clear height',clear(x)),cell('Shipping doors',doors(x)));
    tr.addEventListener('click',e=>{if(!e.target.closest('a')&&!window.getSelection()?.toString())link.click();});
    tr.addEventListener('mouseenter',()=>document.dispatchEvent(new CustomEvent('rgj:hover',{detail:x.key})));
    tr.addEventListener('mouseleave',()=>document.dispatchEvent(new CustomEvent('rgj:hover',{detail:null})));
    return tr;
  }
  const sizeNumber=v=>Number(v.replaceAll(',',''));
  function formatSize(field){const old=field.value,caret=field.selectionStart??old.length,before=old.slice(0,caret).replace(/[^0-9.]/g,'').length,parts=old.replace(/[^0-9.]/g,'').split('.');field.value=parts[0].replace(/\B(?=(\d{3})+(?!\d))/g,',')+(parts.length>1?'.'+parts.slice(1).join('').slice(0,form.elements.type.value==='Land'?4:2):'');let pos=0,count=0;while(pos<field.value.length&&count<before){if(/[0-9.]/.test(field.value[pos]))count++;pos++;}field.setSelectionRange(pos,pos);}
  for(const name of ['min','max']){const field=form.elements.namedItem(name);field.addEventListener('input',()=>formatSize(field));}
  function updateOffMarket(){const q=parameters(),land=q.get('type')==='Land',lines=['Hi Rob,','',"I would like to inquire about off-market properties matching these requirements:",'','Type: '+(q.get('type')||'Industrial'),'Cities: '+(q.getAll('city').join(', ')||'GTA and surrounding areas'),'Transaction: '+(q.get('deal')==='Sale'?'Purchase':q.get('deal')==='Lease'?'Lease (including sublease)':'Purchase or lease')];if(q.get('min')||q.get('max'))lines.push((land?'Land area: ':'Building size: ')+(q.get('min')?Number(q.get('min')).toLocaleString('en-CA',{maximumFractionDigits:land?4:2}):'Any minimum')+' to '+(q.get('max')?Number(q.get('max')).toLocaleString('en-CA',{maximumFractionDigits:land?4:2}):'Any maximum')+(land?' acres':' SF'));if(q.get('building'))lines.push('Building type: '+(q.get('building')==='freestanding'?'Free standing':'Multi-tenant'));for(const [name,label] of [['height','Minimum clear height (feet)'],['truck','Minimum truck-level doors'],['drive','Minimum drive-in doors']])if(q.get(name))lines.push(label+': '+q.get(name));lines.push('','Please contact me to discuss available opportunities.','');document.getElementById('off-market-inquiry').href='mailto:rob@rgjcommercial.com?subject='+encodeURIComponent('Off-market property inquiry | RGJ Commercial')+'&body='+encodeURIComponent(lines.join('\n'));}
  document.getElementById('off-market-inquiry').addEventListener('click',updateOffMarket);
  form.addEventListener('input',updateOffMarket);form.addEventListener('change',updateOffMarket);
  function parameters(){const q=new URLSearchParams(new FormData(form));for(const name of ['min','max'])if(q.has(name))q.set(name,q.get(name).replaceAll(',',''));for(const [k,v] of [...q])if(!v)q.delete(k);return q;}
  // Loads every result page (the feed allows up to 5 pages of 20) so all matches show on one map and one list.
  async function search(){
    controller?.abort();controller=new AbortController();const activeController=controller;grid.replaceChildren();grid.setAttribute('aria-busy','true');limitNote.textContent='';
    const q=parameters();updateOffMarket();const sort=q.get('sort')||'';document.getElementById('sort-note').textContent=sort.startsWith('size-')?(q.get('type')==='Land'?'Size sorting includes listings with land area reported in acres.':'Size sorting includes listings with building area reported in square feet.'):sort.startsWith('price-')?'Prices are sorted by the listed asking amount. Sale prices and lease rates use different bases; choose a transaction to compare similar terms.':'';history.replaceState(null,'',location.pathname+(q.size?'?'+q:''));
    const brief=new URLSearchParams(q);brief.set('type',form.elements.type.value);document.getElementById('search-brief').href='contact.html?'+brief;
    status.textContent='Searching active property listings…';
    const all=[];let more=true,checkedAt;
    try {
      for(let page=1;more&&page<=5;page++){
        q.set('page',String(page));
        const r=await fetch('/api/proptx?'+q,{cache:'no-store',signal:activeController.signal});const data=await r.json();
        if(!r.ok||data.status!=='connected'){if(page>1)break;throw Error(data.error||'Live property search is being configured. Please contact RGJ Commercial for available properties.');}
        if(controller!==activeController)return;
        all.push(...data.listings);more=data.hasMore;checkedAt=data.checkedAt;
        grid.replaceChildren(...all.map(row));
        if(more&&page<5)status.textContent=`Loading listings… ${all.length} so far.`;
      }
      if(controller!==activeController)return;
      document.dispatchEvent(new CustomEvent('rgj:listings',{detail:all}));
      status.textContent=all.length?`${all.length} listing${all.length===1?'':'s'} found. Click a pin for a photo and address, or a row to open a property. Availability and asking terms must be confirmed.`:'No active listings match these criteria. Try another city or size range.';
      if(more)limitNote.textContent='Showing the first 100 matches. Narrow the city, size or transaction filters to see the rest.';
      if(checkedAt)document.getElementById('feed-checked').textContent='Last checked: '+new Date(checkedAt).toLocaleString('en-CA',{timeZone:'America/Toronto'})+' ET';
    } catch(e){if(e.name!=='AbortError' && controller===activeController){status.textContent=e.message;grid.replaceChildren();document.dispatchEvent(new CustomEvent('rgj:listings',{detail:[]}));}}
    finally{if(controller===activeController)grid.setAttribute('aria-busy','false');}
  }
  form.elements.sort.addEventListener('change',()=>{validateRange();if(!form.reportValidity())return;search();});
  form.addEventListener('submit',e=>{e.preventDefault();validateRange();if(!form.reportValidity())return;search();document.getElementById('live-status')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});});
  function validateRange(){const a=form.elements.min,b=form.elements.max;a.setCustomValidity(sizeNumber(a.value)>100000000?'Enter a size up to 100,000,000.':'');b.setCustomValidity(a.value&&b.value&&sizeNumber(a.value)>sizeNumber(b.value)?'Maximum size must be at least the minimum size.':sizeNumber(b.value)>100000000?'Enter a size up to 100,000,000.':'');for(const name of ['height','truck','drive']){const f=form.elements.namedItem(name);f.setCustomValidity(f.value&&Number(f.value)>(name==='height'?1000:1000)?'Enter a value up to 1,000.':'');}}
  for(const name of ['min','max','height','truck','drive'])form.elements.namedItem(name).addEventListener('input',validateRange);
  const toggle=document.getElementById('extra-filter-toggle'),extra=document.getElementById('extra-filters');
  function updateToggle(){const count=['building','height','truck','drive'].filter(n=>!form.elements.namedItem(n).disabled&&form.elements.namedItem(n).value!=='').length;toggle.textContent='Additional filters'+(count?' ('+count+')':'')+(extra.hidden?' +':' −');toggle.setAttribute('aria-expanded',String(!extra.hidden));}
  toggle.addEventListener('click',()=>{extra.hidden=!extra.hidden;updateToggle();});extra.addEventListener('input',updateToggle);
  form.addEventListener('reset',()=>{for(const name of ['min','max','height','truck','drive'])form.elements.namedItem(name).setCustomValidity('');setTimeout(()=>{extra.hidden=true;updateToggle();window.RGJCityPicker?.reset();updateSizeMode();search();},0);});
  let sizeMode='';
  function updateSizeMode(clearOnChange=false){const land=form.elements.type.value==='Land',mode=land?'acres':'sf';if(clearOnChange&&sizeMode&&sizeMode!==mode){form.elements.min.value='';form.elements.max.value='';form.elements.min.setCustomValidity('');form.elements.max.setCustomValidity('');}sizeMode=mode;for(const name of ['building','height','truck','drive'])form.elements.namedItem(name).disabled=land;toggle.disabled=land;if(land)extra.hidden=true;updateToggle();document.getElementById('size-range-title').textContent=land?'Acres':'Building size (SF)';document.getElementById('size-min-label').textContent=land?'Minimum acres':'Minimum SF';document.getElementById('size-max-label').textContent=land?'Maximum acres':'Maximum SF';for(const name of ['min','max'])form.elements.namedItem(name).pattern=land?'[0-9,]+([.][0-9]{1,4})?':'[0-9,]+([.][0-9]{1,2})?';}
  form.elements.type.addEventListener('change',()=>updateSizeMode(true));
  const initial=new URLSearchParams(location.search);for(const name of ['deal','type','building','sort']){const field=form.elements.namedItem(name);if(initial.has(name)&&[...field.options].some(o=>o.value===initial.get(name)))field.value=initial.get(name);}
  for(const name of ['min','max','height','truck','drive'])if(/^\d+(\.\d{1,4})?$/.test(initial.get(name)||''))form.elements.namedItem(name).value=initial.get(name);
  if(initial.has('size')&&!initial.has('min')&&!initial.has('max')){const match=/^(\d+)-(\d*)$/.exec(initial.get('size'));if(match){form.elements.min.value=match[1];form.elements.max.value=match[2];}}
  updateSizeMode();
  for(const name of ['min','max'])formatSize(form.elements.namedItem(name));
  if(form.elements.type.value!=='Land'&&['building','height','truck','drive'].some(n=>form.elements.namedItem(n).value!==''))extra.hidden=false;updateToggle();
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')search();});
  setInterval(()=>{if(document.visibilityState==='visible')search();},15*60*1000);
  search();
})();

/* Visual experience layer. No framework or network dependencies. */
const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
let featuredId=1,transitionProduct=null,bagTimer=null,featureSnapshot=null;
const detailsByType={
  headphones:{title:'Keep the sound\nto yourself.',label:'01 / DIGITAL',description:'Over-ear wireless headphones for study, commutes, and dorm life. Confirm the brand, battery life, and accessories with the seller before trading.',facts:[['Category','Digital'],['Condition','Like new'],['Quantity','Only 1']],note:'Check the ear pads, buttons, and connection before confirming the handover.'},
  books:{title:'The next page\nis yours.',label:'02 / BOOKS',description:'Milk and Honey, an English poetry collection. Good for reading between classes or as your first English poetry book. Check the pages and cover at meetup.',facts:[['Category','Books'],['Condition','Well kept'],['Quantity','1 copy']],note:'Flip through the pages at meetup to check for missing pages or heavy writing.'},
  lamp:{title:'A little light\nfor your desk.',label:'03 / LIFESTYLE',description:'A grey adjustable reading lamp for dorm desks or bedside tables. Confirm the power, bulb, and adjustment arm with the seller before buying.',facts:[['Category','Lifestyle'],['Condition','Nearly new'],['Quantity','Only 1']],note:'Plug it in at meetup to confirm the lamp works.'}
};

const renderBrowseBase=renderBrowse;
renderBrowse=function(){
  renderBrowseBase();
  const heading=app.querySelector('.shop-heading');heading.id='catalog';
  app.insertAdjacentHTML('afterbegin','<section class="feature" id="feature" aria-label="Featured products"></section>');
  renderFeature();
  tryFeatureReveal();
};
let featureRevealPlayed=false;
function playFeatureReveal(){
  if(featureRevealPlayed||reduceMotion.matches)return;
  const feature=document.querySelector('.feature');if(!feature)return;
  featureRevealPlayed=true;feature.classList.add('is-revealing');
  setTimeout(()=>feature.classList.remove('is-revealing'),1150);
}
function tryFeatureReveal(){
  if(featureRevealPlayed||reduceMotion.matches)return;
  if(document.querySelector('.brand-intro[open]'))return;
  /* Entrance script not parsed yet on the very first render: retry once the page is ready. */
  if(!document.querySelector('.brand-intro')&&document.readyState==='loading'){
    document.addEventListener('DOMContentLoaded',tryFeatureReveal,{once:true});return;
  }
  playFeatureReveal();
}
document.addEventListener('huishi:intro-done',tryFeatureReveal);
document.addEventListener('huishi:catalogue-live',()=>{featureSnapshot=null;renderFeature();});
function featureKind(p){
  const text=(p.name||'')+' '+(p.categoryName||'');
  if(/lamp|desk light|reading light/i.test(text))return 'lamp';
  if(/headphone|headset|earbud/i.test(text))return 'headphones';
  if(/book|textbook|novel|poetry|reading/i.test(text))return 'books';
  return '';
}
function featureCutout(p){
  const kind=featureKind(p);
  if(kind==='lamp')return 'assets/lamp-cutout.png';
  if(kind==='headphones')return 'assets/headphones-cutout.png';
  if(kind==='books')return 'assets/books-cutout.png';
  return '';
}
function renderFeature(){
  const el=document.querySelector('#feature');if(!el)return;el.hidden=false;
  const visible=products.filter(q=>typeof huishiVisible!=='function'||huishiVisible(q));
  const physical=visible.filter(q=>q.itemType!=='virtual');
  const base=physical.length?physical:visible;
  const cutouts=base.filter(q=>featureCutout(q));
  const picks=['headphones','books','lamp'].map(kind=>cutouts.find(q=>featureKind(q)===kind)).filter(Boolean);
  if(!featureSnapshot && picks.length>=3 && (typeof shopApi==='undefined'||shopApi.isLive())){
    featureSnapshot=picks.slice(0,3);
  }
  const featured=(featureSnapshot||(picks.length>=3?picks:cutouts.length>=3?cutouts.slice(0,3):base)).slice(0,3);
  const wanted=byId(featuredId);
  const p=(wanted&&featured.includes(wanted))?wanted:featured[0];
  if(!p){el.hidden=true;el.innerHTML='';return}
  const d=detailsByType[p.type]||{title:p.name,label:p.categoryName||'CAMPUS EDIT'};
  const featureIndex=featured.indexOf(p)+1;
  el.innerHTML=`<div class="feature-copy"><div class="feature-top"><span>HUI SHI PICKS / CAMPUS EDIT</span><span>0${featureIndex} — ${String(featured.length).padStart(2,'0')}</span></div><h2>${d.title.split('\n').join('<br>')}</h2><p>Second-hand campus finds, traded face to face.<br>Find your next good thing here.</p><div class="feature-actions"><button class="dark-button" data-detail="${p.id}">Explore this product <span>↗</span></button><a href="#catalog" id="scroll-catalog">Browse all ↓</a></div><div class="feature-bottom"><span>SECOND HAND.<br>FIRST CHOICE.</span><div class="feature-tabs" aria-label="Switch featured product">${featured.map(q=>`<button data-feature="${q.id}" aria-label="Featured product ${q.name}" aria-pressed="${q.id===p.id}">${String(featured.indexOf(q)+1).padStart(2,'0')}</button>`).join('')}</div></div></div><div class="feature-visual"><button class="feature-photo" data-detail="${p.id}" aria-label="View ${p.name}"><img src="${escapeHTML(featureCutout(p)||p.image||productAsset(p.type))}" alt="${p.name} reference photo"><span class="photo-open">↗</span></button><div class="feature-label"><div><span>${d.label}</span><strong>${p.name}</strong></div><span class="feature-price">¥${p.price}</span></div><span class="feature-condition">${p.condition||(p.fulfillment==='digital'?'Online delivery':p.fulfillment==='shipping'?'Shipping available':'Campus meetup')} / ${p.itemType==='virtual'?'Virtual item':'Campus deal'}</span></div>`;
}

function renderProduct(id){
  const p=byId(id);if(!p){app.innerHTML='<div class="empty"><h1>Product not found</h1><a class="primary" href="#browse">Back to marketplace</a></div>';return}
  const d=detailsByType[p.type]||{title:p.name,label:p.categoryName||'CAMPUS EDIT',description:p.description||'',facts:[['Category',p.categoryName||'Other'],['Condition',p.condition||'As shown in person'],['Quantity','Only 1']],note:p.note||'Confirm item condition with the seller before trading.'};
  document.body.dataset.page='product';
  app.innerHTML=`<div class="product-breadcrumb"><a href="#browse">Marketplace</a><span>/</span><span>${d.facts[0][1]}</span><span>/</span><span>${p.name}</span></div><div class="product-detail"><div class="detail-gallery"><button class="detail-photo" data-zoom="${p.id}" aria-label="Zoom in on ${p.name}"><img ${transitionProduct===id?'style="view-transition-name:product-photo"':''} src="${p.image||productAsset(p.type)}" alt="${p.name} reference photo"><span class="zoom-label">＋ Zoom in</span></button><div class="gallery-meta"><span>01 / 01</span><span>Product reference photo · Check the actual item at meetup</span></div></div><section class="detail-content"><div class="detail-kicker">${d.label}<span>On-campus meetup</span></div><h1>${p.name}</h1><div class="detail-price"><strong>¥${p.price}</strong><span>${p.condition||'As shown in person'} · Qty 1</span></div><div class="detail-seller"><span class="seller-avatar">${(p.seller||'?')[0]}</span><div><strong>${p.seller||'Seller'}</strong><p>${p.place||''}</p></div><span>Seller</span></div><p class="detail-description">${d.description}</p><dl class="detail-facts">${d.facts.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl><div class="detail-buy"><button class="primary" data-buy="${p.id}">Buy now <span>↗</span></button><button class="secondary" data-add="${p.id}">${cart.includes(id)?'View bag':'Add to cart +'}</button></div><p class="detail-hint">Adding to the cart doesn't reserve the item; confirm availability before paying.</p><div class="detail-section"><h2>Delivery and inspection</h2><p>${d.note}</p><div class="detail-delivery"><span>↔</span><div><strong>Campus meetup · Free</strong><p>Add contact details and agree on a place when ordering.</p></div></div></div><details class="detail-disclosure"><summary>About this demo product</summary><p>This page is a course UI and interaction demo. Images are for reference only and do not represent a real item for sale. No real payment is taken.</p></details></section></div><div class="detail-end"><span>HUISHI / SECONDHAND CAMPUS</span><a href="#browse">Browse more second-hand items ↗</a></div>`;
}

const bag=document.createElement('dialog');bag.className='bag-dialog';bag.setAttribute('aria-labelledby','bag-title');document.body.append(bag);
const zoom=document.createElement('dialog');zoom.className='zoom-dialog';zoom.setAttribute('aria-label','Product image preview');document.body.append(zoom);
function bagContent(highlight){
  bag.innerHTML=`<div class="bag-header"><div><span class="drawer-eyebrow">YOUR SHOPPING BAG</span><h2 id="bag-title">Shopping bag <span>${cart.length.toString().padStart(2,'0')}</span></h2></div><button class="close-icon" id="close-bag" aria-label="Close shopping bag">×</button></div><div class="bag-content">${cart.length?cart.map(id=>{const p=byId(id);return `<article class="bag-item ${id===highlight?'just-added':''}">${art(p)}<div><div class="bag-item-top"><span>${p.condition}</span>${id===highlight?'<span class="added-label">In your bag ✓</span>':''}</div><h3>${p.name}</h3><p>${p.seller} · Qty 1</p><div class="row"><strong>¥${p.price}</strong><button class="remove-item-button" data-bag-remove="${id}" aria-label="Remove ${p.name} from bag"><svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/></svg><span>Remove</span></button></div></div></article>`}).join(''):'<div class="empty"><span class="empty-bag">＋</span><h3>Your bag is empty</h3><p>Pick something you like.</p></div>'}</div><div class="bag-footer">${removed?'<div class="bag-feedback" role="status"><span>Removed from your bag</span><button id="undo">Undo</button></div>':''}<div class="row"><span>Subtotal · ${cart.length} item(s)</span><strong>${money(sum(cart))}</strong></div><p>Free campus meetup. Items in your bag are not reserved.</p><button class="primary wide" id="bag-checkout" ${cart.length?'':'disabled'}>Checkout all items <span>→</span></button><div class="bag-links"><a href="#cart" id="full-cart">View full cart</a><button class="text" id="keep-shopping">Keep browsing</button></div></div>`;
}
// Show the cart drawer without navigating away from the listing.
function openBag(id){bagContent(id);if(!bag.open)bag.showModal()}
function closeBag(){clearTimeout(bagTimer);if(bag.open)bag.close()}
bag.addEventListener('click',e=>{if(e.target===bag){const r=bag.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right)closeBag()}});
zoom.addEventListener('click',e=>{if(e.target===zoom||e.target.closest('[data-close-zoom]'))zoom.close()});

function addToBag(id,button){
  if(busy)return;
  const existed=cart.includes(id);if(!existed){cart.push(id);selected.add(id);save()}
  const img=button.closest('.product,.detail-content')?.querySelector('img')||document.querySelector('.detail-photo img');
  button.textContent='In your bag ✓';button.classList.add('added');
  if(!existed&&img&&!reduceMotion.matches){
    const r=img.getBoundingClientRect(),target=document.querySelector('#count').getBoundingClientRect();
    const flyer=img.cloneNode();flyer.className='flying-product';flyer.style.cssText=`left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;`;document.body.append(flyer);
    const anim=flyer.animate([{transform:'translate(0,0) scale(1)',opacity:.9},{transform:`translate(${target.left-r.left-r.width*.4}px,${target.top-r.top-r.height*.4}px) scale(.06)`,opacity:.25}],{duration:520,easing:'cubic-bezier(.4,0,.2,1)',fill:'forwards'});anim.onfinish=()=>flyer.remove();
  }
  const count=document.querySelector('#count');count.classList.remove('count-pop');void count.offsetWidth;count.classList.add('count-pop');
  clearTimeout(bagTimer);bagTimer=setTimeout(()=>openBag(id),!existed&&!reduceMotion.matches?380:0);
}

// Shared-image transitions with a nonanimated fallback for older browsers.
function showProduct(id,trigger){
  if(busy)return;transitionProduct=id;
  document.querySelectorAll('[style*="view-transition-name"]').forEach(el=>el.style.viewTransitionName='none');
  const img=trigger?.querySelector('img');if(img)img.style.viewTransitionName='product-photo';
  location.hash='product-'+id;
}
function handleRoute(){
  closeBag();if(zoom.open)zoom.close();
  const update=()=>{render();window.scrollTo({top:0,behavior:'instant'})};
  const route=location.hash.slice(1)||'browse';
  const asyncPage=route==='orders'||route==='reports';
  if(document.startViewTransition&&!reduceMotion.matches&&!asyncPage){
    const transition=document.startViewTransition(update);
    transition.finished.finally(()=>{transitionProduct=null;document.querySelectorAll('[style*="view-transition-name"]').forEach(el=>el.style.viewTransitionName='none')});
  }else{update();transitionProduct=null;app.classList.remove('page-enter');void app.offsetWidth;app.classList.add('page-enter')}
}

// Keep the last typed delivery details when moving back and forth.
document.addEventListener('input',e=>{
  if(order&&!order.paid&&e.target.closest('#order-form')){const key={name:'contact',phone:'phone',message:'message',place:'place'}[e.target.name];if(key)order[key]=e.target.value}
});
document.addEventListener('click',e=>{
  const target=e.target.closest('button,a');if(!target)return;
  if(target.dataset.detail)showProduct(+target.dataset.detail,target);
  if(target.dataset.feature){featuredId=+target.dataset.feature;renderFeature();document.querySelector(`[data-feature="${featuredId}"]`).focus({preventScroll:true})}
  if(target.id==='scroll-catalog'){e.preventDefault();document.querySelector('#catalog').scrollIntoView({behavior:reduceMotion.matches?'instant':'smooth',block:'start'})}
  if(['close-bag','keep-shopping','full-cart'].includes(target.id))closeBag();
  if(target.id==='bag-checkout'){const ids=[...cart];closeBag();begin(ids)}
  if(target.dataset.bagRemove)removeFromCart(+target.dataset.bagRemove)
  if(target.dataset.zoom){const p=byId(+target.dataset.zoom);zoom.innerHTML=`<button class="close-icon" data-close-zoom aria-label="Close image preview">×</button><img src="${productAsset(p.type)}" alt="${p.name} enlarged preview"><p>${p.name} · Reference photo</p>`;zoom.showModal()}
});

// Let a removed cart row collapse, then apply the existing removal/undo logic.
document.addEventListener('click',e=>{
  const button=e.target.closest('[data-remove]');if(!button||button.dataset.animated==='yes'||reduceMotion.matches)return;
  const item=button.closest('.cart-item');if(!item)return;
  e.preventDefault();e.stopImmediatePropagation();button.dataset.animated='yes';
  const animation=item.animate([{opacity:1,maxHeight:item.offsetHeight+'px',transform:'translateX(0)'},{opacity:0,maxHeight:'0px',paddingTop:'0px',paddingBottom:'0px',marginTop:'0px',transform:'translateX(20px)'}],{duration:240,easing:'ease',fill:'forwards'});
  animation.onfinish=()=>button.click();
},true);

// Same collapse for a row removed inside the side bag.
document.addEventListener('click',e=>{
  const button=e.target.closest('[data-bag-remove]');if(!button||button.dataset.animated==='yes'||reduceMotion.matches)return;
  const item=button.closest('.bag-item');if(!item)return;
  e.preventDefault();e.stopImmediatePropagation();button.dataset.animated='yes';
  item.style.overflow='hidden';
  const animation=item.animate([{opacity:1,maxHeight:item.offsetHeight+'px',transform:'translateX(0)'},{opacity:0,maxHeight:'0px',paddingTop:'0px',paddingBottom:'0px',transform:'translateX(14px)'}],{duration:220,easing:'ease',fill:'forwards'});
  animation.onfinish=()=>button.click();
},true);

// Gentle pointer parallax on the featured photo; desktop fine pointers only.
const finePointer=window.matchMedia('(hover:hover) and (pointer:fine)');
let parallaxFrame=0,parallaxEvent=null;
document.addEventListener('pointermove',e=>{
  if(!finePointer.matches||reduceMotion.matches||!e.target.closest?.('.feature-visual'))return;
  parallaxEvent=e;if(parallaxFrame)return;
  parallaxFrame=requestAnimationFrame(()=>{
    parallaxFrame=0;
    const visual=parallaxEvent.target.closest('.feature-visual');if(!visual)return;
    const img=visual.querySelector('.feature-photo img');if(!img)return;
    const r=visual.getBoundingClientRect();
    img.style.setProperty('--px',(((parallaxEvent.clientX-r.left)/r.width-.5)*16).toFixed(2)+'px');
    img.style.setProperty('--py',(((parallaxEvent.clientY-r.top)/r.height-.5)*12).toFixed(2)+'px');
  });
},{passive:true});
document.addEventListener('pointerout',e=>{
  const visual=e.target.closest?.('.feature-visual');if(!visual)return;
  if(e.relatedTarget&&visual.contains(e.relatedTarget))return;
  const img=visual.querySelector('.feature-photo img');if(!img)return;
  img.style.removeProperty('--px');img.style.removeProperty('--py');
},{passive:true});

const renderCartBase=renderCart;
renderCart=function(){
  const old=document.querySelector('.summary .total strong');const before=old?Number(old.textContent.replace(/[^0-9.]/g,'')):null;
  renderCartBase();
  const el=document.querySelector('.summary .total strong'),after=sum(cart.filter(id=>selected.has(id)));
  if(before!==null&&before!==after&&!reduceMotion.matches){const start=performance.now();const tick=now=>{if(!el.isConnected)return;const t=Math.min((now-start)/260,1);el.textContent=money(before+(after-before)*(1-Math.pow(1-t,3)));if(t<1)requestAnimationFrame(tick)};requestAnimationFrame(tick)}
};

renderSuccess=function(){
  if(!order?.paid){location.hash='cart';return}
  app.innerHTML=`<div class="success-stage"><div class="success-heading"><div class="drawn-check"><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="36"/><path d="M23 41l11 11 24-25"/></svg></div><span class="receipt-kicker">PAYMENT COMPLETE</span><h1>Payment complete.</h1><p>Next, agree on a meetup time with the seller.</p></div><section class="receipt"><div class="receipt-header"><span class="receipt-brand">HUI SHI / HUISHI</span><span>Demo receipt</span></div><div class="receipt-total"><span>Demo total paid</span><strong>${money(sum(order.ids))}</strong><span class="paid-stamp">PAID ✓</span></div><div class="receipt-items">${mini(order.ids)}</div><dl class="receipt-info"><div><dt>Checkout no.</dt><dd>${order.number}</dd></div><div><dt>Contact</dt><dd>${escapeHTML(order.contact)}</dd></div><div><dt>Meetup place</dt><dd>${escapeHTML(order.place)}</dd></div><div><dt>Payment method</dt><dd>${method==='wallet'?'Campus wallet':'Scan to pay'} (demo)</dd></div></dl><div class="receipt-bottom"><span class="receipt-bars" aria-hidden="true"></span><p>Course prototype; no real charge.</p></div></section><div class="success-actions"><a href="#browse" class="primary">Keep exploring ↗</a><a href="#cart">Back to cart</a></div></div>`;
  if(!reduceMotion.matches){const c=document.createElement('div');c.className='confetti';c.setAttribute('aria-hidden','true');c.innerHTML=Array.from({length:24},(_,i)=>`<i style="--x:${(i*37)%100}%;--delay:${i%6*.09}s;--rot:${i*37}deg;--color:${['#eb5e0b','#f5bc81','#d8c8a9','#8b8d65'][i%4]}"></i>`).join('');app.append(c);setTimeout(()=>c.remove(),2800)}
};
render();

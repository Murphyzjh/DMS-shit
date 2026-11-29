/* Shared rounded line icons, floating navigation and tactile button feedback. */
const iconPaths={
  arrowUp:'<path d="M6 18 18 6M6 6h12v12"/>',
  arrowRight:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  arrowDown:'<path d="M12 4v16m-6-6 6 6 6-6"/>',
  exchange:'<path d="M4 8h16m-4-4 4 4-4 4M20 16H4m4-4-4 4 4 4"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  bag:'<path d="M5 8h14l1 12H4L5 8Z"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/>',
  wallet:'<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 8V5a2 2 0 0 1 2-2h12M21 11h-6v5h6"/><path d="M17 13.5h.01"/>',
  scan:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/><rect x="7" y="7" width="3" height="3" rx=".5"/><rect x="14" y="7" width="3" height="3" rx=".5"/><rect x="7" y="14" width="3" height="3" rx=".5"/><path d="M14 14h3v3h-3z"/>',
  location:'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.4"/>'
};
function uiIcon(name){return `<svg class="ui-icon icon-${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${iconPaths[name]||iconPaths.arrowRight}</svg>`}
const siteHeader=document.querySelector('header');
siteHeader.classList.add('site-header');
const navShell=document.createElement('div');navShell.className='nav-shell';
while(siteHeader.firstChild)navShell.append(siteHeader.firstChild);
siteHeader.append(navShell);
const headerSearch = navShell.querySelector('.nav-search');
if (document.body.dataset.account && headerSearch) {
  navShell.querySelector('.brand').after(headerSearch);
  new ResizeObserver(() => {
    document.body.style.setProperty('--site-header-height', siteHeader.offsetHeight + 'px');
  }).observe(siteHeader);
}
siteHeader.querySelector('nav').setAttribute('aria-label','Main navigation');
const cartLink=siteHeader.querySelector('a[href="#cart"]');
cartLink.insertAdjacentHTML('afterbegin',uiIcon('bag'));
let navFloating=false,navRaf=0;
function applyFloatingNav(){
  const y=window.scrollY||window.pageYOffset||0;
  /* Hysteresis: enter floating after 60px, leave after 24px, so wheel scrolling near the threshold cannot flicker. */
  const next=navFloating?y>24:y>60;
  if(next!==navFloating){navFloating=next;siteHeader.classList.toggle('is-floating',next)}
}
function syncFloatingNav(){if(navRaf)return;navRaf=requestAnimationFrame(()=>{navRaf=0;applyFloatingNav()})}
window.addEventListener('scroll',syncFloatingNav,{passive:true});syncFloatingNav();

const glyphIcons={'↗':'arrowUp','→':'arrowRight','↓':'arrowDown','↔':'exchange','×':'close','✓':'check','＋':'plus'};
function decorateIcons(){
  iconObserver.disconnect();
  const roots=[siteHeader,document.querySelector('#app'),...document.querySelectorAll('dialog')];
  roots.forEach(root=>{
    root.querySelectorAll('.payment-symbol').forEach(el=>{if(el.querySelector('svg'))return;el.innerHTML=uiIcon(el.textContent.includes('¥')?'wallet':'scan')});
    const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement.closest('svg,script,style,textarea,option')?NodeFilter.FILTER_REJECT:/[↗→↓↔×✓＋]/.test(n.nodeValue)?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT});
    const nodes=[];while(walk.nextNode())nodes.push(walk.currentNode);
    nodes.forEach(node=>{const fragment=document.createDocumentFragment();node.nodeValue.split(/([↗→↓↔×✓＋])/).forEach(part=>{if(glyphIcons[part]){const temp=document.createElement('span');temp.innerHTML=uiIcon(glyphIcons[part]);fragment.append(temp.firstChild)}else if(part)fragment.append(document.createTextNode(part))});node.replaceWith(fragment)});
  });
  iconObserver.observe(document.body,{childList:true,subtree:true});
}
const iconObserver=new MutationObserver(decorateIcons);decorateIcons();

// A short release spring, only for actionable buttons, never for product images.
document.addEventListener('click',e=>{
  const button=e.target.closest('.primary,.secondary,.dark-button,.close-icon,.feature-tabs button');
  if(!button||button.disabled||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  button.animate([{transform:'scale(.96)'},{transform:'scale(1.025)',offset:.55},{transform:'scale(1)'}],{duration:300,easing:'cubic-bezier(.2,.75,.3,1)'});
});

// Magnetic pull + cursor sheen for the primary calls to action; mouse pointers only.
if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const magneticSelector='.primary,.dark-button';
  let magneticFrame=0,magneticEvent=null;
  document.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse')return;
    const button=e.target.closest?.(magneticSelector);
    if(!button||button.disabled)return;
    magneticEvent=e;if(magneticFrame)return;
    magneticFrame=requestAnimationFrame(()=>{
      magneticFrame=0;
      const target=magneticEvent.target.closest?.(magneticSelector);if(!target||!target.isConnected)return;
      const r=target.getBoundingClientRect();
      const x=((magneticEvent.clientX-r.left)/r.width-.5)*2;
      const y=((magneticEvent.clientY-r.top)/r.height-.5)*2;
      target.style.translate=(x*4).toFixed(2)+'px '+(y*3).toFixed(2)+'px';
    });
  },{passive:true});
  document.addEventListener('pointerout',e=>{
    const button=e.target.closest?.(magneticSelector);
    if(!button)return;
    if(e.relatedTarget&&button.contains(e.relatedTarget))return;
    button.style.translate='';
  });
}

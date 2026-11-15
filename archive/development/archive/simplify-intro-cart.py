from pathlib import Path
import re
base=Path('outputs/campus-market')
p=base/'brand-intro.js';s=p.read_text(encoding='utf-8')
a=s.index('intro.innerHTML=');b=s.index('document.body.append(intro);',a)
markup=s[a:b]
markup=re.sub(r'<div class="intro-top">.*?</div>','',markup)
markup=markup.replace('<p class="intro-campus">北师香港浸会大学 · 校园闲置交易</p>','<p class="intro-signature">HUI SHI / CAMPUS MARKET</p>')
markup=re.sub(r'<div class="intro-bottom">.*?<div class="intro-progress" aria-hidden="true"><span></span></div>','',markup)
s=s[:a]+markup+'''document.body.append(intro);
intro.tabIndex=-1;
let introTimer=null,introOpener=null,introClosing=false;
function openIntro(){
 if(intro.open)return;
 introOpener=document.activeElement;introClosing=false;
 intro.classList.remove('is-closing');intro.showModal();intro.focus();
 clearTimeout(introTimer);introTimer=setTimeout(finishIntro,6500);
}
function finishIntro(){
 if(!intro.open||introClosing)return;
 introClosing=true;clearTimeout(introTimer);
 try{sessionStorage.setItem('huishi-intro-v3','seen')}catch{}
 const close=()=>{intro.close();introClosing=false;if(introOpener?.isConnected&&introOpener!==document.body)introOpener.focus({preventScroll:true});else document.querySelector('.brand')?.focus({preventScroll:true})};
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){close();return}
 intro.classList.add('is-closing');setTimeout(close,420);
}
intro.addEventListener('cancel',e=>{e.preventDefault();finishIntro()});
intro.addEventListener('click',finishIntro);
intro.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();finishIntro()}});
let seenIntro=false;try{seenIntro=sessionStorage.getItem('huishi-intro-v3')==='seen'}catch{}
if(!seenIntro)openIntro();
''';p.write_text(s,encoding='utf-8')
p=base/'index.html';s=p.read_text(encoding='utf-8');s=re.sub(r'<footer>.*?</footer>','<footer><span>© 2026 会拾 HUISHI</span></footer>',s);p.write_text(s,encoding='utf-8')
trash='<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/></svg>'
p=base/'app.js';s=p.read_text(encoding='utf-8')
s=s.replace('<button class="text" data-remove="${id}">移出购物车</button>', '<button class="remove-item-button" data-remove="${id}" aria-label="从购物车删除${p.name}">'+trash+'<span>删除</span></button>')
a=s.index('if(b.dataset.remove){');b=s.index('if(b.dataset.add)',a)
s=s[:a]+"if(b.dataset.remove)removeFromCart(+b.dataset.remove);if(b.id==='undo')undoCartRemoval();"+s[b:]
helper='''
function refreshCartViews(){
 const route=location.hash.slice(1)||'browse';
 if(route==='cart')renderCart();else if(route==='browse')renderBrowse();else if(route.startsWith('product-'))renderProduct(Number(route.split('-')[1]));
 if(typeof bag!=='undefined'&&bag.open){bagContent();(bag.querySelector('[data-bag-remove]')||bag.querySelector('#close-bag')).focus({preventScroll:true})}
}
function removeFromCart(id){
 const index=cart.indexOf(id);if(index<0)return;
 clearTimeout(window.undoTimer);removed={id,index,wasSelected:selected.has(id)};
 cart=cart.filter(x=>x!==id);selected.delete(id);save();refreshCartViews();
 if(!bag.open){toast('已从购物车删除');const undo=document.createElement('button');undo.id='undo';undo.textContent='撤销';document.querySelector('#toast').append(undo);clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>document.querySelector('#toast').style.display='none',6000)}
 window.undoTimer=setTimeout(()=>{removed=null;document.querySelector('.bag-feedback')?.remove()},6000);
}
function undoCartRemoval(){
 if(!removed)return;
 clearTimeout(window.undoTimer);const restore=removed;removed=null;
 if(!cart.includes(restore.id)){cart.splice(restore.index,0,restore.id);if(restore.wasSelected)selected.add(restore.id)}
 save();refreshCartViews();if(!bag.open)toast('已恢复商品');
}
'''
s=s.replace("document.addEventListener('change'",helper+"\ndocument.addEventListener('change'",1);p.write_text(s,encoding='utf-8')
p=base/'experience.js';s=p.read_text(encoding='utf-8')
s=s.replace('<button class="text" data-bag-remove="${id}">移除</button>','<button class="remove-item-button" data-bag-remove="${id}" aria-label="从购物袋删除${p.name}">'+trash+'<span>删除</span></button>')
s=s.replace('<div class="bag-footer"><div class="row">','<div class="bag-footer">${removed?\'<div class="bag-feedback" role="status"><span>已从购物袋删除</span><button id="undo">撤销</button></div>\':\'\'}<div class="row">')
s=s.replace("if(target.dataset.bagRemove){const id=+target.dataset.bagRemove;cart=cart.filter(x=>x!==id);selected.delete(id);save();bagContent();if(location.hash==='#cart')renderCart()}","if(target.dataset.bagRemove)removeFromCart(+target.dataset.bagRemove)")
p.write_text(s,encoding='utf-8')

/* Minimal first-session entrance; auto-dismiss or click / keyboard to continue. */
const intro=document.createElement('dialog');
intro.className='brand-intro';
intro.setAttribute('aria-labelledby','intro-title');
intro.setAttribute('aria-describedby','intro-story');
intro.innerHTML=`<div class="intro-center"><div class="intro-logo"><img src="assets/huishi-logo.svg" alt="" width="115" height="115"></div><div class="intro-name"><h1 id="intro-title">会拾</h1><span>HUI SHI</span></div><div id="intro-story" class="intro-story"><div><span class="story-character">会</span><p>取自学校名字中的「浸会」<br><strong>也代表同学之间的相遇</strong></p></div><span class="story-divider" aria-hidden="true"></span><div><span class="story-character">拾</span><p>拾起闲置，重新发现价值<br><strong>让好物继续被使用</strong></p></div></div><p class="intro-signature">HUI SHI / CAMPUS MARKET</p></div>`;
document.body.append(intro);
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
 try{sessionStorage.setItem('huishi-intro-v7','seen')}catch{}
 const close=()=>{intro.close();document.dispatchEvent(new Event('huishi:intro-done'));introClosing=false;if(introOpener?.isConnected&&introOpener!==document.body)introOpener.focus({preventScroll:true});else document.querySelector('.brand')?.focus({preventScroll:true})};
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){close();return}
 intro.classList.add('is-closing');setTimeout(close,420);
}
intro.addEventListener('cancel',e=>{e.preventDefault();finishIntro()});
intro.addEventListener('click',finishIntro);
intro.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();finishIntro()}});
let seenIntro=false;try{seenIntro=sessionStorage.getItem('huishi-intro-v7')==='seen'}catch{}
if(!seenIntro)openIntro();

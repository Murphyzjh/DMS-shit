const {chromium}=require('C:/Users/13108/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root='C:/Users/13108/Desktop/会拾校园二手平台/website/';
const out='C:/Users/13108/Desktop/会拾校园二手平台/development/';
(async()=>{
  const browser=await chromium.launch({headless:true,channel:'msedge'});
  const page=await browser.newPage({viewport:{width:1427,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{try{sessionStorage.setItem('huishi-intro-v3','seen')}catch{}});
  const probe=()=>page.evaluate(()=>{
    const q=s=>document.querySelector(s);
    const r=s=>{const b=q(s).getBoundingClientRect();return {left:+b.left.toFixed(1),right:+b.right.toFixed(1),top:+b.top.toFixed(1),bottom:+b.bottom.toFixed(1),height:+b.height.toFixed(1)}};
    const shell=r('.nav-shell'),nav=r('.nav-shell nav'),brand=r('.brand'),avatar=r('.avatar');
    const link=r('.nav-shell nav a');
    const pillL=shell.left+8,pillR=shell.right-8,pillT=shell.top+11,pillB=shell.bottom-11;
    return {vw:innerWidth,floating:q('header').classList.contains('is-floating'),
      navCenter:+((nav.left+nav.right)/2).toFixed(1),navTextCenterY:+((nav.top+nav.bottom)/2).toFixed(1),
      brand:brand,avatar:avatar,logoW:+q('.nav-shell .logo').getBoundingClientRect().width.toFixed(1),
      pill:{left:+pillL.toFixed(1),right:+pillR.toFixed(1),top:+pillT.toFixed(1),bottom:+pillB.toFixed(1)},
      linkBottom:link.bottom};
  });
  await page.goto('file:///'+root+'index.html#browse');
  await page.waitForTimeout(900);
  console.log('TOP',JSON.stringify(await probe()));
  await page.screenshot({path:out+'header-top.png',clip:{x:0,y:0,width:1427,height:90}});

  const samples=[];
  for(const y of [0,90,140,90,40,70,30,0]){
    await page.evaluate(v=>window.scrollTo(0,v),y);
    await page.waitForTimeout(420);
    samples.push(await probe());
  }
  console.log('SAMPLES',JSON.stringify(samples.map(s=>({floating:s.floating,navCenter:s.navCenter,navTextCenterY:s.navTextCenterY,brandLeft:s.brand.left,brandTop:s.brand.top,logoW:s.logoW}))));

  await page.evaluate(()=>window.scrollTo(0,400));
  await page.waitForTimeout(900);
  const pillState=await probe();
  console.log('FLOATING',JSON.stringify(pillState));
  const ok=pillState.brand.left>=pillState.pill.left&&pillState.avatar.right<=pillState.pill.right&&pillState.linkBottom<=pillState.pill.bottom;
  console.log('CONTENT_INSIDE_PILL',ok);
  await page.screenshot({path:out+'header-floating.png'});

  await page.setViewportSize({width:390,height:844});
  await page.goto('file:///'+root+'index.html#browse');
  await page.waitForTimeout(600);
  const mobile=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,pos:getComputedStyle(document.querySelector('.nav-shell nav')).position,navRight:+document.querySelector('.nav-shell nav').getBoundingClientRect().right.toFixed(1),vw:innerWidth}));
  console.log('MOBILE',JSON.stringify(mobile));
  await page.evaluate(()=>window.scrollTo(0,300));
  await page.waitForTimeout(800);
  console.log('MOBILE_FLOATING',JSON.stringify(await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,floating:document.querySelector('header').classList.contains('is-floating')}))));
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.waitForTimeout(500);
  await page.screenshot({path:out+'header-mobile.png',clip:{x:0,y:0,width:390,height:120}});

  await page.setViewportSize({width:760,height:900});
  await page.goto('file:///'+root+'index.html#browse');
  await page.waitForTimeout(600);
  const tablet=await page.evaluate(()=>({pos:getComputedStyle(document.querySelector('.nav-shell nav')).position,overflow:document.documentElement.scrollWidth>innerWidth,navRight:+document.querySelector('.nav-shell nav').getBoundingClientRect().right.toFixed(1)}));
  console.log('TABLET',JSON.stringify(tablet));

  if(errors.length) throw Error(errors.join('\n'));
  await browser.close();
  console.log('PASS');
})().catch(e=>{console.error(e);process.exit(1)});

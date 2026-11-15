const {chromium}=require('C:/Users/13108/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root='C:/Users/13108/Desktop/会拾校园二手平台/website/';
const out='C:/Users/13108/Desktop/会拾校园二手平台/development/';
(async()=>{
  const browser=await chromium.launch({headless:true,channel:'msedge'});
  const page=await browser.newPage({viewport:{width:1427,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{try{sessionStorage.setItem('huishi-intro-v3','seen')}catch{}});
  await page.goto('file:///'+root+'index.html#browse');
  await page.waitForTimeout(80);
  const during=await page.evaluate(()=>{const f=document.querySelector('.feature');return {cls:f?.className,clip:f?getComputedStyle(f).clipPath:'none'}});
  console.log('REVEAL_DURING',JSON.stringify(during));
  await page.screenshot({path:out+'feature-reveal.png'});
  await page.waitForTimeout(1500);
  const after=await page.evaluate(()=>{const f=document.querySelector('.feature');return {cls:f?.className,clip:f?getComputedStyle(f).clipPath:'none'}});
  console.log('REVEAL_AFTER',JSON.stringify(after));

  await page.locator('[data-category="books"]').click();
  await page.waitForTimeout(120);
  const replay=await page.evaluate(()=>document.querySelector('.feature')?.classList.contains('is-revealing'));
  console.log('REVEAL_ON_FILTER',replay);

  await page.goto('file:///'+root+'index.html#cart');
  await page.waitForTimeout(700);
  const box=await page.evaluate(()=>{const cb=document.querySelector('[data-select="1"]');const s=getComputedStyle(cb);return {appearance:s.appearance,size:[s.width,s.height],bg:s.backgroundColor,img:s.backgroundImage.slice(0,40),radius:s.borderRadius}});
  console.log('CHECKBOX',JSON.stringify(box));
  const totalBefore=await page.locator('.total strong').textContent();
  await page.locator('[data-select="1"]').click();
  await page.waitForTimeout(400);
  const totalAfter=await page.locator('.total strong').textContent();
  console.log('TOTAL',totalBefore,'->',totalAfter);
  await page.screenshot({path:out+'cart-checkbox.png'});

  await page.goto('file:///'+root+'index.html#browse');
  await page.reload();
  await page.waitForTimeout(900);
  const buy=page.locator('.dark-button').first();
  await buy.hover();
  const btnBox=await buy.boundingBox();
  await page.mouse.move(btnBox.x+btnBox.width-8,btnBox.y+btnBox.height/2);
  await page.waitForTimeout(320);
  const magnetic=await page.evaluate(()=>{const b=document.querySelector('.dark-button');const s=getComputedStyle(b);return {translate:s.translate,gx:b.style.getPropertyValue('--gx'),sheen:getComputedStyle(b,'::after').opacity}});
  console.log('MAGNETIC',JSON.stringify(magnetic));
  await page.mouse.move(20,20);
  await page.waitForTimeout(320);
  const reset=await page.evaluate(()=>document.querySelector('.dark-button').style.translate);
  console.log('MAGNETIC_RESET',JSON.stringify(reset));
  await page.waitForTimeout(900);
  await page.screenshot({path:out+'products.png'});

  await page.locator('[data-add="3"]').click();
  await page.locator('.bag-dialog[open]').waitFor();
  await page.locator('[data-bag-remove="3"]').click();
  await page.waitForTimeout(700);
  const bagCount=await page.locator('.bag-item').count();
  console.log('BAG_AFTER_REMOVE',bagCount,'errors',errors.length);

  await page.setViewportSize({width:390,height:844});
  await page.goto('file:///'+root+'index.html#browse');
  await page.waitForTimeout(700);
  const mobile=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth}));
  console.log('MOBILE',JSON.stringify(mobile));

  // Intro -> event -> reveal path on a fresh tab.
  const fresh=await browser.newPage({viewport:{width:1280,height:900}});
  const freshErrors=[];fresh.on('pageerror',e=>freshErrors.push(e.message));
  await fresh.goto('file:///'+root+'index.html');
  await fresh.locator('.brand-intro[open]').waitFor({timeout:3000});
  await fresh.keyboard.press('Escape');
  await fresh.waitForTimeout(700);
  const freshReveal=await fresh.evaluate(()=>document.querySelector('.feature')?.classList.contains('is-revealing'));
  console.log('INTRO_THEN_REVEAL',freshReveal,'introErrors',freshErrors.length);

  // Reduced motion must skip the reveal and the magnetic pull.
  const rm=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});
  await rm.addInitScript(()=>{try{sessionStorage.setItem('huishi-intro-v3','seen')}catch{}});
  await rm.goto('file:///'+root+'index.html#browse');
  await rm.waitForTimeout(400);
  const rmState=await rm.evaluate(()=>({reveal:document.querySelector('.feature')?.classList.contains('is-revealing'),sheet:document.styleSheets.length}));
  await rm.locator('[data-buy="1"]').first().hover();
  await rm.waitForTimeout(250);
  const rmMag=await rm.evaluate(()=>document.querySelector('[data-buy="1"]').style.translate);
  console.log('REDUCED',JSON.stringify(rmState),'mag',JSON.stringify(rmMag));

  if(errors.length)throw Error(errors.join('\n'));
  await browser.close();
  console.log('PASS');
})().catch(e=>{console.error(e);process.exit(1)});

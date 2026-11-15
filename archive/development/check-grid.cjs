const {chromium}=require('C:/Users/13108/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root='C:/Users/13108/Desktop/会拾校园二手平台/website/';
const out='C:/Users/13108/Desktop/会拾校园二手平台/development/';
(async()=>{
  const browser=await chromium.launch({headless:true,channel:'msedge'});
  const page=await browser.newPage({viewport:{width:1427,height:900}});
  await page.addInitScript(()=>{try{sessionStorage.setItem('huishi-intro-v3','seen')}catch{}});
  await page.goto('file:///'+root+'index.html#browse');
  await page.waitForTimeout(1500);
  await page.evaluate(()=>window.scrollTo(0,470));
  await page.waitForTimeout(600);
  await page.screenshot({path:out+'grid.png'});
  await page.setViewportSize({width:390,height:844});
  await page.reload();
  await page.waitForTimeout(1200);
  await page.screenshot({path:out+'mobile-browse.png'});
  await browser.close();
  console.log('done');
})().catch(e=>{console.error(e);process.exit(1)});

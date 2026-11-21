const {chromium}=require('C:/Users/13108/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base='http://127.0.0.1:8080';
const path=require('path');
(async()=>{
  const browser=await chromium.launch({headless:true,channel:'msedge'});
  const page=await browser.newPage({viewport:{width:1280,height:1000}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const title='测试发布商品 '+String(Date.now()).slice(-6);

  await page.goto(base+'/login.php');
  await page.locator('[name=email]').fill('seller@mail.bnbu.edu.cn');
  await page.locator('[name=password]').fill('sellerpass');
  await page.locator('form button[type=submit]').click();
  await page.waitForTimeout(700);
  if(!page.url().includes('index.php'))throw Error('seller login failed: '+page.url());

  await page.goto(base+'/seller.php');
  await page.waitForTimeout(700);
  if(!(await page.locator('h1').first().textContent()).includes('我的商品'))throw Error('seller page not loaded');
  const before=await page.locator('.seller-card').count();
  if(before<1)throw Error('seller products missing');

  await page.goto(base+'/seller.php?tab=publish');
  await page.waitForTimeout(300);
  await page.locator('[name=title]').fill(title);
  await page.locator('[name=price]').fill('33');
  await page.locator('[name=category]').selectOption({index:0});
  await page.locator('[name=condition]').selectOption('Good');
  await page.locator('[name=description]').fill('这是整合测试发布的商品，图片来自本地素材。');
  await page.locator('[name=delivery][value=meetup]').check();
  await page.locator('input[type=file][name="images[]"]').setInputFiles(path.resolve('website/assets/books-cutout.png'));
  await page.getByRole('button',{name:'发布商品'}).click();
  await page.waitForTimeout(900);
  if(!page.url().includes('tab=products'))throw Error('publish did not redirect: '+page.url());
  if(!(await page.locator('body').textContent()).includes(title))throw Error('published product not shown');
  if(!(await page.locator('.notice').count()))throw Error('publish flash missing');

  const api=await page.evaluate(async()=>await (await fetch('api/products.php?pageSize=48')).json());
  if(!api.items.some(item=>item.name===title))throw Error('published product missing from buyer catalog');

  if(errors.length)throw Error(errors.join('\n'));
  await browser.close();
  console.log('PASS: seller publish + buyer catalog for', title);
})().catch(e=>{console.error(e);process.exit(1)});

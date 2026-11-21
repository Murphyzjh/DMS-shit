const {chromium}=require('C:/Users/13108/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base='http://127.0.0.1:8080';
(async()=>{
  const browser=await chromium.launch({headless:true,channel:'msedge'});
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const student='v'+String(Date.now()).slice(-9);
  const email=student+'@mail.bnbu.edu.cn';
  const password='Buyer1234';

  await page.goto(base+'/register.php');
  await page.locator('[name=student_id]').fill(student);
  await page.locator('[name=nickname]').fill('直购测试');
  await page.locator('[name=email]').fill(email);
  await page.locator('[name=password]').fill(password);
  await page.locator('[name=confirmation]').fill(password);
  await page.locator('form button[type=submit]').click();
  await page.waitForTimeout(600);
  await page.locator('[name=email]').fill(email);
  await page.locator('[name=password]').fill(password);
  await page.locator('form button[type=submit]').click();
  await page.waitForTimeout(700);

  await page.goto(base+'/index.php#browse');
  await page.waitForTimeout(900);
  await page.locator('[data-detail="2"]').first().click();
  await page.waitForTimeout(500);
  if(!page.url().includes('#product-2'))throw Error('detail did not open: '+page.url());
  await page.locator('[data-buy-to-cart="2"]').first().click();
  await page.waitForTimeout(700);
  if(!page.url().includes('#cart'))throw Error('buy-to-cart did not reach cart: '+page.url());
  if(await page.locator('.cart-item').count()!==1)throw Error('cart row missing after buy-to-cart');

  await page.locator('#checkout').click();
  await page.waitForTimeout(400);
  if(!page.url().includes('#checkout'))throw Error('cart did not reach checkout: '+page.url());
  await page.locator('[name=name]').fill('直购测试');
  await page.locator('[name=phone]').fill('13800002222');
  await page.locator('[name=place]').selectOption({label:'学校图书馆正门'});
  await page.locator('#order-form button[type=submit]').click();
  await page.waitForTimeout(700);
  if(!page.url().includes('#pay'))throw Error('checkout did not reach pay: '+page.url());
  await page.locator('#pay').click();
  await page.waitForTimeout(1200);
  if(!page.url().includes('#success'))throw Error('pay did not reach success: '+page.url());
  if(await page.locator('.receipt').count()!==1)throw Error('receipt missing');

  await page.goto(base+'/index.php#orders');
  await page.waitForTimeout(700);
  const status=await page.locator('.order-status').first().textContent();
  if(!status.includes('已支付'))throw Error('direct buy order not paid: '+status);
  if(errors.length)throw Error(errors.join('\n'));
  await browser.close();
  console.log('PASS: detail buy-to-cart under PHP for', email);
})().catch(e=>{console.error(e);process.exit(1)});

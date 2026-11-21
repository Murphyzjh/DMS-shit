const {chromium}=require('C:/Users/13108/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base='http://127.0.0.1:8080';
(async()=>{
  const browser=await chromium.launch({headless:true,channel:'msedge'});
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const suffix=String(Date.now()).slice(-9);
  const student='v'+suffix;
  const email=student+'@mail.bnbu.edu.cn';
  const password='Buyer1234';

  await page.goto(base+'/index.php');
  await page.waitForTimeout(400);
  if(!(await page.locator('a[href="login.php"]').count()))throw Error('login link missing on index.php');
  if(!(await page.locator('a[href="register.php"]').count()))throw Error('register link missing on index.php');
  await page.locator('a[href="register.php"]').click();
  await page.waitForTimeout(300);
  await page.locator('[name=student_id]').fill(student);
  await page.locator('[name=nickname]').fill('测试买家');
  await page.locator('[name=email]').fill(email);
  await page.locator('[name=password]').fill(password);
  await page.locator('[name=confirmation]').fill(password);
  await page.locator('form button[type=submit]').click();
  await page.waitForTimeout(600);
  if(!page.url().includes('login.php'))throw Error('register did not go to login: '+page.url());
  await page.locator('[name=email]').fill(email);
  await page.locator('[name=password]').fill(password);
  await page.locator('form button[type=submit]').click();
  await page.waitForTimeout(700);
  if(!page.url().includes('index.php'))throw Error('login did not go to index: '+page.url());
  if(!(await page.locator('.account-name').count()))throw Error('account menu missing after login');

  await page.locator('[data-add="4"]').first().click();
  await page.locator('.bag-dialog[open]').waitFor({timeout:4000});
  await page.locator('#close-bag').click();
  await page.waitForTimeout(300);
  await page.goto(base+'/index.php#cart');
  await page.waitForTimeout(700);
  if(await page.locator('.cart-item').count()!==1)throw Error('cart rows after add: '+await page.locator('.cart-item').count());
  if(!(await page.locator('.query-time').count()))throw Error('cart timing missing');

  await page.locator('#checkout').click();
  await page.waitForTimeout(300);
  await page.locator('[name=name]').fill('测试买家');
  await page.locator('[name=phone]').fill('13800001111');
  await page.locator('[name=place]').selectOption({label:'学校图书馆正门'});
  await page.locator('#order-form button[type=submit]').click();
  await page.waitForTimeout(700);
  if(!page.url().includes('#pay'))throw Error('checkout did not reach pay: '+page.url());
  if(!(await page.locator('.query-time').count()))throw Error('checkout timing missing');

  await page.locator('#pay').click();
  await page.waitForTimeout(1200);
  if(!page.url().includes('#success'))throw Error('pay did not reach success: '+page.url());
  if(await page.locator('.receipt').count()!==1)throw Error('receipt missing');

  await page.goto(base+'/index.php#orders');
  await page.waitForTimeout(800);
  if(await page.locator('.order-card').count()<1)throw Error('orders missing');
  const statusText=await page.locator('.order-status').first().textContent();
  if(!statusText.includes('已支付'))throw Error('order status not paid: '+statusText);
  if(!(await page.locator('.query-time').count()))throw Error('orders timing missing');

  await page.locator('[data-order-complete]').first().click();
  await page.waitForTimeout(800);
  const doneText=await page.locator('.order-status').first().textContent();
  if(!doneText.includes('已完成'))throw Error('complete failed: '+doneText);

  if(errors.length)throw Error(errors.join('\n'));
  await browser.close();
  console.log('PASS: real PHP/MySQL flow for', email);
  console.log('STUDENT='+student);
})().catch(e=>{console.error(e);process.exit(1)});

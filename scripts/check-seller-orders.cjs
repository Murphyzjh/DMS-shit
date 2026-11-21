const {chromium}=require('C:/Users/13108/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base='http://127.0.0.1:8080';
(async()=>{
  const browser=await chromium.launch({headless:true,channel:'msedge'});
  const buyerContext=await browser.newContext({viewport:{width:1280,height:900}});
  const buyer=await buyerContext.newPage();
  const sellerContext=await browser.newContext({viewport:{width:1280,height:900}});
  const seller=await sellerContext.newPage();
  const errors=[];buyer.on('pageerror',e=>errors.push(e.message));seller.on('pageerror',e=>errors.push(e.message));
  const student='v'+String(Date.now()).slice(-9);
  const email=student+'@mail.bnbu.edu.cn';

  await buyer.goto(base+'/register.php');
  await buyer.locator('[name=student_id]').fill(student);
  await buyer.locator('[name=nickname]').fill('订单买家');
  await buyer.locator('[name=email]').fill(email);
  await buyer.locator('[name=password]').fill('Buyer1234');
  await buyer.locator('[name=confirmation]').fill('Buyer1234');
  await buyer.locator('form button[type=submit]').click();
  await buyer.waitForTimeout(600);
  await buyer.locator('[name=email]').fill(email);
  await buyer.locator('[name=password]').fill('Buyer1234');
  await buyer.locator('form button[type=submit]').click();
  await buyer.waitForTimeout(700);

  await buyer.goto(base+'/index.php#browse');
  await buyer.waitForTimeout(900);
  await buyer.locator('[data-detail="5"]').first().click();
  await buyer.waitForTimeout(400);
  await buyer.locator('[data-buy-to-cart="5"]').first().click();
  await buyer.waitForTimeout(600);
  if(!buyer.url().includes('#cart'))throw Error('buy-to-cart did not reach cart');
  await buyer.locator('#checkout').click();
  await buyer.waitForTimeout(300);
  await buyer.locator('[name=name]').fill('订单买家');
  await buyer.locator('[name=phone]').fill('13800003333');
  await buyer.locator('[name=place]').selectOption({label:'学校图书馆正门'});
  await buyer.locator('#order-form button[type=submit]').click();
  await buyer.waitForTimeout(600);
  await buyer.locator('#pay').click();
  await buyer.waitForTimeout(1200);
  if(!buyer.url().includes('#success'))throw Error('buyer payment failed: '+buyer.url());

  await seller.goto(base+'/login.php');
  await seller.locator('[name=email]').fill('seller@mail.bnbu.edu.cn');
  await seller.locator('[name=password]').fill('sellerpass');
  await seller.locator('form button[type=submit]').click();
  await seller.waitForTimeout(700);
  await seller.goto(base+'/seller.php?tab=orders');
  await seller.waitForTimeout(500);
  const card=seller.locator('.order-card',{hasText:'视频会员月卡'}).first();
  if(await card.count()===0)throw Error('seller order not found');
  await card.locator('a[href*="tab=order"]').click();
  await seller.waitForTimeout(400);
  await seller.getByRole('button',{name:/确认发货/}).click();
  await seller.waitForTimeout(600);
  if(!(await seller.locator('body').textContent()).includes('等待面交'))throw Error('ship status not updated');

  await buyer.goto(base+'/index.php#orders');
  await buyer.waitForTimeout(600);
  const buyerStatus=await buyer.locator('.order-card',{hasText:'视频会员月卡'}).first().locator('.order-status').textContent();
  if(!(buyerStatus.includes('等待面交') || buyerStatus.includes('待面交')))throw Error('buyer does not see awaiting meetup: '+buyerStatus);

  if(errors.length)throw Error(errors.join('\n'));
  await browser.close();
  console.log('PASS: buyer order appears in seller orders and seller confirms shipment');
})().catch(e=>{console.error(e);process.exit(1)});

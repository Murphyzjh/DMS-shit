const {chromium}=require('C:/Users/13108/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base='http://127.0.0.1:8765/index.html';
const product1={id:1,productId:1,name:'头戴式无线耳机',price:680,seller:'阿澄同学',condition:'九成新',status:'available',productStatus:'available',cartStatus:'available',available:true,requiresShipping:false,image:'assets/demo-placeholder.svg'};
const product2={id:2,productId:2,name:'英文诗集 · Milk and Honey',price:58,seller:'小林的书架',condition:'保存完好',status:'available',productStatus:'available',cartStatus:'available',available:true,requiresShipping:false,image:'assets/demo-placeholder.svg'};
let cart=[Object.assign({},product1)];
let orders=[];

function json(route,data,status=200){return route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});}

(async()=>{
  const browser=await chromium.launch({headless:true,channel:'msedge'});
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({p1})=>{
    window.HUISHI_BOOT={api:true,csrf:'test-csrf',cart:[1],products:[p1]};
  },{p1:product1});

  await page.route('**/api/cart.php',async route=>{
    if(route.request().method()==='POST'){
      const body=route.request().postDataJSON();
      if(body.action==='add'&&!cart.some(i=>i.id===Number(body.product_id))){
        cart.push(Object.assign({},Number(body.product_id)===2?product2:product1));
      }
      if(body.action==='remove')cart=cart.filter(i=>i.id!==Number(body.product_id));
      return json(route,{ok:true,items:cart,ms:12.3});
    }
    return json(route,{ok:true,items:cart,ms:12.3});
  });
  await page.route('**/api/checkout.php',async route=>{
    const body=route.request().postDataJSON();
    const created=body.ids.map(id=>({order_id:100+Number(id),order_no:'ORD_TEST_'+id,product_id:Number(id),product_name:(id===2?product2:product1).name,unit_price:(id===2?product2:product1).price}));
    orders=created.map(o=>({order_id:o.order_id,order_no:o.order_no,product_id:o.product_id,product_name:o.product_name,seller:'卖家',condition:'',unit_price:o.unit_price,status:'pending_payment',meetup_place:body.meetup_place,contact_name:body.contact_name,contact_phone:body.contact_phone,message:body.message,created_at:'2026-11-21 10:00',can_cancel:true,can_complete:false,can_delete:false,image:''}));
    return json(route,{ok:true,orders:created,ms:21.5});
  });
  await page.route('**/api/payment.php',async route=>{
    const body=route.request().postDataJSON();
    const order=orders.find(o=>o.order_id===Number(body.order_id));
    if(order){order.status=body.outcome==='success'?'paid':'pending_payment';order.can_complete=order.status==='paid';}
    return json(route,{ok:true,payment_id:1,order_id:Number(body.order_id),order_no:order?order.order_no:'',payment_status:body.outcome,order_status:order?order.status:'pending_payment',amount:order?order.unit_price:0,ms:18.2});
  });
  await page.route('**/api/orders.php',async route=>{
    if(route.request().method()==='POST'){
      const body=route.request().postDataJSON();
      const order=orders.find(o=>o.order_id===Number(body.order_id));
      if(order&&body.action==='complete'){order.status='completed';order.can_complete=false;order.can_cancel=false;order.can_delete=true;}
      if(order&&body.action==='cancel'){order.status='cancelled';order.can_complete=false;order.can_cancel=false;order.can_delete=true;}
      if(order&&body.action==='delete'){orders=orders.filter(o=>o.order_id!==order.order_id);}
      return json(route,{ok:true,order_id:Number(body.order_id),action:body.action,orders,ms:10.1});
    }
    return json(route,{ok:true,orders,ms:9.4});
  });
  await page.route('**/api/products.php*',route=>json(route,{ok:false,error:'mock'},404));

  await page.goto(base+'#browse');
  await page.waitForTimeout(900);
  await page.locator('[data-add="2"]').first().click();
  await page.waitForTimeout(400);
  if(await page.locator('#count').textContent()!=='2')throw Error('count after add: '+await page.locator('#count').textContent());
  if(await page.locator('.bag-dialog[open]').count())await page.locator('#close-bag').click();

  await page.goto(base+'#cart');
  await page.waitForTimeout(600);
  if(await page.locator('.cart-item').count()!==2)throw Error('cart rows');
  if(!(await page.locator('.query-time').first().textContent()).includes('ms'))throw Error('cart timing missing');

  await page.locator('#checkout').click();
  await page.waitForTimeout(300);
  await page.locator('[name=name]').fill('林同学');
  await page.locator('[name=phone]').fill('13800001111');
  await page.locator('#order-form button[type=submit]').click();
  await page.waitForTimeout(500);
  if(!page.url().includes('#pay'))throw Error('checkout did not navigate to pay: '+page.url());
  if(!(await page.locator('.query-time').first().textContent()).includes('ms'))throw Error('checkout timing missing');

  await page.locator('#pay').click();
  await page.waitForTimeout(900);
  if(!page.url().includes('#success'))throw Error('pay did not succeed: '+page.url());
  if(await page.locator('.receipt').count()!==1)throw Error('receipt missing');
  if(!(await page.locator('.query-time').first().textContent()).includes('ms'))throw Error('pay timing missing');

  await page.goto(base+'#orders');
  await page.waitForTimeout(600);
  if(await page.locator('.order-card').count()!==2)throw Error('orders count');
  if(!(await page.locator('.query-time').first().textContent()).includes('ms'))throw Error('orders timing missing');
  const paidStatus=await page.locator('.order-status').first().textContent();
  if(!paidStatus.includes('已支付'))throw Error('order not paid: '+paidStatus);

  await page.locator('[data-order-complete]').first().click();
  await page.waitForTimeout(600);
  if(!(await page.locator('.order-status').first().textContent()).includes('已完成'))throw Error('complete failed');

  if(errors.length)throw Error(errors.join('\n'));
  await browser.close();
  console.log('PASS: mock API flow (cart add, timing, checkout, pay, orders, complete)');
})().catch(e=>{console.error(e);process.exit(1)});

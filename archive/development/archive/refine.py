from pathlib import Path
p=Path('outputs/campus-market/app.js');s=p.read_text(encoding='utf-8')
s=s.replace("let category='all',sort='default';","let category='all',sort='default',removed=null;")
a=s.index('function steps(');b=s.index('function summary(',a)
s=s[:a]+'''function steps(active){return `<div class="steps" aria-label="结算进度">${['购物车','确认订单','支付'].map((name,i)=>`<span class="step ${active===i+1?'active':active>i+1?'done':''}" ${active===i+1?'aria-current="step"':''}><span class="step-number">${active>i+1?'✓':i+1}</span>${name}</span>`).join('<span class="step-line"></span>')}</div>`}
'''+s[b:]
s=s.replace('<h2>订单小计</h2>','<div class="summary-heading"><h2>结算明细</h2><span>SUMMARY</span></div>').replace('<span>交付方式</span><span>校园面交 · 免运费</span>','<span>面交费用</span><span class="free">免费</span>').replace('<p class="note">购物车不预留库存，请在结算前确认商品状态。</p>','<div class="summary-foot"><span>↔ 校园面交</span><span>数量固定为 1</span></div><p class="note">加入购物车不预留商品，以提交订单时的状态为准。</p>')
s=s.replace('app.innerHTML=`<h1>购物车', 'app.innerHTML=`${steps(1)}<h1>购物车')
s=s.replace('<article class="panel"><div class="seller">','<article class="panel cart-item ${selected.has(id)?\'is-selected\':\'\'}"><div class="seller">')
s=s.replace('<strong>${p.seller}</strong><span style="float:right">','<strong><span class="seller-avatar">${p.seller.slice(0,1)}</span>${p.seller}</strong><span style="float:right">')
s=s.replace('<span class="price">¥${p.price}</span></div></article>','<div class="item-amount"><span class="price">¥${p.price}</span><span class="amount-caption">商品金额</span></div></div></article>')
s=s.replace('<h2>01 / 交付信息</h2>','<h2><span class="section-index">01</span>面交信息</h2>').replace('<h2>02 / 商品清单','<h2><span class="section-index">02</span>商品清单')
s=s.replace('<label class="field">联系人','<div class="contact-grid"><label class="field">联系人').replace('<label class="field">面交地点','</div><label class="field">面交地点')
s=s.replace('<div class="tip">校园面交 · 与各卖家确认具体时间后，在约定地点交付。</div>','<div class="delivery-option"><span class="delivery-icon">↔</span><div><strong>校园面交</strong><p>当面检查商品，与卖家确认交付时间。</p></div><span class="free">免运费</span></div>')
s=s.replace('>校园钱包</label>', '><span class="payment-symbol">¥</span><span><strong>校园钱包</strong><small>演示账户 · 模拟扣款</small></span></label>').replace('>扫码支付</label>', '><span class="payment-symbol">▦</span><span><strong>扫码支付</strong><small>演示方式 · 无需真实扫码</small></span></label>')
s=s.replace('<div class="choices">','<div class="choices" role="group" aria-label="支付方式">')
s=s.replace("if(e.target.name==='method')method=e.target.value", "if(e.target.name==='method'){method=e.target.value;}")
old="if(b.dataset.remove){cart=cart.filter(id=>id!==+b.dataset.remove);selected.delete(+b.dataset.remove);save();renderCart();toast('已移出购物车')}"
new="""if(b.dataset.remove){const id=+b.dataset.remove;removed={id,index:cart.indexOf(id),wasSelected:selected.has(id)};cart=cart.filter(x=>x!==id);selected.delete(id);save();renderCart();toast('商品已移出购物车');const undo=document.createElement('button');undo.id='undo';undo.textContent='撤销';document.querySelector('#toast').append(undo);clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>document.querySelector('#toast').style.display='none',6000)}if(b.id==='undo'&&removed){if(!cart.includes(removed.id)){cart.splice(removed.index,0,removed.id);if(removed.wasSelected)selected.add(removed.id)}removed=null;save();if(location.hash==='#cart')renderCart();toast('已恢复商品')}"""
s=s.replace(old,new)
s=s.replace("if(b.id==='reset'){if(busy)return;", "if(b.id==='reset'){if(busy)return;category='all';sort='default';removed=null;")
s=s.replace('<button class="primary wide" data-add="${p.id}">','<button class="primary wide ${cart.includes(p.id)?\'added\':\'\'}" data-add="${p.id}">')
p.write_text(s,encoding='utf-8')

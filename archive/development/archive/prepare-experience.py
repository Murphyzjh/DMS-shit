from pathlib import Path
p=Path('outputs/campus-market/index.html');s=p.read_text(encoding='utf-8').replace('class="brand" href="#cart"','class="brand" href="#browse"').replace('<link rel="stylesheet" href="styles.css">','<link rel="stylesheet" href="styles.css"><link rel="stylesheet" href="experience.css">').replace('<script src="app.js"></script>','<script src="app.js"></script><script src="experience.js"></script>');p.write_text(s,encoding='utf-8')
p=Path('outputs/campus-market/app.js');s=p.read_text(encoding='utf-8')
s=s.replace('<article class="product">${art(p)}','<article class="product"><button class="product-image-button" data-detail="${p.id}" aria-label="查看${p.name}">${art(p)}<span class="image-action">查看商品 ↗</span></button>')
s=s.replace("if(order?.paid&&['pay','checkout'].includes(route))", "if(route.startsWith('product-')&&typeof renderProduct==='function'){renderProduct(Number(route.split('-')[1]));return}if(order?.paid&&['pay','checkout'].includes(route))")
a=s.index('if(b.dataset.add){');b=s.index('if(b.dataset.buy)',a)
s=s[:a]+"if(b.dataset.add){addToBag(+b.dataset.add,b)}"+s[b:]
s=s.replace("function begin(ids){if(!ids.length)return;", "function begin(ids){if(busy||!ids.length)return;if(typeof closeBag==='function')closeBag();")
a=s.index("window.addEventListener('hashchange'")
s=s[:a]+"window.addEventListener('hashchange',()=>{if(typeof handleRoute==='function')handleRoute();else{render();window.scrollTo(0,0)}});render();\n"
p.write_text(s,encoding='utf-8')

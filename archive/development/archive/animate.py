from pathlib import Path
p=Path('outputs/campus-market/app.js')
s=p.read_text(encoding='utf-8').replace("window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0)});render();", "window.addEventListener('hashchange',()=>{render();app.classList.remove('page-enter');void app.offsetWidth;app.classList.add('page-enter');window.scrollTo(0,0)});render();")
s=s.replace("save();renderBrowse()}toast('商品已在购物车中')", "save();renderBrowse();const count=document.querySelector('#count');count.classList.remove('count-pop');void count.offsetWidth;count.classList.add('count-pop')}toast('已加入购物车')")
p.write_text(s,encoding='utf-8')

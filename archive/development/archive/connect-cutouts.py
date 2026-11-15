from pathlib import Path
from PIL import Image
for name in ['books','headphones']:
 im=Image.open('outputs/campus-market/assets/'+name+'-cutout.png')
 print(name,im.mode,im.getextrema()[-1])
for file in ['app.js','experience.js']:
 p=Path('outputs/campus-market')/file
 s=p.read_text(encoding='utf-8').replace('assets/${p.type}.jpg','${productAsset(p.type)}')
 if file=='app.js':s="function productAsset(type){return 'assets/'+type+(['books','headphones'].includes(type)?'-cutout.png':'.jpg')}\n"+s
 p.write_text(s,encoding='utf-8')

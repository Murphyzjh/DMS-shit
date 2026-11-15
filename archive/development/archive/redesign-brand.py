from pathlib import Path
brand=Path('outputs/huishi-brand');site=Path('outputs/campus-market');
paths=['M31 20C24 15 17 13 9 14V44C18 43 25 46 31 51V20','M31 51C38 46 45 43 54 44V32','M38 26L54 10M43 10H54V21']
mark='<g fill="none" stroke="currentColor" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round">'+''.join('<path pathLength="1" d="'+v+'"/>' for v in paths)+'</g>'
for name,color in [('logo-mark','#EB5E0B'),('logo-mark-black','#191919'),('logo-mark-white','#FFFFFF')]:
 content=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="会拾 书页与向上箭头标志" style="color:{color}">{mark}</svg>'
 (brand/(name+'.svg')).write_text(content,encoding='utf-8')
 if name=='logo-mark':(site/'assets/huishi-logo.svg').write_text(content,encoding='utf-8')
p=brand/'logo-horizontal.svg';s=p.read_text(encoding='utf-8');a=s.index('<g transform=');b=s.index('<text',a);s=s[:a]+'<g transform="translate(10 18)" color="#EB5E0B">'+mark+'</g>\n'+s[b:];p.write_text(s,encoding='utf-8')
p=brand/'preview.html';s=p.read_text(encoding='utf-8').replace('两侧开放的圆弧，相向而立；中间一笔连接彼此。<br>读作一次相遇、一次交接，也隐约构成字母 H。','展开的书页代表校园；向上延伸的箭头代表拾起与流转。<br>三笔圆头线条，保留清晰的负空间和轻盈的轮廓。');p.write_text(s,encoding='utf-8')
(brand/'说明.txt').write_text('会拾 HUI SHI\n新版 Logo：校园书页与向上箭头。书页代表校园，箭头代表拾起和再次流转。三笔圆头线条，主色 #EB5E0B。\n“会”取自浸会，也代表相遇；“拾”代表拾起闲置，让好物继续被使用。\n独立图形为 SVG 路径，支持无损缩放；横向组合中的文字为系统字体，可在印刷前转轮廓。\n这是学生项目概念，非校方标识，名称未作商标核查。\n',encoding='utf-8')
for name in ['index.html','app.js','experience.js']:
 p=site/name;s=p.read_text(encoding='utf-8').replace('拾间','会拾').replace('SHIJIAN','HUISHI')
 if name=='index.html':
  s=s.replace('<span class="logo">↗</span>','<span class="logo"><img src="assets/huishi-logo.svg" alt=""></span>').replace('SECONDHAND / CAMPUS','HUI SHI / CAMPUS')
  s=s.replace('<link rel="stylesheet" href="polish.css">','<link rel="stylesheet" href="polish.css"><link rel="stylesheet" href="brand-intro.css">').replace('<script src="polish.js"></script>','<script src="polish.js"></script><script src="brand-intro.js"></script>')
  s=s.replace('<button class="text" id="reset">','<button class="text" id="replay-intro">重播品牌动画</button><button class="text" id="reset">')
 p.write_text(s,encoding='utf-8')
Path('work/logo-markup.txt').write_text(mark,encoding='utf-8')

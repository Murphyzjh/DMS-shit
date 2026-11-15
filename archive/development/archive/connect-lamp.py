from pathlib import Path
p=Path('outputs/campus-market/app.js');s=p.read_text(encoding='utf-8').replace("['books','headphones'].includes(type)","['books','headphones','lamp'].includes(type)");p.write_text(s,encoding='utf-8')

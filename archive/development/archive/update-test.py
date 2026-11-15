from pathlib import Path
p=Path('work/check-market.cjs');s=p.read_text(encoding='utf-8').replace('index.html\'','index.html#cart\'');s=s.replace("await page.screenshot({path:","await page.waitForTimeout(1800);await page.screenshot({path:",1);p.write_text(s,encoding='utf-8')

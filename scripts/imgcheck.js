const { chromium } = require('playwright-core');
(async()=>{
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless:true, args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const stats={ok:0,fail:0,pending:0,statuses:{}};
 page.on('response',r=>{ if(r.url().includes('images.unsplash.com')){ stats.statuses[r.status()]=(stats.statuses[r.status()]||0)+1; if(r.status()>=400)stats.fail++; else stats.ok++; }});
 page.on('requestfailed',r=>{ if(r.url().includes('images.unsplash.com')){stats.fail++; console.log('failed',r.failure()?.errorText)}});
 await page.goto('http://127.0.0.1:3000/briefing',{waitUntil:'domcontentloaded'});
 await page.waitForTimeout(12000);
 console.log(stats);
 const imgs=await page.locator('img').evaluateAll(xs=>xs.map(i=>({src:i.src.slice(0,70),complete:i.complete,natural:i.naturalWidth,cls:i.className.slice(0,30)})));
 console.log(imgs.slice(0,6));
 await page.screenshot({path:'screenshots/briefing-late.png'});
 await browser.close();
})();

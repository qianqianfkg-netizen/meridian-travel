const { chromium } = require('playwright-core');
(async()=>{
 const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless:true, args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const stats={}; page.on('response',r=>{if(r.url().includes('unsplash')){stats[r.status()]=(stats[r.status()]||0)+1;}});
 page.on('requestfailed',r=>{if(r.url().includes('unsplash'))console.log('failed', r.url().slice(0,100), r.failure()?.errorText)});
 await page.goto('http://127.0.0.1:3000/journeys',{waitUntil:'domcontentloaded'});
 await page.waitForTimeout(12000);
 console.log(stats);
 const imgs=await page.locator('article img').evaluateAll(xs=>xs.map(i=>({src:i.src.slice(0,110),complete:i.complete,natural:i.naturalWidth,vis:getComputedStyle(i).display})));
 console.log(imgs);
 await page.screenshot({path:'screenshots/journeys-late.png'});
 await browser.close();
})();

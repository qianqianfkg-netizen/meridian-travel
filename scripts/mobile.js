const { chromium } = require('playwright-core');
(async () => {
  const browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless:true, args:['--no-sandbox']});
  const context = await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,colorScheme:'light',locale:'zh-CN'});
  for (const [name,url,wait] of [['briefing-m','http://127.0.0.1:3000/briefing',4000],['studio-m','http://127.0.0.1:3000/studio',7000],['journeys-m','http://127.0.0.1:3000/journeys',7000],['globe-m','http://127.0.0.1:3000/globe',7000]]) {
    const page=await context.newPage();
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.waitForTimeout(wait);
    await page.screenshot({path:`screenshots/${name}.png`,fullPage:false});
    await page.close();
  }
  await browser.close();
})();

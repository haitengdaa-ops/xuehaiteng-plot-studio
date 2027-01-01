import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'node:http'
import { build } from 'esbuild'
import postcss from 'postcss'
import tailwindcss from '@tailwindcss/postcss'
import { chromium } from 'playwright'

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..')
const dir=await mkdtemp(join(tmpdir(),'axis-title-browser-'))
let server,browser
try{
 // esbuild cannot compile Tailwind v4's CSS import, so process the stylesheet
 // the same way the Next.js PostCSS pipeline does before serving the fixture.
 const cssPath=join(root,'src/index.css')
 const compiled=await postcss([tailwindcss()]).process(await readFile(cssPath,'utf8'),{from:cssPath})
 await writeFile(join(dir,'fixture.css'),compiled.css)
 await build({entryPoints:[join(root,'scripts/fixtures/axis-title-browser.tsx')],bundle:true,jsx:'automatic',format:'esm',platform:'browser',target:'es2022',outdir:dir,entryNames:'fixture',loader:{'.woff':'file','.woff2':'file','.png':'file','.svg':'file','.css':'empty'},define:{'process.env.NODE_ENV':'"production"'},logLevel:'warning'})
 await writeFile(join(dir,'index.html'),'<meta charset="utf-8"><link rel="stylesheet" href="/fixture.css"><div id="root"></div><script type="module" src="/fixture.js"></script>')
 server=createServer(async(req,res)=>{
   try{
    const name=req.url==='/'?'index.html':(req.url??'').replace(/^\//,'')
    const path=resolve(dir,name)
    if(!path.startsWith(dir+'/')){res.writeHead(403).end();return}
    const mime=name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.html')?'text/html':'application/octet-stream'
    res.writeHead(200,{'Content-Type':mime}).end(await readFile(path))
   }catch{res.writeHead(404).end()}
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 const page=await browser.newPage({viewport:{width:1200,height:850},deviceScaleFactor:1})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto('http://127.0.0.1:'+server.address().port)
 const selector=page.getByTestId('fixture-template')
 const templates=await selector.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value))
 assert.equal(templates.length,50)
 let dragged=0,axisless=0
 for(const id of templates){
   await selector.selectOption(id)
   const titles=JSON.parse(await page.getByTestId('fixture-titles').textContent())
   if(!titles.length){axisless++;continue}
   // Test every independently generated axis title, including both sides and
   // subplots. Use the actual SVG hit region and the actual pointer handler.
   for(const title of titles){
     const group=page.locator('.canvas-object-layer [data-object-id="'+title.id+'"] [data-text-hit="true"]').first()
     await group.waitFor({state:'visible',timeout:10000})
     // Select using the actual panel first; then drive a pointer movement.
     const select=page.getByTestId('axis-title-select-'+title.id)
     await select.click()
     const before=JSON.parse(await page.getByTestId('fixture-overrides').textContent())
     const box=await group.boundingBox()
     assert.ok(box,id+' '+title.id+' missing hit region')
     const center={x:box.x+box.width/2,y:box.y+box.height/2}
     const dx=title.x>70?-22:22,dy=title.y>70?-18:18
     await page.mouse.move(center.x,center.y)
     await page.mouse.down()
     await page.mouse.move(center.x+dx,center.y+dy,{steps:5})
     await page.mouse.up()
     await page.waitForFunction(({id,old})=>{const row=JSON.parse(document.querySelector('[data-testid="fixture-overrides"]').textContent)[id];return row&&(row.x!==old?.x||row.y!==old?.y)},{id:title.id,old:before[title.id]},{timeout:3000})
     const after=JSON.parse(await page.getByTestId('fixture-overrides').textContent())
     for(const [key,value] of Object.entries(before))if(key!==title.id)assert.deepEqual(after[key],value,id+' another axis changed')
     await page.getByTestId('axis-title-text').fill('独立轴名')
     await page.getByTestId('axis-title-vertical').click()
     const edit=JSON.parse(await page.getByTestId('fixture-overrides').textContent())[title.id]
     assert.equal(edit.text,'独立轴名',id);assert.equal(edit.vertical,true,id)
     dragged++
   }
   console.log(id,'axis titles:',titles.length)
 }
 assert.deepEqual(errors,[],'browser errors')
 console.log({templates:templates.length,axisless,dragged})
}finally{
 await browser?.close()
 if(server)await new Promise(resolve=>server.close(resolve))
 await rm(dir,{recursive:true,force:true})
}

const {play}=require('./montage.cjs');
const {once}=require('node:events');
const fs=require('node:fs');
const picks=process.argv.slice(2).map(Number);
const indices=picks.length?picks:Array.from({length:1200},(_,i)=>i);
const sharp=require('sharp');
play(indices,async(page,i,data)=>{
  const image=await page.screenshot({type:'png',timeout:30000});
  if (picks.length) fs.writeFileSync('check/'+i+'.png',image);
  else if (!process.stdout.write(await sharp(image).removeAlpha().raw().toBuffer()))
      await once(process.stdout,'drain');
  if (i%60===59) console.error(i+1, data[0]);
}).catch(e=>{console.error(e);process.exitCode=1});

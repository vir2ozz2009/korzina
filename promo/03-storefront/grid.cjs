// Produce one proof frame from every second of the encoded movie.
// The CLI path receives decoded RGB24 from ffmpeg. Local checks also accept planar 4:2:0.
const fs=require('node:fs'),sharp=require('sharp'),{chromium}=require('playwright');
const samples=require('./samples.json');
const W=1080,H=1920, N=W*H;
if(samples.length!==44||!samples.every((n,i)=>Math.floor(n/30)===i))throw Error('Missing second');
const name="out/Korzina-03-v5-Storyboard.png";
const channel=v=>Math.max(0,Math.min(255,v));
function sample(n) {
  if(!process.argv.includes('--local')){
    const buf=Buffer.alloc(N*3);
    for(let offset=0;offset<buf.length;){
      const bytes=fs.readSync(0,buf,offset,buf.length-offset,null);
      if(!bytes)throw Error('Missing '+n);
      offset+=bytes;
    }
    return buf;
  }
  const yuv=fs.readFileSync('frames/d'+String(n).padStart(4,'0')+'.yuv');
  if(yuv.length!==N*1.5)throw Error('Missing '+n);
  const out=Buffer.alloc(N*3);
  for(let j=0;j<H;j++){
    for(let i=0;i<W;i++){
      const k=j*W+i,c=(j>>1)*(W/2)+(i>>1);
      const y=298*(yuv[k]-16)+128,u=yuv[N+c]-128,v=yuv[N+N/4+c]-128;
      out[k*3]=channel((y+409*v)>>8);
      out[k*3+1]=channel((y-100*u-208*v)>>8);
      out[k*3+2]=channel((y+516*u)>>8);
    }
  }
  return out;
}
async function run(){
  if(process.argv.includes('--filter')){
    console.log("select='"+samples.map(n=>"eq(n,"+n+")").join('+')+"'");
    return;
  }
  const gap=18,w=360,h=640,bar=60,row=h+bar+8,margin=40;
  const WW=margin*2+11*(w+gap)-gap,HH=4*row+164;
  const browser=await chromium.launch({args:process.env.PROMO_SINGLE?['--single-process','--disable-gpu']:[]});
  let base;
  try{
    const page=await browser.newPage({viewport:{width:WW,height:HH}});
    const font=name=>fs.readFileSync("node_modules/@fontsource-variable/inter/files/inter-"+name+"-wght-normal.woff2").toString('base64');
    await page.setContent(`<style>
    @font-face{font-family:Inter;src:url(data:font/woff2;base64,${font('latin')});font-weight:100 900}
    @font-face{font-family:Inter;src:url(data:font/woff2;base64,${font('cyrillic')});font-weight:100 900;unicode-range:U+0400-04FF}
    *{box-sizing:border-box}body{margin:0;background:#17161b;color:#fbfafc;font:600 26px Inter,sans-serif;letter-spacing:-.3px}
    header{display:flex;align-items:center;justify-content:space-between;margin:0 40px;height:124px;border-bottom:2px solid #45444c}
    h1{font:740 57px Inter;letter-spacing:-2px;margin:0}h1 strong{color:#ff557a;margin-right:26px}
    aside{color:#ccccd5;font-size:32px}label{position:absolute;display:flex;align-items:center;height:62px;width:${w}px;justify-content:space-between}
    small{font:580 21px Inter;color:#ff8ba6}
    </style><header><h1><strong>Korzina</strong>03 · Своя витрина</h1><aside>Монтаж 5　 /　 44 с　 /　 30 кадров в секунду</aside></header>`+
    samples.map((n,i)=>{
      const tag=({5:'Логотип',6:'Логотип',7:'Название',8:'Название',9:'Название',15:'Любимый товар',16:'Любимый товар',17:'Прокрутка',18:'Комбо-набор',19:'Наборы',20:'Наборы',21:'Прокрутка'})[i]||'';
      return '<label style="top:'+(124+Math.floor(i/11)*row)+'px;left:'+(margin+(i%11)*(w+gap))+'px">00:'+(n/30).toFixed(2).padStart(5,'0')+'<small>'+tag+'</small></label>';
    }).join(''));
    await page.evaluate(()=>document.fonts.ready);
    base=await page.screenshot({type:'png'});
  }finally{await browser.close()}
  const layers=[];let worst=0;
  for(const [i,n] of samples.entries()){
    const rgb=sample(n);
    if(process.argv.includes('--local')){
      const ref=await sharp('frames/p'+n+'.png').removeAlpha().raw().toBuffer();
      if(ref.length!==rgb.length)throw Error('Dimensions');
      let e=0;
      for(let j=0;j<rgb.length;j++)e+=Math.abs(ref[j]-rgb[j]);
      worst=Math.max(worst,e/rgb.length);
    }
    const input=await sharp(rgb,{raw:{width:W,height:H,channels:3}}).resize(w,h).png().toBuffer();
    layers.push({input,left:margin+(i%11)*(w+gap),top:124+bar+Math.floor(i/11)*row});
  }
  if(worst>5)throw Error('Deviation '+worst);
  console.log('Frames',layers.length,'maximum mean error',worst);
  await sharp(base).composite(layers).removeAlpha().png().toFile(name);
}
run().catch(e=>{console.error(e);process.exitCode=1});

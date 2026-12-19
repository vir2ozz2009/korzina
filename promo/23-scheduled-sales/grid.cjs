// Use one representative decoded frame from every second, including the last 0.6 s.
const fs = require("node:fs");
const sharp = require("sharp");
const frames = [19, 50, 77, 96, 136, 164, 191, 231, 252, 292, 311, 347, 373, 407, 437, 476, 501, 522, 563, 585, 605, 649, 673, 708, 737, 775, 797, 826, 858, 880, 920, 946, 978, 1006, 1037, 1057, 1095, 1135, 1157, 1175, 1218, 1245, 1274];
if (!frames.every((n,i)=>Math.floor(n/30)===i)) throw Error("Storyboard timestamps");
if (process.argv.includes("--filter")) {
  console.log("select='" + frames.map(n=>"eq(n,"+n+")").join("+") + "'");
  process.exit();
}
const local = process.argv.includes("--local");
const width=1080, height=1920, channels=3, pixels=width*height;
function getRGB(n) {
  const rgb=Buffer.alloc(pixels*channels);
  if (!local) {
    let offset=0;
    while (offset<rgb.length) {
      const size=fs.readSync(0,rgb,offset,rgb.length-offset);
      if (!size) throw Error("Unexpected end of video before frame "+n);
      offset+=size;
    }
    return rgb;
  }
  // Alternate local decoder supplies limited-range BT.601 YUV420p.
  const buf=fs.readFileSync("frames/d"+String(n).padStart(3,"0")+".yuv");
  if(buf.length!==pixels*1.5) throw Error("Wrong YUV length");
  const sat = v => Math.min(255, Math.max(0, (v+128)>>8));
  for(let i=0; i<pixels; i++) {
    const sample=pixels+(Math.floor(i/width)>>1)*(width/2)+((i%width)>>1);
    const y=(buf[i]-16)*298, u=buf[sample]-128, v=buf[sample+pixels/4]-128;
    rgb[3*i]=sat(y+409*v);
    rgb[3*i+1]=sat(y-100*u-208*v);
    rgb[3*i+2]=sat(y+516*u);
  }
  return rgb;
}
async function build(){
  const w=432,h=768,gap=20,cols=5,rows=Math.ceil(frames.length/cols);
  const pieces=[];
  for (const [i,n] of frames.entries()) {
    const row=Math.floor(i/cols), rowLen=Math.min(cols,frames.length-row*cols);
    const left=gap+Math.round(((cols-rowLen)/2+i%cols)*(w+gap)), top=10+row*(h+76);
    const stamp="00:"+(n/30).toFixed(2).padStart(5,"0");
    const svg='<svg width="420" height="54" xmlns="http://www.w3.org/2000/svg"><text x="2" y="36" font-family="Helvetica Neue,Arial,sans-serif" font-size="26" font-weight="600" fill="#fff">'+stamp+'</text></svg>';
    pieces.push({input:Buffer.from(svg),left,top});
    const input=await sharp(getRGB(n),{raw:{width,height,channels}}).resize(w,h).png().toBuffer();
    pieces.push({input,left,top:top+54});
  }
  await sharp({create:{width:cols*(w+gap)+gap,height:rows*(h+76)+18,channels:3,background:"#17161b"}})
    .composite(pieces).png({compressionLevel:7}).toFile("out/Korzina-23-v2-Storyboard.png");
}
build().catch(e=>{console.error(e);process.exitCode=1});

const fs=require('node:fs');
const {execFileSync:run}=require('node:child_process');
const studio=require('./studio.cjs');
const times=[23,50,74,110,132,166,188,224,259,292,315,336,386,419,442,472,494,525,555,577,619,656,687,701,725];
if(times.some((n,i)=>Math.floor(n/30)!==i))throw Error('timestamps');
const movie='out/Korzina-24.mp4';
const streams=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_streams','-of','json',movie])).streams;
const [v,a]=streams;
console.log([v.codec_name,v.width,v.height,v.r_frame_rate,v.nb_read_frames,v.duration,a.codec_name,a.channels,a.sample_rate,a.duration]);
if(v.codec_name!=='h264'||v.width!==1080||v.height!==1920||v.r_frame_rate!=='30/1'||+v.nb_read_frames!==726||+v.duration!==24.2||a.codec_name!=='aac'||a.channels!==2||+a.sample_rate!==48000||Math.abs(+a.duration-24.2)>.04) throw Error('Encoding');
run('ffmpeg',['-v','error','-y','-xerror','-i',movie,'-vf',"select='"+times.map(n=>'eq(n,'+n+')').join('+')+"',scale=432:768:flags=lanczos",'-fps_mode','passthrough','frames/s%02d.png','-map','0:a','-f','null','-'],{stdio:'inherit'});
studio(async page=>{
  await page.setViewportSize({width:2280,height:4270});
  await page.evaluate(async ts=>{
    document.body.innerHTML='';
    document.body.style='margin:0;padding:20px;display:grid;grid-template-columns:repeat(5,432px);grid-template-rows:repeat(5,830px);gap:20px;background:#15162a;color:#eeecff;width:2280px;height:4270px;font:600 28px/62px Inter';
    for(const [i,n] of ts.entries()){
      const section=document.createElement('section');
      section.textContent='00:'+(n/30).toFixed(2).padStart(5,'0');
      const pic=document.createElement('img');
      pic.src='frames/s'+String(i+1).padStart(2,'0')+'.png';
      pic.style.display='block';section.append(pic);document.body.append(section);
      await pic.decode();
    }
    await document.fonts.ready;
  },times);
  await page.screenshot({path:'out/Korzina-24-Storyboard.png'});
}).catch(e=>{console.error(e);process.exitCode=1});

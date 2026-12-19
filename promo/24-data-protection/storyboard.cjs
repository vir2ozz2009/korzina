const fs=require('node:fs');
const {execFileSync:run}=require('node:child_process');
const studio=require('./studio.cjs');
const times=[23,45,75,105,131,173,200,224,260,282,313,338,374,409,446,465,486,536,564,592,622,644,680,705,727,775,795,825,855,882,923,947,989];
if(times.some((n,i)=>Math.floor(n/30)!==i))throw Error('timestamps');
const movie='out/Korzina-24-v2-FullHD.mp4';
const streams=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_streams','-of','json',movie])).streams;
const [v,a]=streams;
console.log([v.codec_name,v.width,v.height,v.r_frame_rate,v.nb_read_frames,v.duration,a.codec_name,a.channels,a.sample_rate,a.duration]);
if(v.codec_name!=='h264'||v.width!==1080||v.height!==1920||v.r_frame_rate!=='30/1'||+v.nb_read_frames!==990||+v.duration!==33||a.codec_name!=='aac'||a.channels!==2||+a.sample_rate!==48000||Math.abs(+a.duration-33)>.04) throw Error('Encoding');
run('ffmpeg',['-v','error','-y','-xerror','-i',movie,'-vf',"select='"+times.map(n=>'eq(n,'+n+')').join('+')+"',scale=432:768:flags=lanczos",'-fps_mode','passthrough','frames/s%02d.png','-map','0:a','-f','null','-'],{stdio:'inherit'});
studio(async page=>{
  await page.setViewportSize({width:2732,height:5120});
  await page.evaluate(async ts=>{
    document.body.innerHTML='';
    document.body.style='margin:0;padding:20px;display:grid;grid-template-columns:repeat(6,432px);grid-template-rows:repeat(6,830px);gap:20px;background:#15162a;color:#eeecff;width:2732px;height:5120px;font:600 28px/62px Inter';
    for(const [i,n] of ts.entries()){
      const section=document.createElement('section');
      section.textContent='00:'+(n/30).toFixed(2).padStart(5,'0');
      const pic=document.createElement('img');
      pic.src='frames/s'+String(i+1).padStart(2,'0')+'.png';
      pic.style.display='block';section.append(pic);document.body.append(section);
      await pic.decode();
    }
    const name=document.createElement("div");
    name.style="grid-column:span 3;align-self:center;margin-left:64px;font:700 84px/1.55 Inter";
    name.innerHTML='Korzina <span style="color:#b7a6ff">24</span><br><span style="font-size:60px">Данные под защитой</span><br><span style="font-size:40px;color:#aaaad0">00:33 / 1080 × 1920 / 30 fps</span>';
    document.body.append(name);
    await document.fonts.ready;
  },times);
  await page.screenshot({path:'out/Korzina-24-v2-Storyboard.png'});
}).catch(e=>{console.error(e);process.exitCode=1});

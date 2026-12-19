"""One decoded frame per second. RGB24 frames from FFmpeg, or local YUV420 verification dumps."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
frames=[14, 49, 79, 107, 145, 168, 206, 221, 261, 275, 313, 343, 378, 397, 432, 466, 495, 537, 548, 589, 605, 648, 661, 702, 734, 754, 781, 830, 854, 884, 923, 946, 982, 1017, 1049, 1069, 1108, 1128, 1155, 1182, 1219, 1247, 1287, 1310, 1346]
assert [n//30 for n in frames]==list(range(45))
def read(n):
    if '--local' not in sys.argv:
        rgb=sys.stdin.buffer.read(1080*1920*3)
        assert len(rgb)==1080*1920*3
        return Image.frombytes('RGB',(1080,1920),rgb)
    y=np.fromfile(f'frames/d{n:03}.yuv','uint8')
    planes=[Image.fromarray(((y[:2073600].reshape(1920,1080).astype(float)-16)*255/219).clip(0,255).astype('uint8'))]
    for ch in np.split(y[2073600:],2):
        planes.append(Image.fromarray(((ch.reshape(960,540).astype(float)-128)*255/224+128).clip(0,255).astype('uint8')).resize((1080,1920)))
    return Image.merge('YCbCr',planes).convert('RGB')
if '--filter' in sys.argv:
    print("select='"+'+'.join(f'eq(n,{n})' for n in frames)+"'")
    sys.exit()
w,h=432,768
cols=8
sheet=Image.new('RGB',(cols*(w+20)+20,((len(frames)+cols-1)//cols)*(h+76)+18),'#17161b')
draw=ImageDraw.Draw(sheet)
f=ImageFont.truetype('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',26)
f.set_variation_by_axes([600])
for i,n in enumerate(frames):
    x=20+i%cols*(w+20)
    y=10+i//cols*(h+76)
    draw.text((x+3,y+27),f'00:{n/30:05.2f}',font=f,anchor='lm',fill='#ffffff')
    sheet.paste(read(n).resize((w,h),Image.Resampling.LANCZOS),(x,y+54))
label=ImageFont.truetype('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',70)
label.set_variation_by_axes([650])
draw.text((20+5*(w+20)+55,5*(h+76)+330),'Korzina   /   12',font=label,fill='white')
draw.text((20+5*(w+20)+58,5*(h+76)+460),'45 s     /     1080 × 1920     /     30 fps',font=f,fill='#7fd6c2')
sheet.save('out/Korzina-12-v3-Storyboard.png')

"""One decoded frame per second. RGB24 frames from FFmpeg, or local YUV420 verification dumps."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
frames=[15, 46, 63, 110, 134, 168, 206, 233, 265, 299, 327, 340, 380, 405, 438, 465, 502, 525, 556, 574, 615, 640, 679, 709, 743, 776, 800, 824, 853, 876, 927, 945, 965, 1004, 1035, 1074, 1106, 1135, 1160, 1171, 1219, 1258, 1278, 1310, 1349, 1365, 1395, 1420, 1457, 1488, 1529]
assert [n//30 for n in frames]==list(range(51))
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
cols=9
sheet=Image.new('RGB',(cols*(w+20)+20,((len(frames)+cols-1)//cols)*(h+76)+18),'#17161b')
draw=ImageDraw.Draw(sheet)
f=ImageFont.truetype('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',26)
f.set_variation_by_axes([600])
for i,n in enumerate(frames):
    x=20+i%cols*(w+20)
    y=10+i//cols*(h+76)
    draw.text((x+3,y+27),f'00:{n/30:05.2f}',font=f,anchor='lm',fill='#ffffff')
    sheet.paste(read(n).resize((w,h),Image.Resampling.LANCZOS),(x,y+54))
sheet.save('out/Korzina-06-v4-Storyboard.png')

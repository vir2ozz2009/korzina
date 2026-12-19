"""One decoded frame per second. RGB24 frames from FFmpeg, or local YUV420 verification dumps."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
frames=[15, 45, 87, 115, 142, 168, 190, 235, 263, 282, 319, 333, 375, 404, 420, 462, 502, 534, 558, 593, 625, 652, 682, 700, 738, 770, 794, 820, 861, 881, 918, 957, 987, 1011, 1032, 1079, 1105, 1128, 1163, 1185, 1207, 1249, 1270, 1314, 1341, 1369, 1398, 1422, 1452, 1476, 1528, 1555, 1575, 1593]
assert [n//30 for n in frames]==list(range(54))
def read(n):
    if '--local' not in sys.argv:
        rgb=sys.stdin.buffer.read(1080*1920*3)
        assert len(rgb)==1080*1920*3
        return Image.frombytes('RGB',(1080,1920),rgb)
    import gzip
    with gzip.open(f'frames/d{n:03}.yuv.gz','rb') as stream:
        y=np.frombuffer(stream.read(),'uint8')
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
sheet.save('out/Korzina-16-v6-Storyboard.png')

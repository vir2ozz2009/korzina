"""One decoded frame per second. RGB24 frames from FFmpeg, or local YUV420 verification dumps."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
frames=[22, 45, 88, 105, 135, 165, 187, 221, 251, 285, 309, 345, 368, 392, 445, 469, 497, 534, 565, 577, 615, 649, 674, 705, 737, 765, 796, 837, 863, 875, 915, 951, 985, 1012, 1048, 1075, 1095, 1132, 1158, 1170, 1229, 1255, 1275, 1317, 1335, 1363, 1396, 1430, 1468, 1485, 1502, 1549, 1575, 1606]
assert [n//30 for n in frames]==list(range(54))
def read(n):
    if '--local' not in sys.argv:
        rgb=sys.stdin.buffer.read(1080*1920*3)
        assert len(rgb)==1080*1920*3
        return Image.frombytes('RGB',(1080,1920),rgb)
    import gzip
    with gzip.open(f'frames/d{n:03}.yuv.gz','rb') as src:
        y=np.frombuffer(src.read(),'uint8')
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
    x=20+i%cols*(w+20)+(cols-min(cols,len(frames)-i//cols*cols))*(w+20)//2
    y=10+i//cols*(h+76)
    draw.text((x+3,y+27),f'00:{n/30:05.2f}',font=f,anchor='lm',fill='#ffffff')
    sheet.paste(read(n).resize((w,h),Image.Resampling.LANCZOS),(x,y+54))
sheet.save('out/Korzina-21B-v7-Storyboard.png')

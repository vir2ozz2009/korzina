"""One decoded frame per second. RGB24 frames from FFmpeg, or local YUV420 verification dumps."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
frames=[21, 36, 73, 109, 146, 174, 203, 225, 247, 276, 300, 345, 381, 405, 431, 470, 493, 522, 562, 583, 612, 633]
assert [n//30 for n in frames]==list(range(22))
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
cols,rows=5,5
pad=26
sheet=Image.new('RGB',(cols*(w+pad)+pad,rows*(h+92)+pad),'#19191E')
draw=ImageDraw.Draw(sheet)
def font(kind,size,weight):
    f=ImageFont.truetype(f'node_modules/@fontsource-variable/inter/files/inter-{kind}-wght-normal.woff2',size)
    f.set_variation_by_axes([weight])
    return f
lavender='#C1B5FF'
for x,y,label,size,weight,c,lang in [
 (62,128,'KORZINA    /    13',44,700,lavender,'latin'),
 (62,330,'Как в прошлый раз',113,695,'white','cyrillic'),
 (68,645,'21,2 с     /     1080 × 1920     /     30 кадров/с',46,525,lavender,'latin')]:
    for char in label:
        current=font('cyrillic' if 'А'<=char<='я' else 'latin',size,weight)
        draw.text((x,y),char,font=current,fill=c,anchor='la')
        x+=current.getlength(char)
f=font('latin',30,610)
for i,n in enumerate(frames,3):
    x=pad+i%cols*(w+pad)
    y=pad+i//cols*(h+92)
    draw.text((x,y+28),f'00:{n/30:05.2f}',font=f,anchor='lm',fill='#f6f3ff')
    sheet.paste(read(n).resize((w,h),Image.Resampling.LANCZOS),(x,y+60))
sheet.save('out/Korzina-13-Storyboard.png')

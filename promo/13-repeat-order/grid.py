"""One decoded frame per second. RGB24 frames from FFmpeg, or local YUV420 verification dumps."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
frames=[16, 54, 71, 102, 124, 172, 201, 227, 252, 275, 313, 353, 366, 415, 440, 470, 505, 524, 552, 572, 612, 646, 669, 699, 723, 758, 808, 821, 859, 875, 924, 951, 981, 1019, 1043, 1074, 1109, 1134, 1166, 1190, 1219, 1244, 1271, 1290]
assert [n//30 for n in frames]==list(range(44))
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
cols,rows=5,9
pad=26
sheet=Image.new('RGB',(cols*(w+pad)+pad,rows*(h+92)+pad),'#19191E')
draw=ImageDraw.Draw(sheet)
def font(kind,size,weight):
    f=ImageFont.truetype(f'node_modules/@fontsource-variable/inter/files/inter-{kind}-wght-normal.woff2',size)
    f.set_variation_by_axes([weight])
    return f
lavender='#C1B5FF'
for x,y,label,size,weight,c,lang in [
 (36,150,'KORZINA',48,745,lavender,'latin'),
 (34,258,'13',147,750,'white','latin'),
 (36,510,'Регулярный заказ',40,680,'white','cyrillic'),
 (36,564,'со скидкой',40,680,'white','cyrillic'),
 (36,730,'43,0 с   /   30 fps',32,565,lavender,'latin')]:
    for char in label:
        current=font('cyrillic' if 'А'<=char<='я' else 'latin',size,weight)
        draw.text((x,y),char,font=current,fill=c,anchor='la')
        x+=current.getlength(char)
f=font('latin',30,610)
for i,n in enumerate(frames,1):
    x=pad+i%cols*(w+pad)
    y=pad+i//cols*(h+92)
    draw.text((x,y+28),f'00:{n/30:05.2f}',font=f,anchor='lm',fill='#f6f3ff')
    sheet.paste(read(n).resize((w,h),Image.Resampling.LANCZOS),(x,y+60))
sheet.save('out/Korzina-13-v3-Storyboard.png')

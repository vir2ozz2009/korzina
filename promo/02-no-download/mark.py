from PIL import Image as I, ImageDraw as D, ImageOps
from pathlib import Path
white="#ffffff"
def blank(w,h,c=None):
    return I.new('RGBA',(round(w),round(h)),c)
def box(im,x,y,w,h,r,c,outline=None,l=1):
    D.Draw(im).rounded_rectangle((x,y,x+w-1,y+h-1),r,c,outline,l)
def dot(im,x,y,r,c,outline=None,l=1):
    D.Draw(im).ellipse((x-r,y-r,x+r,y+r),c,outline,l)
def line(im,xy,c,l=4):
    D.Draw(im).line(xy,c,l,joint='curve')
def grad(w,h,a,b):
    return ImageOps.colorize(I.linear_gradient('L').resize((w,h)),a,b).convert('RGBA')
def crop(im,r):
    mask=I.new('L',im.size)
    box(mask,0,0,*im.size,r,255)
    im.putalpha(mask)
    return im
def paste(im,tile,x,y):
    im.alpha_composite(tile,(round(x),round(y)))
def center(im,tile,x,y,scale=1,opacity=1):
    if scale<=0 or opacity<=0:return
    if scale!=1:tile=tile.resize((max(1,round(tile.width*scale)),max(1,round(tile.height*scale))),I.Resampling.BICUBIC)
    if opacity<1:
        tile=tile.copy()
        tile.putalpha(tile.getchannel(3).point(lambda a:round(a*opacity)))
    paste(im,tile,x-tile.width/2,y-tile.height/2)
def avatar(size):
    # Wheat emblem for the fictional bakery
    im=grad(300,300,'#FFBC52','#D65B1A')
    line(im,[(150,70),(150,247)],white,9)
    for y in [107,151,195]:
        for side in [-1,1]:
            leaf=blank(32,73)
            dotx=D.Draw(leaf)
            dotx.ellipse((0,0,31,72),white)
            center(im,leaf.rotate(side*48,expand=True,resample=I.Resampling.BICUBIC),150+side*34,y)
    D.Draw(im).ellipse((134,34,166,99),white)
    return crop(im,150).resize((size,size),I.Resampling.LANCZOS)

Path("frames").mkdir(exist_ok=True)
avatar(300).save("frames/mark.png")

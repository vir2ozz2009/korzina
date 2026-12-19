"""Korzina 01. Run from this directory after music.py. Output is RGB24 1080x1920."""
from PIL import Image as I, ImageDraw as D, ImageFont, ImageOps, ImageFilter
from functools import lru_cache
from math import sin, cos, pi, exp
from pathlib import Path
import numpy as np
import sys

W,H=1080,1920
pink,ink,blue,bg='#FF335F','#292929','#198CEB','#F3F3F3'
white='#FFFFFF'
store='Лавка у Марины'
domain='marina.korzina.app'
fonts=next(p/'node_modules/@fontsource-variable/inter/files' for p in (Path('.'),Path('../..')) if (p/'node_modules/@fontsource-variable/inter/files').exists())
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
@lru_cache(None)
def font(n,w,code):
    f=ImageFont.truetype(str(fonts/f'inter-{code}-wght-normal.woff2'),n)
    f.set_variation_by_axes([w])
    return f
def label(im,x,y,s,n=30,w=550,c=ink,align='l',tracking=0):
    runs=[]
    for ch in s:
        f=font(n,w,'cyrillic' if 'А'<=ch<='я' or ch in 'Ёё' else 'latin-ext' if ch=='₽' else 'latin')
        runs.append((ch,f,f.getlength(ch)+tracking))
    width=sum(r[2] for r in runs)-tracking
    x-=width*dict(l=0,m=.5,r=1)[align]
    draw=D.Draw(im)
    for ch,f,step in runs:
        draw.text((round(x),round(y+n*.36)),ch,fill=c,font=f,anchor='ls')
        x+=step
    return x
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
def shadow(tile,r=26,dy=16,alpha=.22,color='#39101C'):
    m=3*r+abs(dy)
    pic=blank(tile.width+2*m,tile.height+2*m,color)
    a=I.new('L',pic.size)
    a.paste(tile.getchannel(3),(m,m+dy))
    pic.putalpha(a.filter(ImageFilter.GaussianBlur(r)).point(lambda p:int(p*alpha)))
    paste(pic,tile,m,m)
    return pic
@lru_cache(None)
def photo(name,w,h,r=0):
    return crop(ImageOps.fit(I.open('assets/'+name+'.jpg').convert('RGBA'),(w,h)),r)
def plus(im,x,y,r,fill=white,fg=pink):
    dot(im,x,y,r,fill)
    for a,b in [(0,r*.37),(r*.37,0)]:line(im,[(x-a,y-b),(x+a,y+b)],fg,round(r*.089))
def arrow(im,x,y,c,n=20):
    line(im,[(x-n,y),(x+n,y)],c,5)
    line(im,[(x+2,y-n+2),(x+n,y),(x+2,y+n-2)],c,5)
def heart(im,x,y,r,c):
    line(im,[(x+r*sin(t/20*pi)**3,y-r*(13*cos(t*pi/20)-5*cos(t*pi/10)-2*cos(3*t*pi/20)-cos(t*pi/5))/16) for t in range(41)],c,4)
def search(im,x,y,c):
    dot(im,x,y,15,None,c,4)
    line(im,[(x+10,y+11),(x+22,y+23)],c,4)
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
def status(im):
    label(im,132,48,'9:41',31,700,'#131313','m',-1)
    box(im,279,17,222,65,33,'#050505')
    dot(im,465,49,12,'#10131C')
    dot(im,465,47,5,'#252D45')
    for i in range(4):box(im,577+i*10,60-4*i-9,7,10+i*4,3,ink)
    for r in [11,19,27]:D.Draw(im).arc((646-r,63-r,646+r,63+r),224,316,ink,5)
    dot(im,646,59,3,ink)
    box(im,684,37,48,24,7,None,ink,2)
    box(im,688,41,40,16,4,ink)
    box(im,734,43,4,12,2,ink)
def footer(im):
    box(im,255,1661,270,10,5,'#181819')
def header(im,y):
    box(im,0,y,780,105,0,bg)
    paste(im,avatar(84),24,y+10)
    label(im,125,y+52,store,32,650)
    for x in [617,717]:dot(im,x,y+52,44,white)
    box(im,598,y+36,39,30,7,None,ink,4)
    line(im,[(600,y+59),(600,y+71),(610,y+64)],ink,4)
    dot(im,717,y+42,8,None,ink,4)
    D.Draw(im).arc((703,y+52,731,y+81),180,360,ink,4)
def product(name,title,price):
    im=blank(354,558,white)
    paste(im,photo(name,354,354,32),0,0)
    heart(im,305,46,18,ink)
    p=blank(94,94)
    plus(p,47,47,43)
    center(im,shadow(p,9,4,.12),294,294)
    label(im,20,397,price,41,720)
    label(im,20,451,title,26,520)
    label(im,20,519,'1 шт.',24,450,'#77777F')
    return crop(im,44)
def catalog():
    im=blank(780,2350,bg)
    paste(im,photo('hero-breakfast',624,320,48),24,12)
    paste(im,photo('hero-main-background',624,320,48),664,12)
    for i,s in enumerate(['Свежая','выпечка']): label(im,56,128+56*i,s,52,760,ink,'l',-2)
    for x,w,s in [(24,270,'Избранное'),(310,212,'Скидки'),(538,330,'Любимый товар')]:
        box(im,x,356,w,88,44,white)
        label(im,x+74,399,s,27,550)
    heart(im,68,398,19,pink)
    label(im,352,399,'%',35,650,pink,'m')
    heart(im,580,398,19,pink)
    for y,s in [(513,'Категории'),(883,'Подборки'),(1358,'Выпечка')]:
        label(im,24,y,s,44,710,ink,'l',-1)
        label(im,753,y,'Все ›',27,510,'#77777F','r')
    for i,(s,t) in enumerate(zip(['bakery','fruit','milk','meat','veg'],['Выпечка','Фрукты и|ягоды','Молочные','Мясо и|птица','Овощи'])):
        x=24+179*i
        paste(im,photo('cat-'+s,163,163,32),x,570)
        for k,z in enumerate(t.split('|')):label(im,x,761+k*35,z,26,520)
    for i,(s,t) in enumerate(zip(['veg','breakfast','dinner','family'],['Вкусные|овощи','К завтраку','Ужин за|полчаса','Для всей|семьи'])):
        x=24+214*i
        paste(im,photo('col-'+s,198,264,32),x,941)
        for k,z in enumerate(t.split('|')):label(im,x,1232+k*35,z,26,530)
    for i,(s,t,p) in enumerate([('bread','Хлеб на закваске','290 ₽'),('croissant','Круассан','160 ₽'),('baguette','Багет','180 ₽'),('cat-bakery','Выпечка к чаю','350 ₽')]):
        paste(im,product(s,t,p),24+i%2*378,1422+i//2*582)
    return im
content=catalog()
def toolbar():
    im=blank(740,104)
    box(im,4,4,312,96,48,'#383838')
    search(im,98,49,white)
    label(im,136,51,'Поиск',30,560,white)
    box(im,340,4,396,96,48,pink)
    label(im,538,51,'Корзина',31,580,white,'m')
    return shadow(im,17,10,.18)
dock=toolbar()
def shop(web,scroll=0):
    im=blank(780,1688,bg)
    paste(im,content,0,291-round(scroll))
    header(im,186)
    box(im,0,0,780,186,0,white)
    status(im)
    if web:
        box(im,27,100,726,72,36,bg)
        label(im,390,134,domain,32,600,ink,'m')
        label(im,69,134,'aA',26,650,ink,'m')
        D.Draw(im).arc((675,119,705,149),-35,250,ink,4)
        line(im,[(695,118),(707,125),(707,111)],ink,4)
    else:
        label(im,26,135,'Закрыть',30,510,blue)
        label(im,390,126,store,30,670,ink,'m')
        label(im,390,159,'мини-приложение',22,450,'#77777F','m')
        dot(im,720,134,24,None,blue,3)
        for k in [-1,0,1]:dot(im,720+10*k,134,3,blue)
    center(im,dock,390,1575)
    footer(im)
    return im
webpage=shop(True)
def telegram():
    im=grad(780,1688,'#A5D7DE','#CBEBAD')
    for i in range(12):
        for j in range(7):
            x=17+130*j+(i%2)*59;y=210+120*i
            c='#B0D9C7' if y>800 else '#9DCDD1'
            if (j+i)%3==0:heart(im,x,y,21,c)
            elif (j+i)%3==1:
                D.Draw(im).regular_polygon((x,y,19),5,outline=c,width=3)
            else:
                D.Draw(im).arc((x-19,y-19,x+19,y+19),25,337,c,4)
                dot(im,x+11,y-15,5,c)
    box(im,0,0,780,198,0,'#F5FAFC')
    status(im)
    line(im,[(51,126),(33,144),(51,162)],blue,6)
    label(im,65,144,'Чаты',30,490,blue)
    label(im,390,125,store,33,690,ink,'m')
    label(im,390,166,'бот',26,490,'#77808D','m')
    paste(im,avatar(76),678,103)
    box(im,279,303,222,56,28,'#719FA8')
    label(im,390,331,'Сегодня',27,600,white,'m')
    card=blank(680,874,white)
    paste(card,photo('bread',656,469,27),12,12)
    label(card,33,542,store,44,720,ink,'l',-1)
    label(card,33,604,'@marina_lavka_bot',36,550,blue)
    label(card,33,688,'Свежая выпечка каждый день',35,460)
    box(card,20,744,640,108,30,'#E5F3FF')
    label(card,340,798,'Открыть магазин',37,650,blue,'m')
    paste(im,shadow(crop(card,36),11,5,.12),24-38,455-38)
    box(im,0,1512,780,176,0,'#F0F6F7')
    box(im,22,1540,223,78,39,blue)
    label(im,134,1578,'Магазин',31,640,white,'m')
    box(im,264,1540,482,78,39,white)
    label(im,292,1578,'Сообщение',31,450,'#9099A5')
    footer(im)
    return im
def chatlist():
    im=blank(780,1688,white);status(im)
    label(im,30,145,'Изм.',32,500,blue)
    label(im,390,145,'Чаты',38,700,ink,'m')
    box(im,702,129,38,37,8,None,blue,4)
    line(im,[(716,150),(746,120)],blue,6)
    box(im,28,212,724,87,31,'#F0F1F4')
    search(im,325,251,'#969CA5')
    label(im,365,254,'Поиск',32,460,'#858C99')
    for i,(name,msg,stamp,col) in enumerate([
        ('Мама','Буду к завтраку','9:41','#C07AC8'),
        (store,'Свежая выпечка каждый день','9:40',None),
        ('Работа','Встреча в 11','9:38','#609FF0'),
        ('Саша','Уже в пути','9:25','#60BBAF'),
        ('Книжный клуб','Начинаем в пятницу','9:16','#D18D71'),
        ('Друзья','До встречи!','9:02','#7C8AD6'),
        ('Ирина','Спасибо','8:56','#D27594')]):
        y=415+i*171
        if col:
            dot(im,98,y,68,col)
            label(im,98,y,name[0],58,600,white,'m')
        else:paste(im,avatar(136),30,y-68)
        label(im,190,y-36,name,35,670,ink,'l',-1)
        label(im,190,y+17,msg,30,460,'#747B86','l',-.55)
        label(im,747,y-37,stamp,26,440,'#868D99','r')
        if i==1:
            dot(im,717,y+22,25,blue)
            label(im,717,y+22,'1',29,650,white,'m')
        line(im,[(189,y+85),(780,y+85)],'#E6E8EF',2)
    box(im,0,1532,780,156,0,'#F6F7F9')
    for j,name in enumerate(['Контакты','Звонки','Чаты','Настройки']):
        x=97+j*195;c=blue if j==2 else '#838995'
        label(im,x,1618,name,23,540,c,'m')
        if j==0:
            dot(im,x,1558,10,None,c,4)
            D.Draw(im).arc((x-22,1574,x+22,1602),180,360,c,4)
        elif j==1:
            D.Draw(im).arc((x-24,1538,x+24,1586),80,193,c,9)
            for dx,dy in [(-19,1556),(-3,1581)]:dot(im,x+dx,dy,9,c)
        elif j==2:
            box(im,x-25,1550,50,36,14,c)
            D.Draw(im).polygon([(x-17,1582),(x-19,1594),(x-5,1583)],c)
        else:
            dot(im,x,1570,19,None,c,5);dot(im,x,1570,8,None,c,4)
    footer(im)
    return im
chat=telegram()
chats=chatlist()
def frame():
    im=blank(840,1748)
    for x,y,h in [(1,355,78),(1,510,135),(1,680,137),(824,557,210)]:
        box(im,x,y,15,h,7,'#393A3C','#DADADB',2)
    for m,c in [(9,'#242328'),(11,'#AFAFAF'),(14,'#F5EDE4'),(16,'#6E6D6E'),(20,'#171719'),(22,'#070707')]:
        box(im,m,m,840-2*m,1748-2*m,146-m,c)
    return im
bezel=frame()
def phone(screen):
    im=bezel.copy()
    paste(im,crop(screen.copy(),116),30,30)
    return im
def ease(t,a,b):
    x=max(0,min(1,(t-a)/(b-a)))
    if x==0 or x==1:return x
    u,v=0,1
    for _ in range(16):
        m=(u+v)/2
        if 3*m*(1-m)*(.65*(1-m)+.35*m)+m**3<x:u=m
        else:v=m
    return m*m*(3-2*m)
def pulse(t,at):
    return max(0,t-at)*exp(-8*max(0,t-at))*20
def tap(im,t,at,x,y):
    if not at-.15<t<at+.34:return
    a=ease(t,at-.15,at)
    b=ease(t,at+.03,at+.31)
    m=blank(194,194)
    r=60-20*a+31*b
    dot(m,97,97,r,(255,255,255,100),'#FFFFFF',12)
    center(im,shadow(m,6,2,.4,'#17446D'),x,y,1,(1-b)*ease(t,at-.17,at-.09))
def brand(t):
    y,x=np.mgrid[0:1:96j,0:1:54j]
    p=(.27*x+.73*y+.12*np.sin(4*x+2*y+t*.64)+.08*cos(t*.77)).clip(0,1)
    a=np.stack([255+x*0,122*p,77-51*p],axis=-1)
    return I.fromarray(a.astype('uint8')).resize((W,H),I.Resampling.BILINEAR).convert('RGBA')
@lru_cache(None)
def title(s,n=73):
    im=blank(W,124)
    label(im,540,60,s,n,710,white,'m',-2)
    return shadow(im,11,6,.32)
def headline(im,t,s,start,end,n=73):
    a=ease(t,start,start+.26);b=ease(t,end-.25,end)
    center(im,title(s,n),540,273+(1-a)*39-b*31,1,a*(1-b))
def address(n):
    im=blank(910,156,white)
    box(im,57,59,42,41,7,'#2C2D34')
    D.Draw(im).arc((63,41,92,82),180,360,'#2C2D34',6)
    pos=label(im,133,75,domain[:n],62,625,ink,'l',-2)
    box(im,pos+5,46,5,65,2,blue)
    dot(im,831,78,51,pink)
    arrow(im,831,78,white,23)
    return crop(im,78)
bars=[shadow(address(k),25,0,.23,'#FFE6D5') for k in range(19)]
def chip():
    im=blank(880,227,white)
    paste(im,photo('bread',184,184,36),22,22)
    label(im,242,73,'Хлеб на закваске',46,645,ink,'l',-1)
    label(im,240,153,'290 ₽',62,740,ink,'l',-2)
    plus(im,771,114,73,pink,white)
    return shadow(crop(im,55),34,17,.25)
price=chip()
def final():
    logo=blank(350,350,white)
    center(logo,I.open('assets/logo.png').convert('RGBA'),175,175,350/834)
    logo=shadow(crop(logo,91),42,28,.25)
    word=blank(1020,176)
    label(word,510,88,'Korzina',140,760,white,'m',-7)
    btn=blank(815,162,white)
    label(btn,367,80,'Попробовать кабинет',55,680,'#E31749','m',-1.5)
    arrow(btn,734,81,'#E31749',24)
    return logo,word,shadow(crop(btn,81),26,18,.2)
logo,word,cta=final()
bread=I.open('assets/bread.jpg').convert('RGB')
def flip(pic,k):
    if k in (0,1):return pic
    # Project the front and the second screen onto a rotating slab.
    theta=pi*k
    w,h=pic.size
    q=sin(theta)
    half=max(3,round(w/2*abs(cos(theta))))
    edge=round(q*66)
    dh=round(h*.064*q)
    if k>.5:dh=-dh
    dst=np.array([[0,110+dh],[2*half,110-dh],[2*half,h+110+dh],[0,h+110-dh]])
    A=[];B=[]
    for (x,y),(u,v) in zip(dst,[(0,0),(w,0),(w,h),(0,h)]):
        A.extend([[x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]])
        B.extend([u,v])
    flat=pic.transform((2*half,h+220),I.Transform.PERSPECTIVE,np.linalg.solve(A,B),I.Resampling.BILINEAR)
    obj=blank(2*half+edge,h+220)
    xx=0 if k<.5 else 2*half-2
    if edge>2:
        box(obj,xx,128+abs(dh),edge+2,h-36-2*abs(dh),edge/2,'#726C68')
        box(obj,xx+edge*.2,133+abs(dh),edge*.37,h-46-2*abs(dh),edge/6,'#C9BDB5')
    paste(obj,flat,edge if k<.5 else 0,0)
    return obj
def stage(im,t):
    k=ease(t,3.04,3.81)
    back=ease(t,4.69,5.12)
    up=ease(t,6.18,6.72)
    scroll=1040*ease(t,7.53,9.48)
    if t<3.425:screen=webpage
    elif t<4.69:screen=chat
    elif back<1:
        screen=chats.copy()
        paste(screen,chat,back*780,0)
    elif t<6.18:screen=chats
    elif up<1:
        screen=I.blend(chats,blank(780,1688,'#171217'),.2*up)
        paste(screen,crop(shop(False),70),0,1688*(1-up))
    else:screen=shop(False,scroll)
    phonepic=flip(phone(screen),k)
    openin=ease(t,1.85,2.33)
    zoom=ease(t,5.08,5.56)-ease(t,6.18,6.7)
    push=ease(t,9.31,9.84)
    angle=2.4*cos(t*1.32)*(1-zoom)*(1-push)
    scale=.834*(1+.018*sin(t*2.1))*(1+.58*zoom+.66*push)
    scale*=1+.46*(1-openin)
    x=540+push*188
    y=1107+8*sin(t*2)+zoom*441-push*118+(1-openin)*680+90*sin(pi*k)
    fly=ease(t,10,10.54)
    if fly<1:
        p=phonepic.resize((round(phonepic.width*scale),round(phonepic.height*scale)),I.Resampling.BICUBIC)
        if abs(angle)>.02:p=p.rotate(angle,I.Resampling.BILINEAR,expand=True)
        center(im,shadow(p,32,29,.32),x+fly*1250,y,1,openin)
    if 5.19<t<6.42:
        a=ease(t,5.23,5.58)-ease(t,6.16,6.38)
        item=crop(chats.crop((0,500,780,670)),36)
        center(im,shadow(item,21,16,.28),540,y-259*scale,scale*(1-.055*a),a)
    tap(im,t,6.16,655,y-259*scale)
    bx=x-189*scale
    by=y+(1422+177+291-844-scroll)*scale
    tap(im,t,9.92,bx,by)
    return bx,by,354*scale
def macro(im,t,bx,by,d):
    z=ease(t,10,10.51)
    pan=.5-.5*cos(pi*max(0,min(1,(t-10.4)/5.56)))
    side=round(d*(1-z)+(1930+155*pan)*z)
    cx=bx*(1-z)+(666-288*pan)*z
    cy=by*(1-z)+(960-22*pan)*z
    if z==1:
        x0=round(side/2-cx)
        y0=round(side/2-cy)
        s=bread.width/side
        im.paste(bread.resize((W,H),I.Resampling.BICUBIC,(x0*s,y0*s,(x0+W)*s,(y0+H)*s)))
    else:
        tile=crop(bread.resize((side,side),I.Resampling.BICUBIC),round(48*(1-z)))
        center(im,tile,cx,cy)
    a=ease(t,10.22,10.68)
    if a:
        shade=blank(W,760,'#281708')
        shade.putalpha(I.linear_gradient('L').resize((W,760)).point(lambda x:int(154*a*(1-x/255)**1.24)))
        paste(im,shade,0,0)
    headline(im,t,'В браузере и в Telegram',10.45,15.91,72)
    q=ease(t,11.19,11.73)-ease(t,15.56,16.03)
    center(im,price,540,1390+(1-q)*200-9*sin(t*2),.82+.18*q+.045*pulse(t,11.58),q)
def scene(i):
    t=i/30
    im=brand(t)
    if t<2.33:
        im=I.blend(blank(W,H,'black'),im,ease(t,1.83,2.32))
    if 1.84<t<10.55:geom=stage(im,t)
    if t<2.3:
        a=ease(t,0,.21)
        b=ease(t,1.84,2.29)
        k=max(0,min(18,int((t-.22)/.073)+1))
        center(im,bars[k],540,960-435*b,(.79+.21*a+.057*pulse(t,.13))*(1-.36*b),a*(1-b))
        tap(im,t,1.83,916,960)
    headline(im,t,'Свой сайт. Свой бот',2.04,4.98,77)
    headline(im,t,'Под вашим именем',4.98,9.41,77)
    if 10<=t<16.31:
        still=im.copy()
        macro(still,t,*(geom if t<10.55 else (0,0,0)))
        z=ease(t,15.85,16.31)
        if z>0:
            center(im,still,540,960-2010*z)
        else:im=still
    if t>=16:
        a=ease(t,16.06,16.64)
        center(im,logo,540,638-3*sin(t*3)+160*(1-a),.52+.48*a+.042*pulse(t,16.48),a)
        b=ease(t,16.28,16.7)
        center(im,word,540,950+68*(1-b),1,b)
        c=ease(t,16.51,16.93)
        center(im,title('Откройте свой магазин',69),540,1113+48*(1-c),1,c)
        e=ease(t,16.78,17.18)
        center(im,cta,540,1343+65*(1-e),.91+.09*e+.018*pulse(t,17.11),e)
    return im.convert('RGB')
if __name__=='__main__':
    Path('out').mkdir(exist_ok=True)
    keys={83:'01-Site',129:'02-Bot',391:'03-Bread',553:'04-Korzina'}
    if '--proof' in sys.argv:
        times=[.9,1.7,2.23,2.8,3.4,4.3,5.12,5.95,6.49,7.1,8.6,9.82,10.25,10.67,11.8,14.5,15.9,16.26,16.8,18.4]
        sheet=I.new('RGB',(1200,1708))
        for j,t in enumerate(times):sheet.paste(scene(round(t*30)).resize((240,427)),(240*(j%5),427*(j//5)))
        sheet.save('frames/proof.jpg',quality=93)
    else:
        for i in range(600):
            im=scene(i)
            if i in keys:im.save('out/Korzina-'+keys[i]+'.png')
            sys.stdout.buffer.write(im.tobytes())

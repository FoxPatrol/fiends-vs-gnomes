import math,os
ST=['#dfe9ea','#a9b9be','#7b8d97','#50626f','#33424f']
GO=['#fff0ae','#fbcb5e','#e0a03a','#ad7129','#7a4a1c']
LE=['#f0c67c','#d2a159','#ab7f44','#86602f','#634520']
BR=['#a5674a','#824a34','#643626','#48261b','#331a13']
GR=['#d2ffdc','#7df79b','#46d471','#279a50','#176638']
BL=['#e6f9ff','#9fe0ff','#58b4f2','#2f78c8','#1f4c92']
BO=['#fffaea','#f3e2ba','#d9bf8d','#ab8a5e','#7b5e40']
RE=['#ff9d94','#f0545a','#c9323f','#931f31','#641426']
PL=['#c25a80','#98385f','#742549','#531735','#380d23']
OR=['#ffd9a0','#ff9d3c','#f2741d','#b84a12','#7c2d0c']
RK=['#8d99a0','#6b7780','#505b65','#39434d','#28313a']
INK='#0a1218'
def mix(r,t):
    t=max(0,min(.999,t))*(len(r)-1);i=int(t);f=t-i
    a,b=[[int(c[k:k+2],16) for k in(1,3,5)] for c in(r[i],r[i+1])]
    return '#'+''.join('%02x'%round(x+(y-x)*f) for x,y in zip(a,b))
class I:
    def __init__(s): s.f=[]
    def p(s,c,pts,out=True):
        if isinstance(pts,str): pts=[tuple(map(float,q.split(','))) for q in pts.split()]
        s.f.append((c,pts,out)); return pts
    def lit(s,a,b,c):  # outward normal of edge ab, away from c
        nx,ny=b[1]-a[1],a[0]-b[0]; mx,my=(a[0]+b[0])/2-c[0],(a[1]+b[1])/2-c[1]
        if nx*mx+ny*my<0:nx,ny=-nx,-ny
        l=math.hypot(nx,ny) or 1
        return .5-.5*(nx*-.55+ny*-.83)/l
    def fan(s,r,pts,c=None,lo=.05,hi=.9):
        pts=P(pts);c=c or cen(pts)
        for a,b in zip(pts,pts[1:]+pts[:1]): s.p(mix(r,lo+(hi-lo)*s.lit(a,b,c)),[a,b,c])
    def bev(s,r,pts,k=.75,face=.3,lo=.0,hi=.9,c=None,inner=None):
        pts=P(pts);c=c or cen(pts);q=P(inner) if inner else [(c[0]+(x-c[0])*k,c[1]+(y-c[1])*k) for x,y in pts]
        for i in range(len(pts)):
            j=(i+1)%len(pts);s.p(mix(r,lo+(hi-lo)*s.lit(pts[i],pts[j],c)),[pts[i],pts[j],q[j],q[i]])
        if face is not None:s.p(mix(r,face),q)
        return q
    def tal(s,r,a,b,c,w,n=5,pw=.8,lo=.1,hi=.75):
        a,b,c=P(a+' '+b+' '+c);L=[]
        for i in range(n+1):
            t=i/n;x,y=[(1-t)**2*a[k]+2*t*(1-t)*b[k]+t*t*c[k] for k in(0,1)]
            dx,dy=[2*(1-t)*(b[k]-a[k])+2*t*(c[k]-b[k]) for k in(0,1)];l=math.hypot(dx,dy) or 1
            h=w/2*(1-t)**pw;nx,ny=dy/l*h,-dx/l*h
            L.append(((x+nx,y+ny),(x,y),(x-nx,y-ny)))
        up=L[0][0][0]*.55+L[0][0][1]*.83<L[0][2][0]*.55+L[0][2][1]*.83
        for i in range(n):
            u,v=L[i],L[i+1];d=.12*(i%2)
            s.p(mix(r,(lo if up else hi)+d),[u[0],v[0],v[1],u[1]]);s.p(mix(r,(hi if up else lo)+d),[u[1],v[1],v[2],u[2]])
    def svg(s):
        d=lambda q:'M'+'L'.join('%g %g'%(round(x,1),round(y,1)) for x,y in q)+'Z'
        o=''.join(d(q) for c,q,k in s.f if k)
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 68 68"><path fill="%s" stroke="%s" stroke-width="3" stroke-linejoin="round" d="%s"/><g stroke-width=".4" stroke-linejoin="round">%s</g></svg>\n'%(INK,INK,o,''.join('<path fill="%s" stroke="%s" d="%s"/>'%(c,c,d(q)) for c,q,k in s.f))
def P(x): return [tuple(map(float,q.split(','))) for q in x.split()] if isinstance(x,str) else list(x)
def cen(p): return (sum(x for x,_ in p)/len(p),sum(y for _,y in p)/len(p))
def ng(cx,cy,rx,ry=None,n=12,o=0):
    ry=ry or rx;return [(cx+rx*math.cos(2*math.pi*(i+o)/n),cy+ry*math.sin(2*math.pi*(i+o)/n)) for i in range(n)]
def mir(p): return [(64-x,y) for x,y in reversed(P(p))]
def rot(p,a,c=(32,32)):
    a=math.radians(a);return [(c[0]+(x-c[0])*math.cos(a)-(y-c[1])*math.sin(a),c[1]+(x-c[0])*math.sin(a)+(y-c[1])*math.cos(a)) for x,y in P(p)]
def gem(i,r,cx,cy,w,h,sp=.35):
    t,b,l,m,q=(cx,cy-h),(cx,cy+h),(cx-w,cy),(cx-w*.1,cy+h*.12),(cx+w,cy)
    i.p(mix(r,.05),[t,l,m]);i.p(mix(r,.42),[t,m,q]);i.p(mix(r,.4),[l,b,m]);i.p(mix(r,.8),[m,b,q])
def shard(i,r,x,y,w,h,a=0):  # upright crystal, base centre x,y
    pts=lambda s:rot(s,a,(x,y));t=(x-w*.12,y-h)
    A,B,C,D=(x-w/2,y-h*.7),(x-w*.12,y-h*.6),(x+w*.25,y-h*.62),(x+w/2,y-h*.74)
    a0,b0,c0,d0=(x-w*.4,y),(x-w*.1,y+w*.14),(x+w*.2,y+w*.14),(x+w*.4,y)
    for t_,q in((.02,[t,A,B]),(.25,[t,B,C]),(.6,[t,C,D]),(.3,[A,a0,b0,B]),(.5,[B,b0,c0,C]),(.88,[C,c0,d0,D])):i.p(mix(r,t_),pts(q))
D={}
def ic(n):
    def f(fn): i=I();fn(i);D[n]=i.svg()
    return f

@ic('claw-a')
def _(i): # clawed gauntlet
    for a,b,c,w in(('19,30','8,38','9,56',9),('28,33','20,44','22,61',9),('38,33','36,46','38,61',9),('46,29','53,38','52,56',9)):
        i.tal(GO,a,b,c,w)
    for q in('13,27 23,28 20,42 11,40','23,29 33,30 29,46 20,45','34,30 43,29 42,46 33,46','43,28 51,25 55,39 47,42'):i.bev(ST,q,.62,.3)
    i.bev(ST,'17,14 45,12 52,26 43,32 22,32 12,28',.72,.38)
    i.bev(GO,'20,5 43,4 46,13 17,15',.6,.3)
@ic('claw-b')
def _(i): # three talons
    for a,b,c in(('15,14','2,34','15,59'),('32,11','21,34','33,61'),('49,14','42,34','51,59')):
        i.tal(ST,a,b,c,15,6,.7)
    for x,y in((15,13),(32,10),(49,13)):i.bev(GO,[(x-9,y-5),(x+8,y-6),(x+8,y+5),(x-9,y+6)],.6,.3)
@ic('claw-c')
def _(i): # one great hook over slashes
    for a,b,c in(('58,8','46,34','20,58'),('61,24','53,42','34,61'),('45,3','34,25','6,46')):
        i.tal(RE,a,b,c,5,4,.9,.2,.5)
    i.tal(ST,'20,17','62,14','50,57',23,7,.75,.08,.72)
    i.bev(GO,'9,8 21,3 27,27 14,31',.62,.3)
    gem(i,OR,18,17,4,7)
def eart(i,r,k=1,cx=32,cy=33):
    f=lambda s:[(cx+(x-32)*k,cy+(y-33)*k) for x,y in P(s)]
    i.fan(r,f('32,17 24,8 13,8 5,17 5,29 14,43 32,59 50,43 59,29 59,17 51,8 40,8'),f('30,30')[0],.0,.95)
    i.p(mix(r,.27),f('32,22 25,15 16,16 12,23 17,36 32,49 47,36 52,23 48,16 39,15'))
    i.p(mix(r,.0),f('15,20 19,15 25,16 18,27'))
    i.p(mix(r,.55),f('32,49 47,36 52,23 41,30 32,38'))
@ic('pauldron-a')
def _(i): # pauldron
    i.tal(ST,'46,24','55,18','61,5',9,3);i.tal(ST,'34,14','36,8','35,1',7,3)
    i.bev(ST,'15,43 51,40 47,57 34,61 21,58',.78,.75)
    i.bev(ST,'11,33 55,30 52,46 34,51 14,47',.8,.5)
    i.fan(ST,'5,35 9,20 21,11 36,10 50,17 59,33 47,38 30,41 14,40',(28,24),.0,.75)
    i.bev(GO,'3,34 15,38 31,39 47,36 60,31 60,36 48,42 31,45 14,44 3,40',.8,.25)
    i.bev(GO,'24,10 32,9 36,40 28,41',.55,.25)
    for x,y in((15,29),(47,27)):i.fan(GO,ng(x,y,2.8,n=6))
@ic('pauldron-b')
def _(i): eart(i,RE)
@ic('pauldron-c')
def _(i): # heart in steel
    eart(i,RE)
    i.bev(ST,'3,25 14,28 32,30 50,28 61,25 59,35 49,38 32,40 15,38 5,35',.8,.3)
    i.bev(ST,'27,13 32,17 37,13 37,56 32,61 27,56',.68,.35)
    i.bev(GO,'32,23 42,34 32,46 22,34',.65,None);i.fan(RE,'32,27 38.5,34 32,42 25.5,34')
    for x in(11,53):i.fan(GO,ng(x,31.5,2.7,n=6))
@ic('armour-a')
def _(i): # leather vest
    v='14,9 23,5 27,13 37,13 41,5 50,9 57,22 50,30 49,52 32,58 15,52 14,30 7,22'
    i.fan(LE,v,(30,28),.0,.85)
    i.p(mix(LE,.3),'22,20 42,20 43,46 32,50 21,46')
    for q in('14,9 23,5 27,18 25,53 19,51 20,22',):
        i.bev(BR,q,.6,.4);i.bev(BR,mir(q),.6,.5)
    for y in(26,34,42):i.bev(GO,[(27,y),(37,y),(37,y+4),(27,y+4)],.55,.2)
    i.bev(GO,'14,49 32,55 50,49 50,55 32,61 14,55',.75,.3)
@ic('armour-b')
def _(i): # steel breastplate
    v=P('12,13 22,7 32,15 42,7 52,13 56,27 49,38 46,55 32,60 18,55 15,38 8,27')
    i.bev(GO,v,.86,None)
    w=[(32+(x-32)*.86,33+(y-33)*.86) for x,y in v]
    L=[w[2],w[1],w[0],w[11],w[10],w[9],w[8]]
    i.fan(ST,L+[(32,38)],(23,29),.0,.6);i.fan(ST,[w[2],w[3],w[4],w[5],w[6],w[7],w[8],(32,38)],(41,29),.3,.95)
    i.p(mix(ST,.65),'17,42 32,46 47,42 46,45 32,49 18,45')
    i.bev(GO,'32,20 38,28 32,37 26,28',.6,None);gem(i,OR,32,28.5,4,6)
@ic('armour-c')
def _(i): # shield plate
    v='32,4 44,10 57,11 55,34 46,49 32,61 18,49 9,34 7,11 20,10'
    q=i.bev(GO,v,.82,None)
    i.p(mix(ST,.12),[q[0],q[9],q[8],q[7],(32,32)]);i.p(mix(ST,.4),[q[0],q[1],q[2],q[3],(32,32)])
    i.p(mix(ST,.5),[q[7],q[6],q[5],(32,32)]);i.p(mix(ST,.78),[q[3],q[4],q[5],(32,32)])
    i.bev(BR,'29,9 35,9 35,55 32,57 29,55',.6,.4);i.bev(BR,'11,28 53,28 53,34 11,34',.75,.4)
    i.bev(GO,ng(32,31,10,n=8,o=.5),.68,.3)
    for x,y in((16,17),(48,17)):i.fan(GO,ng(x,y,2.7,n=6))
def cuff(i,r=ST,g=GO,dx=0,fin=True):
    T=lambda s:[(x+dx,y) for x,y in P(s)]
    A=T('14,12 24,16 38,16 50,11');B=T('20,52 27,56 37,56 44,51')
    for k,t in((0,.05),(1,.33),(2,.75)):i.p(mix(r,t),[A[k],A[k+1],B[k+1],B[k]])
    i.p(mix(r,.95),T('14,12 24,8 40,7 50,11 38,16 24,16'))
    i.bev(g,T('11,10 24,15 38,15 53,9 52,17 38,23 24,23 13,18'),.82,.3)
    i.bev(g,T('18,46 27,50 37,50 46,45 45,52 37,57 27,57 19,53'),.8,.35)
@ic('bracers-a')
def _(i): # finned bracer
    i.tal(ST,'41,42','55,38','60,18',11,4);i.tal(ST,'41,49','52,48','57,35',8,4)
    cuff(i,dx=-5)
    gem(i,OR,26,34,5,8)
@ic('bracers-b')
def _(i): # crossed pair
    for a in(38,-38):
        R=lambda s:rot([(32+(x-32)*.92,32+(y-32)*.92) for x,y in P(s)],a,(32,34))
        i.p(mix(ST,.1 if a<0 else .25),R('22,8 31,9 31,58 26,57'));i.p(mix(ST,.45 if a<0 else .65),R('31,9 42,8 38,57 31,58'))
        for q in('19,3 45,3 44,12 20,12','23,50 41,50 40,59 24,59','21,28 43,28 42,33 22,33'):i.bev(GO,R(q),.65,.3)
@ic('bracers-c')
def _(i): # bracer with speed streaks
    for a,b,c in(('30,17','17,15','1,17'),('28,32','14,31','2,34'),('28,47','17,47','5,51')):i.tal(OR,a,b,c,7,3,.9,.1,.4)
    cuff(i,dx=8)
    i.bev(ST,'35,25 46,25 44,43 37,43',.6,.15)
    i.p(mix(OR,.3),'42,26 36,36 40,36 38,43 45,33 41,33')
@ic('helmet-a')
def _(i): # healer's helm
    i.fan(ST,'6,44 9,28 19,16 32,12 45,16 55,28 58,44 32,49',(27,32),.15,.95)
    i.bev(GO,'27,10 32,5 37,10 38,46 26,46',.6,.25)
    i.bev(GO,'3,41 18,46 32,48 46,46 61,41 61,50 46,56 32,58 18,56 3,50',.8,.3)
    i.p(INK,ng(32,38,11,16,4,0));gem(i,GR,32,38,9,14)
@ic('helmet-b')
def _(i): # salve jar
    i.fan(GR,'12,24 16,13 25,14 31,5 38,12 48,13 52,24 32,29',(29,19),.0,.7)
    i.fan(BR,'9,29 55,29 57,43 48,57 32,61 16,57 7,43',(27,41),.0,.8)
    i.bev(GO,'7,22 20,25 32,26 44,25 57,22 57,29 44,33 32,34 20,33 7,29',.82,.3)
    i.bev(BO,'32,36 45,41 43,53 32,57 21,53 19,41',.8,.25)
    i.p(mix(GR,.6),'29,40 35,40 35,44 39,44 39,50 35,50 35,54 29,54 29,50 25,50 25,44 29,44')
@ic('helmet-c')
def _(i): # healing drop with leaves
    i.fan(GR,'32,3 42,18 50,32 49,45 41,55 32,58 23,55 15,45 14,32 22,18',(29,38),.0,.9)
    i.p(mix(GR,.25),'31,16 40,30 41,43 32,50 23,43 23,30')
    i.p('#ffffff','28,27 36,27 36,32 41,32 41,40 36,40 36,45 28,45 28,40 23,40 23,32 28,32')
    i.tal(GR,'32,60','12,63','4,46',11,4,.8,.3,.8);i.tal(GR,'32,60','52,63','60,46',11,4,.8,.3,.8)
def boot(i,dx=0,dy=0,k=1):
    T=lambda s:[(32+(x-32)*k+dx,32+(y-32)*k+dy) for x,y in P(s)]
    i.p(mix(BR,.05),T('18,14 28,16 27,36 17,40'));i.p(mix(BR,.35),T('28,16 42,14 41,33 27,36'))
    i.p(mix(BR,.3),T('17,40 27,36 32,50 15,52'));i.p(mix(BR,.15),T('27,36 41,33 50,40 32,50'));i.p(mix(BR,.6),T('15,52 32,50 50,40 52,52 15,55'))
    i.fan(ST,T('43,37 52,38 60,45 61,54 40,54 39,45'),T('49,45')[0],.0,.75)
    i.bev(BR,T('13,52 62,52 62,58 13,58'),.8,.8)
    i.bev(GO,T('14,8 28,11 46,8 45,17 28,21 15,17'),.78,.28)
    i.bev(GO,T('16,33 28,31 42,28 42,33 28,37 16,39'),.72,.4)
@ic('boots-a')
def _(i): boot(i,-6)
@ic('boots-b')
def _(i): # winged
    for a,b,c,w in(('25,45','8,38','4,28',9),('25,39','8,30','2,16',10),('25,33','12,22','6,4',11)):i.tal(BO,a,b,c,w,4,.7,.02,.45)
    boot(i,3,1,.93)
@ic('boots-c')
def _(i): # pair
    boot(i,8,-8,.72);boot(i,-10,8,.76)
@ic('ring-a')
def _(i): # ring with eye orb
    o=ng(32,43,18,18,14);q=ng(32,43,11.5,11.5,14)
    i.bev(GO,o,face=None,inner=q)
    i.bev(GO,'18,28 46,28 42,36 22,36',.7,.4)
    i.fan(BO,ng(32,18,16,15,10,.5),(28,14),.0,.7)
    i.p(mix(OR,.35),ng(32,19,8,8,8,.5));i.p(mix(OR,.1),'27,13 34,12 31,20 25,19');i.p(INK,'32,11 35,19 32,27 29,19')
@ic('ring-b')
def _(i): # eye framed by ring
    i.bev(GO,ng(32,32,29,29,16,.5),face=None,inner=ng(32,32,22,22,16,.5))
    i.p('#241a22',ng(32,32,22,22,16,.5))
    i.fan(BO,'8,32 19,21 32,17 45,21 56,32 45,43 32,47 19,43',(29,29),.0,.6)
    i.fan(OR,ng(32,32,11.5,11.5,10,.5),(31,31),.05,.7);i.p(INK,'32,21 36,32 32,43 28,32');i.p('#ffffff','25,25 29,24 28,29 25,30')
@ic('ring-c')
def _(i): # tilted band, cut gem, glints
    i.bev(GO,rot(ng(29,40,22,17,14),-28,(29,40)),face=None,inner=rot(ng(30,39,15.5,10,14),-28,(30,39)))
    i.bev(GO,'29,17 43,10 54,22 45,35 32,31',.8,.6)
    i.fan(OR,'31,17 42,9 53,15 53,27 43,33 33,28',(40,19),.0,.85);i.p(mix(OR,.2),'37,17 43,13 48,18 47,25 41,27 37,23')
    for x,y,s in((12,13,8),(57,44,6)):i.p('#fff6cf',[(x,y-s),(x+s*.22,y-s*.22),(x+s,y),(x+s*.22,y+s*.22),(x,y+s),(x-s*.22,y+s*.22),(x-s,y),(x-s*.22,y-s*.22)])
def cape(i,top,bot,r=PL):
    top,bot=P(top),P(bot)
    for k in range(len(top)-1):i.p(mix(r,[.12,.5,.22,.65,.35,.8][k%6]),[top[k],top[k+1],bot[k+1],bot[k]])
@ic('cloak-a')
def _(i): # hanging cape
    cape(i,'17,10 22,12 28,13 34,13 41,12 47,10','5,53 14,60 24,53 35,61 46,54 59,57')
    i.bev(PL,'15,6 32,11 49,6 49,14 32,19 15,14',.75,.1)
    for x in(15,49):i.bev(GO,[(x,3),(x+7,10),(x,17),(x-7,10)],.55,.2)
@ic('cloak-b')
def _(i): # hooded
    cape(i,'14,30 21,34 28,36 36,36 43,34 50,30','4,56 15,61 26,56 38,61 49,56 60,58')
    i.fan(PL,'32,3 45,10 53,25 51,37 32,43 13,37 11,25 19,10',(30,22),.0,.8)
    i.p('#150910','32,12 41,18 44,29 39,37 32,39 25,37 20,29 23,18')
    i.p('#ffd84f','23,26 30,29 29,32 24,30');i.p('#ffd84f','41,26 34,29 35,32 40,30')
    i.bev(GO,'32,36 38,42 32,49 26,42',.55,.2)
@ic('cloak-c')
def _(i): # swirling cape with ward
    cape(i,'14,8 22,11 31,12 40,10 47,6','3,46 13,58 27,56 40,61 60,48')
    i.bev(PL,'12,5 30,9 49,2 50,10 31,17 13,13',.75,.1)
    i.bev(GO,'20,3 27,10 20,17 13,10',.55,.2)
    i.bev(BL,'33,22 47,26 46,41 33,53 20,41 19,26',.72,.35);i.p('#f2fbff','33,28 35.5,35 42,37 35.5,39 33,46 30.5,39 24,37 30.5,35')
def coin(i,cx,cy,r,n=14):
    q=i.bev(GO,ng(cx,cy,r,r,n,.5),.8,.42);return q
@ic('gold-a')
def _(i): # coin, horned mark
    i.fan(GO,ng(34,34,27,27,16,.5),(34,34),.6,1)
    i.bev(GO,ng(31,31,27,27,16,.5),.8,.35)
    i.p(mix(GO,.85),'16,18 24,27 31,29 38,27 46,18 44,32 38,38 31,47 24,38 18,32',);i.p(mix(GO,.05),'22,33 28,36 27,39 23,37');i.p(mix(GO,.05),'40,33 34,36 35,39 39,37')
def pile(i,x,y,w=15,h=6.5):
    t=ng(x,y,w,h,12);lo=[(a,b+6) for a,b in t]
    for k in range(6):i.p(mix(GO,[.95,.8,.6,.4,.25,.5][k]),[t[k],t[k+1],lo[k+1],lo[k]])
    i.bev(GO,t,.72,.22,.0,.7)
@ic('gold-b')
def _(i): # stacks
    for y in(39,32,25,18,11):pile(i,40,y)
    for y in(51,44,37):pile(i,19,y)
    pile(i,45,51)
@ic('gold-c')
def _(i): # nuggets
    i.fan(GO,'20,20 30,7 43,8 51,20 47,34 28,36',(33,18),.0,.85)
    i.fan(GO,'3,46 9,32 21,28 32,35 34,51 24,60 9,58',(17,41),.0,.9)
    i.fan(GO,'31,48 38,33 51,30 61,42 59,55 46,61 34,58',(46,42),.0,.9)
def bone(i,a=45,split=False):
    R=lambda s:rot(s,a,(32,32))
    for y0,s in((0,1),(64,-1)):
        F=lambda t:R([(x,y0+s*y) for x,y in P(t)])
        i.fan(BO,F('32,9 27,1 19,2 16,10 20,17 27,21 37,21 44,17 48,10 45,2 37,1'),F('30,12')[0],.0,.75)
    return R
@ic('marrow-a')
def _(i): # cracked bone, glowing core
    R=bone(i)
    i.p(mix(BO,.1),R('26,17 32,17 32,47 26,47'));i.p(mix(BO,.55),R('32,17 38,17 38,47 32,47'))
    i.bev(RE,R('24,25 30,28 40,23 40,38 34,36 24,41'),.7,.22,.2,.9)
    i.p(mix(RE,0),R('28,30 35,28 35,32 28,35'))
@ic('marrow-b')
def _(i): # cut bone, marrow core
    i.p(mix(BO,.2),'7,22 16,30 15,51 9,57');i.p(mix(BO,.35),'16,30 32,34 32,57 15,51');i.p(mix(BO,.6),'32,34 48,30 49,51 32,57');i.p(mix(BO,.85),'48,30 57,22 55,57 49,51')
    i.p(mix(BO,.7),'9,57 15,51 32,57 49,51 55,57 44,62 20,62')
    i.bev(BO,ng(32,21,27,16,12,.5),.7,None,.0,.6)
    i.fan(RE,ng(32,21,19,11.2,12,.5),(29,19),.75,.1);i.p(mix(RE,.02),'22,17 31,14 36,17 27,21')
    i.bev(RE,'36,30 46,27 46,42 42,48 38,42',.6,.25)
@ic('marrow-c')
def _(i): # marrow drop held by bone claws
    i.fan(RE,'32,4 41,18 48,31 46,44 32,53 18,44 16,31 23,18',(28,33),.0,.9);i.p(mix(RE,.05),'29,17 32,24 27,36 22,33')
    i.tal(BO,'30,58','5,52','14,25',11,6);i.tal(BO,'34,58','59,52','50,25',11,6)
    i.bev(BO,'24,50 40,50 44,57 38,62 26,62 20,57',.65,.25)
@ic('crystal-a')
def _(i): shard(i,BL,32,56,32,53,14)
@ic('crystal-b')
def _(i): # cluster
    shard(i,BL,21,52,15,36,-28);shard(i,BL,43,52,16,38,28);shard(i,BL,32,54,21,51,0)
    i.fan(RK,'5,56 14,47 25,51 34,48 47,49 59,55 54,61 12,61',(29,55),.0,.85)
@ic('crystal-c')
def _(i): # cut gem
    A=P('18,10 46,10 59,25 32,58 5,25');a,b,c,d,e=A;p,q,r,s=P('25,17 39,17 44,26 20,26')
    for t,z in((.0,[a,b,q,p]),(.05,[a,p,s,e]),(.55,[b,c,r,q]),(.22,[p,q,r,s]),(.35,[e,s,d]),(.55,[s,r,d]),(.88,[r,c,d])):i.p(mix(BL,t),z)
    i.p('#ffffff','15,17 18,13 21,17 15,24')
out=os.path.join(os.path.dirname(__file__),'../art/icons/drafts/')
for n,s in D.items():open(out+n+'.svg','w').write(s)
print(len(D))

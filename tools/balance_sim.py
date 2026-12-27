# Rough progression model for balance.md: one Warden's build against the Ravager, income from 4 Wardens' worth of walls.
# Not modelled: relics, charms, research, tower branches, spells, lumber, deaths. Run: python3 tools/balance_sim.py
N=10
def r(x): return int(float('%.2g'%x))
def tables(p):
    hg,wg,tg,pg,dg,hpg=p['hg'],p['wg'],p['tg'],p['pg'],p['dg'],p['hpg']
    return dict(
     hc=[0]+[r(80*hg**i) for i in range(N-1)], hi=[r(2**i) for i in range(N)],
     wc=[20]+[r(45*wg**i) for i in range(N-1)], wh=[r(150*2.2**i) for i in range(N)],
     tc=[30]+[r(70*tg**i) for i in range(N-1)], td=[9,18,32]+[r(6*2.1**i) for i in range(3,N)],
     pc=[r(100*pg**i) for i in range(N)], wd=[r(10*dg**i) for i in range(N)],
     gl=[20,35,50,70,90,110,130,150,175,200], hp=[r(400*hpg**i) for i in range(N)],
     ar=[15,30,50,75,100,140,190,250,320,400], sl=[r(5*hpg**i) for i in range(N)])
def run(p,u=0.35,W=4,end=45):
    T=tables(p); g,h,wt,tt,bank=60,1,1,1,0.0; rg=100.0; lv={k:0 for k in 'wghps'}; out=[]
    for t in range(40,end*60+1):
        inc=T['hi'][h-1]; g+=inc*0.5; bank+=inc*0.5
        if h<N and g>=T['hc'][h]: g-=T['hc'][h]; h+=1
        c=[]
        if wt<h: c.append((T['wc'][wt],'w'))
        if tt<h: c.append((4*T['tc'][tt],'t'))
        if c:
            cost,k=min(c)
            if bank>=cost:
                bank-=cost
                if k=='w': wt+=1
                else: tt+=1
        L=lambda k,n: T[n][lv[k]-1] if lv[k] else 0
        dps=(10+L('w','wd'))*(1+L('g','gl')/100)/1.2
        HPw=T['wh'][wt-1]; value=sum(T['wc'][:wt])
        dealt=min(dps*u, W*HPw*0.04)
        rg+=dealt*p['k']*value/HPw + 3*p['pas']**(t/60)
        while True:
            opts=[(T['pc'][lv[k]]*wt_,k) for k,wt_ in zip('wghps',(1,1.5,1.2,1.8,2.2)) if lv[k]<N]
            if not opts: break
            k=min(opts)[1]; price=T['pc'][lv[k]]-(T['pc'][lv[k]-1] if lv[k] else 0)
            if rg<price: break
            rg-=price; lv[k]+=1
        if t>=40*60: dps*=1+0.25*((t-40*60)//60+1)
        if t%300==0:
            H=600+L('h','hp'); A=L('p','ar'); reg=3+L('s','sl')
            net=dps-HPw*.025; kn=4*T['td'][tt-1]*100/(100+A)-reg
            out.append((t//60,h,wt,tt,lv['w'],lv['h'],lv['p'],dps,HPw/net if net>0 else 999,H/kn if kn>0 else 999))
    return out,lv
P = dict(hg=2.4, wg=2.7, tg=2.3, pg=3.0, dg=2.0, hpg=1.8, k=1.5, pas=1.09)
if __name__ == '__main__':
    for u in (0.25, 0.35, 0.5):
        print('Ravager attacking', u, 'of the time')
        rows = run(P, u)[0]
        for m,h,wt,tt,w,hl,pl,dps,bw,kr in rows:
            print(f"{m:2}m hearth {h} wall {wt} tower {tt} | weapon {w} hide {hl} plate {pl} | wall falls {bw:.0f}s, Ravager dies {kr:.0f}s")
        assert len(rows) == 9 and rows[-1][1] >= 8, 'Warden progression stalled'
        assert all(5 <= r[8] <= 200 and 15 <= r[9] <= 200 for r in rows), 'a fight is out of range'

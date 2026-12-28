"""Workshop Spirit, design A. The wrench stays in the left hand."""
import sys
sys.path.insert(0, "tools")
from math import cos, sin, pi
from asset_pipeline import start
from build_spirit_parts import (
    ball, mass, tube, plate, rect, beard, soul, ease, export,
    HAT, PLUM, PURPLE, BELT, BRASS, GOLD, LIGHT, ROSE, GLASS, SKY, JADE, MINT,
)

start()
BLUE, TEAL, LEATHER, SEA = "#43899c", "#18485c", "#914727", "#4ce4be"
bones = {
    "Float": (None, (0,0,1.14)),
    "Head": ("Float", (0,0,1.36)),
    "Tail": ("Float", (0,.025,.78)),
    "Curl": ("Tail", (-.014,-.01,.438)),
    "Wisp": ("Tail", (0,.15,.55)),
}

# Coat, crossed leather harness and tool roll.
mass("Coat","Float",TEAL,[(.677,.303,.229,.02),(.795,.327,.241,0),
     (1.18,.386,.283,0),(1.32,.332,.223,0),(1.4,.187,.17,0)],12)
mass("Belt","Float",BELT,[(.755,.344,.266,0),(.86,.355,.27,0)],12)
plate("Buckle","Float",GOLD,rect(.111,.078,.016),(0,-.27,.807),.054)
plate("Inset","Float",BELT,rect(.072,.041),(0,-.3,.807),.018)
for s in (-1,1):
    tube("Harness","Float",LEATHER,[(s*.217,-.196,.815,.047),(s*.039,-.272,.999,.048),
         (-s*.243,-.213,1.24,.052),(-s*.258,.012,1.326,.056),(-s*.251,.197,1.24,.05),
         (s*.034,.267,.996,.047),(s*.218,.191,.8,.046)],6)
    ball("Stud","Float",GOLD,(s*.232,-.235,1.214),(.046,.025,.046))
plate("Bag","Float",LEATHER,rect(.105,.114,.018),(-.273,-.2,.756),.124,(0,0,-34),.012)
plate("Flap","Float",BELT,rect(.11,.047,.01),(-.307,-.253,.786),.055,(0,0,-34))
ball("Button","Float",LIGHT,(-.321,-.277,.779),(.029,.023,.029),6)
plate("Hammer","Float",SKY,rect(.069,.034,.01),(-.284,-.204,.891),.066,(0,9,-34))

# Mint ears, glowing eyes and the Workshop Gnome's cap and brass goggles.
mass("Face","Head",BLUE,[(1.279,.246,.22,0),(1.425,.369,.315,0),
     (1.62,.39,.336,0),(1.777,.326,.292,0)],14)
beard()
ball("Nose","Head",ROSE,(0,-.397,1.468),(.098,.088,.069),10)
tube("Cap","Head",HAT,[(0,0,1.674,.41,.38),(0,.009,1.784,.503,.447),
     (0,.029,1.963,.504,.454),(0,.05,2.095,.399,.362),
     (0,.054,2.181,.218,.2),(0,.054,2.211,.062,.059)],16,"Team")
ball("Button","Head",PLUM,(0,.054,2.214),(.073,.073,.029))
for i in range(6):
    a = (i+.5)*pi/3
    tube("Seam","Head",PURPLE,[(w*sin(a),y-d*cos(a),z,.01) for w,d,y,z in
         [(.491,.439,.009,1.784),(.494,.446,.016,1.963),(.391,.356,.036,2.085),
          (.21,.192,.05,2.175),(.061,.058,.054,2.211)]],4)
mass("Band","Head",BELT,[(1.673,.438,.392,0),(1.709,.474,.423,0),(1.784,.505,.45,.009)],16)
mass("Visor","Head",PLUM,[(1.672,.351,.182,0),(1.698,.403,.217,0),(1.737,.36,.19,0)],16,y=-.303)
plate("Bridge","Head",LEATHER,rect(.075,.043),(0,-.445,1.872),.064)
for s in (-1,1):
    tube("Ear","Head",SEA,[(s*.292,.017,1.476,.084),(s*.4,.031,1.467,.068),
         (s*.496,.076,1.514,.009)],6)
    soul(ball("Eye","Head",MINT,(s*.139,-.308,1.567),(.058,.04,.063),10))
    for name,color,r,depth,d in [("Rim",GOLD,.145,.116,0),("Lining",BRASS,.11,.025,.061),
                                  ("Lens",GLASS,.098,.021,.078)]:
        plate(name,"Head",color,[(r*sin(i*pi/6),r*cos(i*pi/6)) for i in range(12)],
              (s*(.179+.356*d),-.415-.935*d,1.872),depth,(0,0,s*21),.012 if d==0 else 0)
    plate("Glint","Head",SKY,[(-.043,-.021),(-.029,.041),(.025,.069)],
          (s*.212,-.502,1.872),.012,(0,0,s*21))

for s,side in ((1,"L"),(-1,"R")):
    arm, hand = "Arm."+side, "Grip."+side
    bones[arm] = ("Float",(s*.306,0,1.19))
    bones[hand] = (arm,(s*.477,-.048,.958))
    tube("Sleeve",arm,TEAL,[(s*.247,0,1.227,.097),(s*.375,0,1.18,.153),
         (s*.466,-.039,.999,.131),(s*.474,-.049,.957,.112)])
    tube("Hem",arm,BLUE,[(s*.435,-.03,1.071,.143),(s*.467,-.039,1.008,.141)])
    tube("Gauntlet",hand,BRASS,[(s*.476,-.039,.986,.103),(s*.494,-.131,.881,.123),
         (s*.502,-.211,.852,.108)])
    tube("Cuff",hand,GOLD,[(s*.473,-.061,.954,.132),(s*.492,-.125,.894,.135)])
    ball("Glove",hand,GOLD,(s*.502,-.248,.859),(.115,.121,.121))
    for i in range(3):
        ball("Finger",hand,GOLD,(s*.494,-.32,.789+.061*i),(.097,.058,.043),6)
    ball("Thumb",hand,BRASS,(s*.425,-.297,.912),(.051,.062,.079),6)

# Open jaw with a bright bevel and a separate socket in the handle.
plate("Shaft","Grip.L",GOLD,rect(.047,.256,.013),(.504,-.276,.955),.084,bevel=.008)
jaw = [(.046,-.139),(.142,-.066),(.154,.044),(.101,.13),(.076,.13),(.076,.011),(.038,-.023)]
plate("Wrench","Grip.L",GOLD,jaw+[(-x,z) for x,z in reversed(jaw)],(.504,-.276,1.304),.101,bevel=.012)
ball("Socket","Grip.L",BRASS,(.504,-.318,.745),(.024,.012,.024),6)

# Two overlapping sections let the tip follow the body a beat later.
tube("Wake","Tail",SEA,[(0,0,.812,.28,.218),(0,.012,.644,.254,.187),
     (.053,.015,.522,.181,.14),(-.01,-.01,.433,.124,.108),(-.081,-.022,.392,.067)])
tube("Hook","Curl",SEA,[(.024,.002,.477,.092),(-.017,-.01,.423,.116),
     (-.245,-.033,.354,.082),(-.377,-.042,.269,.054),(-.345,-.045,.187,.029),(-.232,-.05,.161,.004)])
tube("Foam","Tail",MINT,[(-.214,-.125,.72,.061),(-.141,-.141,.581,.072),
     (-.004,-.121,.505,.043),(-.128,-.08,.354,.005)],6)
tube("Wisp","Wisp",JADE,[(-.244,.178,.496,.005),(-.331,.192,.517,.038),
     (-.416,.214,.493,.033),(-.485,.254,.422,.003)],6)


def animate(pose, a, tilt, lift, glance, raise_arm=0, wind=0):
    wave = sin(a)
    pose("Float",tilt,2*wave,move=(0,0,lift))
    pose("Head",-7-.81*tilt-8*raise_arm,3*sin(a-.62),glance)
    pose("Tail",9*wave+tilt*.83,12*sin(a-.45),7*wave)
    pose("Curl",13*sin(a-.8),17*sin(a-1),-13*wave)
    pose("Wisp",18*sin(a-1.1),move=(0,0,.045*wave))
    pose("Arm.L",-25+4*wave-116*raise_arm+21*wind-tilt*.7,-7+10*raise_arm,32*raise_arm,
         move=(0,0,.098*raise_arm))
    pose("Grip.L",15+97*raise_arm-19*wind,7-36*raise_arm,5*wave+36*raise_arm)
    pose("Arm.R",5*wave+tilt*.94-32*raise_arm,6+38*raise_arm,-27*raise_arm)
    pose("Grip.R",-9+5*wave,23*raise_arm,-38*raise_arm)


def idle(pose,t):
    a = 2*pi*t
    animate(pose,2*a,0,.068*sin(2*a),18*sin(a)**3)


def glide(pose,t):
    a = 2*pi*t
    animate(pose,a,32+2*sin(a),.063+.04*sin(a),2*cos(a))


def cast(pose,t):
    wind = ease(t,0,.25)-ease(t,.25,.58)
    up = ease(t,.23,.91)
    animate(pose,2*pi*t,8*wind-9*up,.12*up-.056*wind,17*up,up,wind)


export("workshop-spirit", bones, [BLUE,TEAL,LEATHER,SEA], idle, glide, cast)

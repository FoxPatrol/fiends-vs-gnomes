"""Crystal Spirit, design C. The three crystals move independently."""
import sys
sys.path.insert(0, "tools")
from math import sin, cos, pi
import bpy
from asset_pipeline import start
from build_spirit_parts import (
    ball, mass, skin, tube, plate, rect, soul, beard, ease, export,
    HAT, EDGE, PLUM, PURPLE, INK, BELT, BRASS, GOLD, LIGHT, JADE, MINT,
)

start()
DEEP, ICE, LILAC = "#097f79", "#dbfff5", "#b36acc"
bones = {
    "Float": (None, (0,0,1.3)),
    "Head": ("Float", (0,0,1.49)),
    "Tip": ("Head", (.04,.19,2.1)),
    "Core": ("Float", (0,0,.724)),
    "Shard.L": ("Float", (.577,0,1.047)),
    "Shard.R": ("Float", (-.577,0,1.047)),
    "Streamers": ("Head", (0,.219,1.42)),
}

# No torso. A small cowl behind the beard trails out under the cap.
mass("Hood","Head",INK,[(1.198,.209,.183,0),(1.376,.374,.313,0),
     (1.597,.401,.344,0),(1.802,.325,.28,.018)],14)
beard()
for s in (-1,1):
    tube("Pennant","Streamers",PLUM,[(s*.13,.13,1.485,.143),
         (s*.19,.295,1.344,.121),(s*.268,.34,1.144,.009)],6)
tube("Cowl","Streamers",PURPLE,[(0,.15,1.5,.19),(0,.313,1.321,.152),(0,.362,1.087,.008)],8)

# Swept, creased cap with the tint on both sides of the movable fold.
tube("Cap","Head",HAT,[(0,0,1.675,.438,.399),(0,.021,1.814,.456,.407),
     (.012,.076,1.957,.39,.357),(.035,.156,2.11,.303,.265),
     (.062,.236,2.19,.224,.205)],14,"Team")
tube("Fold","Tip",HAT,[(.029,.146,2.066,.274),(.064,.239,2.194,.222),
     (.133,.394,2.266,.147),(.223,.553,2.25,.076),(.353,.703,2.284,.007)],12,"Team")
mass("Roll","Head",PURPLE,[(1.675,.425,.384,0),(1.707,.461,.424,0),(1.764,.457,.417,0)],16)
mass("Piping","Head",EDGE,[(1.737,.464,.42,0),(1.759,.462,.421,0)],16)
mass("Strap","Head",BELT,[(1.547,.425,.372,0),(1.654,.446,.394,0)],16)
plate("Bridge","Head",BRASS,rect(.081,.042,.012),(0,-.415,1.608),.092)
for s in (-1,1):
    plate("Buckle","Head",GOLD,rect(.052,.073,.014),(s*.419,.024,1.609),.045,(0,0,s*90))
    plate("Band","Head",BELT,rect(.026,.05),(s*.443,.024,1.609),.018,(0,0,s*90))
    # Brass barrel, recessed teal glass and a luminous diamond reflected inside.
    def lens(label, color, profile, n=14):
        return skin(label,"Head",color,[
            [(s*.215+r*sin(a), y+s*.326*r*sin(a), 1.601+r*cos(a))
             for a in ((i+.5)*2*pi/n for i in range(n))]
            for y,r in profile])
    lens("Barrel",BRASS,[(-.228,.16),(-.325,.218),(-.41,.215)])
    lens("Rim",GOLD,[(-.385,.219),(-.444,.215),(-.475,.185),(-.478,.165)])
    lens("Fillet",LIGHT,[(-.472,.18),(-.484,.172),(-.483,.153)])
    lens("Gasket",DEEP,[(-.47,.159),(-.492,.15)])
    lens("Glass",JADE,[(-.487,.146),(-.517,.134),(-.536,.103)],10)
    soul(plate("Light","Head",MINT,[(0,.128),(.094,0),(0,-.121),(-.094,0)],
               (s*.215,-.542,1.601),.018,(0,0,s*18)))
    plate("Glint","Head",ICE,[(-.054,0),(0,.081),(.046,0),(0,-.058)],
          (s*.215,-.556,1.614),.013,(0,0,s*18))
ball("Nose","Head",LILAC,(0,-.459,1.452),(.087,.084,.067),7)

# Offset shoulder rings split the visible faces into light and dark facets.
def gem(owner, radius, length):
    x,y,z = bones[owner][1]
    rings = []
    for h, width, twist in [(-1,.018,0),(-.08,.94,0),(.145,1,.42),(1,.02,.42)]:
        rings.append([(x+radius*width*sin(i*pi/3+twist),y-radius*width*cos(i*pi/3+twist),z+h*length)
                      for i in range(6)])
    mesh = skin("Crystal",owner,JADE,rings).data
    mesh.materials.append(bpy.data.materials.get(MINT) or bpy.data.materials.new(MINT))
    mesh.materials.append(bpy.data.materials["Soul"])
    # Stagger the lit edges around the waist so they flash as the core turns.
    for face, color in zip(mesh.polygons, [1,0,1,1,0,1, 2,1,0,2,1,0, 1,1,0,1,1,0]):
        face.material_index = color


gem("Core",.229,.412)
for s,side in ((1,"L"),(-1,"R")):
    gem("Shard."+side,.119,.243)
    ball("Pin","Head",LIGHT,(s*.379,-.198,1.602),(.038,.041,.039))


def animate(pose, a, speed, lift, glance, pull=0, spread=0):
    wave = sin(a)
    pose("Float",move=(0,0,lift))
    pose("Head",-7+12*speed-9*spread,4*wave,glance,move=(0,-.31*speed,0))
    pose("Tip",4*sin(a-.8)+19*speed,5*wave)
    pose("Streamers",52*speed+7*wave,4*cos(a))
    pose("Core",61*speed+5*wave,5*cos(a),28*sin(a-.6)+105*spread,
         move=(-.094*speed,1.005*speed-.107,.453*speed+.048*sin(a-.8)+.072*pull-.068*spread))
    for s,side in ((1,"L"),(-1,"R")):
        phase = a+s*.76
        pose("Shard."+side,76*speed+7*sin(phase),s*(-14+8*cos(phase)+102*spread+28*pull),
             s*(8*sin(a)+31*speed),move=(
                 s*(.052*cos(phase)-.172*pull+.279*spread+.056*speed),
                 .15*sin(phase)+.644*speed-.217*spread,
                 .086*cos(phase)+.154*speed-.095*pull+.189*spread))


def idle(pose,t):
    a = 2*pi*t
    animate(pose,2*a,0,.067*sin(2*a),18*sin(a)**3)


def glide(pose,t):
    a = 2*pi*t
    animate(pose,a,1,.048*sin(a)-.064,3*sin(a))


def cast(pose,t):
    pull = ease(t,0,.29)-ease(t,.29,.61)
    spread = ease(t,.265,.89)
    animate(pose,2*pi*t,0,.125*spread-.093*pull,0,pull,spread)


export("crystal-spirit", bones, [DEEP,ICE,LILAC], idle, glide, cast)

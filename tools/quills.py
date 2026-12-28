"""Crown quills. Local axes run across the knuckles, away from the skin and toward the fingertips."""
from math import cos, pi, sin

BONE, IRON, NIGHT = "#e6dcc0", "#66768a", "#3b3560"
VIOLET, BLACK, FIRE = "#a65cff", "#221d2c", "#ff7a26"


def crown(skin, place, form, reach):
    owner = f"Claw{form}.L"
    shaft, point = [(BONE, BLACK), (BLACK, VIOLET), (BLACK, FIRE)][form-1]

    # The band encircles the palm. Its raised chevron overlaps the five sockets.
    def band(t, w, h):
        return [place(w*cos(a), h*sin(a), t) for a in (j*pi/6 for j in range(12))]

    skin("Palm band", owner, [band(-.084,.207,.142), band(.052,.235,.153)], NIGHT)
    pad = [(-.274,.125),(-.234,.23),(0,.281),(.234,.23),(.274,.125),(0,.089)]
    skin("Crown", owner, [[place(x*k,y,t-.057*abs(x)/.274) for x,y in pad]
                          for t,k in ((-.056,.9),(.026,1),(.104,.96))], NIGHT)
    for i in range(-2,3):
        length = reach * (1-.166*abs(i))
        width = (.072-.007*abs(i)) * (1+.045*(form-1))
        def section(t, radius):
            x = i*(.093+t*(.084+form*.012))
            y = .195-.019*abs(i)+.07*t-.088*t*t
            z = .041+t*length
            return [place(x+radius*cos(a),y+radius*sin(a),z) for a in (j*pi/3 for j in range(6))] if radius else [place(x,y,z)]
        skin("Quill",owner,[section(0,width*.67),section(.24,width),section(.75 if form==1 else .66,width*.64),
                            section(1,0)],lambda k,j: point if k==2 else shaft)

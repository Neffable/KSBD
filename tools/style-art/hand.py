"""A posed right hand as GLSL distance functions.

The wrist is the origin; x runs towards the thumb, y towards the fingertips
and z out of the back of the hand. One unit is about 10 cm.
"""
import numpy as np

FINGERS = {  # knuckle, bone lengths, radii
    "index": ((.33, .95, .0), (.47, .28, .20), (.118, .102, .092, .076)),
    "middle": ((.105, 1.0, .035), (.52, .32, .21), (.122, .105, .095, .078)),
    "ring": ((-.125, .94, .02), (.47, .30, .21), (.115, .099, .090, .074)),
    "pinky": ((-.335, .82, -.03), (.36, .21, .18), (.100, .085, .077, .063)),
}


def rx(a):
    c, s = np.cos(np.radians(a)), np.sin(np.radians(a))
    return np.array([[1, 0, 0], [0, c, s], [0, -s, c]])  # bends y towards -z, the palm


def rz(a):
    c, s = np.cos(np.radians(a)), np.sin(np.radians(a))
    return np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])  # leans y towards +x, the thumb


def ry(a):
    c, s = np.cos(np.radians(a)), np.sin(np.radians(a))
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def v3(a):
    return "vec3(" + ",".join(f"{x:.4f}" for x in a) + ")"


def m3(m):
    return "mat3(" + ",".join(f"{x:.4f}" for x in np.asarray(m).T.ravel()) + ")"  # GLSL is column by column


def hand(name, pose, thumb):
    """pose: {finger: (lean, bend, bend, bend)}; thumb: (base matrix angles (x, y, z), bend, bend).

    Returns the GLSL for `vec2 name(vec3 p)` (distance, 1 skin or 3 nail) and
    the joints of each finger, for drawing on top.
    """
    out, joints = [], {}
    for f, (knuckle, lens, rad) in FINGERS.items():
        lean, *bends = pose[f]
        m, o = rz(lean), np.array(knuckle)
        joints[f] = [o]
        for i, (bend, ln) in enumerate(zip(bends, lens)):
            m = m @ rx(bend)
            out.append((f"bone(p,{m3(m)},{v3(o)},{ln:.3f},{rad[i]:.3f},{rad[i + 1]:.3f})", f))
            if i < 2:  # the pads on the palm side, which crease where they meet
                c = o + m @ np.array([0, ln * .5, -rad[i] * .42])
                out.append((f"ell((p-{v3(c)})*{m3(m)},vec3({rad[i] * .84:.3f},{ln * .44:.3f},{rad[i] * .72:.3f}))", f))
            else:
                nail = (m, o + m @ np.array([0, ln * .72, rad[3] * .86]), rad[3])
            o = o + m @ np.array([0, ln, 0])
            joints[f].append(o)
        joints[f + "_nail"] = nail
    (ax, ay, az), b1, b2 = thumb
    m, o = rz(az) @ ry(ay) @ rx(ax), np.array([.24, .20, -.10])
    joints["thumb"] = [o]
    for i, (bend, ln, r0, r1) in enumerate(((0, .46, .17, .135), (b1, .34, .132, .112), (b2, .25, .118, .086))):
        m = m @ rx(bend)
        out.append((f"bone(p,{m3(m)},{v3(o)},{ln:.3f},{r0:.3f},{r1:.3f})", "thumb"))
        if i == 2:
            joints["thumb_nail"] = (m, o + m @ np.array([0, ln * .7, r1 * .92]), r1 * 1.12)
        o = o + m @ np.array([0, ln, 0])
        joints["thumb"].append(o)
    code = [f"vec2 {name}(vec3 p){{", " float d=9.,f;"]
    for f in (*FINGERS, "thumb"):
        code.append(" f=9.;")
        code += [f" f=smin(f,{c},.022);" for c, g in out if g == f]
        code.append(f" d=smin(d,f,{'.05' if f != 'thumb' else '.12'});" if f != "thumb" else " float th=f;")
    code += [
        " float m=9.;",
        *[f" m=smin(m,cone(p,{v3(a)},{v3(FINGERS[f][0])},{r0},{r1}),.13);" for f, a, r0, r1 in
          (("index", (.16, .08, .0), .15, .135), ("middle", (.05, .05, .02), .16, .14), ("ring", (-.06, .05, .01), .16, .13), ("pinky", (-.16, .08, -.02), .15, .115))],
        " m=smin(m,ell(p-vec3(.27,.38,-.15),vec3(.19,.36,.16)),.10);",   # heel of the thumb
        " m=smin(m,ell(p-vec3(-.25,.36,-.13),vec3(.15,.38,.13)),.10);",  # heel of the little finger
        " m=smin(m,ell(p-vec3(.0,.84,-.10),vec3(.40,.13,.09)),.09);",    # the pads under the fingers
        " m=smax(m,-ell(p-vec3(.02,.56,-.30),vec3(.17,.24,.12)),.12);",  # the hollow of the palm
        " d=smin(d,m,.045); d=smin(d,th,.07);",
        " vec3 q=p; q.x*=.80; float w=length(q.xz-vec2(0,-.02)); float y=-p.y;",
        " float arm=max(w-(.225+.05*smoothstep(.1,1.6,y)),-y-.12);",
        " d=smin(d,arm,.16);",
        # tendons on the back, and skin that isn't quite smooth
        " d+=.006*noise(p*9.)+.002*noise(p*31.);",
        " vec2 h=vec2(d,1.);"]
    for f in (*FINGERS, "thumb"):
        m, o, r = joints.pop(f + "_nail")
        code.append(f" {{vec3 q=(p-{v3(o)})*{m3(m)}; float n=box(q,vec3({r * .66:.4f},{r * .95:.4f},{r * .22:.4f}),{r * .2:.4f}); put(h,n,3.);}}")
    code.append(" return h;}")
    return "\n".join(code), joints

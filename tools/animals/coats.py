"""The coat of each animal: how long the hair is at each point and which way it lies, and the colours of each look. The looks and their order are those of COATS in src/shared/pets.ts.
A rule gets the points P (metres), their normals N, the colour C of the picture of the maker there (screen, 0 to 1), and the body with its joints and eyes.
It gives: fur (metres), comb (the way of the hair), wet (0 to 1: how much it shines), looks (a list of colours, as light), old (0 to 1: where it turns grey)."""
import numpy as np
from shapes import smooth as sm

def hexa(h): return np.array([(int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)])
def mix(a, b, k): k = np.asarray(k, float)[:, None]; return np.asarray(a) * (1 - k) + np.asarray(b) * k
def flat(c, P): return np.tile(hexa(c) if isinstance(c, str) else c, (len(P), 1))
def dist(P, p): return np.linalg.norm(np.stack([np.abs(P[:, 0]) - abs(p[0]), P[:, 1] - p[1], P[:, 2] - p[2]], 1), axis=1) # to a point or its mirror
def feet(P, b, r): return np.min([dist(P, b.J[n]) for n in ('f2', 'f3', 'f4', 'h2', 'h3', 'h4')], 0) < r # what is a paw, and not the belly over it
def wave(P, k, seed):
    r = np.random.RandomState(seed); v = np.zeros(len(P))
    for _ in range(9): d = r.normal(size=3); d /= np.linalg.norm(d); v += np.sin(P @ d * k * r.uniform(.6, 1.5) + r.uniform(0, 6.3))
    return v / 3
def lies(P, leg, back=(0, -.4, -1)): return mix(back, (0, -1, -.12), sm(leg * 1.25, leg * .75, P[:, 1])) # back on the body, down on the legs
def along(P, a, b): d = np.array(b, float) - a; return np.clip((P - a) @ d / (d @ d), 0, 1)
def chain(P, pts):
    """Which way a tail goes at each point, how far along it (0 to 1) and how far from its line."""
    pts = np.array(pts); best = np.full(len(P), 9.); way = np.zeros_like(P); t = np.zeros(len(P)); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    for i in range(len(pts) - 1):
        k = along(P, pts[i], pts[i + 1]); q = pts[i] + (pts[i + 1] - pts[i]) * k[:, None]; d = np.linalg.norm(P - q, axis=1); w = d < best; best[w] = d[w]; way[w] = (pts[i + 1] - pts[i]) / np.linalg.norm(pts[i + 1] - pts[i]); t[w] = (L[i] + (L[i + 1] - L[i]) * k[w]) / L[-1]
    return way, t, best
tail_of = lambda b: [b.J[f't{i}'] for i in range(5)]
def hoofs(col, y, at, c='4b4038'): return mix(col, hexa(c), sm(at, at * .8, y))

def cow(P, N, C, b):
    e = b.E[0]['at']; y, z, ax = P[:, 1], P[:, 2], np.abs(P[:, 0]); d = dist(P, e); way, t, r = chain(P, tail_of(b)); tail = (z < -1.09) & (r < .1) & (ax < .09); tuft = tail & (t > .72)
    udder = sm(.27, .2, np.linalg.norm(P - [0, .6, -.6], axis=1)) * sm(.74, .68, y); head = sm(.92, 1.05, z); mz = sm(1.42, 1.47, z + .18 * (1.05 - y) + .006 * wave(P, 60, 8)); hoof = sm(.075, .06, y); pink = hexa('c79384')
    ear = (ax > .15) & (y > 1.2) & (z > .9) & (z < 1.14); low = 1 - .4 * sm(.9, .55, y) * sm(.3, -.5, N[:, 1])
    def look(base, spot, k, nose):
        c = mix(flat(base, P), hexa(spot), k); c = c * (1 + .07 * wave(P, 60, 9))[:, None]; c = mix(c, hexa(nose), mz * .9); c = mix(c, pink, udder); c = hoofs(c, y, .075); c = mix(c, [.03, .02, .018], sm(.05, .036, d)); c = c * (1 - .3 * sm(.014, 0, np.abs(d - .066)))[:, None] * low[:, None]
        q = np.linalg.norm(np.stack([ax - .055, (y - 1.075) * 1.4, (z - 1.52) * .8], 1), axis=1); c = mix(c, [.02, .012, .01], .9 * sm(.024, .012, q)); lip = np.abs(y - (.985 - .12 * (1.53 - z))); return mix(c, [.08, .04, .035], .75 * sm(.01, .003, lip) * sm(1.3, 1.36, z))
    rag = .012 * wave(P, 34, 6) + .007 * wave(P, 90, 12) + .0035 * wave(P, 230, 3) # the edge of a patch is not a line
    v = wave(P, 4.2, 5) + .22 * wave(P, 17, 2) + 6 * rag + .25; v = np.where(head > .5, (ax - .055 - .05 * sm(1.5, 1.2, z)) * 16 + .25 * wave(P, 30, 3) - 3 * sm(1.36, 1.42, z), v); v -= 2.2 * sm(.62, .5, y) + 1.6 * sm(.8, .62, y) * (z < .6)
    face = np.maximum(np.maximum(sm(.078, .068, ax + rag - .03 * sm(1.3, 1.4, z)) * sm(1.1, 1.12, z + rag) * (N[:, 1] + N[:, 2] > .15), sm(1.325, 1.34, z + rag + .12 * (1.1 - y))), sm(.05, .09, wave(P, 3.6, 31) - .8 + 5 * rag + .9 * sm(.95, .6, y) * (z > -.75) + 1.2 * sm(-.98, -1.12, z)) * (head < .5) * ((y < 1.1) | (z < -.95))); face = np.maximum(face, sm(.52, .5, y + 1.6 * rag)); face = np.maximum(face, tuft); face = np.where(ear, 0, face)
    looks = [look('74402c', 'ece3d5', face, 'c09584'), look('ebe1d3', '1a1614', np.where(tuft, 0, sm(-.012, .03, v)), '3a2c2a'), look('b3aba0', '7d766e', .55 * sm(-.6, 1.2, wave(P, 6, 8)) + .35 * head, '2a2322')]
    f = .0085 * sm(.036, .065, d) * sm(.06, .13, y) * (1 - udder) * (1 - mz) * (1 - .5 * sm(1.05, 1.3, z)); f = np.where(ear, .016, f); f = np.where((y > 1.4) & (z > 1.0) & ~ear, .02, f); f = np.where(tuft, .05, np.where(tail, .012, f)); c = lies(P, .62); c[tail] = way[tail]; c[ear] = c[ear] * .3 + np.stack([np.sign(P[ear, 0]), 0 * P[ear, 0] - .3, 0 * P[ear, 0]], 1)
    return dict(fur=f, wet=np.maximum(np.maximum(mz * .75, .35 * hoof), .1), comb=c, looks=looks, old=sm(1.1, 1.4, z) * .8)

CREST = np.array([(1.965, .86), (1.95, .74), (1.90, .58), (1.80, .42), (1.68, .26), (1.55, .13)])
def horse(P, N, C, b):
    e = b.E[0]['at']; y, z, ax = P[:, 1], P[:, 2], np.abs(P[:, 0]); d = dist(P, e); hair = b.part > 0; way, t, r = chain(P, tail_of(b)); tail = hair & (z < -.9); rag = .008 * wave(P, 40, 6) + .005 * wave(P, 110, 12)
    f = .0055 * sm(.07, .16, y) * sm(1.12, 1.04, z); f = np.where((y < .24) & (y > .07) & (ax > .1), .03 * sm(.24, .15, y), f); f = f * sm(.03, .055, d); f = np.where(hair, .012, f); ear = (y > 1.89) & ~hair; f = np.where(ear, .006, f)
    c = lies(P, .75); c[hair] = (-.25, -1, .05); c[tail] = way[tail]; top = np.min([np.hypot(y - (p[0] + (q[0] - p[0]) * k), z - (p[1] + (q[1] - p[1]) * k)) for p, q in zip(CREST[:-1], CREST[1:]) for k in (0, .25, .5, .75)], 0); roots = sm(.05, .02, top + rag) * sm(.045, .03, ax)
    soft = sm(1.06, 1.14, z + rag); sock = sm(.3, .23, y + 1.8 * rag + .05 * (z < 0)); low = sm(.78, .42, y + rag); mark = sm(.036, .03, ax + .5 * rag - .02 * sm(1.72, 1.8, y)) * sm(1.86, 1.82, y) * sm(1.5, 1.56, y) * (z > .9) * (N[:, 2] > .1)
    own = np.clip(C, .02, 1) ** 2.2; own = own @ [.3, .6, .1]; own = np.clip(own / np.median(own), .3, 1.9) ** .85; own = np.where((y < .45) | (z > 1.0), 1, own) # the light and dark that the maker painted, but not his white
    def look(body, mane, leg, muzzle, star, socks, dapple=0):
        k = flat(body, P); k = k * (own * (1 + .05 * wave(P, 60, 9) + .22 * sm(.0, .8, N[:, 1]) - .34 * sm(.3, -.5, N[:, 1])) * (1 - .3 * sm(.25, .5, z)))[:, None]
        if dapple: spots = sm(.1, .75, wave(P, 34, 12) + .2 * wave(P, 90, 5)) * sm(.75, 1.0, y) * sm(.75, .4, z); k = mix(k, k * 1.9, dapple * spots)
        k = mix(k, hexa(leg), low * .95); k = mix(k, hexa('ece4d6'), sock * socks); k = mix(k, hexa(muzzle), soft * .85); k = mix(k, hexa('efe8db'), star * mark); k = hoofs(k, y, .075, '3a322b'); k = mix(k, [.02, .014, .012], sm(.046, .034, d)); k = mix(k, k * .4, ear * sm(.2, .6, N[:, 2])); k = mix(k, hexa(mane) * .8, roots); return np.where(hair[:, None], hexa(mane) * (1 + .25 * wave(P, 55, 4))[:, None], k)
    return dict(fur=f, wet=np.maximum(np.where(hair, .1, np.where(y < .07, .4, .24 * sm(.25, .4, y))), .35 * soft), comb=c, looks=[look('6c3a24', '1c1512', '2a1911', '33241e', .95, 1), look('c99a58', 'ece2cc', 'c49c62', '6b5346', .4, .75), look('4b4a4c', '26262a', '222226', '1d1c1e', 0, 0, .6)], old=sm(.95, 1.15, z))

def pig(P, N, C, b):
    e = b.E[0]['at']; y, z, ax = P[:, 1], P[:, 2], np.abs(P[:, 0]); d = dist(P, e); ear = (y > .68) & (ax > .06) & (z > .25); f = .012 * sm(.018, .04, d) * sm(.05, .11, y) * sm(.575, .5, z); f = np.where(ear, .006, f); f = np.where(z < -.47, .002, f); f = f * (1 + .7 * sm(.62, .68, y) * (~ear) * (z < .3))
    base = np.clip(C, .02, 1) ** 2.2 * [1.06, .86, .78]; lum = base @ [.3, .6, .1]; spots = sm(.95, 1.25, wave(P, 9, 21) + .15 * wave(P, 34, 5)) * sm(.2, .3, y); hoof = sm(.07, .05, y)
    pink = mix(base, hexa('3a2a26'), .85 * spots); pink = mix(pink, hexa('8a6a5a'), hoof * .8); dark = mix(flat('4a3228', P) * (.55 + 1.0 * (lum / lum.mean()))[:, None], hexa('241a17'), .5 * hoof); dark = mix(dark, hexa('7d5a50'), .6 * sm(.565, .59, z)); shade = [mix(k, [.02, .012, .01], .8 * sm(.021, .017, d)) for k in (pink, dark)]
    return dict(fur=f, wet=.5 * sm(.55, .58, z), comb=lies(P, .3), looks=shade, old=sm(.3, .5, z) * .6)

def dog(P, N, C, b):
    e = b.E[0]['at']; y, z, ax = P[:, 1], P[:, 2], np.abs(P[:, 0]); d = dist(P, e); way, t, r = chain(P, tail_of(b)); head = (z > .30) & (y > .42); tail = (r < .06) & (y > .455) & (z < -.13); front = P[(P[:, 1] > e[1] - .06)]; tip = front[np.argmax(front[:, 2])]; nose = np.array([0, tip[1] + .006, tip[2] - .002]); n = np.linalg.norm((P - nose) * [.85, 1.1, 1], axis=1)
    ear = (y > e[1] + .05) & (z > .24) & (z < e[2] + .02); back = ear & (N[:, 2] < .15); chest = np.maximum(sm(.33, .24, y) * (ax < .07), sm(.15, .27, z) * sm(.47, .38, y)); face = np.maximum(sm(e[1] - .012, e[1] - .034, y), .8 * sm(e[2] + .02, e[2] + .05, z) * sm(e[1] + .004, e[1] - .02, y)); rough = 1 + .14 * wave(P, 70, 4)
    brow = np.linalg.norm(np.stack([ax - e[0] + .004, y - e[1] - .023, z - e[2] - .004], 1), axis=1); mouth = np.abs(y - (nose[1] - .036 - .1 * (nose[2] - z))) + np.maximum(0, (nose[2] - .085) - z) * 2; toe = sm(.045, .02, y) * sm(.35, .9, np.cos((ax - b.J['f3'][0]) * 2 * np.pi / .02)) * (N[:, 2] > .15); soot = hexa('171210')
    def look(base, pale, dark, white, one=False):
        k = np.clip(white * rough, 0, 1); c = mix(flat(base, P), hexa(pale), k); c = mix(c, hexa(dark), .5 * sm(.47, .55, y) * (z < .25) * (z > -.2)); inner = mix(hexa(base), hexa('a87663'), np.full(len(P), .45)); c = np.where((ear & ~back)[:, None], inner, np.where(back[:, None], mix(c, hexa(dark), np.full(len(P), .6)), c))
        if one: c = mix(c, hexa(dark), np.maximum(ear, sm(.055, .035, np.linalg.norm(P - np.array([1, 1, 1]) * e - [.012, .02, -.02], axis=1))) * (P[:, 0] > 0) * .95)
        c = mix(c, hexa(pale), .5 * sm(.014, .006, brow)); c = mix(c, soot * .8, sm(.022, .0155, d)); c = mix(c, soot * .6, sm(.0275, .0235, n)); c = mix(c, soot, .5 * sm(.004, .001, mouth) * sm(e[2] + .015, e[2] + .035, z)); return mix(c, soot, .55 * toe)
    legs = sm(.25, .16, y); under = np.where(tail, .75 * sm(.0, -.8, N[:, 1] + .6 * N[:, 2]), np.where(head, face, np.maximum(chest, .75 * sm(.16, .05, y)))); bib = np.where(tail, sm(.8, .95, t), np.where(head, np.maximum(sm(e[1] - .02, e[1] - .04, y), sm(.012, .005, ax) * (y < e[1] + .05)), np.maximum(chest * 1., sm(.09, .05, y))))
    tan = np.where(tail, 0, np.where(head, np.maximum(sm(e[1] - .015, e[1] - .035, y), sm(.016, .008, brow)), np.maximum(legs, .7 * chest))); shag = np.clip(.35 + .3 * wave(P, 24, 6) + .5 * under, 0, 1)
    f = np.full(len(P), .032) * (.2 + .8 * sm(.08, .3, y)); f = f * (1 + .55 * sm(.06, .2, z) * sm(.38, .3, z) * sm(.24, .36, y) + .35 * sm(-.1, -.22, z) * sm(.16, .26, y)); f = np.where(head, .0045 + .012 * sm(e[2] + .02, e[2] - .07, z), f) * sm(.0145, .028, d) * sm(.025, .034, n); f = np.where(ear, .007, f); f = np.where(tail, .042, f); f = np.where(y < .03, .004, f)
    c = lies(P, .2); c[ear] = (0, 1, -.2); c = np.where(tail[:, None], way, c)
    return dict(fur=f, wet=sm(.0275, .0235, n) * .85, comb=c, looks=[look('6d4c33', 'e9dfcf', '3c281c', bib), look('1b1716', '8c6240', '0f0d0d', tan), look('77736d', 'c9c4ba', '45423f', shag * .8), look('c0904f', 'efe0c4', '3a2618', under, True)], old=np.where(head, sm(e[2] - .01, e[2] + .05, z), 0))

def cat(P, N, C, b):
    e = b.E[0]['at']; y, z, ax = P[:, 1], P[:, 2], np.abs(P[:, 0]); d = dist(P, e); way, t, r = chain(P, tail_of(b)); tail = (z < b.J['t0'][2] - .02) & (r < .05) & (y > .1); head = z > b.J['neck2'][2] + .01; tip = P[np.argmax(P[:, 2])]; nose = np.array([0, tip[1] + .003, tip[2]]); n = np.linalg.norm(P - nose, axis=1)
    ear = (y > e[1] + .032) & (z > .17); inner = (ear & (N[:, 2] > .25)) * sm(.022, .032, ax); dm = np.linalg.norm(P - [0, e[1], e[2]], axis=1)
    f = np.full(len(P), .019) * (.3 + .7 * sm(.03, .15, y)) * (.28 + .72 * sm(.045, .1, dm)); f *= sm(.0088, .018, d) * sm(.0045, .012, n); f = np.where(ear, .0055, f); f = np.where(tail, .02 + .008 * sm(.2, .7, t), f); c = lies(P, .13); c[ear] = (0, 1, -.2); c = np.where(tail[:, None], way, c); face = head & (dm < .1); out = P - nose; out[:, 2] = -np.abs(out[:, 2]) - .02; c = np.where(face[:, None] & ~ear[:, None], out / np.linalg.norm(out, axis=1, keepdims=True), c)
    # Dark lines, thin and broken: no two have the same way, width or strength.
    warp = 4.5 * wave(P, 13, 3) + 1.1 * wave(P, 42, 11); thin = .25 * wave(P, 26, 8); broken = sm(-.5, .05, wave(P, 48, 19) + .35 * wave(P, 110, 7)); line = lambda v, w=.45: sm(w, w + .38, v + thin) * broken
    ribs = np.maximum(line(np.sin(z * 175 + warp + 22 * (y - .25))), .55 * line(np.sin(z * 260 - 1.4 * warp + 2), .8)); rings = line(np.sin(t * 38 + .5 * warp), .2); leg = .8 * line(np.sin(y * 150 + 1.3 * warp + 60 * z * (z > 0)), .5)
    brow = line(np.sin(ax * 330 + 1.2 + 25 * (y - e[1])) * sm(e[1] + .008, e[1] + .02, y) * (N[:, 1] > -.3), .4); cheek = line(np.sin((y - .3 * np.abs(z - e[2])) * 300) * sm(.022, .035, ax) * (y < e[1] + .005), .4)
    s = np.where(tail, np.maximum(rings, sm(.88, .95, t)), np.where(head, np.maximum(brow, .8 * cheek) * (z > .15), np.where(y < .16, leg, ribs))) * np.where(head | tail, 1, sm(-.75, -.1, N[:, 1])); spine = sm(.014, .005, ax + .004 * wave(P, 50, 6)) * (N[:, 1] > .5) * ~head * (.6 + .4 * broken); s = np.maximum(s, spine) * (.85 + .15 * np.clip(wave(P, 30, 5), -1, 1))
    under = np.maximum(sm(.3, -.5, N[:, 1]) * sm(.26, .2, y) * (~tail), np.where(head, sm(e[1] - .018, e[1] - .03, y) * sm(e[2] - .03, e[2], z), 0)); paws = sm(.06, .045, y + .008 * wave(P, 40, 2)); belly = np.where(head, under, sm(-.05, -.6, N[:, 1] + .1 * wave(P, 60, 4)) * (y > .1) * (~tail)); patch = sm(.3, .36, .75 * wave(P, 21, 23) + .1 + .15 * wave(P, 60, 2) + .05 * wave(P, 160, 4) + 1.2 * tail + .9 * head * sm(e[1] + .0, e[1] + .02, y) * (P[:, 0] > -.01)); eye_ = sm(.0165, .0125, d); rim = sm(.0125, .0105, d)
    def look(base, other, k, pale, much, snout='b0766c'):
        q = mix(flat(base, P), hexa(other), np.clip(k * (1 + .1 * wave(P, 90, 5)), 0, 1)); q = mix(q, hexa(pale), np.clip(much, 0, 1)); q = mix(q, hexa(pale), .45 * eye_ * (~ear)); q = mix(q, hexa('b98577'), .7 * inner); q = mix(q, [.02, .015, .013], rim); return mix(q, hexa(snout), sm(.0055, .004, n))
    return dict(fur=f, wet=sm(.0055, .004, n) * .6, comb=c, looks=[look('94876f', '3b332b', s * .75, 'e0d9cc', .8 * under), look('191616', '191616', s, 'efe9df', np.maximum(paws, .9 * sm(.55, .9, N[:, 2]) * (y < .27) * (y > .17) * (z > .1)), '2a1d1c'), look('c08a55', '96502a', s * .9, 'f0e4d2', np.maximum(.9 * belly, .5 * paws)), look('f0ebe2', '2b2624', patch, 'f6f2ea', .3 * under)], old=np.where(head, sm(.05, .02, dm), 0))

def hen(P, N, C, b):
    y, z, ax = P[:, 1], P[:, 2], np.abs(P[:, 0]); red = (C[:, 0] - C[:, 1] > .2) & (y > .33) & (C[:, 1] < .5); leg = y < .088; beak = (y > .352) & (z > .118) & ~red; body = ~leg & ~red & (y < .412) & ~beak; c = mix((0, -.55, -1), (0, -1, -.2), sm(.24, .3, y) * (z > .01)); t = (z < -.09) & (y > .2); c[t] = (0, 1, -.55)
    neck = sm(.235, .29, y) * sm(-.01, .05, z); tail = sm(.075, .11, -z) * sm(.185, .23, y); wing = sm(.05, .066, ax) * sm(.14, .165, y) * sm(-.09, -.05, -z) * (1 - neck) * (1 - tail); light = np.clip(C @ [.3, .6, .1], .2, 1)
    def look(main, nk, bk, tl, legs, shine=None):
        k = mix(flat(main, P), hexa(bk), wing); k = mix(k, hexa(nk), neck); k = mix(k, hexa(tl), tail)
        if shine: k = mix(k, hexa(shine), .5 * np.maximum(tail, .6 * wing))
        k = np.where(red[:, None], hexa('b3201c') * (.6 + .7 * light)[:, None], k); k = np.where(leg[:, None], hexa(legs) * (.7 + .4 * light)[:, None], k); return np.where(beak[:, None], hexa('b58a4a') * (.7 + .4 * light)[:, None], k)
    return dict(fur=np.where(body, .003, 0), wet=np.where(red, .35, np.where(leg, .25, .0)), comb=c, looks=[look('8f623f', 'bd9058', '7a5236', '2b231f', 'b0924f'), look('f4ebdc', 'f2e4c6', 'efe4d0', 'e6dccb', 'c09a48'), look('26262a', '2c2a2c', '1d2422', '14231f', '5a5650', '1f5a48')], old=sm(.35, .4, y) * .3)

def fox(P, N, C, b):
    e = b.E[0]['at']; y, z, ax = P[:, 1], P[:, 2], np.abs(P[:, 0]); d = dist(P, e); way, t, r = chain(P, tail_of(b)); head = (z > .29) & (y > .41); tail = z < b.J['t0'][2] - .012 - .14 * (.38 - y); tip = P[np.argmax(z)]; n = np.linalg.norm(P - [0, tip[1], tip[2]], axis=1); ear = (y > .55) & (z < .42) & (z > .2); red, cream, soot = map(hexa, ('b06a3a', 'ece2d2', '1d1411'))
    face = np.maximum(sm(e[1] - .012, e[1] - .024, y + .1 * (z - .4)), 0) * sm(.33, .37, z) * sm(.0, .012, ax + .03 * (z < .44)); throat = sm(.47, .42, y - .3 * (z - .2)) * sm(.2, .27, z) * sm(.066, .04, ax); belly = sm(-.2, -.7, N[:, 1]) * (y > .2) * (z < .16); k = np.where(tail, sm(.8, .88, t), np.where(head, np.maximum(face, throat), np.maximum(throat, belly))); k = np.clip(k * (1 + .12 * wave(P, 60, 4)), 0, 1)
    c = mix(np.tile(red, (len(P), 1)) * (1 + .1 * wave(P, 45, 3) + .1 * sm(.38, .45, y) * (~head))[:, None], cream, k); sock = sm(.19, .1, y + .012 * wave(P, 45, 8)) * (~tail) * (~head); c = mix(c, soot, sock * .95); c = mix(c, soot, .4 * np.where(tail, sm(.35, .75, t) * sm(.86, .8, t) * (.5 + .4 * wave(P, 40, 2)), 0)); back = ear & (N[:, 2] < .1); c = np.where(back[:, None], mix(c, soot, sm(.555, .585, y)), c); c = np.where((ear & ~back)[:, None], mix(cream, hexa('4a3428'), np.full(len(P), .72)), c)
    stripe = np.linalg.norm(np.stack([ax - .024, (y - .487) * 1.6, (z - .425) * .6], 1), axis=1); c = mix(c, soot, .55 * sm(.012, .005, stripe)); c = mix(c, soot * .8, sm(.0165, .012, d)); c = mix(c, soot * .6, sm(.0145, .0115, n)); lip = np.abs(y - (tip[1] - .024 - .06 * (tip[2] - z))); c = mix(c, soot, .8 * sm(.0035, .001, lip) * sm(.4, .43, z))
    f = np.full(len(P), .027) * (.15 + .85 * sm(.13, .3, y)); f = np.where(head, .0045 + .02 * sm(.41, .33, z) * sm(.02, .045, ax + .03 * (y > .54)), f); f = np.where((z > .1) & (z <= .3) & (y > .3), f * 1.3, f); f = f * sm(.0125, .026, d) * sm(.0125, .022, n); f = np.where(ear, .007, f); f = np.where(tail, .014 + .045 * sm(.05, .35, t) * (1 - .35 * sm(.85, 1, t)), f); f = np.where(y < .025, .003, f)
    q = lies(P, .2, (0, -.35, -1)); q[ear] = (0, 1, -.2); q = np.where(tail[:, None], way, q)
    return dict(fur=f, looks=[c], wet=sm(.0145, .0115, n) * .85, comb=q, old=np.where(head, sm(.4, .46, z), 0))

def squirrel(P, N, C, b):
    e = b.E[0]['at']; y, z, ax = P[:, 1], P[:, 2], np.abs(P[:, 0]); d = dist(P, e); way, t, r = chain(P, tail_of(b)); red, cream, dark = map(hexa, ('a35c33', 'efe6d8', '6a3820')); tail = (z < b.J['t0'][2] + .004) & (r < .035) | (z < -.045); head = z > b.J['neck2'][2]; ear = (y > e[1] + .014) & head & (z < e[2] - .012); tip = P[np.argmax(z)]; n = np.linalg.norm(P - [0, tip[1], tip[2]], axis=1)
    pale = np.where(head, sm(e[1] - .007, e[1] - .013, y), sm(-.25, -.6, N[:, 1] - .35 * sm(.1, .14, z) * np.maximum(0, N[:, 2])) * sm(.045, .03, ax)); paw = (y < .015) & ~tail & feet(P, b, .02); pale = np.where(tail | paw, 0, pale); c = mix(np.tile(red, (len(P), 1)) * (1 + .1 * wave(P, 120, 3))[:, None], cream, np.clip(pale, 0, 1)); c = np.where(tail[:, None], mix(red * 1.05, dark, .25 + .35 * sm(.3, 1, t)), c); c = mix(c, dark, ear * .75)
    c = mix(c, cream, .85 * sm(.0094, .0076, d)); c = mix(c, dark * .25, sm(.0068, .0058, d)); c = mix(c, [.05, .025, .022], sm(.0055, .0035, n)); lip = np.abs(y - (tip[1] - .0095 - .1 * (tip[2] - z))); c = mix(c, dark * .5, .6 * sm(.0016, .0006, lip) * (n < .022)); c = mix(c, hexa('8d5a42'), paw * .65)
    f = np.where(tail, .008 + .05 * sm(.1, .45, t) * (1 - .45 * sm(.8, 1, t)), np.where(head, .0032 + .005 * sm(e[2], e[2] - .035, z), .0105)); up = sm(e[1] + .024, e[1] + .036, y); f = np.where(ear, .0028 + .012 * up * up, f) * sm(.0055, .009, d) * sm(.0035, .0085, n); f = np.where(paw, .0012, f)
    q = lies(P, .02, (0, -.35, -1)); q[head] = (0, -.1, -1); q[ear] = (0, 1, -.25); q = np.where(tail[:, None], way, q); return dict(fur=f, looks=[c], wet=sm(.0055, .0035, n) * .8, comb=q, old=np.where(head, sm(e[2] - .005, e[2] + .02, z), 0))

def hedgehog(P, N, C, b):
    e = b.E[0]['at']; y, z, ax = P[:, 1], P[:, 2], np.abs(P[:, 0]); pale, brown, skin = map(hexa, ('cfb28e', '6b5240', '4a382c')); d = dist(P, e); er = dist(P, b.J['ear'] * .5 + b.J['eartip'] * .5); tip = P[np.argmax(z)]; n = np.linalg.norm(P - tip, axis=1)
    c = np.tile(pale, (len(P), 1)); mask = sm(.034, .012, np.abs(y - e[1] + .3 * (z - e[2])) + .3 * np.abs(z - e[2])) * (z > e[2] - .03); c = mix(c, brown * .75, .7 * mask); c = mix(c, [.015, .012, .012], sm(.012, .0085, n)); c = mix(c, brown * .4, sm(.009, .007, d)); paw = (y < .02) & feet(P, b, .016); c = mix(c, hexa('7d5a48'), paw * .8); c = mix(c, hexa('7a5c48'), sm(.012, .008, er)); back = sm(e[2] - .012, e[2] - .035, z - .25 * np.maximum(0, y - .12)) * sm(.042, .062, y) * sm(.006, .011, er); c = mix(c, skin * .6, back)
    f = .013 * sm(.0, .05, n) * (1 - .9 * back) * (.35 + .65 * sm(e[2] + .02, e[2] - .03, z)) * sm(.0065, .012, d); f = np.where(paw, .0008, f); return dict(fur=f, looks=[c], wet=sm(.012, .0085, n) * .9, comb=lies(P, .03), old=sm(e[2], e[2] + .03, z) * .6)

def mouse(P, N, C, b):
    e = b.E[0]['at']; y, z, ax = P[:, 1], P[:, 2], np.abs(P[:, 0]); d = dist(P, e); tail = z < -.012; ear = dist(P, b.J['ear'] * .4 + b.J['eartip'] * .6) < .0085; tip = P[np.argmax(z)]; n = np.linalg.norm(P - tip, axis=1); paw = (y < .008) & ~tail & feet(P, b, .0062); skin, brown, pale = map(hexa, ('b98a78', '7a5a3e', 'd9cdb8'))
    c = mix(np.tile(brown, (len(P), 1)) * (1 + .12 * wave(P, 300, 3) - .15 * sm(.04, .055, y))[:, None], pale, np.clip(sm(-.1, -.7, N[:, 1]) + sm(.038, .034, y) * (z > e[2] - .004), 0, 1)); c = np.where(tail[:, None], skin * .75, c); c = np.where(ear[:, None], mix(skin, brown, .5 * (N[:, 2] < 0)), c); c = np.where(paw[:, None], skin * 1.1, c); c = mix(c, [.02, .012, .01], sm(.0042, .0032, d)); c = mix(c, hexa('9a5f55'), sm(.0022, .0012, n))
    f = np.where(tail | paw | ear, .0004, .0042 * (.4 + .6 * sm(e[2] + .004, e[2] - .015, z))) * sm(.0034, .005, d) * sm(.001, .004, n); f = np.where(tail, .0002, f); return dict(fur=f, looks=[c], wet=sm(.0022, .0012, n) * .7, comb=lies(P, .008), old=sm(e[2] - .002, e[2] + .01, z))

# hair: how thick one hair is, in metres. leg: how thick a lower leg is, for the small ones. thin: few stiff hairs, and the skin shows. flat: 1 is no light and dark between the hairs. near and far: how many triangles. skin: how many dots wide the pictures of the skin are, and how good. strands: the colour of the long hair in each look.
RULES = dict(
    cow=dict(rule=cow, near=7600, far=900, hair=.0024, flat=.5, skin=(768, 78)), horse=dict(rule=horse, near=8200, far=1200, hair=.0026, flat=.6, skin=(768, 80), strands=('241a16', 'e2d5b8', '2b2b2f')), pig=dict(rule=pig, near=5600, far=900, hair=.0045, thin=1, flat=.6),
    dog=dict(rule=dog, near=7600, far=1100, hair=.0017, flat=.35, skin=(512, 78)), cat=dict(rule=cat, near=7600, far=1000, hair=.0015, flat=.4, skin=(512, 78)), hen=dict(rule=hen, near=4200, far=700, hair=.004, feather=1),
    fox=dict(rule=fox, near=7600, far=1100, hair=.0018, flat=.3), squirrel=dict(rule=squirrel, near=6000, far=800, hair=.0015, flat=.25, leg=.0085), hedgehog=dict(rule=hedgehog, near=4600, far=700, hair=.0014, flat=.25, spines=1, leg=.011), mouse=dict(rule=mouse, near=4200, far=600, hair=.0008, flat=.3, leg=.0042))

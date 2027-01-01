"""Dessine « Gousse », la police des titres, et l'écrit dans src/fonts/gousse.woff2.

Chaque trait est une gousse de vanille : un crochet là où elle tenait à la liane,
un corps plein, une pointe fine. Les points sont des graines.

    pip install fonttools brotli shapely numpy
    python scripts/police.py
"""
import re
import sys
import unicodedata
from pathlib import Path

import numpy as np
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen
from shapely import affinity
from shapely.geometry import MultiPolygon, Point, Polygon, box
from shapely.ops import unary_union

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent.parent / "src/fonts/gousse.woff2")
ASC, CAP, XH, DESC = 760, 690, 500, -230
V, H = 94, 56  # épaisseur des traits verticaux et horizontaux
GRAINE = 60    # rayon d'un point


# --- Traits -----------------------------------------------------------------

def centerline(path):
    """Échantillonne un chemin SVG absolu (M, L, C) à pas constant."""
    pts, cur = [], None
    for cmd, args in re.findall(r"([MLC])([^MLC]*)", path):
        n = np.array([float(v) for v in args.replace(",", " ").split()]).reshape(-1, 2)
        if cmd == "M":
            cur = n[0]
            pts.append(cur)
            continue
        for k in range(0, len(n), 1 if cmd == "L" else 3):
            t = np.linspace(0, 1, 60)[1:, None]
            if cmd == "L":
                pts.extend(cur + (n[k] - cur) * t)
                cur = n[k]
            else:
                a, b, c = n[k:k + 3]
                pts.extend((1 - t) ** 3 * cur + 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3 * c)
                cur = c
    pts = np.array(pts)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
    u = np.linspace(0, s[-1], max(8, int(s[-1] / 5)))
    return np.c_[np.interp(u, s, pts[:, 0]), np.interp(u, s, pts[:, 1])], u


ENDS = {
    "crochet": ([0, 24, 100, 260], [1.02, 1.08, .8, 1]),  # l'attache de la gousse
    "pointe": ([0, 230], [.5, 1]),
    "fine": ([0, 260], [.42, 1]),
    "plein": ([0, 1], [1, 1]),
}


def ease(d, xs, ys):
    i = np.clip(np.searchsorted(xs, d, side="right") - 1, 0, len(xs) - 2)
    xs, ys = np.array(xs, float), np.array(ys, float)
    t = np.clip((d - xs[i]) / (xs[i + 1] - xs[i]), 0, 1)
    t = t * t * (3 - 2 * t)
    return ys[i] * (1 - t) + ys[i + 1] * t


def pod(path, start="plein", end="plein", w=1.0):
    p, u = centerline(path)
    d = np.gradient(p, axis=0)
    d /= np.hypot(*d.T)[:, None]
    width = w * (H + (V - H) * np.abs(d[:, 1]) ** 1.3)
    length = u[-1]
    scale = min(1, length / 420)  # un trait court s'effile plus vite
    for name, dist in ((start, u), (end, length - u)):
        xs, ys = ENDS[name]
        width = width * ease(dist, [x * scale for x in xs], ys)
    normal = np.c_[-d[:, 1], d[:, 0]] * width[:, None] / 2
    a, b = p + normal, p - normal
    parts = [Polygon([a[i], a[i + 1], b[i + 1], b[i]]).buffer(.2) for i in range(len(p) - 1)]
    parts += [Point(p[i]).buffer(width[i] / 2, 24) for i in range(len(p))]
    return unary_union(parts)


def dot(x, y, r=GRAINE):
    """Une graine : presque ronde, un peu penchée."""
    return affinity.rotate(affinity.scale(Point(x, y).buffer(r, 32), .94, 1.06), -25)


def oval(cx, cy, rx, ry, w=1.0):
    k = .58
    return pod(f"M{cx} {cy+ry} C{cx-rx*k} {cy+ry} {cx-rx} {cy+ry*k} {cx-rx} {cy} C{cx-rx} {cy-ry*k} {cx-rx*k} {cy-ry} {cx} {cy-ry} "
               f"C{cx+rx*k} {cy-ry} {cx+rx} {cy-ry*k} {cx+rx} {cy} C{cx+rx} {cy+ry*k} {cx+rx*k} {cy+ry} {cx} {cy+ry}", w=w)


def stem(x, top, foot="pointe", bottom=20, w=1.0):
    """Montant : le crochet part à gauche, passe par-dessus et redescend."""
    t = top - 30
    return pod(f"M{x-92} {t-62} C{x-84} {t-8} {x-52} {t+4} {x-32} {t} C{x-6} {t-6} {x} {t-60} {x} {t-130} L{x} {bottom+70} C{x} {bottom+35} {x+4} {bottom+15} {x+12} {bottom}",
               "crochet", foot, w)


def post(x, top, bottom=20, start="pointe", end="pointe", w=1.0):
    return pod(f"M{x-8} {top-20} C{x-2} {top-50} {x} {top-80} {x} {top-120} L{x} {bottom+80} C{x} {bottom+40} {x+4} {bottom+18} {x+12} {bottom}", start, end, w)


# --- Dessins ----------------------------------------------------------------

G = {}


def g(name, *parts):
    G[name] = unary_union(parts)


BOWL = "M{r} 330 C{r1} 430 {m1} 478 {m} 478 C{l1} 478 {l} 385 {l} 248 C{l} 112 {l1} 24 {m} 24 C{m1} 24 {r1} 84 {r} 190"


def left_bowl(l, r):
    m = l + (r - l) * .5
    return pod(BOWL.format(l=l, r=r, m=m, l1=l + (m - l) * .4, m1=m + (r - m) * .5, r1=r - 12), "fine", "fine")


def right_bowl(l, r, top=478, bot=24):
    m, c, h = l + (r - l) * .5, (top + bot) / 2, (top - bot) / 2
    return pod(f"M{l} {c+h*.36} C{l+14} {c+h*.8} {m-60} {top} {m} {top} C{r-(r-m)*.4} {top} {r} {c+h*.6} {r} {c} "
               f"C{r} {c-h*.6} {r-(r-m)*.4} {bot} {m} {bot} C{m-60} {bot} {l+14} {c-h*.8} {l} {c-h*.3}", "fine", "fine")


def arch(l, r, foot=20):
    m = l + (r - l) * .56
    return pod(f"M{l} 300 C{l+20} 410 {m-62} 474 {m} 474 C{r-32} 474 {r} 420 {r} 330 L{r} {foot+70} C{r} {foot+35} {r+4} {foot+15} {r+14} {foot}", "fine", "pointe")


g("a", pod("M84 372 C96 440 152 476 226 476 C316 476 362 424 362 330 L362 132 C362 78 384 40 434 38", "crochet", "fine"),
  pod("M362 290 C262 282 78 268 78 138 C78 66 124 24 190 24 C276 24 344 76 362 170", "fine", "fine"))
g("b", stem(120, ASC, "plein", 60), right_bowl(120, 458))
g("c", pod("M398 372 C378 444 322 476 250 476 C118 476 48 380 48 248 C48 112 124 24 250 24 C330 24 384 62 414 126", "crochet", "fine"))
g("d", left_bowl(48, 386), stem(386, ASC))
g("dotlessi", stem(120, XH))
g("i", G["dotlessi"], dot(112, 634))
g("e", pod("M56 244 C170 236 300 252 412 288", "fine", "plein", .9),
  pod("M412 288 C410 404 346 476 246 476 C118 476 48 380 48 248 C48 112 126 24 256 24 C336 24 392 62 422 122", "plein", "fine"))
g("f", pod("M352 644 C336 706 300 732 256 732 C176 732 146 668 146 570 L146 90 C146 55 150 35 158 20", "crochet", "pointe"),
  pod("M34 452 C110 470 196 448 306 478", "fine", "fine", .92))
g("g", left_bowl(48, 386), pod("M378 486 C384 450 386 420 386 380 L386 -20 C386 -140 320 -204 216 -204 C142 -204 88 -176 62 -118", "pointe", "crochet"))
g("h", stem(120, ASC), arch(120, 400))
g("j", pod("M28 408 C36 462 68 474 88 470 C114 464 120 410 120 340 L120 -40 C120 -142 74 -204 -6 -204 C-44 -204 -72 -190 -92 -160", "crochet", "fine"), dot(112, 634))
g("k", stem(120, ASC), pod("M392 436 C378 486 330 482 296 438 C250 376 196 300 116 226", "crochet", "fine", .9),
  pod("M204 296 C296 282 318 40 452 30", "fine", "fine"))
g("l", pod("M28 668 C36 722 68 734 88 730 C114 724 120 670 120 600 L120 130 C120 70 146 32 204 38", "crochet", "fine"))
g("m", stem(120, XH), arch(120, 380), arch(380, 640))
g("n", stem(120, XH), arch(120, 400))
g("o", oval(256, 250, 208, 226))
g("p", pod("M28 408 C36 462 68 474 88 470 C114 464 120 410 120 340 L120 -140 C120 -180 124 -200 132 -216", "crochet", "pointe"), right_bowl(120, 458))
g("q", left_bowl(48, 386), pod("M378 486 C384 450 386 420 386 380 L386 -140 C386 -180 390 -200 398 -216", "pointe", "pointe"))
g("r", stem(120, XH), pod("M120 270 C136 400 200 474 262 474 C300 474 322 452 332 410", "fine", "crochet"))
g("s", pod("M364 384 C346 446 296 476 226 476 C134 476 78 430 78 364 C78 222 378 292 378 134 C378 66 318 24 226 24 C132 24 70 62 48 134", "crochet", "crochet"))
g("t", pod("M150 648 C146 600 146 560 146 520 L146 140 C146 62 184 24 242 24 C288 24 320 46 338 88", "fine", "fine"),
  pod("M34 452 C110 470 196 448 314 478", "fine", "fine", .92))
g("u", pod("M28 408 C36 462 68 474 88 470 C114 464 120 410 120 340 L120 170 C120 72 166 24 236 24 C316 24 384 90 400 200", "crochet", "fine"),
  pod("M392 486 C398 450 400 420 400 380 L400 128 C400 78 420 40 470 38", "pointe", "fine"))
g("v", pod("M14 402 C20 458 52 478 80 466 C132 440 160 200 238 30", "crochet", "pointe"), pod("M238 30 C336 150 400 300 396 420 C394 456 376 480 346 474", "pointe", "crochet", .86))
g("w", pod("M14 402 C20 458 52 478 80 466 C132 440 148 200 214 30", "crochet", "pointe"), pod("M214 30 C290 160 336 300 350 470", "pointe", "fine", .86),
  pod("M350 470 C372 300 410 150 466 30", "fine", "pointe"), pod("M466 30 C564 150 626 300 622 420 C620 456 602 480 572 474", "pointe", "crochet", .86))
g("x", pod("M24 402 C30 458 64 480 94 462 C160 420 260 110 330 52 C364 24 402 28 424 56", "crochet", "fine"), pod("M398 480 C330 380 130 120 44 22", "pointe", "pointe", .8))
g("y", pod("M14 402 C20 458 52 478 80 466 C134 440 166 220 246 60", "crochet", "pointe"),
  pod("M402 484 C380 300 300 60 218 -96 C176 -176 116 -214 56 -192", "pointe", "crochet", .9))
g("z", pod("M58 384 C74 468 110 462 180 458 L384 462", "crochet", "pointe"), pod("M384 462 C300 330 150 160 60 34", "pointe", "pointe", .86),
  pod("M60 34 C150 64 250 14 330 26 C376 34 396 66 402 110", "pointe", "fine"))

g("A", pod("M36 20 C130 180 232 430 296 664", "pointe", "fine", .74), pod("M196 590 C206 664 246 690 284 668 C348 620 420 240 548 22", "crochet", "pointe", 1.04),
  pod("M136 232 C230 258 340 214 446 240", "fine", "fine", .9))
CAPSTEM = "M{a} 590 C{b} 648 {c} 666 {d} 660 C{e} 652 {x} 600 {x} 530 L{x} 90 C{x} 55 {f} 35 {h} 20"


def capstem(x, end="pointe"):
    path = CAPSTEM.format(x=x, a=x - 96, b=x - 88, c=x - 56, d=x - 32, e=x - 6, f=x + 4, h=x + 12)
    if end == "plein":  # le pied se fond dans une barre
        path = path[:path.index(" C", path.index("L"))].replace(f"L{x} 90", f"L{x} 58")
    return pod(path, "crochet", end, 1.04)



def flatstem(x, end="plein"):
    return pod(f"M{x} 640 L{x} 90 C{x} 55 {x+(4 if end == 'pointe' else 0)} 35 {x+(12 if end == 'pointe' else 0)} {20 if end == 'pointe' else 58}", "plein", end, 1.04)


g("B", flatstem(130), pod("M24 588 C32 646 62 668 100 662 C160 654 210 660 262 660 C364 662 416 610 416 528 C416 430 340 372 130 366", "crochet", "fine"),
  pod("M130 366 C360 378 460 310 460 196 C460 84 388 28 270 28 C210 28 170 28 128 34", "fine", "plein"))
g("C", pod("M548 528 C516 620 444 666 348 666 C156 666 48 530 48 344 C48 154 160 24 344 24 C450 24 524 74 566 168", "crochet", "fine"))
g("D", flatstem(130), pod("M24 588 C32 646 62 668 100 662 C160 654 210 660 268 660 C476 662 592 540 592 348 C592 148 470 28 266 28 C210 28 170 28 128 34", "crochet", "plein"))
g("E", flatstem(130), pod("M24 588 C32 646 62 668 100 662 C190 648 320 652 400 660 C436 664 452 640 458 596", "crochet", "fine"),
  pod("M130 356 C220 366 310 340 392 364", "plein", "fine", .92), pod("M128 32 C240 30 330 20 396 30 C444 38 468 74 478 126", "plein", "fine"))
g("F", flatstem(130, "pointe"), pod("M24 588 C32 646 62 668 100 662 C190 648 320 652 400 660 C436 664 452 640 458 596", "crochet", "fine"), pod("M130 346 C220 356 310 330 388 354", "plein", "fine", .92))
g("G", pod("M548 528 C516 620 444 666 348 666 C156 666 48 530 48 344 C48 154 160 24 340 24 C460 24 546 90 552 200", "crochet", "fine"),
  pod("M350 306 C430 318 490 306 528 312 C556 314 552 270 552 220 L552 90 C552 55 554 35 558 20", "fine", "pointe"))
g("H", capstem(130), pod("M558 668 C564 630 566 600 566 560 L566 90 C566 55 570 35 578 20", "pointe", "pointe", 1.04), pod("M130 340 C270 366 420 318 566 352", "plein", "plein", .92))
g("I", capstem(130))
g("J", pod("M134 590 C142 648 174 666 198 660 C224 652 230 600 230 530 L230 180 C230 76 178 24 100 24 C52 24 20 48 6 96", "crochet", "crochet", 1.04))
g("K", capstem(130), pod("M510 600 C500 672 444 680 398 622 C340 540 250 410 128 318", "crochet", "fine", .88), pod("M240 412 C360 396 410 50 584 32", "fine", "fine", 1.04))
g("L", capstem(130, "plein"), pod("M128 32 C240 30 320 20 380 30 C430 38 456 78 466 136", "plein", "fine"))
g("M", pod("M104 20 C140 200 158 430 172 650", "pointe", "fine", .72), pod("M74 590 C82 660 128 686 168 654 C226 590 290 340 378 130", "crochet", "pointe", 1.0),
  pod("M378 130 C470 330 540 510 600 668", "pointe", "fine", .76), pod("M600 668 C606 460 612 230 646 20", "fine", "pointe", 1.04))
g("N", pod("M130 20 C134 200 134 430 134 640", "pointe", "fine", .74), pod("M34 590 C42 660 90 686 130 654 C240 540 420 240 560 30", "crochet", "pointe", 1.02),
  pod("M560 30 C564 260 564 470 556 670", "pointe", "pointe", .74))
g("O", oval(360, 345, 312, 321, 1.03))
g("P", flatstem(130, "pointe"), pod("M24 588 C32 646 62 668 100 662 C160 654 210 660 270 660 C386 662 452 594 452 486 C452 368 372 298 250 298 C200 298 166 306 130 320", "crochet", "fine"))
g("Q", G["O"], pod("M330 166 C420 150 490 -60 650 -52", "crochet", "fine", .92))
g("R", flatstem(130, "pointe"), pod("M24 588 C32 646 62 668 100 662 C160 654 210 660 266 660 C376 662 436 602 436 506 C436 398 350 338 130 330", "crochet", "fine"), pod("M258 342 C372 320 410 48 568 30", "fine", "fine", 1.04))
g("S", pod("M448 548 C424 626 360 666 270 666 C150 666 78 598 78 506 C78 300 466 420 466 190 C466 88 386 24 264 24 C142 24 68 78 42 176", "crochet", "crochet", 1.04))
g("T", pod("M36 572 C52 672 110 660 190 656 C310 650 420 650 500 662 C546 668 566 640 574 590", "crochet", "fine"), pod("M302 630 L302 90 C302 55 306 35 314 20", "plein", "pointe", 1.04))
g("U", pod("M34 590 C42 648 74 666 98 660 C124 652 130 600 130 530 L130 246 C130 100 208 24 334 24 C468 24 546 104 546 250 L546 560 C546 600 544 630 538 668", "crochet", "pointe", 1.0))
g("V", pod("M14 584 C22 652 64 678 98 656 C170 610 200 260 300 30", "crochet", "pointe", 1.04), pod("M300 30 C400 200 500 460 548 668", "pointe", "pointe", .76))
g("W", pod("M14 584 C22 652 64 678 98 656 C160 610 176 260 262 30", "crochet", "pointe", 1.04), pod("M262 30 C340 200 400 420 432 650", "pointe", "fine", .76),
  pod("M432 650 C460 420 506 220 574 30", "fine", "pointe", 1.04), pod("M574 30 C660 200 754 460 796 668", "pointe", "pointe", .76))
g("X", pod("M28 584 C36 652 84 680 124 644 C220 540 340 180 446 66 C486 22 536 24 566 62", "crochet", "fine", 1.04), pod("M534 668 C440 520 170 180 50 22", "pointe", "pointe", .76))
g("Y", pod("M14 584 C22 652 64 678 98 656 C170 606 200 450 288 320", "crochet", "fine", 1.04), pod("M546 668 C480 540 390 420 288 320", "pointe", "fine", .78),
  pod("M288 330 L288 90 C288 55 292 35 300 20", "plein", "pointe", 1.04))
g("Z", pod("M66 560 C86 672 130 656 220 652 L526 660", "crochet", "pointe"), pod("M526 660 C420 480 200 230 60 36", "pointe", "pointe", .86),
  pod("M60 36 C190 76 320 14 440 26 C502 34 528 76 536 140", "pointe", "fine"))

g("zero", oval(270, 335, 216, 311))
g("one", pod("M44 500 C60 566 120 548 170 600 C196 630 206 646 210 640 L210 90 C210 55 214 35 222 20", "crochet", "pointe", 1.04))
g("two", pod("M66 500 C80 600 150 646 236 646 C340 646 402 584 402 494 C402 350 200 210 56 36", "crochet", "pointe"),
  pod("M56 36 C170 72 270 14 362 26 C410 34 434 70 442 122", "pointe", "fine"))
g("three", pod("M72 540 C96 612 156 646 230 646 C326 646 386 594 386 510 C386 410 310 360 190 356", "crochet", "fine"),
  pod("M190 356 C340 360 420 300 420 196 C420 88 340 24 226 24 C132 24 64 70 42 152", "fine", "crochet"))
g("four", pod("M330 646 C250 480 150 320 44 196", "pointe", "pointe", .8), pod("M44 196 C160 228 330 168 478 206", "pointe", "fine"), pod("M346 400 L346 90 C346 55 350 35 358 20", "fine", "pointe", 1.04))
g("five", pod("M404 592 C396 650 360 642 300 640 L120 632", "fine", "fine"), pod("M120 632 C112 540 104 450 92 352", "fine", "fine", .72),
  pod("M92 352 C130 396 180 412 232 412 C352 412 426 334 426 222 C426 98 342 24 222 24 C132 24 66 68 44 148", "fine", "crochet"))
g("six", pod("M408 596 C392 640 352 656 312 644 C160 590 58 420 58 230 C58 100 136 24 250 24 C366 24 440 100 440 208 C440 318 368 386 264 386 C170 386 96 330 66 240", "crochet", "fine"))
g("seven", pod("M46 540 C62 650 112 638 190 634 L432 642", "crochet", "pointe"), pod("M432 642 C320 480 210 260 176 24", "pointe", "pointe", 1.0))
g("eight", oval(252, 498, 156, 148, .96), oval(252, 190, 204, 166, 1.0))
g("nine", affinity.rotate(G["six"], 180, origin=(249, 335)))

g("period", dot(70, 52))
g("comma", dot(74, 56), pod("M104 50 C108 -20 78 -80 30 -116", "plein", "fine", .6))
g("colon", dot(70, 52), dot(70, 400))
g("semicolon", G["comma"], dot(74, 400))
g("ellipsis", dot(70, 52), dot(250, 52), dot(430, 52))
g("exclam", pod("M10 640 C18 696 48 714 70 706 C98 694 100 640 100 580 C100 450 96 320 92 200", "crochet", "fine", 1.08), dot(92, 52))
g("question", pod("M56 560 C72 644 134 690 214 690 C316 690 378 634 378 544 C378 420 222 390 214 206", "crochet", "fine"), dot(216, 52))
g("quoteright", dot(74, 690, 54), pod("M100 684 C104 620 78 566 34 534", "plein", "fine", .56))
g("quotesingle", pod("M62 712 C66 640 62 580 56 520", "plein", "fine", .9))
G["quoteleft"] = affinity.rotate(G["quoteright"], 180, origin=(68, 628))
g("quotesinglbase", affinity.translate(G["quoteright"], 0, -640))
for n in ("quoteright", "quoteleft", "quotesinglbase", "quotesingle"):
    G[{"quoteright": "quotedblright", "quoteleft": "quotedblleft", "quotesinglbase": "quotedblbase", "quotesingle": "quotedbl"}[n]] = unary_union([G[n], affinity.translate(G[n], 176 if n != "quotesingle" else 140)])
g("guilsinglleft", pod("M226 420 C170 350 110 290 52 246", "fine", "plein", 1.05), pod("M52 246 C120 210 180 150 230 76", "plein", "fine", 1.05))
G["guilsinglright"] = affinity.scale(G["guilsinglleft"], -1, 1, origin=(141, 248))
for a, b in (("guilsinglleft", "guillemotleft"), ("guilsinglright", "guillemotright")):
    G[b] = unary_union([G[a], affinity.translate(G[a], 176)])
g("hyphen", pod("M40 236 C110 262 190 226 270 254", "pointe", "pointe", 1.3))
g("endash", pod("M40 236 C180 268 330 220 480 254", "fine", "fine", 1.05))
g("emdash", pod("M40 236 C300 272 580 214 840 254", "fine", "fine", 1.05))
g("parenleft", pod("M248 744 C40 560 40 110 248 -76", "fine", "fine"))
G["parenright"] = affinity.scale(G["parenleft"], -1, 1, origin=(160, 334))
g("slash", pod("M30 -50 C150 200 250 460 340 740", "pointe", "pointe", .8))
g("plus", pod("M48 276 C180 300 320 260 460 288", "fine", "fine"), pod("M254 480 L254 84", "fine", "fine", .7))
g("minus", pod("M48 276 C180 300 320 260 460 288", "fine", "fine"))
g("equal", pod("M48 366 C180 390 320 350 460 378", "fine", "fine"), pod("M48 186 C180 210 320 170 460 198", "fine", "fine"))
g("multiply", pod("M80 440 C180 350 300 230 410 110", "fine", "fine", .8), pod("M410 440 C310 330 190 210 80 110", "fine", "fine", .8))
g("periodcentered", dot(70, 280))
g("bullet", dot(100, 280, 84))
g("degree", oval(150, 590, 92, 96, .66))
g("percent", oval(170, 500, 122, 146, .8), oval(560, 164, 122, 146, .8), pod("M166 10 C300 230 440 460 566 662", "fine", "fine", .7))
g("ampersand", pod("M560 60 C480 20 400 140 300 300 C220 420 160 470 160 546 C160 618 208 666 278 666 C346 666 388 622 388 560 C388 420 64 380 64 184 C64 84 136 24 242 24 C400 24 500 150 528 350", "fine", "crochet"))
g("Euro", pod("M514 524 C486 606 426 646 352 646 C206 646 120 520 120 334 C120 146 206 24 356 24 C434 24 492 62 524 130", "crochet", "fine"),
  pod("M28 410 C150 432 260 394 400 420", "fine", "fine", .84), pod("M28 274 C150 296 250 258 376 284", "fine", "fine", .84))
g("ae", affinity.translate(G["a"], 0, 0).difference(Polygon([(400, -50), (600, -50), (600, 150), (400, 150)])), affinity.translate(G["e"], 306, 0))
g("oe", G["o"], affinity.translate(G["e"], 408, 0))
LIGATURE = [pod("M130 356 C220 366 310 340 392 364", "plein", "fine", .92), pod("M130 636 L130 58", "plein", "plein", 1.0),
            pod("M60 652 C200 654 330 650 400 660 C436 664 452 640 458 596", "fine", "fine"), pod("M60 34 C240 30 330 20 396 30 C444 38 468 74 478 126", "fine", "fine")]
g("OE", pod("M600 652 C500 666 430 666 348 666 C156 666 48 530 48 344 C48 154 160 24 344 24 C430 24 500 28 600 34", "fine", "fine", 1.03), affinity.translate(unary_union(LIGATURE), 420, 0))
g("AE", pod("M36 20 C170 200 310 430 400 654", "pointe", "fine", .8), pod("M176 232 C260 250 340 226 440 236", "fine", "plein", .9),
  pod("M262 590 C270 646 300 668 340 662 L460 654", "crochet", "plein"), affinity.translate(unary_union(LIGATURE), 310, 0))

# Accents, centrés sur x = 0 et posés au-dessus de la hauteur d'x.
ACCENTS = {
    "acute": pod("M84 712 C50 660 0 612 -62 580", "crochet", "fine", .78),
    "grave": pod("M-84 712 C-50 660 0 612 62 580", "crochet", "fine", .78),
    "circumflex": unary_union([pod("M-118 576 C-70 610 -30 656 0 704", "fine", "plein", .74), pod("M0 704 C30 656 70 610 118 576", "plein", "fine", .74)]),
    "dieresis": unary_union([dot(-92, 634, 52), dot(92, 634, 52)]),
    "tilde": pod("M-130 600 C-90 690 -20 650 20 630 C60 612 100 620 130 680", "fine", "fine", 1),
    "cedilla": pod("M6 30 C2 -20 -6 -40 -14 -62 C60 -60 84 -100 70 -146 C52 -196 -20 -204 -76 -176", "fine", "fine", .62),
}
CENTER = {"a": 226, "e": 246, "dotlessi": 108, "o": 256, "u": 256, "y": 226, "n": 250, "c": 250,
          "A": 292, "E": 280, "I": 112, "O": 360, "U": 338, "Y": 290, "N": 340, "C": 344}
COMPOSED = {}
for letters, accent in (("aeiouyAEIOUY", "acute"), ("aeiouAEIOU", "grave"), ("aeiouAEIOU", "circumflex"), ("aeiouyAEIOUY", "dieresis"), ("anoANO", "tilde"), ("cC", "cedilla")):
    for ch in letters:
        base = "dotlessi" if ch == "i" else ch
        dy = 0 if accent == "cedilla" or ch.islower() else CAP - XH - 12
        scale = .74 if ch == "i" and accent in ("dieresis", "circumflex") else 1
        mark = affinity.scale(ACCENTS[accent], scale, 1, origin=(0, 0))
        name = ch + accent
        G[name] = unary_union([G[base], affinity.translate(mark, CENTER[base], dy)])
        COMPOSED[name] = base

UNICODE = {"zero": "0", "one": "1", "two": "2", "three": "3", "four": "4", "five": "5", "six": "6", "seven": "7", "eight": "8", "nine": "9",
           "period": ".", "comma": ",", "colon": ":", "semicolon": ";", "ellipsis": "…", "exclam": "!", "question": "?", "quoteright": "’",
           "quoteleft": "‘", "quotesinglbase": "‚", "quotesingle": "'", "quotedblright": "”", "quotedblleft": "“", "quotedblbase": "„",
           "quotedbl": '"', "guilsinglleft": "‹", "guilsinglright": "›", "guillemotleft": "«", "guillemotright": "»", "hyphen": "-\u2010\u2011",
           "endash": "–", "emdash": "—", "parenleft": "(", "parenright": ")", "slash": "/", "plus": "+", "minus": "−", "equal": "=",
           "multiply": "×", "periodcentered": "·", "bullet": "•", "degree": "°", "percent": "%", "ampersand": "&", "Euro": "€",
           "ae": "æ", "oe": "œ", "AE": "Æ", "OE": "Œ", "dotlessi": "ı"}
COMBINING = {"acute": "\u0301", "grave": "\u0300", "circumflex": "\u0302", "dieresis": "\u0308", "tilde": "\u0303", "cedilla": "\u0327"}


# --- Contours : des courbes de Bézier propres à partir des formes -----------

def fit(pts, t0, t1, err=.7):
    """Ajuste des cubiques sur des points (Schneider)."""
    n, chord = len(pts), np.hypot(*(pts[-1] - pts[0]))
    if n < 3:
        return [(pts[0], pts[0] + t0 * chord / 3, pts[-1] + t1 * chord / 3, pts[-1])]
    u = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
    u /= u[-1]
    for _ in range(5):
        b = np.c_[(1 - u) ** 3, 3 * u * (1 - u) ** 2, 3 * u ** 2 * (1 - u), u ** 3]
        rest = pts - np.outer(b[:, 0] + b[:, 1], pts[0]) - np.outer(b[:, 2] + b[:, 3], pts[-1])
        a0, a1 = b[:, 1:2] * t0, b[:, 2:3] * t1
        m = np.array([[np.sum(a0 * a0), np.sum(a0 * a1)], [np.sum(a0 * a1), np.sum(a1 * a1)]])
        v = np.array([np.sum(a0 * rest), np.sum(a1 * rest)])
        try:
            al, ar = np.linalg.solve(m, v)
        except np.linalg.LinAlgError:
            al = ar = 0
        if al < chord * .05 or ar < chord * .05:
            al = ar = chord / 3
        c = np.array([pts[0], pts[0] + t0 * al, pts[-1] + t1 * ar, pts[-1]])
        q = b @ c
        e = np.hypot(*(q - pts).T)
        if e.max() < err:
            return [tuple(c)]
        d1 = 3 * ((1 - u) ** 2)[:, None] * (c[1] - c[0]) + (6 * u * (1 - u))[:, None] * (c[2] - c[1]) + 3 * (u ** 2)[:, None] * (c[3] - c[2])
        u = np.clip(u - np.sum((q - pts) * d1, 1) / np.maximum(np.sum(d1 * d1, 1), 1e-6), 0, 1)
        u = np.maximum.accumulate(u)
    k = int(np.clip(e.argmax(), 1, n - 2))
    near = min(3, k, n - 1 - k)
    t = pts[k + near] - pts[k - near]
    t /= np.hypot(*t) or 1
    return fit(pts[:k + 1], t0, -t, err) + fit(pts[k:], t, t1, err)


def ring_curves(ring):
    c = np.array(ring.coords)[:-1]
    c = np.r_[c, c[:1]]
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]
    n = max(40, int(s[-1] / 2.5))
    u = np.linspace(0, s[-1], n, endpoint=False)
    p = np.c_[np.interp(u, s, c[:, 0]), np.interp(u, s, c[:, 1])]
    for _ in range(14):
        p = (np.roll(p, 1, 0) + 2 * p + np.roll(p, -1, 0)) / 4
    t = np.roll(p, -1, 0) - np.roll(p, 1, 0)
    t /= np.hypot(*t.T)[:, None]
    cuts = []
    for axis in (0, 1):  # un point à chaque extrême
        sign = np.sign(t[:, axis])
        cuts += [i for i in range(n) if sign[i] != sign[i - 1]]
    keep = []
    for i in sorted(set(cuts)):
        if not keep or i - keep[-1] > 3:
            keep.append(i)
    if len(keep) < 2:
        keep = [0, n // 2]
    curves = []
    for a, b in zip(keep, keep[1:] + [keep[0] + n]):
        idx = np.arange(a, b + 1) % n
        ends = []
        for i in (idx[0], idx[-1]):
            v = t[i].copy()
            if i in cuts:  # tangente exactement droite à l'extrême
                v[np.abs(v).argmin()] = 0
                v /= np.hypot(*v)
            ends.append(v)
        curves += fit(p[idx], ends[0], -ends[1])
    return curves


def soften(shape):
    """Arrondit les jonctions, comme une peau souple."""
    return shape.buffer(9, 24).buffer(-15, 24).buffer(6, 24).simplify(.05)


def polygons(shape):
    return list(shape.geoms) if isinstance(shape, MultiPolygon) else [shape]


# --- Approches et crénage, mesurés sur les formes ---------------------------

def profile(shape, side):
    """Retrait du bord, ligne par ligne, entre la ligne de base et le haut."""
    x0, _, x1, _ = shape.bounds
    out = []
    for y in range(-200, 740, 20):
        hit = shape.intersection(box(-2000, y, 3000, y + 20))
        if hit.is_empty:
            out.append(np.inf)
        else:
            out.append(hit.bounds[0] - x0 if side == "l" else x1 - hit.bounds[2])
    return np.array(out)


BANDS = np.arange(-200, 740, 20)
glyphs = {name: soften(shape) for name, shape in G.items()}
metrics = {}
for name, shape in glyphs.items():
    ref = glyphs[COMPOSED[name]] if name in COMPOSED else shape
    tall = name in COMPOSED and COMPOSED[name].isupper() or name.isupper() or name in "zero one two three four five six seven eight nine Euro ampersand percent".split()
    zone = (BANDS >= 0) & (BANDS < (CAP if tall else XH))
    target = 74 if tall else 64
    sides = []
    for side in "lr":
        depth = np.minimum(profile(ref, side), 110)[zone].mean()
        sides.append(max(8, target - depth * .62))
    if name not in COMPOSED and not (name.isalpha() and len(name) <= 2) and name not in ("dotlessi",) and not tall:
        sides = [44, 44]  # ponctuation
    metrics[name] = (sides[0] - ref.bounds[0], sides[0] + sides[1] + ref.bounds[2] - ref.bounds[0])

kern_names = [n for n in glyphs if (len(n) == 1 or n in ("ae", "oe", "AE", "OE", "dotlessi", "period", "comma", "quoteright", "hyphen", "guillemotleft", "guillemotright"))]


def edges(name):
    shift, adv = metrics[name]
    x0, _, x1, _ = glyphs[name].bounds
    left = profile(glyphs[name], "l") + x0 + shift
    right = profile(glyphs[name], "r") + adv - (x1 + shift)
    return left, right


def gap(r, l):
    """Blanc moyen et distance minimale entre deux lettres voisines."""
    d = r + l
    near = np.minimum.reduce([d, np.r_[d[1:], np.inf], np.r_[np.inf, d[:-1]]])
    zone = (BANDS >= 0) & (BANDS < XH)
    return np.minimum(d, 210)[zone].mean(), near.min()


E = {n: edges(n) for n in kern_names}
same = {n: [n] + [c for c, b in COMPOSED.items() if b == n] for n in kern_names}
same["dotlessi"] += ["i"]
kern_names.remove("i")
ref_gap = np.median([gap(E[a][1], E[b][0])[0] for a in "nohue" for b in "nohue"])
rules = []
for a in kern_names:
    for b in kern_names:
        mean, near = gap(E[a][1], E[b][0])
        value = np.clip((ref_gap - mean) * .55, -110, 40)
        value = max(value, 46 - near)  # deux gousses ne se touchent pas
        if value > 0 and near > 46:
            value = 0
        if abs(value) >= 9:
            rules.append(f"pos [{' '.join(same[a])}] [{' '.join(same[b])}] {round(value)};")

# --- Écriture ---------------------------------------------------------------

order = [".notdef", "space", "nbspace", "nnbspace"] + sorted(glyphs)
cmap = {0x20: "space", 0xA0: "nbspace", 0x202F: "nnbspace", 0x2009: "nnbspace"}
for name in glyphs:
    if name in COMPOSED:
        accent = next(a for a in COMBINING if name.endswith(a) and len(name) == len(a) + 1)
        cmap[ord(unicodedata.normalize("NFC", name[0] + COMBINING[accent]))] = name
    else:
        for ch in UNICODE.get(name, name if len(name) == 1 else ""):
            cmap[ord(ch)] = name

charstrings, hmtx = {}, {}
for name in order:
    if name in glyphs:
        shift, adv = metrics[name]
        pen = T2CharStringPen(round(adv), None)
        for poly in polygons(glyphs[name]):
            for ring in (poly.exterior, *poly.interiors):
                if Polygon(ring).area < 60:
                    continue
                curves = ring_curves(ring)
                at = lambda q: (round(q[0] + shift), round(q[1]))
                pen.moveTo(at(curves[0][0]))
                for c in curves:
                    pen.curveTo(at(c[1]), at(c[2]), at(c[3]))
                pen.closePath()
        hmtx[name] = (round(adv), round(glyphs[name].bounds[0] + shift))
    else:
        adv = {"nnbspace": 120}.get(name, 215)
        pen = T2CharStringPen(adv, None)
        hmtx[name] = (adv, 0)
    charstrings[name] = pen.getCharString()

fb = FontBuilder(1000, isTTF=False)
fb.setupGlyphOrder(order)
fb.setupCharacterMap(cmap)
fb.setupCFF("Gousse-Regular", {"FullName": "Gousse", "FamilyName": "Gousse", "Weight": "Regular"}, charstrings, {})
fb.setupHorizontalMetrics(hmtx)
fb.setupHorizontalHeader(ascent=940, descent=-260)
fb.setupNameTable({"familyName": "Gousse", "styleName": "Regular", "uniqueFontIdentifier": "Gousse 1.0", "fullName": "Gousse", "psName": "Gousse-Regular", "version": "Version 1.000"})
fb.setupOS2(version=4, sTypoAscender=940, sTypoDescender=-260, sTypoLineGap=0, usWinAscent=960, usWinDescent=260, sxHeight=XH, sCapHeight=CAP, fsSelection=0x40 | 0x80)
fb.setupPost()
fb.font["head"].created = fb.font["head"].modified = 3880000000  # fichier identique d'une fois sur l'autre
fb.font.recalcTimestamp = False
addOpenTypeFeaturesFromString(fb.font, "languagesystem DFLT dflt; languagesystem latn dflt;\nfeature kern {\n" + "\n".join(rules) + "\n} kern;")
OUT.parent.mkdir(parents=True, exist_ok=True)
fb.font.flavor = "woff2"
fb.save(str(OUT))
print(f"{OUT} : {len(glyphs)} dessins, {len(rules)} règles de crénage, {OUT.stat().st_size / 1024:.1f} Ko")

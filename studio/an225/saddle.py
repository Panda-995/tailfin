"""Three release saddles and their bracing, fitted against the vehicle surfaces."""

from _shared.airframe import group, interp
from assembly import SADDLE, SIDES, Buran, Mriya
from hull import beam, crown
from mathutils import Vector
from orbiter import FRAMES
from planes import DELTA, sample


def link(part, start, end, r):
    a, b = Vector(start), Vector(end)
    part.tube(a, b, r, "Fairing", 12, r * 0.87)
    for t, u in [(0, 0.063), (0.887, 0.969)]:
        part.tube(a.lerp(b, t), a.lerp(b, u), r * 1.31, "Steel", 12)
    part.ellipsoid(start, (r * 2, r * 1.31, r * 2.74), "Oxide")
    part.ellipsoid(end, (r * 1.61, r * 1.54, r * 1.64), "Steel")


def saddle(root, part, key, point):
    x, y, z = point
    part.box((x, y - 0.18, z), (0.442, 0.196, 0.492), "Titanium", 0.045)
    part.tube((x, y - 0.173, z), (x, y + 0.016, z), 0.174, "Steel", 16)
    part.tube((x, y - 0.071, z), (x, y + 0.014, z), 0.221, "Seals", 20)
    group("Seat" + key, Mriya.centre, point, root)
    for side, name in SIDES:
        p = (x + side * 0.137, y - 0.224, z)
        arm = Mriya("Latch" + key + name, p)
        arm.tube((p[0], p[1], z - 0.191), (p[0], p[1], z + 0.191), 0.072, "Steel")
        arm.box((x + side * 0.235, y - 0.124, z), (0.117, 0.231, 0.241), "Oxide", 0.028)
        arm.box((x + side * 0.214, y - 0.038, z), (0.156, 0.068, 0.233), "Steel", 0.023)
        arm.build(root)["releaseSide"] = side


def supports(root):
    p = Mriya("SaddleFrame")
    offset = SADDLE[2] - Buran.centre
    z = offset + 9.646
    h = SADDLE[1] + interp(9.646, FRAMES)[2]
    saddle(root, p, "Bow", (0, h, z))
    for side, key in SIDES:
        for x, s in [(side * 1.134, z - 1.341), (side * 1.192, z + 1.337)]:
            link(p, (x, crown(x, s) - 0.036, s), (side * 0.124, h - 0.158, z), 0.087)
        x = 5.09
        _, lead, rear, *_ = interp(x, DELTA)
        t = (27.912 - lead) / (rear - lead)
        _, dy, dz = sample(DELTA, x, t, side, -1)
        a, s = SADDLE[1] + dy, offset + dz
        saddle(root, p, key, (x * side, a, s))
        for px, py, ps in [
            (beam(1.576, s) * side, 1.576, s + 0.278),
            (2.128 * side, crown(2.128, s + 1.704), s + 1.704),
            (2.052 * side, 4.147, s - 1.602),
        ]:
            link(p, (px, py, ps), (side * x, a - 0.198, s), 0.091 if py > 2 else 0.116)
        p.ellipsoid((side * 2.189, 3.838, s + 1.698), (0.594, 0.44, 1.331), "Enamel")
    p.build(root)

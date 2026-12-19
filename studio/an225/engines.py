"""The six D-18T installations. All units share one set of skins and inset liners."""

from math import atan2, cos, sin

from _shared.airframe import TAU
from assembly import SIDES, Mriya, lathe
from planes import WING, sample

STATIONS = [(10.82, 0.023, 23.143), (19.12, -0.294, 27.795), (26.69, -0.744, 32.438)]
DUCT = [
    (1.57, 1.181, "Recess"),
    (1.032, 1.182, "Titanium"),
    (1.008, 1.182, "Oxide"),
    (0.461, 1.19, "Titanium"),
    (0.441, 1.19, "Oxide"),
    (0.24, 1.198, "Steel"),
    (0.15, 1.217, "Steel"),
    (0.071, 1.25, "Steel"),
    (0.021, 1.30, "Steel"),
    (0, 1.36, "Steel"),
    (0.012, 1.393, "Steel"),
    (0.049, 1.439, "Steel"),
    (0.105, 1.479, "Steel"),
    (0.192, 1.504, "Nacelles"),
    (0.538, 1.549, "Nacelles"),
    (1.179, 1.59, "Oxide"),
    (1.199, 1.59, "Nacelles"),
    (2.692, 1.602, "Titanium"),
    (2.723, 1.602, "Nacelles"),
    (3.037, 1.587, "Nacelles"),
    (3.619, 1.547, "Oxide"),
    (3.634, 1.545, "Nacelles"),
    (4.227, 1.479, "Nacelles"),
    (4.657, 1.394, "Nacelles"),
    (4.82, 1.351, "Steel"),
    (4.851, 1.333, "Titanium"),
    (4.851, 1.306, "Recess"),
    (4.332, 1.259, "Recess"),
    (3.511, 1.24, "Recess"),
]
NOZZLE = [
    (3.49, 1.15, "Recess"),
    (4.297, 1.11, "Titanium"),
    (4.85, 1.063, "Titanium"),
    (5.227, 1.01, "Oxide"),
    (5.275, 1.004, "Titanium"),
    (5.652, 0.913, "Oxide"),
    (5.774, 0.88, "Steel"),
    (5.804, 0.865, "Recess"),
    (5.79, 0.817, "Recess"),
    (4.887, 0.807, "Recess"),
]


def fan(root, name, pos):
    x, y, z = pos
    hub = Mriya("Rotor_" + name, (x, y, z + 1.29))
    lathe(
        hub,
        pos,
        [
            (0.482, 0.008),
            (0.507, 0.09),
            (0.582, 0.158),
            (0.967, 0.302),
            (1.209, 0.352),
            (1.484, 0.393),
        ],
        "Oxide",
        36,
    )
    for i in range(33):
        rings = []
        for r, s, sw, angle in [
            (0.346, 1.239, 0.0, 0.129),
            (0.647, 1.218, -0.027, 0.152),
            (0.912, 1.187, -0.052, 0.196),
            (1.171, 1.164, -0.033, 0.219),
        ]:

            def point(t, d, r=r, angle=angle, sw=sw, s=s, i=i):
                a = TAU * i / 33 + sw + t * angle
                depth = t * (0.299 - r * 0.147) + 0.034 * sin(3.14 * t)
                return (x + cos(a) * r, y + sin(a) * r, z + s + depth + d)

            rings.append(
                [
                    point(t, d)
                    for t, d in [
                        (0, -0.003),
                        (0.42, -0.012),
                        (1, -0.003),
                        (1, 0.005),
                        (0.42, 0.009),
                        (0, 0.004),
                    ]
                ]
            )
        hub.loft(rings, "Titanium")
    hub.build(root)


def engine(part, pos):
    x, y, z = pos

    def uv(verts):
        right = sum(px - x for px, _, _ in verts) > 0
        return [
            (
                (d - z) / 5 if not right else 1 - (d - z) / 5,
                (0.25 if right else 0.75) + atan2(h - y, abs(px - x)) / 6.4,
            )
            for px, h, d in verts
        ]

    for profile in [DUCT, NOZZLE]:
        lathe(
            part,
            pos,
            [(a, b) for a, b, _ in profile],
            [c for _, _, c in profile[:-1]],
            56,
            mapper=uv,
        )
    part.tube((x, y, z + 1.561), (x, y, z + 3.64), 1.238, "Recess", 36)
    part.tube((x, y, z + 4.832), (x, y, z + 4.998), 0.835, "Recess", 32)
    lathe(
        part,
        pos,
        [
            (4.945, 0.486),
            (5.682, 0.405),
            (6.144, 0.297),
            (6.465, 0.189),
            (6.648, 0.082),
            (6.677, 0.011),
        ],
        "Titanium",
        32,
    )
    for i in range(15):
        a = i * TAU / 15
        part.tube(
            (x + cos(a) * 0.921, y + sin(a) * 0.921, z + 4.54),
            (x + cos(a) * 1.31, y + sin(a) * 1.31, z + 4.52),
            0.026,
            "Titanium",
            6,
        )
    part.ellipsoid((x, y - 1.547, z + 1.23), (0.079, 0.112, 0.322), "Fairing")
    part.box((x, y - 1.575, z + 2.344), (0.087, 0.06, 1.864), "Enamel", 0.01)


def pylon(part, pos):
    x, y, z = pos
    bottom = y + 1.34
    top = sample(WING, abs(x), 0.1, 1, 1)[1]
    sections = []
    for t, a, b, r in [
        (0, 0.669, 5.663, 0.392),
        (0.19, 0.857, 6.157, 0.411),
        (0.41, 2.061, 7.179, 0.338),
        (0.71, 3.927, 8.602, 0.299),
        (0.902, 4.572, 9.912, 0.327),
        (1, 5.285, 9.731, 0.215),
    ]:
        section = []
        for i in range(24):
            theta = i * TAU / 24
            s = a + (b - a) * (1 - cos(theta)) / 2
            section.append(
                (
                    x + r * sin(theta) * (0.971 + 0.37 * cos(theta)),
                    bottom + t * (top - bottom) - 0.219 * (s - a) / (b - a),
                    z + s,
                )
            )
        sections.append(section)
    part.loft(sections, "Enamel", reverse=True)
    part.ellipsoid((x, bottom + 0.075, z + 2.51), (0.58, 0.289, 2.119), "Enamel", 18, 12)


def engines(root):
    part = Mriya("D18T")
    for side, key in SIDES:
        for i, (x, y, z) in enumerate(STATIONS):
            pos = (x * side, y, z)
            pylon(part, pos)
            engine(part, pos)
            fan(root, f"{key}{i + 1}", pos)
    part.build(root)

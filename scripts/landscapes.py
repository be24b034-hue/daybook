"""Rebuild the twelve original, two-plate Daybook landscape prints."""
from pathlib import Path
import math
import random

ROOT = Path(__file__).resolve().parents[1] / "src/assets/art"
PRINTS = [
    ("today", "first-light", "meadow", "#e7d8b6", "#bb775c", "#586952"),
    ("today", "morning-tide", "water", "#dddac8", "#c48967", "#547170"),
    ("today", "orchard-ridge", "grove", "#e5dcc5", "#c39469", "#57684e"),
    ("progress", "high-pass", "ridge", "#ddd3ba", "#ae7562", "#546565"),
    ("progress", "switchbacks", "meadow", "#e9d9b8", "#b87f52", "#6a7155"),
    ("progress", "timberline", "grove", "#e0d4bc", "#bd8970", "#49635a"),
    ("insights", "moonwater", "water", "#c1c8bf", "#eee0b0", "#435861"),
    ("insights", "blue-summit", "ridge", "#c1c7c5", "#e5c591", "#4b5868"),
    ("insights", "winter-grove", "grove", "#cbd1c4", "#e4cba2", "#506462"),
    ("settings", "reed-bed", "meadow", "#e1d8c0", "#bc936d", "#65705b"),
    ("settings", "quiet-inlet", "water", "#d5d8c7", "#d0ab78", "#597270"),
    ("settings", "folded-hills", "ridge", "#dfd2bd", "#bd8e73", "#65665e"),
]


def print_landscape(index, name, terrain, paper, ochre, ink):
    rng = random.Random(810 + index)
    def path(d, attributes):
        return f'<path d="{d}" {attributes}/>'
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900"><title>{name.replace("-", " ").title()}</title>',
             '<defs><filter id="paper"><feTurbulence type="fractalNoise" baseFrequency=".72" numOctaves="3" stitchTiles="stitch"/></filter>',
             '<pattern id="screen" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".72" fill="currentColor"/></pattern></defs>',
             f'<rect width="600" height="900" fill="{paper}"/>']
    sx, sy = rng.randint(250, 352), rng.randint(240, 320)
    parts.append(f'<circle cx="{sx}" cy="{sy}" r="{rng.randint(40, 67)}" fill="{ochre}"/>')
    for layer in range(4):
        baseline = 385 + layer * 94
        amplitude = (105 if terrain == "ridge" else 46) / (1 + layer * .32)
        phase = rng.uniform(0, 6)
        points = [(x, round(baseline + amplitude * math.sin(x / 117 + phase) + amplitude * .45 * math.sin(x / 55 + phase))) for x in range(-10, 622, 12)]
        d = 'M' + ' L'.join(f'{x} {y}' for x, y in points) + ' V910 H-10Z'
        parts.append(path(d, f'fill="{ink}" opacity="{.24 + layer * .18:.2f}"'))
        if layer == 1:
            parts.append(path(d, 'fill="url(#screen)" opacity=".14"'))
    if terrain == "water":
        parts.append(f'<rect y="548" width="600" height="352" fill="{ink}"/>')
        for i in range(124):
            x,y=rng.randrange(600),rng.randrange(550,900)
            parts.append(path(f'M{x} {y} q12 -1 {rng.randrange(16,70)} 0',f'fill="none" stroke="{paper}" opacity=".35"'))
    elif terrain == "grove":
        for x in sorted(rng.sample(range(20,580),23)):
            y=rng.randint(590,745); h=rng.randint(32,89)
            parts.append(path(f'M{x} {y-h} l{-h//5} {h} h{h*2//5}Z', f'fill="{ink}"'))
    elif terrain == "meadow":
        for i in range(94):
            x,y=rng.randrange(600),rng.randrange(645,900); h=rng.randrange(10,32)
            parts.append(path(f'M{x} {y} q2 -9 8 -{h} m-3 8 l-4 -7',f'fill="none" stroke="{paper}" opacity=".48"'))
    else:
        for i in range(9):
            y=690+i*14
            parts.append(path(f'M-20 {y} C140 {y-94} 290 {y+48} 626 {y-27}',f'fill="none" stroke="{paper}" opacity=".27"'))
    parts.append('<rect width="100%" height="100%" filter="url(#paper)" opacity=".17"/></svg>')
    return '\n'.join(parts)


for index, (mood, name, terrain, paper, ochre, ink) in enumerate(PRINTS):
    (ROOT / mood / (name + ".svg")).write_text(print_landscape(index, name, terrain, paper, ochre, ink), encoding="utf-8")

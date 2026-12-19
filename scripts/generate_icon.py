"""Generates PopAI's branded PNG and multi-resolution Windows ICO icons."""
from math import hypot
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
BUILD_DIR = ROOT / "build"
BUILD_DIR.mkdir(parents=True, exist_ok=True)


def draw_sparkle(draw: ImageDraw.ImageDraw, cx: float, cy: float, outer_r: float, inner_r: float, fill):
    points = []
    # Smooth 4-point curved star via quadratic Bezier interpolation.
    tips = [
        (cx, cy - outer_r),
        (cx + outer_r, cy),
        (cx, cy + outer_r),
        (cx - outer_r, cy),
    ]
    inners = [
        (cx + inner_r, cy - inner_r),
        (cx + inner_r, cy + inner_r),
        (cx - inner_r, cy + inner_r),
        (cx - inner_r, cy - inner_r),
    ]
    steps = 16
    for i in range(4):
        p0 = tips[i]
        ctrl = inners[i]
        p2 = tips[(i + 1) % 4]
        for s in range(steps):
            t = s / steps
            x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * ctrl[0] + t ** 2 * p2[0]
            y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * ctrl[1] + t ** 2 * p2[1]
            points.append((x, y))
    draw.polygon(points, fill=fill)


def create_icon(size: int = 1024) -> Image.Image:
    # Base canvas with rounded squircle mask.
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    grad = Image.new("RGBA", (size, size), (0, 0, 0, 0))

    # Build smooth indigo -> electric blue -> subtle violet diagonal gradient.
    px = grad.load()
    for y in range(size):
        ny = y / (size - 1)
        for x in range(size):
            nx = x / (size - 1)
            t = 0.55 * nx + 0.45 * ny
            # #312e81 -> #6366f1 -> #8b5cf6
            if t < 0.5:
                u = t * 2
                r = int(49 + (99 - 49) * u)
                g = int(46 + (102 - 46) * u)
                b = int(129 + (241 - 129) * u)
            else:
                u = (t - 0.5) * 2
                r = int(99 + (139 - 99) * u)
                g = int(102 + (92 - 102) * u)
                b = int(241 + (246 - 241) * u)

            # Subtle radial top-left sheen for depth.
            d = hypot(nx - 0.28, ny - 0.22)
            glow = max(0.0, 1.0 - d * 1.45) * 42
            r = min(255, int(r + glow))
            g = min(255, int(g + glow))
            b = min(255, int(b + glow * 1.05))
            px[x, y] = (r, g, b, 255)

    pad = int(size * 0.04)
    radius = int(size * 0.23)
    mask = Image.new("L", (size, size), 0)
    mdraw = ImageDraw.Draw(mask)
    mdraw.rounded_rectangle([pad, pad, size - pad, size - pad], radius=radius, fill=255)
    img.paste(grad, (0, 0), mask)

    # Crisp faint inner border stroke clipped inside the squircle mask.
    border_layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    bdraw = ImageDraw.Draw(border_layer)
    bdraw.rounded_rectangle(
        [pad + 6, pad + 6, size - pad - 6, size - pad - 6],
        radius=radius - 5,
        outline=(255, 255, 255, 58),
        width=max(2, int(size * 0.011)),
    )
    img = Image.alpha_composite(img, border_layer)

    # Subtle dark chat-bubble backing shadow behind sparkle.
    shadow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(shadow)
    draw_sparkle(sdraw, size * 0.48, size * 0.525, size * 0.295, size * 0.072, (15, 23, 42, 70))
    img = Image.alpha_composite(img, shadow)

    # Primary white sparkle + tiny accent companion star.
    draw = ImageDraw.Draw(img)
    draw_sparkle(draw, size * 0.48, size * 0.51, size * 0.29, size * 0.068, (255, 255, 255, 255))
    draw_sparkle(draw, size * 0.72, size * 0.29, size * 0.095, size * 0.025, (224, 231, 255, 245))

    return img


if __name__ == "__main__":
    master = create_icon(1024)
    png_out = BUILD_DIR / "icon.png"
    master.resize((512, 512), Image.Resampling.LANCZOS).save(png_out, format="PNG")

    ico_out = BUILD_DIR / "icon.ico"
    sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    master.save(ico_out, format="ICO", sizes=sizes)
    print(f"Generated {png_out} and {ico_out}")

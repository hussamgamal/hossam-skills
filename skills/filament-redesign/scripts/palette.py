#!/usr/bin/env python3
"""Turn a brand colour + accent into Filament palettes, CSS tokens and contrast checks.

    python palette.py --brand "#0F5257" --accent "#E07A3F"
"""
import argparse
import colorsys

STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
LIGHTNESS = [0.96, 0.91, 0.82, 0.69, 0.55, 0.44, 0.33, 0.26, 0.21, 0.16, 0.11]


def parse(value):
    value = value.lstrip('#')
    return tuple(int(value[i:i + 2], 16) / 255 for i in (0, 2, 4))


def to_hex(rgb):
    return '#' + ''.join(f'{round(max(0, min(1, c)) * 255):02x}' for c in rgb)


def shade(rgb, lightness, saturation=None):
    h, _, s = colorsys.rgb_to_hls(*rgb)
    return to_hex(colorsys.hls_to_rgb(h, lightness, s if saturation is None else saturation))


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def anchored(rgb):
    """Palette that contains the exact brand colour at the step nearest its lightness (500-800)."""
    lightness = colorsys.rgb_to_hls(*rgb)[1]
    anchor = min(range(5, 9), key=lambda i: abs(LIGHTNESS[i] - lightness))
    white, black = (1, 1, 1), parse('#050a10')
    out = []
    for i in range(len(STEPS)):
        if i < anchor:
            t = (LIGHTNESS[i] - lightness) / (1 - lightness) if lightness < LIGHTNESS[i] else 0.06 * (anchor - i)
            out.append(to_hex(mix(rgb, white, min(0.95, max(0.06 * (anchor - i), t)))))
        elif i == anchor:
            out.append(to_hex(rgb))
        else:
            out.append(to_hex(mix(rgb, black, (i - anchor) / (len(STEPS) - anchor) * 0.75)))
    return out


def tinted_gray(rgb):
    saturation = [0.40, 0.36, 0.30, 0.24, 0.18, 0.20, 0.26, 0.34, 0.45, 0.52, 0.55]
    light = [0.97, 0.93, 0.86, 0.73, 0.55, 0.45, 0.34, 0.24, 0.17, 0.12, 0.08]
    own = colorsys.rgb_to_hls(*rgb)[2]
    return [shade(rgb, l, min(s, own)) for l, s in zip(light, saturation)]


def luminance(value):
    def channel(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (channel(c) for c in parse(value))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    high, low = sorted((luminance(a), luminance(b)), reverse=True)
    return (high + 0.05) / (low + 0.05)


def php(name, colours):
    pairs = ', '.join(f"{step} => '{c}'" for step, c in zip(STEPS, colours))
    return f"    '{name}' => [{pairs}],"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--brand', required=True)
    parser.add_argument('--accent', required=True)
    args = parser.parse_args()

    brand, accent = parse(args.brand), parse(args.accent)
    primary, gray = anchored(brand), tinted_gray(brand)

    # Light brands: darken 600-950 until white button text is readable (the exact brand stays above).
    black = parse('#050a10')
    while contrast('#ffffff', primary[6]) < 4.5:
        primary[6:] = [to_hex(mix(parse(c), black, 0.04)) for c in primary[6:]]

    # Surfaces and headings need a shade that carries white text.
    surface = to_hex(brand)
    while contrast('#ffffff', surface) < 4.5 or contrast(surface, gray[0]) < 4.5:
        surface = to_hex(mix(parse(surface), black, 0.04))

    print('// ->colors([')
    print(php('primary', primary))
    print(php('gray', gray))
    print(f"    'warning' => Color::hex('{to_hex(accent)}'),")
    print('// ])\n')

    deep, mid = primary[10], shade(brand, min(0.19, colorsys.rgb_to_hls(*brand)[1]))
    tokens = {
        '--brand': surface,
        '--brand-deep': deep,
        '--brand-mid': mid,
        '--accent': to_hex(accent),
        '--accent-light': shade(accent, 0.75),
        '--bg-light': gray[0],
        '--bg-dark': gray[10],
        '--surface-dark': gray[9],
        '--line-light': gray[2],
    }
    print('/* token block for theme.css */')
    print(':root {')
    for key, value in tokens.items():
        print(f'    {key}: {value};')
    print('}\n')

    checks = [
        ('white text on primary-600 (buttons)', '#ffffff', primary[6], 4.5),
        ('white text on sidebar mid', '#ffffff', mid, 4.5),
        ('accent-light on sidebar mid (group labels)', tokens['--accent-light'], mid, 4.5),
        ('dark text on accent (badges)', deep, to_hex(accent), 4.5),
        ('brand heading on light background', surface, gray[0], 4.5),
    ]
    for label, fg, bg, needed in checks:
        ratio = contrast(fg, bg)
        print(f"{'OK  ' if ratio >= needed else 'FAIL'} {ratio:5.2f}  {label}")


if __name__ == '__main__':
    main()

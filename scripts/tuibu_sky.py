#!/usr/bin/env python3
"""《推步》星空彩蛋数据生成器（零依赖）。

用途：把 J2000 恒星表按 IAU-1976 岁差旋到崇祯年间，再按北京古观星台
(39.90611N, 116.42806E) 的地方恒星时算地平坐标（方位角自北向东、高度角）。
输出：Markdown 表 + JSON，供 docs/推步-崇祯星空与彩蛋设计.md 与原型引用。

计算方法：
  1) Julian Date（公历）
  2) IAU-1976 岁差矩阵（Meeus Astronomical Algorithms 式 21.4）
  3) GMST（Meeus 式 12.4）+ 东经 -> LST
  4) 赤道坐标 -> 地平坐标（标准球面三角）
  5) 低精度太阳位置（Meeus ch.25）判晨昏，确认观测时段为夜
精度口径：肉眼可见性级别（度），不用于历法推步；岁差/自行误差 << 1°。
"""
import json
import math

D2R = math.pi / 180
R2D = 180 / math.pi


def jd(y, mo, d, ut_hours):
    """公历 -> Julian Date（ut_hours 为世界时小数小时）"""
    if mo <= 2:
        y -= 1
        mo += 12
    a = y // 100
    b = 2 - a + a // 4
    day = d + ut_hours / 24
    return int(365.25 * (y + 4716)) + int(30.6001 * (mo + 1)) + day + b - 1524.5


def precess(ra_deg, dec_deg, jd_target):
    """J2000 赤道坐标 -> 目标历元赤道坐标（IAU-1976）"""
    T = (jd_target - 2451545.0) / 36525.0
    sec = D2R / 3600
    zeta = (2306.2181 * T + 0.30188 * T**2 + 0.017998 * T**3) * sec
    z = (2306.2181 * T + 1.09468 * T**2 + 0.018203 * T**3) * sec
    theta = (2004.3109 * T - 0.42665 * T**2 - 0.041833 * T**3) * sec
    cz, sz = math.cos(zeta), math.sin(zeta)
    czz, szz = math.cos(z), math.sin(z)
    ct, st = math.cos(theta), math.sin(theta)
    A = [
        [cz * ct * czz - sz * szz, cz * ct * szz + sz * czz, cz * st],
        [-sz * ct * czz - cz * szz, -sz * ct * szz + cz * czz, -sz * st],
        [-st * czz, -st * szz, ct],
    ]
    # Meeus 式 21.4 的矩阵按「目标历元 -> J2000」书写；这里需要 J2000 -> 目标历元，故转置。
    A = [[A[j][i] for j in range(3)] for i in range(3)]
    a = math.cos(dec_deg * D2R) * math.cos(ra_deg * D2R)
    b = math.cos(dec_deg * D2R) * math.sin(ra_deg * D2R)
    c = math.sin(dec_deg * D2R)
    x = A[0][0] * a + A[0][1] * b + A[0][2] * c
    y = A[1][0] * a + A[1][1] * b + A[1][2] * c
    zz = A[2][0] * a + A[2][1] * b + A[2][2] * c
    return (math.atan2(y, x) * R2D) % 360, math.asin(zz) * R2D


def gmst(j):
    T = (j - 2451545.0) / 36525.0
    s = 67310.54841 + (876600 * 3600 + 8640184.812866) * T + 0.093104 * T**2 - 6.2e-6 * T**3
    return (s % 86400) / 240.0  # degrees


def altaz(ra, dec, lst, lat):
    H = (lst - ra) * D2R
    d, p = dec * D2R, lat * D2R
    sin_alt = math.sin(d) * math.sin(p) + math.cos(d) * math.cos(p) * math.cos(H)
    alt = math.asin(max(-1, min(1, sin_alt))) * R2D
    az = math.atan2(-math.cos(d) * math.sin(H), math.sin(d) * math.cos(p) - math.cos(d) * math.sin(p) * math.cos(H)) * R2D
    return alt, az % 360


def sun_altaz(j, lat, lon):
    """低精度太阳坐标（Meeus ch.25），用于确认是否天文夜"""
    n = j - 2451545.0
    L = (280.460 + 0.9856474 * n) % 360
    g = (357.528 + 0.9856003 * n) % 360
    lam = L + 1.915 * math.sin(g * D2R) + 0.020 * math.sin(2 * g * D2R)
    eps = 23.439 - 0.0000004 * n
    ra = math.atan2(math.cos(eps * D2R) * math.sin(lam * D2R), math.cos(lam * D2R)) * R2D
    dec = math.asin(math.sin(eps * D2R) * math.sin(lam * D2R)) * R2D
    return altaz(ra % 360, dec, gmst(j) + lon, lat)


# J2000 星表：RA(h m s) / Dec(d m s) / 视星等 / 中国星官
STARS = [
    ("北斗一·天枢", "Dubhe",    (11, 3, 43.7),  (61, 45, 3),   1.79, "北斗"),
    ("北斗二·天璇", "Merak",    (11, 1, 50.5),  (56, 22, 57),  2.37, "北斗"),
    ("北斗三·天玑", "Phecda",   (11, 53, 49.8), (53, 41, 41),  2.44, "北斗"),
    ("北斗四·天权", "Megrez",   (12, 15, 25.6), (57, 1, 57),   3.31, "北斗"),
    ("北斗五·玉衡", "Alioth",   (12, 54, 1.7),  (55, 57, 35),  1.77, "北斗"),
    ("北斗六·开阳", "Mizar",    (13, 23, 55.5), (54, 55, 31),  2.23, "北斗"),
    ("北斗七·摇光", "Alkaid",   (13, 47, 32.4), (49, 18, 48),  1.85, "北斗"),
    ("北极星·勾陈一", "Polaris", (2, 31, 49.1),  (89, 15, 51),  1.98, "北极"),
    ("织女一", "Vega",          (18, 36, 56.3), (38, 47, 1),   0.03, "织女"),
    ("河鼓二·牛郎", "Altair",   (19, 50, 47.0), (8, 52, 6),    0.77, "牛郎"),
    ("天津四", "Deneb",         (20, 41, 25.9), (45, 16, 49),  1.25, "天津"),
    ("五车二", "Capella",       (5, 16, 41.4),  (45, 59, 53),  0.08, "五车"),
    ("大角", "Arcturus",        (14, 15, 39.7), (19, 10, 57),  -0.05, "大角"),
    ("角宿一", "Spica",         (13, 25, 11.6), (-11, 9, 41),  0.97, "角宿"),
    ("轩辕十四", "Regulus",     (10, 8, 22.3),  (11, 58, 2),   1.35, "轩辕"),
    ("心宿二·大火", "Antares",  (16, 29, 24.5), (-26, 25, 55), 1.06, "心宿"),
    ("天狼", "Sirius",          (6, 45, 8.9),   (-16, 42, 58), -1.46, "天狼"),
    ("昴宿六", "Alcyone",       (3, 47, 24.0),  (24, 6, 18),   2.87, "昴宿"),
]

LAT, LON = 39.90611, 116.42806  # 北京古观象台

SCENES = [
    ("第一幕夜", 1629, 6, 21, 21.0),
    ("第二幕夜", 1631, 10, 25, 21.0),
    ("第三幕夜", 1634, 3, 29, 21.0),
    ("参照·今夜", 2026, 12, 3, 21.0),
]


def ra_deg(hms):
    h, m, s = hms
    return (h + m / 60 + s / 3600) * 15


def dec_deg(dms):
    d, m, s = dms
    return d + m / 60 + s / 3600


def main():
    out = {}
    md = []
    for name, y, mo, d, local_h in SCENES:
        ut = local_h - LON / 15
        j = jd(y, mo, d, ut)
        lst = (gmst(j) + LON) % 360
        sun_alt, sun_az = sun_altaz(j, LAT, LON)
        rows = []
        for cn, en, ra, dec, mag, guan in STARS:
            r, dd = precess(ra_deg(ra), dec_deg(dec), j)
            alt, az = altaz(r, dd, lst, LAT)
            rows.append(dict(name=cn, en=en, guan=guan, mag=mag,
                             ra=round(r, 3), dec=round(dd, 3),
                             alt=round(alt, 2), az=round(az, 2),
                             visible=alt > 0))
        out[name] = dict(date=f"{y}-{mo:02d}-{d:02d} {int(local_h):02d}:00 地方平时",
                         jd=round(j, 5), lst=round(lst, 3),
                         sun_alt=round(sun_alt, 2), stars=rows)
        md.append(f"\n### {name} · {y}-{mo:02d}-{d:02d} 21:00 地方平时")
        md.append(f"\n- 儒略日 JD {j:.5f}；本地恒星时 LST {lst:.2f}°；太阳高度 {sun_alt:.1f}°（{'夜' if sun_alt < -18 else '非天文夜'}）")
        md.append("\n| 星官 | 西名 | 星等 | 赤经° | 赤纬° | 高度° | 方位° | 可见 |")
        md.append("|---|---|---:|---:|---:|---:|---:|:---:|")
        for r in rows:
            md.append(f"| {r['name']} | {r['en']} | {r['mag']:.2f} | {r['ra']:.2f} | {r['dec']:.2f} | {r['alt']:.2f} | {r['az']:.2f} | {'✓' if r['visible'] else '—'} |")
    print("\n".join(md))
    print("\n=== JSON ===")
    print(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()

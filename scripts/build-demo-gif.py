import os
from PIL import Image, ImageDraw, ImageFont

SLIDES = [
    ("screenshots/phase3/landing-hero-1440.png", "01 / 08  —  Editorial Hero & Animated Traceability Schematic"),
    ("screenshots/phase3/consumer-1440.png", "02 / 08  —  Consumer Workspace: Registered Devices & Custody Feed"),
    ("screenshots/phase3/collector-1440.png", "03 / 08  —  Collector Hub: Dispatch Table & Operational Strip"),
    ("screenshots/phase4/transporter-1440.png", "04 / 08  —  Transporter Fleet: Inter-Facility Manifests"),
    ("screenshots/phase4/recycler-1440.png", "05 / 08  —  Recycler Plant: Queue Strip & Mass-Balanced Yields"),
    ("screenshots/phase4/authority-1440.png", "06 / 08  —  Authority Desk: Complaint Investigations"),
    ("screenshots/phase4/admin-1440.png", "07 / 08  —  Admin Console: Live On-Chain Receipt Verification"),
    ("screenshots/phase2/certificate-desktop.png", "08 / 08  —  Print-to-PDF Certificate & Zero-PII QR Passport"),
]

TARGET_W, TARGET_H = 960, 600
BAR_H = 44
OUT_PATH = "assets/readme/demo-walkthrough.gif"
os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)

try:
    font = ImageFont.truetype("C:/Windows/Fonts/segoeuib.ttf", 17)
    font_sm = ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", 13)
except Exception:
    font = ImageFont.load_default()
    font_sm = font

frames = []
for path, caption in SLIDES:
    if not os.path.exists(path):
        continue
    img = Image.open(path).convert("RGB")
    # Crop top portion preserving aspect ratio before resizing
    w, h = img.size
    desired_ratio = TARGET_W / (TARGET_H - BAR_H)
    crop_h = min(h, int(w / desired_ratio))
    if path.endswith("certificate-desktop.png"):
        top = max(0, (h - crop_h) // 2 + 120)
        if top + crop_h > h:
            top = h - crop_h
        img = img.crop((0, top, w, top + crop_h))
    else:
        img = img.crop((0, 0, w, crop_h))
    img = img.resize((TARGET_W, TARGET_H - BAR_H), Image.Resampling.LANCZOS)

    canvas = Image.new("RGB", (TARGET_W, TARGET_H), (22, 78, 87))
    draw = ImageDraw.Draw(canvas)
    draw.rectangle([0, 0, TARGET_W, BAR_H], fill=(22, 78, 87))
    draw.line([(0, BAR_H - 1), (TARGET_W, BAR_H - 1)], fill=(8, 127, 140), width=2)
    draw.text((20, 11), caption, fill=(241, 240, 235), font=font)
    draw.text((TARGET_W - 132, 13), "E-Waste Trace", fill=(137, 208, 215), font=font_sm)
    canvas.paste(img, (0, BAR_H))

    # Quantize to 128-color adaptive palette for crisp text + small file size
    pal = canvas.convert("P", palette=Image.Palette.ADAPTIVE, colors=128)
    frames.append(pal)

frames[0].save(
    OUT_PATH,
    save_all=True,
    append_images=frames[1:],
    duration=1900,
    loop=0,
    optimize=True,
)
size_mb = os.path.getsize(OUT_PATH) / (1024 * 1024)
print(f"GIF_SAVED: {OUT_PATH} ({len(frames)} frames, {TARGET_W}x{TARGET_H}, {size_mb:.2f} MB)")

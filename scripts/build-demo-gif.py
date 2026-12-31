import os
from PIL import Image, ImageDraw, ImageFont

SLIDES = [
    ("docs/screenshots/01-landing/01-hero.png", "01 / 12  —  Editorial Hero & Animated Traceability Schematic"),
    ("docs/screenshots/02-auth-demo/03-demo-portal.png", "02 / 12  —  Isolated 6-Role Interactive Demo Portal"),
    ("docs/screenshots/03-consumer/01-dashboard.png", "03 / 12  —  Consumer Workspace & Custody Activity"),
    ("docs/screenshots/03-consumer/02-register-device.png", "04 / 12  —  Register Electronic Device"),
    ("docs/screenshots/02-auth-demo/04-quick-guide-modal.png", "05 / 12  —  Quick Guide & Blockchain Proof Legend"),
    ("docs/screenshots/04-collector/01-dashboard.png", "06 / 12  —  Collector Hub: Dispatch & Handover Queue"),
    ("docs/screenshots/05-transporter/01-dashboard.png", "07 / 12  —  Transporter Fleet: Inter-Facility Manifests"),
    ("docs/screenshots/06-recycler/01-dashboard.png", "08 / 12  —  Recycler Plant: Inspection & Recovery Yields"),
    ("docs/screenshots/07-authority/01-investigations.png", "09 / 12  —  Authority Desk: Complaint Investigations"),
    ("docs/screenshots/08-admin/01-blockchain-proofs.png", "10 / 12  —  Admin Console: Live On-Chain Receipt Audit"),
    ("docs/screenshots/09-passports-verification/02-public-passport.png", "11 / 12  —  Zero-PII Public QR Device Passport"),
    ("docs/screenshots/09-passports-verification/04-certificate-view.png", "12 / 12  —  Print-to-PDF Operational Certificate"),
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
        print(f"MISSING_SLIDE: {path}")
        continue
    img = Image.open(path).convert("RGB")
    w, h = img.size
    desired_ratio = TARGET_W / (TARGET_H - BAR_H)
    crop_h = min(h, int(w / desired_ratio))
    img = img.crop((0, 0, w, crop_h))
    img = img.resize((TARGET_W, TARGET_H - BAR_H), Image.Resampling.LANCZOS)

    canvas = Image.new("RGB", (TARGET_W, TARGET_H), (22, 78, 87))
    draw = ImageDraw.Draw(canvas)
    draw.rectangle([0, 0, TARGET_W, BAR_H], fill=(22, 78, 87))
    draw.line([(0, BAR_H - 1), (TARGET_W, BAR_H - 1)], fill=(8, 127, 140), width=2)
    draw.text((20, 11), caption, fill=(241, 240, 235), font=font)
    draw.text((TARGET_W - 132, 13), "E-Waste Trace", fill=(137, 208, 215), font=font_sm)
    canvas.paste(img, (0, BAR_H))

    pal = canvas.convert("P", palette=Image.Palette.ADAPTIVE, colors=96)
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

from reportlab.lib.pagesizes import A4, landscape
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor, white
from reportlab.pdfbase.pdfmetrics import stringWidth

W, H = landscape(A4)
c = canvas.Canvas("/mnt/user-data/outputs/wasla_schema_map.pdf", pagesize=landscape(A4))
c.setTitle("Wasla - Database Schema Map")

ROW, HEAD = 14, 22
TEAL = ("#E1F5EE", "#0F6E56", "#085041")
PURPLE = ("#EEEDFE", "#534AB7", "#3C3489")
GRAY = ("#F1EFE8", "#5F5E5A", "#444441")

def table(x, top, w, title, rows, col):
    fill, stroke, dark = map(HexColor, col)
    h = HEAD + ROW * len(rows)
    c.setFillColor(white); c.setStrokeColor(stroke); c.setLineWidth(1)
    c.roundRect(x, top - h, w, h, 6, fill=1, stroke=1)
    c.setFillColor(fill)
    c.roundRect(x, top - HEAD, w, HEAD, 6, fill=1, stroke=0)
    c.rect(x, top - HEAD, w, 8, fill=1, stroke=0)
    c.setStrokeColor(stroke); c.line(x, top - HEAD, x + w, top - HEAD)
    c.setFillColor(dark); c.setFont("Helvetica-Bold", 10)
    c.drawString(x + 8, top - 15, title)
    y = top - HEAD - 10
    for name, typ, tag in rows:
        c.setFillColor(HexColor("#2C2C2A")); c.setFont("Helvetica", 8.5)
        c.drawString(x + 8, y, name)
        if tag:
            c.setFillColor(stroke); c.setFont("Helvetica-Bold", 7)
            c.drawString(x + w - 62, y, tag)
        c.setFillColor(HexColor("#888780")); c.setFont("Helvetica", 7.5)
        c.drawRightString(x + w - 8, y, typ)
        y -= ROW
    return h

def line(pts, label=None, lx=0, ly=0, color="#727272"):
    c.setStrokeColor(HexColor(color)); c.setLineWidth(1.2)
    p = c.beginPath(); p.moveTo(*pts[0])
    for q in pts[1:]: p.lineTo(*q)
    c.drawPath(p, stroke=1, fill=0)
    if label:
        c.setFillColor(HexColor("#444441")); c.setFont("Helvetica-Oblique", 8)
        c.drawString(lx, ly, label)

# title
c.setFillColor(HexColor("#26215C")); c.setFont("Helvetica-Bold", 18)
c.drawString(40, H - 40, "Wasla - Database Schema Map")
c.setFillColor(HexColor("#5F5E5A")); c.setFont("Helvetica", 9.5)
c.drawString(40, H - 56, "Supabase / PostgreSQL  |  Task W1-T3-A  |  5 tables + auth.users")

# relationships first (under tables)
line([(190, 482), (270, 482)], "has one (1:1)", 198, 488)
line([(460, 470), (600, 470)], "writes (1:N)", 498, 476)
line([(330, 264), (330, 215)], "user_one", 335, 244)
line([(400, 264), (400, 215)], "user_two", 405, 244)
line([(460, 300), (600, 300)], "sends (1:N)", 498, 306)
line([(460, 170), (695, 170), (695, 238)], "contains (1:N)", 520, 176)

# tables
table(40, 500, 150, "auth.users", [("id", "uuid", "PK")], GRAY)
table(270, 510, 190, "profiles", [
    ("id", "uuid", "PK, FK"), ("full_name", "text", ""), ("avatar_url", "text", ""),
    ("user_type", "text", ""), ("bio", "text", ""), ("governorate", "text", ""),
    ("city", "text", ""), ("university", "text", ""), ("faculty", "text", ""),
    ("phone", "text", ""), ("startup_name", "text", ""), ("startup_description", "text", ""),
    ("startup_stage", "text", ""), ("portfolio_url", "text", ""),
    ("is_open_to_work", "boolean", ""), ("created_at", "timestamptz", "")], PURPLE)
table(600, 510, 190, "posts", [
    ("id", "uuid", "PK"), ("author_id", "uuid", "FK"), ("title", "text", ""),
    ("content", "text", ""), ("category", "text", ""), ("tags", "text[]", ""),
    ("image_url", "text", ""), ("created_at", "timestamptz", "")], TEAL)
table(600, 330, 190, "messages", [
    ("id", "uuid", "PK"), ("conversation_id", "uuid", "FK"), ("sender_id", "uuid", "FK"),
    ("content", "text", ""), ("created_at", "timestamptz", "")], TEAL)
table(270, 215, 190, "conversations", [
    ("id", "uuid", "PK"), ("user_one", "uuid", "FK"), ("user_two", "uuid", "FK"),
    ("created_at", "timestamptz", "")], TEAL)
table(40, 330, 170, "ecosystem_directory", [
    ("id", "uuid", "PK"), ("name", "text", ""), ("type", "text", ""),
    ("description", "text", ""), ("website", "text", ""), ("created_at", "timestamptz", "")], GRAY)
c.setFillColor(HexColor("#888780")); c.setFont("Helvetica-Oblique", 8)
c.drawString(40, 215, "Standalone table (not linked to users)")

# legend
c.setFillColor(HexColor("#444441")); c.setFont("Helvetica-Bold", 8.5)
c.drawString(40, 70, "Legend")
c.setFont("Helvetica", 8.5)
c.drawString(40, 56, "PK = primary key    FK = foreign key    1:1 = one to one    1:N = one to many")
c.drawString(40, 43, "profiles.id is linked to auth.users.id, so each signed-up user gets exactly one profile.")
c.save()

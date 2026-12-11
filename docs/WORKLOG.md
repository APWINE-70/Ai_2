# Worklog — โปรเจกต์วิเคราะห์ข้อมูลยอดขาย NR Mart ปี 2024

## 2026-12-10
### Step 1: เชื่อมต่อ GitHub, ตั้งค่า Rule และถอดความโจทย์
- เชื่อมต่อ `https://github.com/APWINE-70/Ai_2.git` เข้ากับ `C:\Users\Surface\Documents\Ai_2Fop`
- สร้าง `GEMINI.md` เพื่อบังคับให้บันทึกทุกการทำงานลง `.md`
- ถอดความ `โจทย์_NR_Mart.pdf` เป็น `docs/โจทย์_NR_Mart.md`
- คัดลอกไฟล์ข้อมูลดิบ 5 ไฟล์ไปยัง `data/raw/` โดยไม่แก้ไขต้นฉบับ

### Step 2: Data Preparation, 4D Quality Audit & Unit Tests
- สร้างและรัน `scripts/01_prepare_data.py` (Dual-Reporting + Flagging)
- ผลลัพธ์: `orders` 6,989 → 6,921 แถว (ตัดซ้ำ 68, แปลง พ.ศ. 1,035, แก้ส่วนลดทศนิยม 100), `order_items` 21,052 → Cleaned Core 20,895 แถว (Product FK Match 99.83%)
- รัน `tests/test_data_invariants.py` ผ่าน 4/4 tests
- บันทึก `docs/data_dictionary.md` และ `docs/data_quality_report.md`

### Step 3: Statistical EDA & Pre-aggregation
- สร้างและรัน `scripts/02_eda_and_aggregate.py`
- สรุปสถิติเชิงพรรณนา Raw vs Cleaned Core, Pearson Correlation (`floor_area_sqm vs sales r=+0.9527`, `discount vs margin r=-0.5591`) และคำตอบผู้บริหาร 5 ข้อใน `docs/eda_insights.md`
- สร้าง `web/src/data/dashboard_data.json` (436.1 KB) และคัดลอก cleaned CSVs ไปที่ `web/public/downloads/`

### Step 4 & 5: Web Dashboard, Infographic & Presentation Slides
- สร้าง Next.js Static Export Dashboard (`web/`) พร้อม 1-Click Demo Login, 4 แท็บหลัก, ตัวกรอง 4 มิติ, ค้นหา, Export CSV, ปุ่มสลับ Cleaned/Raw, สถานะ Loading/Empty/Error และ `What -> So What -> Now What`
- สร้าง `deliverables/infographic.html` → `deliverables/infographic.pdf` (1 หน้า)
- สร้าง `deliverables/slides.html` → `deliverables/slides.pdf` (7 สไลด์ 16:9)
- บันทึกบทพูด 10 นาทีและ Q&A ใน `docs/presentation_script_qa.md`

### Step 7: ถอดความเกณฑ์กติกา `ปวช. AI.pdf` (15 หน้า) เป็น `.md`
- อ่านและถอดความ `C:\adisak\ปวช. AI.pdf` ทั้ง 15 หน้า (ข้อ 1–6 และ Rubric Score Table 3.5.1–3.5.8) ลงใน `docs/ปวช._AI.md` ครบถ้วนตรงตามต้นฉบับ

### Step 8: อัปเกรดระบบและแดชบอร์ดให้ครบเกณฑ์ 100/100 ตาม `ปวช._AI.md`
- อัปเกรด `scripts/01_prepare_data.py`: แปลงหน่วย `products.size` (`kg`→`g`, `L`→`ml`), แทนค่าว่าง `customer_id` ด้วย `Non-Member`, คำนวณ `%missing/column` และสร้าง `data/sample/*_sample.csv` (ผ่าน `test_data_invariants.py` 5/5 tests)
- อัปเกรด `scripts/02_eda_and_aggregate.py`: เพิ่ม Histogram 2 ตัวแปร (`net_amount`, `qty`), Correlation Matrix, Scatter Sample และ Stratified Facet (`เพศ × ช่วงอายุ`)
- อัปเกรด `web/src/app/page.tsx`: เพิ่ม Breadcrumb Navigation, Live Performance Telemetry (`TTI` & `Filter ms`), แท็บที่ 4 (Histogram, Boxplot Quantiles, Correlation Matrix & Scatter, เพศ×ช่วงอายุ), กราฟ Missing Pattern, ตาราง Data Dictionary และปุ่มพิมพ์/PDF
- บันทึก `docs/performance_benchmark.md`

### Step 9: Deploy ขึ้น Vercel Production
- **Production URL:** https://out-xi-black.vercel.app
- **Deployment URL:** https://out-iuo4dp6rq-nrt6.vercel.app
- **Inspector URL:** https://vercel.com/nrt6/out/8X994CribwTuaKPPTzuUbMEj92ec
- **บัญชีทดสอบบนเว็บ:** `judge@nrmart.th` / `nrmart2024` (มีปุ่ม 1-Click Auto-Fill)
- **หมายเหตุ:** โปรเจกต์เปิด `vercel_authentication` อยู่ — หากต้องการให้กรรมการเข้าได้โดยไม่ต้องล็อกอินบัญชี Vercel ให้ปิดได้ที่ `Project Settings → Deployment Protection`

### Step 10: ตั้งค่า Vercel Agent Setup (`get-started.md`)
- **CLI:** Vercel CLI `67.0.0`, authenticated as `apwine-70`
- **Guidance:** `vercel-plugin` (global/user scope)
- **MCP:** Connected to `https://mcp.vercel.com` via `vercel-plugin/mcp_config.json` (`list_teams` ผ่าน — team `NRT` / `nrt6`)

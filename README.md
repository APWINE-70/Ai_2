# Ai_2 — วิเคราะห์ข้อมูลยอดขาย NR Mart ปี 2024

ชุดผลงานการแข่งขันทักษะการวิเคราะห์ข้อมูล ระดับ ปวช. (รายการที่ 59)

- **GitHub Repository:** https://github.com/APWINE-70/Ai_2.git
- **Local Directory:** `C:\Users\Surface\Documents\Ai_2Fop`
- **Default Branch:** `main`

## โครงสร้างเอกสารและไฟล์สำคัญ (`.md` & Deliverables)
- **กติกาโปรเจกต์:** [GEMINI.md](./GEMINI.md)
- **โจทย์ต้นฉบับ (ถอดความจาก PDF):** [docs/โจทย์_NR_Mart.md](./docs/โจทย์_NR_Mart.md)
- **บันทึกการทำงาน:** [docs/WORKLOG.md](./docs/WORKLOG.md)
- **Data Dictionary:** [docs/data_dictionary.md](./docs/data_dictionary.md)
- **รายงานคุณภาพข้อมูล 4 มิติ:** [docs/data_quality_report.md](./docs/data_quality_report.md)
- **สรุปผล EDA และคำตอบผู้บริหาร 5 ข้อ:** [docs/eda_insights.md](./docs/eda_insights.md)
- **บทพูดนำเสนอ 10 นาที & Q&A:** [docs/presentation_script_qa.md](./docs/presentation_script_qa.md)
- **สคริปต์ประมวลผล:** `scripts/01_prepare_data.py`, `scripts/02_eda_and_aggregate.py`
- **Unit Tests:** `tests/test_data_invariants.py`
- **เว็บแดชบอร์ด (Next.js Static Export):** `web/` (build output: `web/out/`)
- **อินโฟกราฟิก & สไลด์:** `deliverables/infographic.pdf`, `deliverables/slides.pdf`

## วิธีรันและตรวจสอบ
```powershell
# 1. เตรียมข้อมูลและทดสอบความถูกต้อง
python scripts/01_prepare_data.py
python -m unittest discover -s tests -v
python scripts/02_eda_and_aggregate.py

# 2. Build เว็บไซต์แบบ Static Export (Windows)
cd web
cmd /c npm run build

# 3. รันเว็บแบบออฟไลน์
.\run_local.bat
```

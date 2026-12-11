# หลักฐานการวัดประสิทธิภาพ (Performance Benchmark — ข้อ 3.5.6)

## 1. สถาปัตยกรรมที่รองรับความเร็ว (Pre-Aggregated Static Architecture)
- **Pre-aggregation ใน Python (`scripts/02_eda_and_aggregate.py`):** ประมวลผลข้อมูลรายการขาย `21,052` แถวล่วงหน้าเป็น Cube 4 มิติ (`2,738` แถว) เก็บใน `web/src/data/dashboard_data.json` ขนาด **`450.7 KB`** (ต่ำกว่าเพดาน `500 KB`)
- **Static Export (`next.config.mjs: output: "export"`):** Build เป็นไฟล์ HTML/JS/CSS แบบ Static ทำให้โหลดครั้งแรกได้ทันทีโดยไม่ต้องรอ Query ฐานข้อมูลฝั่ง Server
- **Full Dataset Offloading:** แยกไฟล์ CSV ฉบับเต็มไปไว้ที่ `web/public/downloads/` เพื่อไม่ให้กระทบขนาด Bundle หลัก

## 2. การวัดผลบนเบราว์เซอร์ (Live Performance Telemetry)
- แดชบอร์ดแสดงค่า **TTI (Time to Interactive)** และ **Filter Interaction Latency (`ms`)** แบบเรียลไทม์ที่มุมบนขวาของ Navbar โดยใช้ `performance.now()`
- การกรองข้อมูล 4 มิติในหน่วยความจำ (`useMemo`) ใช้เวลา `< 2 ms` ทำให้การสลับแท็บ, สลับ `Cleaned Core / Raw`, และกรองข้อมูลตอบสนองได้ทันทีไม่ค้าง

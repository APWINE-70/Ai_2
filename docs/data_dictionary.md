# Data Dictionary — NR Mart ปี 2024

เอกสารอธิบายโครงสร้างข้อมูล ชนิดข้อมูล หน่วย และคอลัมน์ที่สร้างเพิ่มเติมจากการทำความสะอาดข้อมูล (`data/cleaned/`)

---

## 1. `branches.csv` (สาขา — 5 แถว)
| คอลัมน์ | ชนิดข้อมูล | หน่วย / รูปแบบ | คำอธิบาย |
| :--- | :--- | :--- | :--- |
| `branch_code` | String (PK) | รหัสสาขา (`B01`–`B05`) | รหัสอ้างอิงสาขา |
| `branch_name` | String | ข้อความ | ชื่อสาขา |
| `province` | String | ข้อความ | จังหวัดที่ตั้งสาขา (บุรีรัมย์, นครราชสีมา, สุรินทร์) |
| `open_date` | Date | `YYYY-MM-DD` | วันที่เปิดให้บริการ |
| `floor_area_sqm` | Numeric | ตารางเมตร (`ตร.ม.`) | พื้นที่ขายของสาขา |

---

## 2. `products.csv` (แคตตาล็อกสินค้า — 62 แถวดิบ → 60 แถวหลังตัดซ้ำ)
| คอลัมน์ | ชนิดข้อมูล | หน่วย / รูปแบบ | คำอธิบาย |
| :--- | :--- | :--- | :--- |
| `product_id` | String (PK) | รหัสสินค้า (`P0001`–`P0060`) | รหัสสินค้า (ตัดซ้ำ `P0006`, `P0025` ออก 2 แถว) |
| `product_name` | String | ข้อความ | ชื่อสินค้า (ตัด whitespace แล้ว) |
| `category` | String | 6 หมวดมาตรฐาน | หมวดสินค้ามาตรฐาน (`เครื่องดื่ม`, `ของใช้ในบ้าน`, `ของใช้ส่วนตัว`, `ขนมขบเคี้ยว`, `อาหารแห้ง`, `เครื่องปรุง`) |
| `category_raw` | String | ข้อความ | หมวดสินค้าเดิมก่อนปรับมาตรฐาน |
| `size` | String | `g`, `kg`, `ml`, `L`, `ชิ้น` | ขนาดบรรจุภัณฑ์ |
| `list_price` | Float | บาท | ราคาขายป้าย |
| `cost_price` | Float | บาท | ราคาทุนต่อหน่วย (เติมค่าว่าง 2 รายการด้วยค่ามัธยฐานสัดส่วนทุนของหมวดสินค้า) |
| `is_cost_imputed` | Boolean | `True` / `False` | Flag ระบุว่า `cost_price` ถูกเติมค่าหรือไม่ |

---

## 3. `customers.csv` (สมาชิก — 1,520 แถว)
| คอลัมน์ | ชนิดข้อมูล | หน่วย / รูปแบบ | คำอธิบาย |
| :--- | :--- | :--- | :--- |
| `customer_id` | String (PK) | รหัสสมาชิก (`C00001`+) | รหัสประจำตัวสมาชิก |
| `gender` | String | `F`, `M`, `Unknown` | เพศมาตรฐาน (รวมรูปแบบภาษาไทย/อังกฤษ และค่าว่าง 90 แถวเป็น `Unknown`) |
| `birth_date_dt` | Date | `YYYY-MM-DD` | วันเกิดหลังแปลง พ.ศ. เป็น ค.ศ. |
| `is_birth_be` | Boolean | `True` / `False` | Flag ระบุว่าวันเกิดเดิมบันทึกเป็น พ.ศ. (301 แถว) |
| `is_invalid_birth_date` | Boolean | `True` / `False` | Flag วันเกิดผิดปกติ เช่น `1900-01-01` (15 แถว) |
| `age_2024` | Float | ปี | อายุ ณ ปี 2024 (เป็น `NaN` หาก `is_invalid_birth_date = True`) |
| `province` | String | ข้อความ | จังหวัดมาตรฐาน (รวมชื่อภาษาอังกฤษ/ตัวย่อ/คำนำหน้า `จ.`) |
| `member_tier` | String | `Bronze`, `Silver`, `Gold` | ระดับสมาชิก |
| `signup_date_dt` | Date | `YYYY-MM-DD` | วันที่สมัครสมาชิก |
| `phone` | String | ตัวเลข 10 หลัก | เบอร์โทรศัพท์ |

---

## 4. `orders.csv` (หัวบิล — 6,989 แถวดิบ → 6,921 แถวหลังตัดซ้ำ)
| คอลัมน์ | ชนิดข้อมูล | หน่วย / รูปแบบ | คำอธิบาย |
| :--- | :--- | :--- | :--- |
| `order_id` | String (PK) | `ORDxxxxxx` | รหัสคำสั่งซื้อ (ตัดบิลซ้ำออก 68 แถว) |
| `order_dt` | Datetime | `YYYY-MM-DD HH:MM:SS` | วันเวลาสั่งซื้อมาตรฐาน ค.ศ. (รองรับ ISO, `DD/MM/YYYY`, `DD-Mon-YYYY` และ พ.ศ.) |
| `is_datetime_be` | Boolean | `True` / `False` | Flag ระบุว่าเดิมบันทึกปี พ.ศ. (1,035 แถว) |
| `is_out_of_cutoff` | Boolean | `True` / `False` | Flag บิลที่อยู่นอกช่วงตัดยอด `<= 2024-12-31 23:59:59` (15 แถว) |
| `branch_code` | String (FK) | `B01`–`B05` (+ `B06`) | รหัสสาขา (แปลงตัวพิมพ์เล็กเป็นใหญ่) |
| `is_orphan_branch` | Boolean | `True` / `False` | Flag สาขาที่ไม่มีใน `branches.csv` (`B06` จำนวน 12 แถว) |
| `customer_id` | String (FK) | `Cxxxxxx` หรือว่าง | รหัสสมาชิก (ว่าง 2,359 บิล = ลูกค้าทั่วไปที่ไม่ใช่สมาชิก) |
| `is_member` | Boolean | `True` / `False` | Flag ว่าเป็นสมาชิกหรือไม่ |
| `is_orphan_customer` | Boolean | `True` / `False` | Flag รหัสสมาชิกที่ไม่มีใน `customers.csv` (40 บิล) |
| `channel` | String | `หน้าร้าน`, `LINE`, `Online`, `ไม่ระบุ` | ช่องทางขายมาตรฐาน |
| `payment_method` | String | `QR พร้อมเพย์`, `เงินสด`, `บัตรเครดิต` | วิธีชำระเงิน |
| `discount_pct_clean` | Float | ร้อยละ (`0`–`20`) | ส่วนลด% มาตรฐาน (แปลงทศนิยม `0.05`–`0.20` เป็น `5`–`20` จำนวน 100 บิล) |

---

## 5. `order_items.csv` (รายการสินค้าในบิล — 21,052 แถวดิบ → 20,895 แถว Cleaned Core)
| คอลัมน์ | ชนิดข้อมูล | หน่วย / รูปแบบ | คำอธิบาย |
| :--- | :--- | :--- | :--- |
| `line_id` | Integer (PK) | ตัวเลข | รหัสบรรทัดรายการสินค้า |
| `order_id` | String (FK) | `ORDxxxxxx` | รหัสคำสั่งซื้อ |
| `product_id` | String (FK) | `P0001`–`P0060` | รหัสสินค้า |
| `qty_num` | Float | ชิ้น | จำนวนที่ซื้อ |
| `unit_price_clean` | Float | บาท | ราคาต่อหน่วยหลังทำความสะอาดสัญลักษณ์สกุลเงิน (`฿`, `บาท`) และเติมค่าว่างจาก `list_price` (419 แถว) |
| `discount_pct` | Float | ร้อยละ (`%`) | ส่วนลด% ของบิล (เชื่อมจาก `orders`) |
| `cost_price` | Float | บาท | ราคาทุนต่อหน่วย (เชื่อมจาก `products`) |
| `gross_sales` | Float | บาท | `qty_num * unit_price_clean` |
| `net_amount` | Float | บาท | `gross_sales * (1 - discount_pct / 100)` |
| `gross_profit` | Float | บาท | `net_amount - (qty_num * cost_price)` |
| `is_negative_qty` | Boolean | `True` / `False` | Flag จำนวนติดลบ (`-1`, `-2` จำนวน 30 แถว) |
| `is_iqr_outlier_qty` | Boolean | `True` / `False` | Flag จำนวนเกิน IQR Upper Fence (`> 6` จำนวน 39 แถว) |
| `is_zscore_outlier_qty` | Boolean | `True` / `False` | Flag ค่าผิดปกติ `|Z| > 3` (28 แถว) |
| `is_extreme_qty_error` | Boolean | `True` / `False` | Flag จำนวนผิดปกติรุนแรง `>= 500` (`999`, `1000` จำนวน 10 แถว) |
| `is_cleaned_core` | Boolean | `True` / `False` | Flag ชุดข้อมูลสะอาดหลัก (`20,895` แถว) ที่ผ่านเกณฑ์ครบทุกมิติ |

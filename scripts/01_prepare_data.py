"""
01_prepare_data.py
Reproducible Data Preparation & 4-Dimension Data Quality Audit for NR Mart 2024.
Implements Dual-Reporting + Flagging (never silent-delete):
- Raw data remains untouched in data/raw/
- Cleaned data with anomaly flags exported to data/cleaned/ (CSV & Parquet)
- Full metrics exported to data/audit_log.json
"""

import json
import os
import re
from datetime import datetime
import numpy as np
import pandas as pd

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_DIR = os.path.join(BASE_DIR, "data", "raw")
CLEAN_DIR = os.path.join(BASE_DIR, "data", "cleaned")
SAMPLE_DIR = os.path.join(BASE_DIR, "data", "sample")
os.makedirs(CLEAN_DIR, exist_ok=True)
os.makedirs(SAMPLE_DIR, exist_ok=True)


def parse_size(val: str):
    """Standardize product size units: kg->g, L->ml."""
    s = str(val).strip()
    m = re.match(r"^(\d+(?:\.\d+)?)\s*(kg|g|l|ml|.*)$", s, flags=re.IGNORECASE)
    if not m:
        return np.nan, s
    num = float(m.group(1))
    unit = m.group(2).strip().lower()
    if unit == "kg":
        return round(num * 1000.0, 2), "g"
    if unit == "l":
        return round(num * 1000.0, 2), "ml"
    return num, unit if unit else "unit"


def parse_mixed_datetime(val: str):
    """Parse mixed CE/BE/ISO datetime strings. Returns (Timestamp or NaT, was_be, parse_ok)."""
    s = str(val).strip()
    if not s:
        return pd.NaT, False, False

    was_be = False
    # Try ISO first: YYYY-MM-DD HH:MM(:SS) or YYYY-MM-DD
    m_iso = re.match(r"^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?$", s)
    if m_iso:
        y, mo, d = int(m_iso.group(1)), int(m_iso.group(2)), int(m_iso.group(3))
        hh = int(m_iso.group(4) or 0)
        mm = int(m_iso.group(5) or 0)
        ss = int(m_iso.group(6) or 0)
        if y >= 2400:
            y -= 543
            was_be = True
        try:
            return pd.Timestamp(year=y, month=mo, day=d, hour=hh, minute=mm, second=ss), was_be, True
        except Exception:
            return pd.NaT, was_be, False

    # Try DD/MM/YYYY HH:MM(:SS) or DD/MM/YYYY
    m_dmy = re.match(r"^(\d{1,2})/(\d{1,2})/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?$", s)
    if m_dmy:
        d, mo, y = int(m_dmy.group(1)), int(m_dmy.group(2)), int(m_dmy.group(3))
        hh = int(m_dmy.group(4) or 0)
        mm = int(m_dmy.group(5) or 0)
        ss = int(m_dmy.group(6) or 0)
        if y >= 2400:
            y -= 543
            was_be = True
        try:
            return pd.Timestamp(year=y, month=mo, day=d, hour=hh, minute=mm, second=ss), was_be, True
        except Exception:
            return pd.NaT, was_be, False

    # Try DD-Mon-YYYY HH:MM(:SS) or DD-Mon-YYYY
    for fmt in ("%d-%b-%Y %H:%M:%S", "%d-%b-%Y %H:%M", "%d-%b-%Y"):
        try:
            dt = pd.to_datetime(s, format=fmt)
            if dt.year >= 2400:
                dt = dt.replace(year=dt.year - 543)
                was_be = True
            return dt, was_be, True
        except Exception:
            pass

    return pd.NaT, False, False


def extract_numeric(val: str):
    """Extract numeric float from dirty price strings like '฿39.00' or '45 บาท'."""
    s = str(val).strip()
    if not s:
        return np.nan, False
    # Pure number
    if re.match(r"^-?\d+(\.\d+)?$", s):
        return float(s), False
    m = re.search(r"-?\d+(?:\.\d+)?", s.replace(",", ""))
    if m:
        return float(m.group(0)), True
    return np.nan, False


def main():
    audit = {
        "generated_at": datetime.now().isoformat(),
        "tables": {},
        "quality_4d": {},
    }

    # 1. BRANCHES
    branches = pd.read_csv(os.path.join(RAW_DIR, "branches.csv"), dtype=str, keep_default_na=False)
    branches["floor_area_sqm"] = pd.to_numeric(branches["floor_area_sqm"], errors="coerce")
    branches["open_date"] = pd.to_datetime(branches["open_date"], errors="coerce")
    audit["tables"]["branches"] = {"raw_rows": len(branches), "cleaned_rows": len(branches)}

    # 2. PRODUCTS
    products_raw = pd.read_csv(os.path.join(RAW_DIR, "products.csv"), dtype=str, keep_default_na=False)
    products = products_raw.copy()
    for col in ["product_id", "product_name", "category", "size"]:
        products[col] = products[col].str.strip()

    cat_map = {
        "เครื่องดื่ม": "เครื่องดื่ม",
        "Beverage": "เครื่องดื่ม",
        "ของใช้ในบ้าน": "ของใช้ในบ้าน",
        "ของใช้ส่วนตัว": "ของใช้ส่วนตัว",
        "Personal care": "ของใช้ส่วนตัว",
        "ขนมขบเคี้ยว": "ขนมขบเคี้ยว",
        "ขนม": "ขนมขบเคี้ยว",
        "อาหารแห้ง": "อาหารแห้ง",
        "Dry food": "อาหารแห้ง",
        "เครื่องปรุง": "เครื่องปรุง",
        "เครื่องปรุงรส": "เครื่องปรุง",
        "Seasoning": "เครื่องปรุง",
    }
    products["category_raw"] = products["category"]
    products["category"] = products["category"].map(lambda x: cat_map.get(x, x))
    size_parsed = [parse_size(v) for v in products["size"]]
    products["size_std_value"] = [x[0] for x in size_parsed]
    products["size_std_unit"] = [x[1] for x in size_parsed]
    products["list_price"] = pd.to_numeric(products["list_price"], errors="coerce")
    products["cost_price"] = pd.to_numeric(products["cost_price"], errors="coerce")

    dup_products_count = int(products.duplicated(subset=["product_id"], keep="first").sum())
    products = products.drop_duplicates(subset=["product_id"], keep="first").reset_index(drop=True)

    # Impute missing cost_price using category median cost/list ratio
    products["is_cost_imputed"] = products["cost_price"].isna()
    valid_ratio = (products["cost_price"] / products["list_price"]).dropna()
    global_ratio = float(valid_ratio.median()) if len(valid_ratio) else 0.75
    cat_ratios = (
        products.dropna(subset=["cost_price"])
        .groupby("category")
        .apply(lambda g: (g["cost_price"] / g["list_price"]).median(), include_groups=False)
        .to_dict()
    )
    for idx, row in products[products["is_cost_imputed"]].iterrows():
        ratio = cat_ratios.get(row["category"], global_ratio)
        products.at[idx, "cost_price"] = round(float(row["list_price"]) * float(ratio), 2)

    audit["tables"]["products"] = {
        "raw_rows": len(products_raw),
        "cleaned_rows": len(products),
        "duplicates_removed": dup_products_count,
        "cost_imputed_count": int(products["is_cost_imputed"].sum()),
    }

    # 3. CUSTOMERS
    customers_raw = pd.read_csv(os.path.join(RAW_DIR, "customers.csv"), dtype=str, keep_default_na=False)
    customers = customers_raw.copy()
    for col in ["customer_id", "gender", "province", "member_tier", "phone"]:
        customers[col] = customers[col].str.strip()

    gender_map = {
        "F": "F", "หญิง": "F", "ญ": "F", "female": "F",
        "M": "M", "ชาย": "M", "ช": "M", "male": "M",
        "": "Unknown",
    }
    customers["gender_raw"] = customers["gender"]
    customers["gender"] = customers["gender"].map(lambda x: gender_map.get(x, "Unknown"))

    prov_map = {
        "บุรีรัมย์": "บุรีรัมย์", "จ.บุรีรัมย์": "บุรีรัมย์", "Buriram": "บุรีรัมย์",
        "นครราชสีมา": "นครราชสีมา", "จ.นครราชสีมา": "นครราชสีมา", "โคราช": "นครราชสีมา", "Nakhon Ratchasima": "นครราชสีมา",
        "สุรินทร์": "สุรินทร์", "จ.สุรินทร์": "สุรินทร์", "Surin": "สุรินทร์",
        "ศรีสะเกษ": "ศรีสะเกษ", "จ.ศรีสะเกษ": "ศรีสะเกษ", "Sisaket": "ศรีสะเกษ",
        "ขอนแก่น": "ขอนแก่น", "จ.ขอนแก่น": "ขอนแก่น", "Khon Kaen": "ขอนแก่น",
    }
    customers["province_raw"] = customers["province"]
    customers["province"] = customers["province"].map(lambda x: prov_map.get(x, x))

    bd_parsed = [parse_mixed_datetime(v) for v in customers["birth_date"]]
    customers["birth_date_dt"] = [x[0] for x in bd_parsed]
    customers["is_birth_be"] = [x[1] for x in bd_parsed]
    customers["is_invalid_birth_date"] = (
        customers["birth_date_dt"].isna()
        | (customers["birth_date_dt"].dt.year <= 1910)
        | (customers["birth_date_dt"].dt.year >= 2020)
    )
    customers["age_2024"] = np.where(
        customers["is_invalid_birth_date"],
        np.nan,
        2024 - customers["birth_date_dt"].dt.year,
    )

    sd_parsed = [parse_mixed_datetime(v) for v in customers["signup_date"]]
    customers["signup_date_dt"] = [x[0] for x in sd_parsed]

    audit["tables"]["customers"] = {
        "raw_rows": len(customers_raw),
        "cleaned_rows": len(customers),
        "gender_missing": int((customers["gender"] == "Unknown").sum()),
        "birth_date_be_count": int(customers["is_birth_be"].sum()),
        "invalid_birth_date_count": int(customers["is_invalid_birth_date"].sum()),
    }

    # 4. ORDERS
    orders_raw = pd.read_csv(os.path.join(RAW_DIR, "orders.csv"), dtype=str, keep_default_na=False)
    orders = orders_raw.copy()
    for col in ["order_id", "branch_code", "customer_id", "channel", "payment_method"]:
        orders[col] = orders[col].str.strip()

    orders["branch_code_raw"] = orders["branch_code"]
    orders["branch_code"] = orders["branch_code"].str.upper()

    channel_map = {
        "หน้าร้าน": "หน้าร้าน", "Store": "หน้าร้าน", "store": "หน้าร้าน",
        "LINE": "LINE", "line": "LINE", "ไลน์": "LINE", "Line OA": "LINE",
        "Online": "Online", "ONLINE": "Online", "online": "Online", "ออนไลน์": "Online",
        "": "ไม่ระบุ",
    }
    orders["channel_raw"] = orders["channel"]
    orders["channel"] = orders["channel"].map(lambda x: channel_map.get(x, x))

    dt_parsed = [parse_mixed_datetime(v) for v in orders["order_datetime"]]
    orders["order_dt"] = [x[0] for x in dt_parsed]
    orders["is_datetime_be"] = [x[1] for x in dt_parsed]
    orders["is_out_of_cutoff"] = (
        orders["order_dt"].isna()
        | (orders["order_dt"] < pd.Timestamp("2024-01-01"))
        | (orders["order_dt"] > pd.Timestamp("2024-12-31 23:59:59"))
    )

    disc_num = pd.to_numeric(orders["discount_pct"], errors="coerce").fillna(0.0)
    orders["is_discount_unit_fixed"] = (disc_num > 0) & (disc_num < 1)
    orders["discount_pct_clean"] = np.where(orders["is_discount_unit_fixed"], disc_num * 100.0, disc_num)

    valid_branches = set(branches["branch_code"])
    valid_customers = set(customers["customer_id"])
    orders["is_orphan_branch"] = ~orders["branch_code"].isin(valid_branches)
    orders["is_member"] = orders["customer_id"] != ""
    orders["is_orphan_customer"] = orders["is_member"] & (~orders["customer_id"].isin(valid_customers))
    orders["customer_id"] = orders["customer_id"].replace("", "Non-Member")

    dup_orders_count = int(orders.duplicated(subset=["order_id"], keep="first").sum())
    orders = orders.drop_duplicates(subset=["order_id"], keep="first").reset_index(drop=True)

    audit["tables"]["orders"] = {
        "raw_rows": len(orders_raw),
        "cleaned_rows": len(orders),
        "duplicates_removed": dup_orders_count,
        "datetime_be_count": int(orders["is_datetime_be"].sum()),
        "out_of_cutoff_count": int(orders["is_out_of_cutoff"].sum()),
        "discount_unit_fixed_count": int(orders["is_discount_unit_fixed"].sum()),
        "channel_missing_count": int((orders["channel"] == "ไม่ระบุ").sum()),
        "orphan_branch_count": int(orders["is_orphan_branch"].sum()),
        "non_member_orders": int((~orders["is_member"]).sum()),
        "orphan_customer_orders": int(orders["is_orphan_customer"].sum()),
    }

    # 5. ORDER ITEMS
    oi_raw = pd.read_csv(os.path.join(RAW_DIR, "order_items.csv"), dtype=str, keep_default_na=False)
    oi = oi_raw.copy()
    oi["line_id"] = pd.to_numeric(oi["line_id"], errors="coerce")
    oi["order_id"] = oi["order_id"].str.strip()
    oi["product_id"] = oi["product_id"].str.strip()
    oi["qty_num"] = pd.to_numeric(oi["qty"], errors="coerce")

    up_parsed = [extract_numeric(v) for v in oi["unit_price"]]
    oi["unit_price_num"] = [x[0] for x in up_parsed]
    oi["is_price_dirty_str"] = [x[1] for x in up_parsed]
    oi["is_price_missing"] = oi["unit_price_num"].isna()

    prod_price_map = products.set_index("product_id")["list_price"].to_dict()
    prod_cost_map = products.set_index("product_id")["cost_price"].to_dict()
    valid_products = set(products["product_id"])
    valid_orders = set(orders["order_id"])

    oi["is_orphan_product"] = ~oi["product_id"].isin(valid_products)
    oi["is_orphan_order"] = ~oi["order_id"].isin(valid_orders)

    # Impute missing unit_price from products.list_price
    oi["unit_price_clean"] = oi["unit_price_num"]
    mask_imp = oi["is_price_missing"] & (~oi["is_orphan_product"])
    oi.loc[mask_imp, "unit_price_clean"] = oi.loc[mask_imp, "product_id"].map(prod_price_map)
    oi["is_price_imputed"] = mask_imp

    # Outlier detection on qty (IQR and Z-Score on positive qty)
    pos_qty = oi.loc[oi["qty_num"] > 0, "qty_num"]
    q1, q3 = float(pos_qty.quantile(0.25)), float(pos_qty.quantile(0.75))
    iqr = q3 - q1
    iqr_upper = q3 + 1.5 * iqr
    mean_q, std_q = float(pos_qty.mean()), float(pos_qty.std(ddof=0))
    oi["qty_zscore"] = np.where(std_q > 0, (oi["qty_num"] - mean_q) / std_q, 0.0)

    oi["is_negative_qty"] = oi["qty_num"] <= 0
    oi["is_iqr_outlier_qty"] = oi["qty_num"] > iqr_upper
    oi["is_zscore_outlier_qty"] = oi["qty_zscore"].abs() > 3.0
    # Extreme entry errors (999, 1000) vs valid bulk (48-120)
    oi["is_extreme_qty_error"] = oi["qty_num"] >= 500

    # Merge discount_pct and cost_price to compute net_amount & gross_profit
    order_disc_map = orders.set_index("order_id")["discount_pct_clean"].to_dict()
    order_out_map = orders.set_index("order_id")["is_out_of_cutoff"].to_dict()
    order_orphan_br_map = orders.set_index("order_id")["is_orphan_branch"].to_dict()

    oi["discount_pct"] = oi["order_id"].map(order_disc_map).fillna(0.0)
    oi["cost_price"] = oi["product_id"].map(prod_cost_map)
    oi["gross_sales"] = oi["qty_num"] * oi["unit_price_clean"]
    oi["net_amount"] = oi["gross_sales"] * (1.0 - oi["discount_pct"] / 100.0)
    oi["cogs"] = oi["qty_num"] * oi["cost_price"]
    oi["gross_profit"] = oi["net_amount"] - oi["cogs"]

    # Cleaned Core flag: valid positive qty (not >= 500 error), valid product, valid order in 2024 cutoff, valid branch, valid price
    oi["is_order_out_of_cutoff"] = oi["order_id"].map(order_out_map).fillna(True)
    oi["is_order_orphan_branch"] = oi["order_id"].map(order_orphan_br_map).fillna(True)
    oi["is_cleaned_core"] = (
        (~oi["is_negative_qty"])
        & (~oi["is_extreme_qty_error"])
        & (~oi["is_orphan_product"])
        & (~oi["is_orphan_order"])
        & (~oi["is_order_out_of_cutoff"])
        & (~oi["is_order_orphan_branch"])
        & (oi["unit_price_clean"].notna())
    )

    audit["tables"]["order_items"] = {
        "raw_rows": len(oi_raw),
        "cleaned_core_rows": int(oi["is_cleaned_core"].sum()),
        "negative_qty_count": int(oi["is_negative_qty"].sum()),
        "iqr_outlier_qty_count": int(oi["is_iqr_outlier_qty"].sum()),
        "zscore_outlier_qty_count": int(oi["is_zscore_outlier_qty"].sum()),
        "extreme_qty_error_count": int(oi["is_extreme_qty_error"].sum()),
        "bulk_qty_kept_count": int(((oi["qty_num"] > iqr_upper) & (~oi["is_extreme_qty_error"])).sum()),
        "price_dirty_str_count": int(oi["is_price_dirty_str"].sum()),
        "price_missing_count": int(oi["is_price_missing"].sum()),
        "price_imputed_count": int(oi["is_price_imputed"].sum()),
        "orphan_product_rows": int(oi["is_orphan_product"].sum()),
        "orphan_order_rows": int(oi["is_orphan_order"].sum()),
        "qty_iqr_bounds": {"q1": q1, "q3": q3, "iqr": iqr, "upper_fence": iqr_upper},
        "qty_zscore_stats": {"mean": round(mean_q, 4), "std": round(std_q, 4)},
    }

    # 4-Dimension Data Quality Summary
    audit["quality_4d"] = {
        "completeness": {
            "orders_missing_customer_id_walkin": int((~orders["is_member"]).sum()),
            "orders_missing_channel": int((orders["channel"] == "ไม่ระบุ").sum()),
            "order_items_missing_unit_price": int(oi["is_price_missing"].sum()),
            "products_missing_cost_price": int(products["is_cost_imputed"].sum()),
            "customers_missing_gender": int((customers["gender"] == "Unknown").sum()),
        },
        "accuracy": {
            "order_items_negative_qty": int(oi["is_negative_qty"].sum()),
            "order_items_extreme_qty_ge_500": int(oi["is_extreme_qty_error"].sum()),
            "customers_invalid_birth_date": int(customers["is_invalid_birth_date"].sum()),
            "orders_orphan_branch_code": int(orders["is_orphan_branch"].sum()),
            "orders_orphan_customer_id": int(orders["is_orphan_customer"].sum()),
            "order_items_orphan_product_id": int(oi["is_orphan_product"].sum()),
        },
        "consistency": {
            "orders_duplicate_ids_removed": dup_orders_count,
            "products_duplicate_ids_removed": dup_products_count,
            "orders_discount_decimal_vs_pct_fixed": int(orders["is_discount_unit_fixed"].sum()),
            "orders_channel_variants_normalized": int((orders["channel_raw"] != orders["channel"]).sum()),
            "order_items_dirty_currency_strings_cleaned": int(oi["is_price_dirty_str"].sum()),
            "customers_gender_variants_normalized": int((customers["gender_raw"] != customers["gender"]).sum()),
            "customers_province_variants_normalized": int((customers["province_raw"] != customers["province"]).sum()),
        },
        "timeliness": {
            "orders_buddhist_era_dates_converted": int(orders["is_datetime_be"].sum()),
            "customers_buddhist_era_birthdates_converted": int(customers["is_birth_be"].sum()),
            "orders_out_of_2024_cutoff": int(orders["is_out_of_cutoff"].sum()),
        },
    }

    # Missing % per column in raw tables (for Missing Pattern Visual)
    raw_missing_list = []
    for tname in ["branches", "products", "customers", "orders", "order_items"]:
        rdf = pd.read_csv(os.path.join(RAW_DIR, f"{tname}.csv"), dtype=str, keep_default_na=False)
        for col in rdf.columns:
            miss_cnt = int((rdf[col].str.strip() == "").sum())
            if miss_cnt > 0:
                raw_missing_list.append({
                    "table": tname,
                    "column": col,
                    "missing_count": miss_cnt,
                    "total_rows": len(rdf),
                    "missing_pct": round(miss_cnt / len(rdf) * 100.0, 2),
                })
    audit["missing_pattern_raw"] = sorted(raw_missing_list, key=lambda x: x["missing_pct"], reverse=True)

    # Save cleaned tables (CSV & Parquet) + 100-row sample CSVs
    for name, df in [
        ("branches", branches),
        ("products", products),
        ("customers", customers),
        ("orders", orders),
        ("order_items", oi),
    ]:
        df.to_csv(os.path.join(CLEAN_DIR, f"{name}.csv"), index=False, encoding="utf-8-sig")
        df.to_parquet(os.path.join(CLEAN_DIR, f"{name}.parquet"), index=False)
        df.head(100).to_csv(os.path.join(SAMPLE_DIR, f"{name}_sample.csv"), index=False, encoding="utf-8-sig")

    with open(os.path.join(BASE_DIR, "data", "audit_log.json"), "w", encoding="utf-8") as f:
        json.dump(audit, f, ensure_ascii=False, indent=2)

    print("Data preparation complete. Audit summary:")
    print(json.dumps(audit["tables"], ensure_ascii=False, indent=2))
    print("4D Quality Summary:")
    print(json.dumps(audit["quality_4d"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

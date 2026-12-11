"""
02_eda_and_aggregate.py
Statistical EDA & Pre-aggregation for NR Mart 2024 Web Dashboard.
Outputs:
- web/src/data/dashboard_data.json (< 500 KB)
- web/public/downloads/*.csv (full cleaned CSVs for download)
- data/eda_summary.json (detailed stats for docs/eda_insights.md)
"""

import json
import os
import shutil
import numpy as np
import pandas as pd

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CLEAN_DIR = os.path.join(BASE_DIR, "data", "cleaned")
WEB_DATA_DIR = os.path.join(BASE_DIR, "web", "src", "data")
WEB_DL_DIR = os.path.join(BASE_DIR, "web", "public", "downloads")
os.makedirs(WEB_DATA_DIR, exist_ok=True)
os.makedirs(WEB_DL_DIR, exist_ok=True)


def desc_stats(series: pd.Series) -> dict:
    s = series.dropna()
    if len(s) == 0:
        return {}
    q1, med, q3 = float(s.quantile(0.25)), float(s.median()), float(s.quantile(0.75))
    return {
        "count": int(len(s)),
        "mean": round(float(s.mean()), 2),
        "median": round(med, 2),
        "std": round(float(s.std(ddof=1)), 2) if len(s) > 1 else 0.0,
        "q1": round(q1, 2),
        "q3": round(q3, 2),
        "iqr": round(q3 - q1, 2),
        "min": round(float(s.min()), 2),
        "max": round(float(s.max()), 2),
        "sum": round(float(s.sum()), 2),
    }


def main():
    branches = pd.read_csv(os.path.join(CLEAN_DIR, "branches.csv"))
    products = pd.read_csv(os.path.join(CLEAN_DIR, "products.csv"))
    customers = pd.read_csv(os.path.join(CLEAN_DIR, "customers.csv"))
    orders = pd.read_csv(os.path.join(CLEAN_DIR, "orders.csv"))
    oi = pd.read_csv(os.path.join(CLEAN_DIR, "order_items.csv"))
    with open(os.path.join(BASE_DIR, "data", "audit_log.json"), encoding="utf-8") as f:
        audit = json.load(f)

    # Copy cleaned CSVs to web/public/downloads for direct download
    for fn in ["branches.csv", "products.csv", "customers.csv", "orders.csv", "order_items.csv"]:
        shutil.copy2(os.path.join(CLEAN_DIR, fn), os.path.join(WEB_DL_DIR, fn))

    # Build enriched line-item table
    orders["order_dt"] = pd.to_datetime(orders["order_dt"], errors="coerce")
    orders["month"] = orders["order_dt"].dt.strftime("%Y-%m")
    orders["month_num"] = orders["order_dt"].dt.month

    cust_map = customers.set_index("customer_id")[["member_tier", "gender", "province", "age_2024"]].to_dict("index")
    branch_map = branches.set_index("branch_code")[["branch_name", "province", "floor_area_sqm"]].to_dict("index")
    prod_map = products.set_index("product_id")[["product_name", "category"]].to_dict("index")

    df = oi.merge(
        orders[["order_id", "order_dt", "month", "month_num", "branch_code", "customer_id", "channel", "payment_method", "discount_pct_clean", "is_member"]],
        on="order_id",
        how="left",
    )
    df["branch_name"] = df["branch_code"].map(lambda x: branch_map.get(x, {}).get("branch_name", f"Unknown ({x})"))
    df["category"] = df["product_id"].map(lambda x: prod_map.get(x, {}).get("category", "ไม่ระบุ"))
    df["product_name"] = df["product_id"].map(lambda x: prod_map.get(x, {}).get("product_name", x))
    df["member_tier"] = df["customer_id"].map(
        lambda x: cust_map.get(x, {}).get("member_tier", "Non-Member") if pd.notna(x) and x != "" and x != "Non-Member" else "Non-Member"
    )
    df["gender"] = df["customer_id"].map(
        lambda x: cust_map.get(x, {}).get("gender", "Unknown") if pd.notna(x) and x != "" and x != "Non-Member" else "Unknown"
    )
    def map_age_group(cid):
        age = cust_map.get(cid, {}).get("age_2024", np.nan) if pd.notna(cid) and cid != "" and cid != "Non-Member" else np.nan
        if pd.isna(age):
            return "Unknown"
        if age < 25:
            return "<25"
        if age < 35:
            return "25-34"
        if age < 45:
            return "35-44"
        if age < 55:
            return "45-54"
        return "55+"
    df["age_group"] = df["customer_id"].map(map_age_group)
    df["month"] = df["month"].fillna("Unknown")

    core = df[df["is_cleaned_core"] == True].copy()
    raw_valid = df.copy()

    # 1. Descriptive Stats (Raw vs Cleaned Core)
    stats_comparison = {
        "raw": {
            "net_amount": desc_stats(raw_valid["net_amount"]),
            "gross_profit": desc_stats(raw_valid["gross_profit"]),
            "qty": desc_stats(raw_valid["qty_num"]),
        },
        "cleaned_core": {
            "net_amount": desc_stats(core["net_amount"]),
            "gross_profit": desc_stats(core["gross_profit"]),
            "qty": desc_stats(core["qty_num"]),
        },
    }

    # 2. Branch Performance (Q1)
    branch_perf = (
        core.groupby(["branch_code", "branch_name"])
        .agg(
            net_sales=("net_amount", "sum"),
            gross_profit=("gross_profit", "sum"),
            orders=("order_id", "nunique"),
            items=("line_id", "count"),
            qty=("qty_num", "sum"),
        )
        .reset_index()
    )
    branch_perf["floor_area_sqm"] = branch_perf["branch_code"].map(lambda x: branch_map.get(x, {}).get("floor_area_sqm", 0))
    branch_perf["margin_pct"] = (branch_perf["gross_profit"] / branch_perf["net_sales"] * 100).round(2)
    branch_perf["sales_per_sqm"] = (branch_perf["net_sales"] / branch_perf["floor_area_sqm"]).round(2)
    branch_perf["aov"] = (branch_perf["net_sales"] / branch_perf["orders"]).round(2)
    branch_perf = branch_perf.sort_values("net_sales", ascending=False)

    # 3. Monthly Seasonality & Category Trends (Q2)
    monthly = (
        core.groupby("month")
        .agg(
            net_sales=("net_amount", "sum"),
            gross_profit=("gross_profit", "sum"),
            orders=("order_id", "nunique"),
        )
        .reset_index()
        .sort_values("month")
    )
    cat_monthly = (
        core.groupby(["month", "category"])
        .agg(net_sales=("net_amount", "sum"))
        .reset_index()
        .sort_values(["month", "category"])
    )
    cat_summary = (
        core.groupby("category")
        .agg(
            net_sales=("net_amount", "sum"),
            gross_profit=("gross_profit", "sum"),
            qty=("qty_num", "sum"),
        )
        .reset_index()
        .sort_values("net_sales", ascending=False)
    )
    cat_summary["margin_pct"] = (cat_summary["gross_profit"] / cat_summary["net_sales"] * 100).round(2)

    # 4. Discount Policy Analysis (Q3)
    order_level = (
        core.groupby(["order_id", "discount_pct"])
        .agg(
            net_sales=("net_amount", "sum"),
            gross_sales=("gross_sales", "sum"),
            gross_profit=("gross_profit", "sum"),
            qty=("qty_num", "sum"),
        )
        .reset_index()
    )
    disc_summary = (
        order_level.groupby("discount_pct")
        .agg(
            orders=("order_id", "count"),
            net_sales=("net_sales", "sum"),
            gross_profit=("gross_profit", "sum"),
            avg_basket=("net_sales", "mean"),
            avg_qty=("qty", "mean"),
        )
        .reset_index()
        .sort_values("discount_pct")
    )
    disc_summary["margin_pct"] = (disc_summary["gross_profit"] / disc_summary["net_sales"] * 100).round(2)

    # 5. Channel Evolution (Q4)
    channel_monthly = (
        core.groupby(["month", "channel"])
        .agg(net_sales=("net_amount", "sum"), orders=("order_id", "nunique"))
        .reset_index()
        .sort_values(["month", "channel"])
    )
    channel_summary = (
        core.groupby("channel")
        .agg(net_sales=("net_amount", "sum"), gross_profit=("gross_profit", "sum"), orders=("order_id", "nunique"))
        .reset_index()
        .sort_values("net_sales", ascending=False)
    )
    channel_summary["margin_pct"] = (channel_summary["gross_profit"] / channel_summary["net_sales"] * 100).round(2)

    # 6. Customer Segments (Q5)
    tier_summary = (
        core.groupby("member_tier")
        .agg(
            net_sales=("net_amount", "sum"),
            gross_profit=("gross_profit", "sum"),
            orders=("order_id", "nunique"),
            customers=("customer_id", "nunique"),
        )
        .reset_index()
        .sort_values("net_sales", ascending=False)
    )
    tier_summary["aov"] = (tier_summary["net_sales"] / tier_summary["orders"]).round(2)
    tier_summary["margin_pct"] = (tier_summary["gross_profit"] / tier_summary["net_sales"] * 100).round(2)

    # Top 15 Products
    top_products = (
        core.groupby(["product_id", "product_name", "category"])
        .agg(net_sales=("net_amount", "sum"), gross_profit=("gross_profit", "sum"), qty=("qty_num", "sum"))
        .reset_index()
        .sort_values("net_sales", ascending=False)
        .head(15)
    )

    # Correlations & Matrix
    order_level["margin_pct"] = np.where(order_level["net_sales"] > 0, order_level["gross_profit"] / order_level["net_sales"] * 100.0, 0.0)
    corr_disc_net = round(float(order_level["discount_pct"].corr(order_level["net_sales"])), 4)
    corr_disc_margin = round(float(order_level["discount_pct"].corr(order_level["margin_pct"])), 4)
    corr_disc_qty = round(float(order_level["discount_pct"].corr(order_level["qty"])), 4)
    corr_area_sales = round(float(branch_perf["floor_area_sqm"].corr(branch_perf["net_sales"])), 4)

    corr_cols = ["discount_pct", "qty", "net_sales", "gross_profit", "margin_pct"]
    corr_mat_df = order_level[corr_cols].corr().round(3)
    correlation_matrix = [
        {"var": col, **{c2: float(corr_mat_df.loc[col, c2]) for c2 in corr_cols}}
        for col in corr_cols
    ]
    scatter_sample = (
        order_level.sample(n=min(200, len(order_level)), random_state=42)[["discount_pct", "margin_pct", "net_sales"]]
        .round(2)
        .to_dict(orient="records")
    )

    # Histograms (2 key variables: net_amount & qty_num)
    net_bins = [0, 50, 100, 200, 500, 100000]
    net_labels = ["0-50", "51-100", "101-200", "201-500", ">500"]
    core_net_cat = pd.cut(core["net_amount"], bins=net_bins, labels=net_labels, include_lowest=True)
    net_hist = [
        {"bin": lbl, "count": int((core_net_cat == lbl).sum())}
        for lbl in net_labels
    ]

    qty_labels = ["1", "2", "3", "4", "5+"]
    qty_hist = [
        {"bin": "1", "count": int((core["qty_num"] == 1).sum())},
        {"bin": "2", "count": int((core["qty_num"] == 2).sum())},
        {"bin": "3", "count": int((core["qty_num"] == 3).sum())},
        {"bin": "4", "count": int((core["qty_num"] == 4).sum())},
        {"bin": "5+", "count": int((core["qty_num"] >= 5).sum())},
    ]

    # Stratified Facet: Gender x Age Group (Members with known gender & age)
    mem_core = core[core["gender"].isin(["M", "F"]) & (core["age_group"] != "Unknown")].copy()
    ga_grouped = (
        mem_core.groupby(["age_group", "gender"])
        .agg(net_sales=("net_amount", "sum"), orders=("order_id", "nunique"))
        .reset_index()
    )
    age_order = ["<25", "25-34", "35-44", "45-54", "55+"]
    ga_pivot = []
    for ag in age_order:
        sub_m = ga_grouped[(ga_grouped["age_group"] == ag) & (ga_grouped["gender"] == "M")]
        sub_f = ga_grouped[(ga_grouped["age_group"] == ag) & (ga_grouped["gender"] == "F")]
        ga_pivot.append({
            "age_group": ag,
            "M_sales": round(float(sub_m["net_sales"].sum()), 2),
            "F_sales": round(float(sub_f["net_sales"].sum()), 2),
            "M_orders": int(sub_m["orders"].sum()),
            "F_orders": int(sub_f["orders"].sum()),
        })

    # Compact OLAP Cube (4 dims: month, branch_code, channel, category) to keep JSON < 500 KB
    cube_rows = []
    for ds_name, sub in [("cleaned", core), ("raw", raw_valid)]:
        g = (
            sub.groupby(["month", "branch_code", "channel", "category"], dropna=False)
            .agg(
                net_sales=("net_amount", "sum"),
                gross_profit=("gross_profit", "sum"),
                orders=("order_id", "nunique"),
                qty=("qty_num", "sum"),
            )
            .reset_index()
        )
        for _, r in g.iterrows():
            cube_rows.append({
                "d": ds_name,
                "m": str(r["month"]),
                "b": str(r["branch_code"]),
                "c": str(r["channel"]),
                "cat": str(r["category"]),
                "s": round(float(r["net_sales"]), 2),
                "p": round(float(r["gross_profit"]), 2) if pd.notna(r["gross_profit"]) else 0.0,
                "o": int(r["orders"]),
                "q": round(float(r["qty"]), 2),
            })

    dashboard_payload = {
        "meta": {
            "title": "NR Mart 2024 Sales Analytics",
            "cutoff": "2024-12-31 23:59",
            "branches": branches.to_dict(orient="records"),
        },
        "audit": audit,
        "stats_comparison": stats_comparison,
        "correlations": {
            "discount_vs_net_sales": corr_disc_net,
            "discount_vs_margin": corr_disc_margin,
            "discount_vs_qty": corr_disc_qty,
            "branch_area_vs_sales": corr_area_sales,
        },
        "correlation_matrix": correlation_matrix,
        "scatter_discount_margin": scatter_sample,
        "histograms": {
            "net_amount": net_hist,
            "qty": qty_hist,
        },
        "gender_age_facet": ga_pivot,
        "branch_perf": branch_perf.round(2).to_dict(orient="records"),
        "monthly": monthly.round(2).to_dict(orient="records"),
        "cat_monthly": cat_monthly.round(2).to_dict(orient="records"),
        "cat_summary": cat_summary.round(2).to_dict(orient="records"),
        "disc_summary": disc_summary.round(2).to_dict(orient="records"),
        "channel_monthly": channel_monthly.round(2).to_dict(orient="records"),
        "channel_summary": channel_summary.round(2).to_dict(orient="records"),
        "tier_summary": tier_summary.round(2).to_dict(orient="records"),
        "top_products": top_products.round(2).to_dict(orient="records"),
        "cube": cube_rows,
    }

    dash_path = os.path.join(WEB_DATA_DIR, "dashboard_data.json")
    with open(dash_path, "w", encoding="utf-8") as f:
        json.dump(dashboard_payload, f, ensure_ascii=False)

    size_kb = os.path.getsize(dash_path) / 1024.0
    print(f"Generated {dash_path} ({size_kb:.1f} KB, cube rows={len(cube_rows)})")
    print("Branch Perf:\n", branch_perf[["branch_code", "branch_name", "net_sales", "gross_profit", "margin_pct", "sales_per_sqm"]].to_string(index=False))
    print("Discount Summary:\n", disc_summary.round(2).to_string(index=False))
    print("Channel Summary:\n", channel_summary.round(2).to_string(index=False))
    print("Tier Summary:\n", tier_summary.round(2).to_string(index=False))
    print("Correlations:", dashboard_payload["correlations"])


if __name__ == "__main__":
    main()

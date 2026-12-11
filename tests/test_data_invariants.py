import json
import os
import unittest
import pandas as pd

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_DIR = os.path.join(BASE_DIR, "data", "raw")
CLEAN_DIR = os.path.join(BASE_DIR, "data", "cleaned")


class TestDataInvariants(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.branches = pd.read_csv(os.path.join(CLEAN_DIR, "branches.csv"))
        cls.products = pd.read_csv(os.path.join(CLEAN_DIR, "products.csv"))
        cls.customers = pd.read_csv(os.path.join(CLEAN_DIR, "customers.csv"))
        cls.orders = pd.read_csv(os.path.join(CLEAN_DIR, "orders.csv"))
        cls.oi = pd.read_csv(os.path.join(CLEAN_DIR, "order_items.csv"))
        with open(os.path.join(BASE_DIR, "data", "audit_log.json"), encoding="utf-8") as f:
            cls.audit = json.load(f)

    def test_unique_primary_keys(self):
        self.assertEqual(self.branches["branch_code"].nunique(), len(self.branches))
        self.assertEqual(self.products["product_id"].nunique(), len(self.products))
        self.assertEqual(self.customers["customer_id"].nunique(), len(self.customers))
        self.assertEqual(self.orders["order_id"].nunique(), len(self.orders))
        self.assertEqual(self.oi["line_id"].nunique(), len(self.oi))

    def test_fk_match_rate_above_99_pct(self):
        valid_orders = set(self.orders["order_id"])
        valid_products = set(self.products["product_id"])
        valid_branches = set(self.branches["branch_code"])

        order_fk_rate = self.oi["order_id"].isin(valid_orders).mean()
        product_fk_rate = self.oi["product_id"].isin(valid_products).mean()
        branch_fk_rate = self.orders["branch_code"].isin(valid_branches).mean()

        self.assertGreaterEqual(order_fk_rate, 0.99)
        self.assertGreaterEqual(product_fk_rate, 0.99)
        self.assertGreaterEqual(branch_fk_rate, 0.99)

    def test_cleaned_core_financial_invariants(self):
        core = self.oi[self.oi["is_cleaned_core"] == True].copy()
        self.assertGreater(len(core), 20000)
        self.assertTrue((core["qty_num"] > 0).all())
        self.assertTrue((core["qty_num"] < 500).all())
        self.assertTrue((core["unit_price_clean"] > 0).all())

        expected_gross = core["qty_num"] * core["unit_price_clean"]
        expected_net = expected_gross * (1.0 - core["discount_pct"] / 100.0)
        expected_gp = expected_net - (core["qty_num"] * core["cost_price"])

        self.assertTrue((core["gross_sales"] - expected_gross).abs().max() < 1e-6)
        self.assertTrue((core["net_amount"] - expected_net).abs().max() < 1e-6)
        self.assertTrue((core["gross_profit"] - expected_gp).abs().max() < 1e-6)

    def test_audit_log_exists_and_has_4d(self):
        for dim in ["completeness", "accuracy", "consistency", "timeliness"]:
            self.assertIn(dim, self.audit["quality_4d"])
        self.assertIn("missing_pattern_raw", self.audit)

    def test_unit_standardization_and_samples(self):
        self.assertFalse(self.products["size_std_unit"].isin(["kg", "L", "l"]).any())
        self.assertTrue((self.orders["customer_id"] != "").all())
        sample_dir = os.path.join(BASE_DIR, "data", "sample")
        for fn in ["branches_sample.csv", "products_sample.csv", "customers_sample.csv", "orders_sample.csv", "order_items_sample.csv"]:
            self.assertTrue(os.path.exists(os.path.join(sample_dir, fn)))


if __name__ == "__main__":
    unittest.main()

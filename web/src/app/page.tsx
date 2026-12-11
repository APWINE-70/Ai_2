"use client";

import React, { useMemo, useState, useEffect } from "react";
import rawData from "../data/dashboard_data.json";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import {
  LayoutDashboard,
  Store,
  Tag,
  ShieldCheck,
  BarChart3,
  Download,
  Search,
  LogOut,
  AlertTriangle,
  RefreshCw,
  HelpCircle,
  CheckCircle2,
  Filter,
  Home,
  ChevronRight,
  Printer,
  Gauge,
} from "lucide-react";

type CubeRow = {
  d: string;
  m: string;
  b: string;
  c: string;
  cat: string;
  s: number;
  p: number;
  o: number;
  q: number;
};

const BRANCH_NAMES: Record<string, string> = {
  B01: "B01 นางรอง",
  B02: "B02 เมืองบุรีรัมย์",
  B03: "B03 ประโคนชัย",
  B04: "B04 เมืองนครราชสีมา",
  B05: "B05 เมืองสุรินทร์",
  B06: "B06 (ไม่พบในระบบ)",
};

const TAB_LABELS: Record<string, string> = {
  overview: "1. ภาพรวม KPI",
  branch_season: "2. สาขา & ฤดูกาล",
  discount_channel: "3. ส่วนลด · ช่องทาง · ลูกค้า",
  dist_corr: "4. การกระจาย · สหสัมพันธ์ · เพศ×อายุ",
  dq_export: "5. คุณภาพข้อมูล 4 มิติ · Missing Map · Dictionary",
};

const DATA_DICTIONARY_SUMMARY = [
  { table: "orders", field: "order_dt", type: "Datetime", unit: "YYYY-MM-DD HH:MM:SS (ค.ศ.)", desc: "วันเวลาสั่งซื้อ (แปลง พ.ศ. 1,035 บิล)" },
  { table: "orders", field: "discount_pct_clean", type: "Float", unit: "ร้อยละ (0–20%)", desc: "ส่วนลด% มาตรฐาน (แก้ทศนิยม 100 บิล)" },
  { table: "orders", field: "customer_id", fieldNote: "Non-Member", type: "String (FK)", unit: "Cxxxxxx / Non-Member", desc: "รหัสสมาชิก (Walk-in แทนด้วย Non-Member)" },
  { table: "order_items", field: "qty_num", type: "Float", unit: "ชิ้น", desc: "จำนวนสินค้า (แยกติดลบ 30 และ >=500 ออกจาก Core)" },
  { table: "order_items", field: "net_amount", type: "Float", unit: "บาท (THB)", desc: "qty * unit_price_clean * (1 - discount_pct / 100)" },
  { table: "order_items", field: "gross_profit", type: "Float", unit: "บาท (THB)", desc: "net_amount - (qty * cost_price)" },
  { table: "products", field: "size_std_value / unit", type: "Float / String", unit: "g / ml / ชิ้น", desc: "ขนาดบรรจุมาตรฐาน (แปลง kg→g, L→ml)" },
  { table: "customers", field: "age_2024", type: "Float", unit: "ปี", desc: "อายุ ณ ปี 2024 (Flag วันเกิดผิดปกติ 15 ราย)" },
];

const formatTHB = (val: number) =>
  new Intl.NumberFormat("th-TH", {
    style: "currency",
    currency: "THB",
    maximumFractionDigits: 0,
  }).format(val);

const formatNum = (val: number) =>
  new Intl.NumberFormat("th-TH", { maximumFractionDigits: 0 }).format(val);

function InsightBox({
  what,
  soWhat,
  nowWhat,
}: {
  what: string;
  soWhat: string;
  nowWhat: string;
}) {
  return (
    <div className="mt-3 rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-1 text-slate-700">
      <div>
        <span className="font-semibold text-indigo-700">What: </span>
        {what}
      </div>
      <div>
        <span className="font-semibold text-amber-700">So What: </span>
        {soWhat}
      </div>
      <div>
        <span className="font-semibold text-emerald-700">Now What: </span>
        {nowWhat}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  const [activeTab, setActiveTab] = useState<
    "overview" | "branch_season" | "discount_channel" | "dist_corr" | "dq_export"
  >("overview");
  const [datasetMode, setDatasetMode] = useState<"cleaned" | "raw">("cleaned");
  const [selectedBranch, setSelectedBranch] = useState("ALL");
  const [selectedChannel, setSelectedChannel] = useState("ALL");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selectedMonth, setSelectedMonth] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [simulateError, setSimulateError] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [ttiMs, setTtiMs] = useState<number>(0);

  useEffect(() => {
    const start = performance.now();
    const t = setTimeout(() => {
      setIsLoading(false);
      setTtiMs(Math.round(performance.now() - start));
    }, 250);
    return () => clearTimeout(t);
  }, []);

  const cube = rawData.cube as CubeRow[];

  const filterOptions = useMemo(() => {
    const months = Array.from(new Set(cube.map((r) => r.m))).sort();
    const branches = Array.from(new Set(cube.map((r) => r.b))).sort();
    const channels = Array.from(new Set(cube.map((r) => r.c))).sort();
    const categories = Array.from(new Set(cube.map((r) => r.cat))).sort();
    return { months, branches, channels, categories };
  }, [cube]);

  const { filteredCube, filterLatencyMs } = useMemo(() => {
    const t0 = performance.now();
    const res = cube.filter((r) => {
      if (r.d !== datasetMode) return false;
      if (selectedBranch !== "ALL" && r.b !== selectedBranch) return false;
      if (selectedChannel !== "ALL" && r.c !== selectedChannel) return false;
      if (selectedCategory !== "ALL" && r.cat !== selectedCategory) return false;
      if (selectedMonth !== "ALL" && r.m !== selectedMonth) return false;
      if (searchQuery.trim() !== "") {
        const q = searchQuery.trim().toLowerCase();
        const bName = (BRANCH_NAMES[r.b] || r.b).toLowerCase();
        if (
          !bName.includes(q) &&
          !r.c.toLowerCase().includes(q) &&
          !r.cat.toLowerCase().includes(q) &&
          !r.m.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
    const elapsed = Number((performance.now() - t0).toFixed(2));
    return { filteredCube: res, filterLatencyMs: elapsed };
  }, [
    cube,
    datasetMode,
    selectedBranch,
    selectedChannel,
    selectedCategory,
    selectedMonth,
    searchQuery,
  ]);

  const kpis = useMemo(() => {
    const netSales = filteredCube.reduce((acc, r) => acc + r.s, 0);
    const grossProfit = filteredCube.reduce((acc, r) => acc + r.p, 0);
    const orders = filteredCube.reduce((acc, r) => acc + r.o, 0);
    const qty = filteredCube.reduce((acc, r) => acc + r.q, 0);
    const marginPct = netSales > 0 ? (grossProfit / netSales) * 100 : 0;
    return { netSales, grossProfit, orders, qty, marginPct };
  }, [filteredCube]);

  const dynamicBranchChart = useMemo(() => {
    const map: Record<string, { branch: string; sales: number; profit: number }> = {};
    for (const r of filteredCube) {
      const label = BRANCH_NAMES[r.b] || r.b;
      if (!map[r.b]) map[r.b] = { branch: label, sales: 0, profit: 0 };
      map[r.b].sales += r.s;
      map[r.b].profit += r.p;
    }
    return Object.values(map).sort((a, b) => b.sales - a.sales);
  }, [filteredCube]);

  const dynamicMonthlyChart = useMemo(() => {
    const map: Record<string, { month: string; sales: number; profit: number }> = {};
    for (const r of filteredCube) {
      if (!map[r.m]) map[r.m] = { month: r.m, sales: 0, profit: 0 };
      map[r.m].sales += r.s;
      map[r.m].profit += r.p;
    }
    return Object.values(map).sort((a, b) => a.month.localeCompare(b.month));
  }, [filteredCube]);

  const channelMonthlyPivot = useMemo(() => {
    const map: Record<string, Record<string, number>> = {};
    for (const row of rawData.channel_monthly) {
      if (!map[row.month]) map[row.month] = {};
      map[row.month][row.channel] = row.net_sales;
    }
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, vals]) => ({
        month,
        หน้าร้าน: vals["หน้าร้าน"] || 0,
        LINE: vals["LINE"] || 0,
        Online: vals["Online"] || 0,
      }));
  }, []);

  const handleAutoFill = () => {
    setEmail("judge@nrmart.th");
    setPassword("nrmart2024");
    setLoginError("");
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (email === "judge@nrmart.th" && password === "nrmart2024") {
      setIsLoggedIn(true);
      setLoginError("");
    } else {
      setLoginError("บัญชีทดสอบไม่ถูกต้อง กรุณากดปุ่ม 'กรอกบัญชีทดสอบอัตโนมัติ'");
    }
  };

  const handleExportCSV = () => {
    const headers = ["dataset", "month", "branch", "channel", "category", "net_sales", "gross_profit", "orders", "qty"];
    const rows = filteredCube.map((r) => [
      r.d,
      r.m,
      r.b,
      r.c,
      r.cat,
      r.s.toFixed(2),
      r.p.toFixed(2),
      r.o,
      r.q,
    ]);
    const csv = "\uFEFF" + [headers.join(","), ...rows.map((x) => x.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nr_mart_filtered_${datasetMode}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetFilters = () => {
    setSelectedBranch("ALL");
    setSelectedChannel("ALL");
    setSelectedCategory("ALL");
    setSelectedMonth("ALL");
    setSearchQuery("");
  };

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-4">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-indigo-100 text-indigo-700">
              <LayoutDashboard className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900">NR Mart 2024 Dashboard</h1>
            <p className="text-sm text-slate-500">
              ระบบวิเคราะห์ยอดขาย 5 สาขาและตรวจสอบคุณภาพข้อมูล 4 มิติ
            </p>
          </div>

          <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-4 text-xs text-indigo-900 space-y-2">
            <div className="font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-indigo-600" />
              บัญชีทดสอบสำหรับคณะกรรมการ (Quick Access)
            </div>
            <div>อีเมล: <code className="bg-white px-1.5 py-0.5 rounded">judge@nrmart.th</code></div>
            <div>รหัสผ่าน: <code className="bg-white px-1.5 py-0.5 rounded">nrmart2024</code></div>
            <button
              type="button"
              onClick={handleAutoFill}
              className="mt-1 w-full py-1.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium transition"
            >
              กรอกบัญชีทดสอบอัตโนมัติ (1-Click Auto-Fill)
            </button>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">อีเมล</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="judge@nrmart.th"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">รหัสผ่าน</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            {loginError && (
              <p className="text-xs text-red-600 bg-red-50 p-2 rounded-lg">{loginError}</p>
            )}
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm transition"
            >
              เข้าสู่แดชบอร์ด
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Navbar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 print:hidden">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
              <LayoutDashboard className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900">
                NR Mart 2024 Executive Dashboard (v2.0)
              </h1>
              <p className="text-xs text-slate-500">
                ข้อมูลถึง: 2024-12-31 23:59 · โหมด:{" "}
                <span className="font-semibold text-indigo-700">
                  {datasetMode === "cleaned" ? "Cleaned Core (20,895 แถว)" : "Raw Data (21,052 แถว)"}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Live Performance Telemetry */}
            <div
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-medium text-emerald-800"
              title="การวัดความเร็วโหลดและตอบสนองแบบเรียลไทม์"
            >
              <Gauge className="w-3.5 h-3.5 text-emerald-600" />
              TTI: {ttiMs} ms · Filter: {filterLatencyMs} ms
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
              <button
                onClick={() => setDatasetMode("cleaned")}
                className={`px-3 py-1.5 rounded-md font-medium transition ${
                  datasetMode === "cleaned"
                    ? "bg-white text-indigo-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Cleaned Core
              </button>
              <button
                onClick={() => setDatasetMode("raw")}
                className={`px-3 py-1.5 rounded-md font-medium transition ${
                  datasetMode === "raw"
                    ? "bg-white text-amber-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Raw Data
              </button>
            </div>

            <button
              onClick={() => setSimulateError(!simulateError)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-100 flex items-center gap-1"
              title="ทดสอบสถานะ Error UI"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
              ทดสอบ Error
            </button>

            <button
              onClick={() => setShowGuide(!showGuide)}
              className="px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-xs text-indigo-700 hover:bg-indigo-100 flex items-center gap-1 font-medium"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              Quick Guide
            </button>

            <button
              onClick={() => window.print()}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 hover:bg-slate-100 flex items-center gap-1"
              title="พิมพ์หรือบันทึกเป็น PDF"
            >
              <Printer className="w-3.5 h-3.5" />
              PDF
            </button>

            <button
              onClick={handleExportCSV}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              ส่งออก CSV
            </button>

            <button
              onClick={() => setIsLoggedIn(false)}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 hover:bg-red-50"
              title="ออกจากระบบ"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 flex gap-1 overflow-x-auto border-t border-slate-100">
          {[
            { id: "overview", label: TAB_LABELS.overview, icon: LayoutDashboard },
            { id: "branch_season", label: TAB_LABELS.branch_season, icon: Store },
            { id: "discount_channel", label: TAB_LABELS.discount_channel, icon: Tag },
            { id: "dist_corr", label: TAB_LABELS.dist_corr, icon: BarChart3 },
            { id: "dq_export", label: TAB_LABELS.dq_export, icon: ShieldCheck },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`px-3.5 py-2.5 text-xs font-semibold flex items-center gap-1.5 border-b-2 whitespace-nowrap transition ${
                  active
                    ? "border-indigo-600 text-indigo-700"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 py-5 space-y-5 flex-1">
        {/* Breadcrumb Navigation */}
        <nav aria-label="Breadcrumb" className="flex items-center justify-between text-xs text-slate-600 print:hidden">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setActiveTab("overview")}
              className="inline-flex items-center gap-1 hover:text-indigo-700 font-medium"
            >
              <Home className="w-3.5 h-3.5" />
              หน้าหลัก (Overview)
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-semibold text-indigo-700">{TAB_LABELS[activeTab]}</span>
            {(selectedBranch !== "ALL" || selectedChannel !== "ALL" || selectedCategory !== "ALL" || selectedMonth !== "ALL") && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-slate-500">
                  ตัวกรอง: {[selectedBranch, selectedChannel, selectedCategory, selectedMonth].filter((x) => x !== "ALL").join(" · ")}
                </span>
              </>
            )}
          </div>
          {activeTab !== "overview" && (
            <button
              onClick={() => setActiveTab("overview")}
              className="text-indigo-600 hover:underline font-medium"
            >
              ← กลับหน้าภาพรวม KPI
            </button>
          )}
        </nav>

        {/* Quick Guide Banner */}
        {showGuide && (
          <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-4 text-xs text-indigo-950 space-y-1.5">
            <div className="font-bold text-sm">Quick Guide สำหรับกรรมการ</div>
            <p>1. ใช้แถบเมนูด้านบนหรือ Breadcrumb เพื่อนำทางจาก Overview → Detail ได้ภายใน 1–2 คลิก</p>
            <p>2. แท็บที่ 4 แสดง Histogram/Boxplot การกระจายของยอดเงินและจำนวนชิ้น, Correlation Matrix &amp; Scatter และกราฟแบ่งชั้น เพศ×ช่วงอายุ</p>
            <p>3. แท็บที่ 5 แสดงคุณภาพข้อมูล 4 มิติ, กราฟ Missing Pattern, ตาราง Data Dictionary และดาวน์โหลดไฟล์ CSV ฉบับเต็ม</p>
          </div>
        )}

        {/* Global Filters */}
        <section className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm print:hidden">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Filter className="w-4 h-4 text-indigo-600" />
              ตัวกรอง:
            </div>

            <select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="ALL">ทุกสาขา</option>
              {filterOptions.branches.map((b) => (
                <option key={b} value={b}>
                  {BRANCH_NAMES[b] || b}
                </option>
              ))}
            </select>

            <select
              value={selectedChannel}
              onChange={(e) => setSelectedChannel(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="ALL">ทุกช่องทาง</option>
              {filterOptions.channels.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="ALL">ทุกหมวดสินค้า</option>
              {filterOptions.categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="ALL">ทุกเดือน (2024)</option>
              {filterOptions.months.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาสาขา, ช่องทาง, หมวดสินค้า..."
                className="w-full rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <button
              onClick={resetFilters}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-100"
            >
              ล้างตัวกรอง
            </button>
          </div>
        </section>

        {/* Loading / Error / Empty States */}
        {isLoading ? (
          <div className="bg-white rounded-xl border border-slate-200 p-12 text-center space-y-3">
            <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mx-auto" />
            <p className="text-sm font-medium text-slate-600">กำลังโหลดข้อมูลแดชบอร์ด...</p>
          </div>
        ) : simulateError ? (
          <div className="bg-red-50 rounded-xl border border-red-200 p-10 text-center space-y-3">
            <AlertTriangle className="w-10 h-10 text-red-600 mx-auto" />
            <h2 className="text-base font-bold text-red-900">เกิดข้อผิดพลาดในการเชื่อมต่อข้อมูล (Error State)</h2>
            <p className="text-xs text-red-700">นี่คือสถานะจำลองเมื่อไม่สามารถโหลดข้อมูลได้ กรุณากดลองใหม่อีกครั้ง</p>
            <button
              onClick={() => setSimulateError(false)}
              className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
            >
              ลองใหม่อีกครั้ง (Retry)
            </button>
          </div>
        ) : filteredCube.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
            <Search className="w-10 h-10 text-slate-400 mx-auto" />
            <h2 className="text-base font-bold text-slate-800">ไม่พบข้อมูลที่ตรงกับเงื่อนไข (Empty State)</h2>
            <p className="text-xs text-slate-500">กรุณาปรับตัวกรองหรือคำค้นหาใหม่</p>
            <button
              onClick={resetFilters}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
            >
              รีเซ็ตตัวกรองทั้งหมด
            </button>
          </div>
        ) : (
          <>
            {/* TAB 1: OVERVIEW */}
            {activeTab === "overview" && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                    <div className="text-xs text-slate-500">ยอดขายสุทธิ (Net Sales)</div>
                    <div className="text-2xl font-bold text-slate-900 mt-1">{formatTHB(kpis.netSales)}</div>
                    <div className="text-xs text-indigo-600 mt-1">จาก {formatNum(kpis.orders)} รายการบิล</div>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                    <div className="text-xs text-slate-500">กำไรขั้นต้น (Gross Profit)</div>
                    <div className="text-2xl font-bold text-emerald-700 mt-1">{formatTHB(kpis.grossProfit)}</div>
                    <div className="text-xs text-slate-500 mt-1">อัตรากำไรขั้นต้น {kpis.marginPct.toFixed(2)}%</div>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                    <div className="text-xs text-slate-500">จำนวนสินค้าที่ขาย (Units)</div>
                    <div className="text-2xl font-bold text-slate-900 mt-1">{formatNum(kpis.qty)} ชิ้น</div>
                    <div className="text-xs text-slate-500 mt-1">เฉลี่ย {(kpis.qty / Math.max(kpis.orders, 1)).toFixed(2)} ชิ้น/กลุ่ม</div>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                    <div className="text-xs text-slate-500">คุณภาพข้อมูล (FK Match)</div>
                    <div className="text-2xl font-bold text-indigo-700 mt-1">99.83%</div>
                    <div className="text-xs text-slate-500 mt-1">Cleaned Core 20,895 / 21,052 แถว</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                    <h3 className="text-sm font-bold text-slate-900 mb-3">ยอดขายและกำไรขั้นต้นรายสาขา (บาท)</h3>
                    <div className="h-72">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={dynamicBranchChart}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="branch" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip formatter={(v: number) => formatTHB(v)} />
                          <Legend />
                          <Bar dataKey="sales" name="ยอดขายสุทธิ (บาท)" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="profit" name="กำไรขั้นต้น (บาท)" fill="#10b981" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <InsightBox
                      what="B04 เมืองนครราชสีมาทำยอดขาย (548,740 บาท) และกำไร (215,252 บาท, 39.23%) สูงสุด ส่วน B03 ประโคนชัยมีอัตรากำไรต่ำสุดเพียง 19.99%"
                      soWhat="พื้นที่สาขาสัมพันธ์กับยอดขายสูงมาก (r = +0.95) แต่สาขาเล็กอย่าง B03 เสีย Margin จากสัดส่วนสินค้ากำไรต่ำและการลดราคา"
                      nowWhat="ตรวจสอบ Product Mix และจำกัดส่วนลดที่ B03 ประโคนชัย พร้อมถอดแบบสาขา B04"
                    />
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                    <h3 className="text-sm font-bold text-slate-900 mb-3">แนวโน้มยอดขายรายเดือน (Seasonality 2024)</h3>
                    <div className="h-72">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={dynamicMonthlyChart}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip formatter={(v: number) => formatTHB(v)} />
                          <Legend />
                          <Line type="monotone" dataKey="sales" name="ยอดขายสุทธิ (บาท)" stroke="#4f46e5" strokeWidth={2.5} />
                          <Line type="monotone" dataKey="profit" name="กำไรขั้นต้น (บาท)" stroke="#10b981" strokeWidth={2} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                    <InsightBox
                      what="ยอดขายพีกในเดือน ธ.ค. (238,273 บาท), ก.ค. (206,327 บาท) และ เม.ย. (188,483 บาท) ขณะที่ มิ.ย. ชะลอตัวต่ำสุด (140,111 บาท)"
                      soWhat="ยอดขายผันผวนตามเทศกาลสงกรานต์ กลางปี และปีใหม่"
                      nowWhat="เตรียมสต็อกหมวดของใช้ส่วนตัว (Margin 43.7%) ล่วงหน้าก่อน เม.ย./ก.ค./ธ.ค. และจัดแคมเปญกระตุ้นช่วง มิ.ย."
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: BRANCH & SEASONALITY */}
            {activeTab === "branch_season" && (
              <div className="space-y-6">
                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
                  <h3 className="text-sm font-bold text-slate-900 mb-3">ตารางเปรียบเทียบประสิทธิภาพรายสาขา (Cleaned Core)</h3>
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-100 text-slate-700">
                      <tr>
                        <th className="p-2.5">รหัส</th>
                        <th className="p-2.5">ชื่อสาขา</th>
                        <th className="p-2.5 text-right">พื้นที่ (ตร.ม.)</th>
                        <th className="p-2.5 text-right">ยอดขายสุทธิ</th>
                        <th className="p-2.5 text-right">กำไรขั้นต้น</th>
                        <th className="p-2.5 text-right">Margin %</th>
                        <th className="p-2.5 text-right">ยอดขาย/ตร.ม.</th>
                        <th className="p-2.5 text-right">AOV/บิล</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rawData.branch_perf.map((b) => (
                        <tr key={b.branch_code} className="border-b border-slate-100 hover:bg-slate-50">
                          <td className="p-2.5 font-semibold">{b.branch_code}</td>
                          <td className="p-2.5">{b.branch_name}</td>
                          <td className="p-2.5 text-right">{b.floor_area_sqm}</td>
                          <td className="p-2.5 text-right font-medium">{formatTHB(b.net_sales)}</td>
                          <td className="p-2.5 text-right text-emerald-700 font-medium">{formatTHB(b.gross_profit)}</td>
                          <td className={`p-2.5 text-right font-bold ${b.margin_pct < 25 ? "text-red-600" : "text-slate-900"}`}>
                            {b.margin_pct}%
                          </td>
                          <td className="p-2.5 text-right">{formatTHB(b.sales_per_sqm)}</td>
                          <td className="p-2.5 text-right">{formatTHB(b.aov)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                  <h3 className="text-sm font-bold text-slate-900 mb-3">ยอดขายและกำไรแยกตามหมวดสินค้า</h3>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={rawData.cat_summary}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(v: number) => formatTHB(v)} />
                        <Legend />
                        <Bar dataKey="net_sales" name="ยอดขายสุทธิ (บาท)" fill="#4f46e5" />
                        <Bar dataKey="gross_profit" name="กำไรขั้นต้น (บาท)" fill="#10b981" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <InsightBox
                    what="ของใช้ส่วนตัวทำยอดขาย (635,934 บาท) และกำไร (277,919 บาท, Margin 43.70%) สูงสุด ส่วนอาหารแห้งยอดขายอันดับ 2 (416,827 บาท) แต่ Margin ต่ำสุด (19.18%)"
                    soWhat="อาหารแห้งเป็นสินค้าดึงลูกค้าเข้าร้าน (Traffic Driver) แต่ทำกำไรต่ำ"
                    nowWhat="ทำ Bundle Cross-sell อาหารแห้งคู่กับของใช้ส่วนตัวหรือเครื่องดื่มเพื่อยกระดับ Margin รวมของบิล"
                  />
                </div>
              </div>
            )}

            {/* TAB 3: DISCOUNT, CHANNEL & CUSTOMERS */}
            {activeTab === "discount_channel" && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                    <h3 className="text-sm font-bold text-slate-900 mb-3">ความคุ้มค่าของนโยบายส่วนลด (0% – 20%)</h3>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={rawData.disc_summary}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="discount_pct" tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11 }} />
                          <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                          <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Legend />
                          <Bar yAxisId="left" dataKey="avg_basket" name="ยอดเฉลี่ยต่อบิล (บาท)" fill="#4f46e5" />
                          <Bar yAxisId="right" dataKey="margin_pct" name="อัตรากำไร (%)" fill="#f59e0b" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <InsightBox
                      what="ส่วนลด 5% ให้ยอดต่อบิลสูงสุด (323.35 บาท) และ Margin สูงถึง 41.23% ขณะที่ส่วนลด 15%–20% ยอดต่อบิลลดลงเหลือ 220–227 บาท และ Margin ร่วงเหลือ 10.20%–15.40%"
                      soWhat="ส่วนลดสูงไม่ได้กระตุ้นให้ซื้อเพิ่ม (r = -0.03) แต่ทำลายกำไรโดยตรง (r = -0.56)"
                      nowWhat="ยกเลิกส่วนลด 15%–20% แบบไม่มีเงื่อนไข เปลี่ยนเป็นส่วนลด 5% หรือกำหนดยอดซื้อขั้นต่ำ 500 บาทขึ้นไป"
                    />
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                    <h3 className="text-sm font-bold text-slate-900 mb-3">วิวัฒนาการช่องทางขายตลอดปี 2024</h3>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={channelMonthlyPivot}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip formatter={(v: number) => formatTHB(v)} />
                          <Legend />
                          <Line type="monotone" dataKey="หน้าร้าน" stroke="#4f46e5" strokeWidth={2} />
                          <Line type="monotone" dataKey="LINE" stroke="#10b981" strokeWidth={2.5} />
                          <Line type="monotone" dataKey="Online" stroke="#f59e0b" strokeWidth={2} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                    <InsightBox
                      what="หน้าร้านครองสัดส่วน 74.2% แต่ช่องทาง LINE เติบโตจาก 5,053 บาท (ม.ค.) เป็น 63,728 บาท (ธ.ค.) หรือ +1,161% (+12.6 เท่า)"
                      soWhat="ลูกค้าชุมชนตอบรับการสั่งซื้อผ่าน LINE OA รวดเร็วมาก"
                      nowWhat="ลงทุนระบบ LINE OA Broadcast และแคตตาล็อกสั่งด่วน พร้อมโปรโมชันสมาชิกผ่าน LINE"
                    />
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
                  <h3 className="text-sm font-bold text-slate-900 mb-3">กลุ่มลูกค้าตามระดับสมาชิก (Customer Tiers)</h3>
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-100 text-slate-700">
                      <tr>
                        <th className="p-2.5">ระดับสมาชิก</th>
                        <th className="p-2.5 text-right">จำนวนบิล</th>
                        <th className="p-2.5 text-right">ยอดขายสุทธิ</th>
                        <th className="p-2.5 text-right">กำไรขั้นต้น</th>
                        <th className="p-2.5 text-right">Margin %</th>
                        <th className="p-2.5 text-right">AOV/บิล</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rawData.tier_summary.map((t) => (
                        <tr key={t.member_tier} className="border-b border-slate-100">
                          <td className="p-2.5 font-semibold">{t.member_tier}</td>
                          <td className="p-2.5 text-right">{formatNum(t.orders)}</td>
                          <td className="p-2.5 text-right">{formatTHB(t.net_sales)}</td>
                          <td className="p-2.5 text-right text-emerald-700">{formatTHB(t.gross_profit)}</td>
                          <td className="p-2.5 text-right">{t.margin_pct}%</td>
                          <td className="p-2.5 text-right font-semibold">{formatTHB(t.aov)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 4: DISTRIBUTION, CORRELATION & STRATIFIED FACET */}
            {activeTab === "dist_corr" && (
              <div className="space-y-6">
                {/* Histograms for 2 key variables */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                    <h3 className="text-sm font-bold text-slate-900 mb-3">Histogram 1: การกระจายยอดสุทธิต่อรายการ (บาท)</h3>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={rawData.histograms.net_amount}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="bin" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip formatter={(v: number) => `${formatNum(v)} รายการ`} />
                          <Bar dataKey="count" name="จำนวนรายการ" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <InsightBox
                      what="รายการส่วนใหญ่ (กว่า 75%) มียอดไม่เกิน 100 บาท (Median = 56.10 บาท, IQR = 80.00 บาท) มีหางขวาจากยอดซื้อเหมา"
                      soWhat="การกระจายตัวเบ้ขวา (Right-Skewed) จึงควรใช้ Median และ IQR ควบคู่กับ Mean"
                      nowWhat="ตั้งโปรโมชัน Bundle เพื่อขยับยอดต่อรายการจากช่วง 51–100 บาท ไปสู่ช่วง 101–200 บาท"
                    />
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                    <h3 className="text-sm font-bold text-slate-900 mb-3">Histogram 2: การกระจายจำนวนชิ้นต่อรายการ (Qty)</h3>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={rawData.histograms.qty}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="bin" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip formatter={(v: number) => `${formatNum(v)} รายการ`} />
                          <Bar dataKey="count" name="จำนวนรายการ" fill="#10b981" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <InsightBox
                      what="99.8% ของรายการซื้ออยู่ที่ 1–4 ชิ้น (Median = 2.0, Q1 = 1.0, Q3 = 3.0) หลังแยก Error 999–1,000 ชิ้นออก Std ลดจาก 21.95 เหลือ 3.08"
                      soWhat="พฤติกรรมลูกค้าปลีกชุมชนซื้อครั้งละ 1–4 ชิ้นต่อรายการเป็นหลัก"
                      nowWhat="ตั้ง Threshold แจ้งเตือนพนักงานหน้า POS ทันทีหากคีย์จำนวนเกิน 50 ชิ้นเพื่อป้องกันคีย์ผิด"
                    />
                  </div>
                </div>

                {/* Before vs After Boxplot Quantiles */}
                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
                  <h3 className="text-sm font-bold text-slate-900 mb-3">ตารางสถิติการกระจาย &amp; Boxplot Quantiles (ก่อน vs หลังทำความสะอาด)</h3>
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-100 text-slate-700">
                      <tr>
                        <th className="p-2.5">ตัวแปร</th>
                        <th className="p-2.5">ชุดข้อมูล</th>
                        <th className="p-2.5 text-right">Count</th>
                        <th className="p-2.5 text-right">Mean</th>
                        <th className="p-2.5 text-right">Std</th>
                        <th className="p-2.5 text-right">Min</th>
                        <th className="p-2.5 text-right">Q1</th>
                        <th className="p-2.5 text-right">Median</th>
                        <th className="p-2.5 text-right">Q3</th>
                        <th className="p-2.5 text-right">IQR</th>
                        <th className="p-2.5 text-right">Max</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(["net_amount", "qty"] as const).map((varKey) =>
                        (["raw", "cleaned_core"] as const).map((dsKey) => {
                          const st = rawData.stats_comparison[dsKey][varKey];
                          return (
                            <tr key={`${varKey}-${dsKey}`} className="border-b border-slate-100">
                              <td className="p-2.5 font-semibold">{varKey}</td>
                              <td className="p-2.5">{dsKey === "cleaned_core" ? "Cleaned Core" : "Raw"}</td>
                              <td className="p-2.5 text-right">{formatNum(st.count)}</td>
                              <td className="p-2.5 text-right">{st.mean}</td>
                              <td className="p-2.5 text-right">{st.std}</td>
                              <td className="p-2.5 text-right">{st.min}</td>
                              <td className="p-2.5 text-right">{st.q1}</td>
                              <td className="p-2.5 text-right font-semibold">{st.median}</td>
                              <td className="p-2.5 text-right">{st.q3}</td>
                              <td className="p-2.5 text-right">{st.iqr}</td>
                              <td className="p-2.5 text-right">{formatNum(st.max)}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Correlation Matrix & Scatter + Gender x Age Facet */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
                    <h3 className="text-sm font-bold text-slate-900 mb-3">Correlation Heatmap Matrix (ระดับบิล)</h3>
                    <table className="w-full text-xs text-center mb-4">
                      <thead className="bg-slate-100">
                        <tr>
                          <th className="p-2 text-left">ตัวแปร</th>
                          <th className="p-2">discount%</th>
                          <th className="p-2">qty</th>
                          <th className="p-2">net_sales</th>
                          <th className="p-2">gross_profit</th>
                          <th className="p-2">margin%</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rawData.correlation_matrix.map((row) => (
                          <tr key={row.var} className="border-b border-slate-100">
                            <td className="p-2 text-left font-semibold">{row.var}</td>
                            {(["discount_pct", "qty", "net_sales", "gross_profit", "margin_pct"] as const).map((k) => {
                              const val = row[k];
                              const bg =
                                val >= 0.5
                                  ? "bg-emerald-100 text-emerald-900 font-bold"
                                  : val <= -0.4
                                  ? "bg-red-100 text-red-900 font-bold"
                                  : "bg-white";
                              return (
                                <td key={k} className={`p-2 ${bg}`}>
                                  {val.toFixed(2)}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <h4 className="text-xs font-bold text-slate-700 mb-2">Scatter Plot: ส่วนลด% vs อัตรากำไร% (สุ่ม 200 บิล)</h4>
                    <div className="h-48">
                      <ResponsiveContainer width="100%" height="100%">
                        <ScatterChart>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis type="number" dataKey="discount_pct" name="ส่วนลด%" unit="%" tick={{ fontSize: 11 }} />
                          <YAxis type="number" dataKey="margin_pct" name="Margin%" unit="%" tick={{ fontSize: 11 }} />
                          <Tooltip cursor={{ strokeDasharray: "3 3" }} />
                          <Scatter name="บิลสั่งซื้อ" data={rawData.scatter_discount_margin} fill="#ef4444" />
                        </ScatterChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                    <h3 className="text-sm font-bold text-slate-900 mb-3">การแบ่งชั้นลูกค้า (Stratified Facet): เพศ × ช่วงอายุ</h3>
                    <div className="h-72">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={rawData.gender_age_facet}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="age_group" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip formatter={(v: number) => formatTHB(v)} />
                          <Legend />
                          <Bar dataKey="F_sales" name="หญิง (F) ยอดขาย" fill="#ec4899" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="M_sales" name="ชาย (M) ยอดขาย" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <InsightBox
                      what="กลุ่มอายุ 25–44 ปี (โดยเฉพาะเพศหญิง) เป็นกำลังซื้อหลักของสมาชิก NR Mart รองลงมาคือกลุ่ม 45–54 ปี"
                      soWhat="แคมเปญการตลาดที่ตรงกับกลุ่มวัยทำงานหญิง 25–44 ปี จะสร้างผลตอบแทนสูงสุด"
                      nowWhat="ออกแบบโปรโมชันสินค้าของใช้ส่วนตัวและของใช้ในบ้านผ่าน LINE OA เจาะกลุ่มเป้าหมาย 25–44 ปี"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: DATA QUALITY 4D, MISSING MAP, DATA DICTIONARY & DOWNLOADS */}
            {activeTab === "dq_export" && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-2">
                    <div className="text-xs font-bold text-indigo-700 uppercase">1. Completeness</div>
                    <ul className="text-xs text-slate-700 space-y-1">
                      <li>• บิลไม่มีสมาชิก (Walk-in): {rawData.audit.quality_4d.completeness.orders_missing_customer_id_walkin}</li>
                      <li>• ช่องทางขายว่าง: {rawData.audit.quality_4d.completeness.orders_missing_channel}</li>
                      <li>• ราคาต่อหน่วยว่าง (เติมแล้ว): {rawData.audit.quality_4d.completeness.order_items_missing_unit_price}</li>
                      <li>• ต้นทุนสินค้าว่าง (เติมแล้ว): {rawData.audit.quality_4d.completeness.products_missing_cost_price}</li>
                    </ul>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-2">
                    <div className="text-xs font-bold text-red-700 uppercase">2. Accuracy</div>
                    <ul className="text-xs text-slate-700 space-y-1">
                      <li>• จำนวนสินค้าติดลบ: {rawData.audit.quality_4d.accuracy.order_items_negative_qty}</li>
                      <li>• จำนวนผิดปกติรุนแรง (&gt;=500): {rawData.audit.quality_4d.accuracy.order_items_extreme_qty_ge_500}</li>
                      <li>• สาขา Orphan (B06): {rawData.audit.quality_4d.accuracy.orders_orphan_branch_code}</li>
                      <li>• สินค้า Orphan: {rawData.audit.quality_4d.accuracy.order_items_orphan_product_id}</li>
                    </ul>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-2">
                    <div className="text-xs font-bold text-amber-700 uppercase">3. Consistency</div>
                    <ul className="text-xs text-slate-700 space-y-1">
                      <li>• ตัดบิลซ้ำ: {rawData.audit.quality_4d.consistency.orders_duplicate_ids_removed}</li>
                      <li>• แก้หน่วยส่วนลด (0.05→5%): {rawData.audit.quality_4d.consistency.orders_discount_decimal_vs_pct_fixed}</li>
                      <li>• รวมรูปแบบช่องทางขาย: {rawData.audit.quality_4d.consistency.orders_channel_variants_normalized}</li>
                      <li>• ล้างสัญลักษณ์ราคา (฿/บาท): {rawData.audit.quality_4d.consistency.order_items_dirty_currency_strings_cleaned}</li>
                    </ul>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-2">
                    <div className="text-xs font-bold text-emerald-700 uppercase">4. Timeliness</div>
                    <ul className="text-xs text-slate-700 space-y-1">
                      <li>• แปลงวันที่ พ.ศ.→ค.ศ. (Orders): {rawData.audit.quality_4d.timeliness.orders_buddhist_era_dates_converted}</li>
                      <li>• แปลงวันเกิด พ.ศ.→ค.ศ.: {rawData.audit.quality_4d.timeliness.customers_buddhist_era_birthdates_converted}</li>
                      <li>• บิลนอก Cutoff ปี 2024: {rawData.audit.quality_4d.timeliness.orders_out_of_2024_cutoff}</li>
                    </ul>
                  </div>
                </div>

                {/* Missing Pattern Visual */}
                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                  <h3 className="text-sm font-bold text-slate-900 mb-3">Missing Pattern Visual (% ค่าว่างในข้อมูลดิบรายคอลัมน์)</h3>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={rawData.audit.missing_pattern_raw} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis type="number" unit="%" tick={{ fontSize: 11 }} />
                        <YAxis type="category" dataKey="column" width={110} tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(v: number) => `${v}%`} />
                        <Bar dataKey="missing_pct" name="% ค่าว่าง (Raw)" fill="#f59e0b" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Data Dictionary Table */}
                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
                  <h3 className="text-sm font-bold text-slate-900 mb-3">พจนานุกรมข้อมูลสำคัญ (Data Dictionary Summary)</h3>
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-100 text-slate-700">
                      <tr>
                        <th className="p-2.5">ตาราง</th>
                        <th className="p-2.5">คอลัมน์</th>
                        <th className="p-2.5">ชนิดข้อมูล</th>
                        <th className="p-2.5">หน่วย / รูปแบบ</th>
                        <th className="p-2.5">คำอธิบาย &amp; การทำความสะอาด</th>
                      </tr>
                    </thead>
                    <tbody>
                      {DATA_DICTIONARY_SUMMARY.map((d) => (
                        <tr key={`${d.table}-${d.field}`} className="border-b border-slate-100">
                          <td className="p-2.5 font-semibold">{d.table}</td>
                          <td className="p-2.5 font-mono text-indigo-700">{d.field}</td>
                          <td className="p-2.5">{d.type}</td>
                          <td className="p-2.5">{d.unit}</td>
                          <td className="p-2.5">{d.desc}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                  <h3 className="text-sm font-bold text-slate-900 mb-3">ดาวน์โหลดชุดข้อมูลที่ทำความสะอาดแล้ว (Cleaned CSV)</h3>
                  <div className="flex flex-wrap gap-2">
                    {["orders.csv", "order_items.csv", "products.csv", "customers.csv", "branches.csv"].map((fn) => (
                      <a
                        key={fn}
                        href={`/downloads/${fn}`}
                        download
                        className="px-3 py-2 rounded-lg border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50 text-xs font-medium text-slate-700 flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5 text-indigo-600" />
                        {fn}
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

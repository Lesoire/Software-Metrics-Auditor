import { useState, useCallback, useMemo } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, RadarChart, Radar, PolarGrid, PolarAngleAxis, ReferenceLine } from "recharts";

/* ═══════════════════════════════════════════════════════════════
   DEMO CODE — example Python module used in the lab assignment
═══════════════════════════════════════════════════════════════ */
const DEMO_CODE = `def calculate_shipping(weight, distance, shipping_type, client_status, is_fragile, warehouse_id):
    trace_id = f"W{warehouse_id}-D{distance}"
    base_rate = 50
    final_cost = 0
    if shipping_type == "EXPRESS":
        multiplier = 2.5
    elif shipping_type == "STANDARD":
        multiplier = 1.0
    else:
        multiplier = 0.8
    weight_fee = weight * 1.5
    distance_fee = distance * 0.1
    if is_fragile:
        fragile_insurance = 100
    else:
        fragile_insurance = 0
    if client_status == "GOLD":
        discount = 0.20
    elif client_status == "SILVER":
        discount = 0.10
    else:
        discount = 0
    final_cost = (base_rate * multiplier) + weight_fee + distance_fee + fragile_insurance
    final_cost = final_cost * (1 - discount)
    return final_cost`;

/* ═══════════════════════════════════════════════════════════════
   HALSTEAD ANALYSIS ENGINE
═══════════════════════════════════════════════════════════════ */
const PY_OPERATORS = [
  "def","return","if","elif","else","for","while","and","or","not","in","is",
  "=","==","!=","<",">","<=",">=","+=","-=","*=","/=",
  "+","-","*","/","//","%","**",
  "(",")","{","}","[","]",",",":",".","->","f\"",
];
const PY_KEYWORDS_AS_OPS = new Set(["def","return","if","elif","else","for","while","and","or","not","in","is"]);

function analyzeHalstead(code) {
  const lines = code.split("\n");
  const opCount = {};
  const operandCount = {};

  const addOp  = (k) => { opCount[k]  = (opCount[k]  || 0) + 1; };
  const addOp2 = (k) => { operandCount[k] = (operandCount[k] || 0) + 1; };

  const tokenRe = /\b([a-zA-Z_][a-zA-Z0-9_]*)\b|(\d+(?:\.\d+)?)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|([=!<>+\-*/%,(){}[\]:.])/g;
  const strLiterals = new Set();

  for (const line of lines) {
    const stripped = line.replace(/#.*$/, "").trim();
    if (!stripped) continue;

    // detect f-string / string literals
    const strRe = /f?"[^"]*"|f?'[^']*'/g;
    let sm;
    while ((sm = strRe.exec(stripped)) !== null) strLiterals.add(sm[0]);

    let m;
    const re = new RegExp(tokenRe.source, "g");
    while ((m = re.exec(stripped)) !== null) {
      const tok = m[0];
      if (PY_KEYWORDS_AS_OPS.has(tok)) { addOp(tok); continue; }
      if (/^[=!<>+\-*/%,(){}[\]:.]+$/.test(tok)) { addOp(tok); continue; }
      if (/^\d+(\.\d+)?$/.test(tok)) { addOp2(tok); continue; }
      if (/^["']/.test(tok)) { addOp2(tok); continue; }
      if (/^[a-zA-Z_]/.test(tok)) { addOp2(tok); continue; }
    }
  }

  const n1 = Object.keys(opCount).length;
  const n2 = Object.keys(operandCount).length;
  const N1 = Object.values(opCount).reduce((a, b) => a + b, 0);
  const N2 = Object.values(operandCount).reduce((a, b) => a + b, 0);
  const n = n1 + n2;
  const N = N1 + N2;
  const V = N * Math.log2(Math.max(n, 2));
  const D = (n1 / 2) * (N2 / Math.max(n2, 1));
  const E = V * D;
  const T = E / 18;
  const B = Math.pow(E, 2/3) / 3000;

  return {
    n1, n2, N1, N2, n, N,
    V: parseFloat(V.toFixed(2)),
    D: parseFloat(D.toFixed(2)),
    E: parseFloat(E.toFixed(2)),
    T: parseFloat(T.toFixed(2)),
    B: parseFloat(B.toFixed(4)),
    operators: Object.entries(opCount).sort((a,b)=>b[1]-a[1]).map(([k,v])=>({name:k,count:v})),
    operands:  Object.entries(operandCount).sort((a,b)=>b[1]-a[1]).map(([k,v])=>({name:k,count:v})),
  };
}

/* ═══════════════════════════════════════════════════════════════
   McCABE ANALYSIS ENGINE
═══════════════════════════════════════════════════════════════ */
function analyzeMcCabe(code) {
  const predicates = [];
  const lines = code.split("\n");
  const predRe = /\b(if|elif|else|for|while|and|or|except)\b/g;
  let P = 0;
  lines.forEach((line, i) => {
    const stripped = line.replace(/#.*$/, "");
    let m;
    const localPreds = [];
    const re = new RegExp(predRe.source, "g");
    while ((m = re.exec(stripped)) !== null) {
      if (m[1] !== "else") { // else doesn't add a new path
        P++;
        localPreds.push(m[1]);
      }
    }
    if (localPreds.length > 0) {
      predicates.push({ line: i + 1, code: line.trim(), keywords: localPreds });
    }
  });
  const VG = P + 1;
  let risk = "Проста";
  let riskColor = "#22c55e";
  let verdict = "safe";
  if (VG > 20) { risk = "Надскладна"; riskColor = "#ef4444"; verdict = "critical"; }
  else if (VG > 10) { risk = "Складна"; riskColor = "#f97316"; verdict = "warning"; }
  else if (VG > 5)  { risk = "Помірна";  riskColor = "#eab308"; verdict = "warning"; }

  const testHours = (VG * 0.5).toFixed(1);
  return { P, VG, risk, riskColor, verdict, predicates, testHours };
}

/* ═══════════════════════════════════════════════════════════════
   CHEPIN ANALYSIS ENGINE
═══════════════════════════════════════════════════════════════ */
const WEIGHTS = { P: 1, M: 2, C: 3, T: 0.5 };

function extractVariables(code) {
  const vars = new Set();
  // function params
  const paramRe = /def\s+\w+\s*\(([^)]*)\)/g;
  let m;
  while ((m = paramRe.exec(code)) !== null) {
    m[1].split(",").forEach(p => {
      const name = p.trim().split("=")[0].trim().split(":")[0].trim();
      if (name && name !== "self") vars.add(name);
    });
  }
  // assignments
  const assignRe = /^\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*(?:[+\-*\/]?=)/gm;
  while ((m = assignRe.exec(code)) !== null) {
    if (!["True","False","None"].includes(m[1])) vars.add(m[1]);
  }
  return [...vars];
}

function guessType(name, code) {
  // Simple heuristic for auto-classification
  const isParam = new RegExp(`def\\s+\\w+\\s*\\([^)]*\\b${name}\\b`).test(code);
  const isControlKw = /^(if|for|while|elif)$/.test(name);
  // Check if used in if/elif conditions
  const inCondition = new RegExp(`(if|elif)\\s+.*\\b${name}\\b`).test(code);
  // Check if modified (assigned inside body)
  const bodyAssign = new RegExp(`^\\s{4,}${name}\\s*=`, "m").test(code);

  if (name.includes("id") || name.startsWith("trace") || name.startsWith("tmp") || name.startsWith("log")) return "T";
  if (inCondition && isParam) return "C";
  if (bodyAssign && !isParam) return "M";
  if (isParam) return "P";
  return "M";
}

/* ═══════════════════════════════════════════════════════════════
   STYLES
═══════════════════════════════════════════════════════════════ */
const C = {
  bg: "#05111a",
  panel: "#081922",
  border: "#0d2535",
  accent: "#00d4ff",
  green: "#22c55e",
  yellow: "#eab308",
  orange: "#f97316",
  red: "#ef4444",
  text: "#cde4f0",
  muted: "#4a7080",
  mono: "'JetBrains Mono', 'Fira Code', 'Courier New', monospace",
  sans: "'Inter', 'Segoe UI', sans-serif",
};

const VERDICT_CFG = {
  safe:     { label: "✅  RELEASE RECOMMENDED",     bg: "#052010", border: "#22c55e", text: "#4ade80" },
  warning:  { label: "⚠️  WARNING — REVIEW NEEDED",  bg: "#1a1200", border: "#eab308", text: "#facc15" },
  critical: { label: "🚨  REFACTORING REQUIRED",     bg: "#1a0505", border: "#ef4444", text: "#f87171" },
};

/* ═══════════════════════════════════════════════════════════════
   SMALL COMPONENTS
═══════════════════════════════════════════════════════════════ */
function KPI({ label, value, sub, color }) {
  return (
    <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderLeft: `3px solid ${color||C.accent}`, borderRadius: 8, padding: "12px 16px", flex: 1, minWidth: 110 }}>
      <div style={{ fontSize: 9, color: C.muted, textTransform: "uppercase", letterSpacing: "0.1em", fontFamily: C.mono, marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color: color || C.accent, fontFamily: C.mono, lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontSize: 10, color: C.muted, marginTop: 3 }}>{sub}</div>}
    </div>
  );
}

function SectionHead({ icon, title }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, paddingBottom: 10, marginBottom: 14, borderBottom: `1px solid ${C.border}` }}>
      <span style={{ fontSize: 18 }}>{icon}</span>
      <h3 style={{ margin: 0, fontSize: 11, fontFamily: C.mono, color: C.accent, letterSpacing: "0.12em", textTransform: "uppercase", fontWeight: 700 }}>{title}</h3>
    </div>
  );
}

const Tip = ({ children, kind = "info" }) => {
  const colors = { info: C.accent, warn: C.yellow, ok: C.green };
  return (
    <div style={{ background: `${colors[kind]}10`, border: `1px solid ${colors[kind]}33`, borderRadius: 6, padding: "9px 13px", fontSize: 10.5, color: colors[kind], fontFamily: C.sans, marginTop: 10, lineHeight: 1.5 }}>
      {children}
    </div>
  );
};

const CustomTT = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: "#071520", border: `1px solid ${C.accent}33`, padding: "8px 12px", borderRadius: 6, fontFamily: C.mono, fontSize: 11 }}>
      <div style={{ color: C.accent, marginBottom: 3 }}>{label}</div>
      {payload.map((p, i) => <div key={i} style={{ color: p.fill || "#e2f0fb" }}>{p.name}: {p.value}</div>)}
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════
   CHEPIN TABLE
═══════════════════════════════════════════════════════════════ */
function ChepinTable({ code }) {
  const vars = useMemo(() => extractVariables(code), [code]);
  const [types, setTypes] = useState(() => {
    const t = {};
    vars.forEach(v => { t[v] = guessType(v, code); });
    return t;
  });

  const setType = (v, t) => setTypes(prev => ({ ...prev, [v]: t }));

  const counts = { P: 0, M: 0, C: 0, T: 0 };
  vars.forEach(v => { counts[types[v] || "M"]++; });
  const Q = Object.entries(counts).reduce((s, [k, cnt]) => s + WEIGHTS[k] * cnt, 0);

  const catColor = { P: C.accent, M: C.green, C: C.orange, T: C.muted };
  const catLabel = { P: "Input (P)", M: "Modified (M)", C: "Control (C)", T: "Trash (T)" };

  return (
    <div>
      <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
        {Object.entries(counts).map(([k, cnt]) => (
          <div key={k} style={{ background: `${catColor[k]}15`, border: `1px solid ${catColor[k]}44`, borderRadius: 6, padding: "8px 14px", fontFamily: C.mono }}>
            <div style={{ fontSize: 9, color: catColor[k], letterSpacing: "0.1em" }}>{catLabel[k]}</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: catColor[k] }}>{cnt}</div>
            <div style={{ fontSize: 9, color: C.muted }}>× {WEIGHTS[k]} = {(cnt * WEIGHTS[k]).toFixed(1)}</div>
          </div>
        ))}
        <div style={{ background: "#ffffff10", border: "1px solid #ffffff33", borderRadius: 6, padding: "8px 14px", fontFamily: C.mono, marginLeft: "auto" }}>
          <div style={{ fontSize: 9, color: C.text, letterSpacing: "0.1em" }}>Q TOTAL</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: Q > 20 ? C.red : Q > 10 ? C.yellow : C.green }}>{Q.toFixed(1)}</div>
        </div>
      </div>

      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: C.mono, fontSize: 11 }}>
          <thead>
            <tr style={{ background: "#0d1f2d" }}>
              {["Змінна", "Категорія", "Вага", "Обґрунтування"].map(h => (
                <th key={h} style={{ padding: "8px 12px", color: C.muted, textAlign: "left", fontSize: 9, letterSpacing: "0.1em", textTransform: "uppercase", borderBottom: `1px solid ${C.border}` }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {vars.map((v, i) => {
              const t = types[v] || "M";
              const justifications = {
                P: "Вхідний параметр функції — не змінюється",
                M: "Проміжна/результуюча змінна — змінюється всередині",
                C: "Керуюча змінна — визначає гілку виконання",
                T: "Службова змінна — не впливає на результат",
              };
              return (
                <tr key={v} style={{ background: i % 2 === 0 ? `${C.panel}` : "#050f18" }}>
                  <td style={{ padding: "7px 12px", color: C.text, fontWeight: 600 }}>{v}</td>
                  <td style={{ padding: "7px 12px" }}>
                    <select
                      value={t}
                      onChange={e => setType(v, e.target.value)}
                      style={{ background: `${catColor[t]}20`, border: `1px solid ${catColor[t]}55`, color: catColor[t], borderRadius: 4, padding: "3px 8px", fontFamily: C.mono, fontSize: 11, cursor: "pointer" }}
                    >
                      {["P","M","C","T"].map(opt => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                  </td>
                  <td style={{ padding: "7px 12px", color: catColor[t], fontWeight: 700 }}>{WEIGHTS[t]}</td>
                  <td style={{ padding: "7px 12px", color: C.muted, fontSize: 10 }}>{justifications[t]}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Tip kind={Q > 25 ? "warn" : "ok"}>
        <b>Q = {Q.toFixed(1)}</b> — {Q <= 10 ? "Низька складність, легко підтримувати." : Q <= 20 ? "Помірна складність — рекомендована часткова декомпозиція." : "Висока складність! Рекомендується декомпозиція на 2-3 підфункції."}
      </Tip>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   CFG VISUALIZER (SVG)
═══════════════════════════════════════════════════════════════ */
function CfgVisualizer({ predicates }) {
  if (!predicates.length) return <div style={{ color: C.muted, fontSize: 11, fontFamily: C.mono, padding: 20 }}>Предикатних вузлів не знайдено.</div>;

  const nodes = [{ id: 0, label: "START", pred: false }, ...predicates.map((p, i) => ({ id: i + 1, label: `P${i+1}: ${p.keywords.join(",")}`, pred: true, lineNum: p.line })), { id: predicates.length + 1, label: "END", pred: false }];
  const W = 520, H = Math.max(200, nodes.length * 56 + 40);
  const cx = W / 2;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", maxWidth: W, display: "block", margin: "0 auto" }}>
      <defs>
        <marker id="arr" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
          <path d="M0,0 L0,6 L8,3 z" fill={C.accent} />
        </marker>
      </defs>
      {nodes.map((node, i) => {
        const y = 30 + i * 56;
        const nextY = 30 + (i + 1) * 56;
        const isLast = i === nodes.length - 1;
        const rx = node.pred ? 8 : 20;
        const fill = node.pred ? "#0a1f30" : node.id === 0 ? "#052015" : "#1a0a05";
        const stroke = node.pred ? C.accent : node.id === 0 ? C.green : C.orange;
        return (
          <g key={node.id}>
            {!isLast && (
              <line x1={cx} y1={y + 18} x2={cx} y2={nextY - 18} stroke={C.accent} strokeWidth={1.5} strokeOpacity={0.5} markerEnd="url(#arr)" />
            )}
            {node.pred && i > 0 && i < nodes.length - 1 && (
              <path d={`M${cx + 80},${y} C${cx + 150},${y} ${cx + 150},${y + 56} ${cx + 80},${y + 56}`} stroke={C.muted} strokeWidth={1} fill="none" strokeDasharray="4 3" />
            )}
            <rect x={cx - 110} y={y - 16} width={220} height={32} rx={rx} fill={fill} stroke={stroke} strokeWidth={node.pred ? 1.5 : 1} />
            <text x={cx} y={y + 5} textAnchor="middle" fill={stroke} fontSize={10} fontFamily={C.mono} fontWeight={node.pred ? 700 : 400}>
              {node.label.length > 28 ? node.label.slice(0, 27) + "…" : node.label}
            </text>
            {node.lineNum && <text x={cx + 115} y={y + 5} textAnchor="start" fill={C.muted} fontSize={9} fontFamily={C.mono}>:{node.lineNum}</text>}
          </g>
        );
      })}
    </svg>
  );
}

/* ═══════════════════════════════════════════════════════════════
   EXPORT
═══════════════════════════════════════════════════════════════ */
function exportJSON(code, hal, mc) {
  const data = {
    timestamp: new Date().toISOString(),
    halstead: { n1: hal.n1, n2: hal.n2, N1: hal.N1, N2: hal.N2, n: hal.n, N: hal.N, V: hal.V, D: hal.D, E: hal.E, T: hal.T, B: hal.B },
    mccabe: { P: mc.P, VG: mc.VG, risk: mc.risk, testHours: mc.testHours },
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = "metrics_report.json"; a.click();
}

/* ═══════════════════════════════════════════════════════════════
   MAIN APP
═══════════════════════════════════════════════════════════════ */
const TABS = ["🔬 Холстед", "🌿 Мак-Кейб", "📊 Чепін", "📋 Звіт"];

export default function MetricsAudit() {
  const [code, setCode] = useState(DEMO_CODE);
  const [activeTab, setActiveTab] = useState(0);
  const [analyzed, setAnalyzed] = useState(false);
  const [hal, setHal] = useState(null);
  const [mc, setMc]   = useState(null);

  const runAudit = useCallback(() => {
    setHal(analyzeHalstead(code));
    setMc(analyzeMcCabe(code));
    setAnalyzed(true);
    setActiveTab(0);
  }, [code]);

  const overallVerdict = useMemo(() => {
    if (!hal || !mc) return null;
    if (mc.VG > 20 || hal.B > 1.0) return "critical";
    if (mc.VG > 10 || hal.B > 0.5) return "warning";
    return "safe";
  }, [hal, mc]);

  const radarData = hal ? [
    { metric: "Volume", value: Math.min(100, hal.V / 10), full: 100 },
    { metric: "Difficulty", value: Math.min(100, hal.D * 5), full: 100 },
    { metric: "Effort", value: Math.min(100, hal.E / 200), full: 100 },
    { metric: "Bug Risk", value: Math.min(100, hal.B * 200), full: 100 },
    { metric: "V(G)", value: Math.min(100, (mc?.VG || 0) * 5), full: 100 },
  ] : [];

  return (
    <div style={{ minHeight: "100vh", background: C.bg, fontFamily: C.sans, color: C.text }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;700&family=Inter:wght@400;500;700&display=swap');
        * { box-sizing: border-box; }
        textarea { resize: vertical; }
        ::-webkit-scrollbar { width: 4px; background: ${C.bg}; }
        ::-webkit-scrollbar-thumb { background: ${C.border}; border-radius: 2px; }
        select option { background: #081922; }
      `}</style>

      {/* HEADER */}
      <div style={{ background: "#040d14", borderBottom: `1px solid ${C.border}`, padding: "16px 28px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <div style={{ fontFamily: C.mono, fontSize: 20, fontWeight: 700, color: C.text, letterSpacing: "-0.02em" }}>
            <span style={{ color: C.accent }}>⚙</span> Software <span style={{ color: C.accent }}>Metrics</span> Auditor
          </div>
          <div style={{ fontSize: 10, color: C.muted, fontFamily: C.mono, marginTop: 2, letterSpacing: "0.1em" }}>
            ХОЛСТЕД · МАК-КЕЙБ · ЧЕПІН · ЛР №5 · ElectroSoftware
          </div>
        </div>
        {analyzed && overallVerdict && (
          <div style={{ ...VERDICT_CFG[overallVerdict], border: `1px solid`, padding: "8px 18px", borderRadius: 8, fontFamily: C.mono, fontSize: 12, fontWeight: 700, letterSpacing: "0.05em" }}>
            {VERDICT_CFG[overallVerdict].label}
          </div>
        )}
      </div>

      <div style={{ maxWidth: 1300, margin: "0 auto", padding: "20px 24px" }}>

        {/* CODE INPUT */}
        <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 12, padding: 20, marginBottom: 20 }}>
          <SectionHead icon="📝" title="Вхідний код для аналізу" />
          <div style={{ display: "flex", gap: 10, marginBottom: 10, flexWrap: "wrap" }}>
            <select style={{ background: "#0a1f30", border: `1px solid ${C.border}`, color: C.text, padding: "6px 12px", borderRadius: 6, fontFamily: C.mono, fontSize: 11 }}>
              <option>Python (.py)</option>
              <option>JavaScript (.js)</option>
              <option>C++ (.cpp)</option>
            </select>
            <button onClick={() => setCode(DEMO_CODE)} style={{ padding: "6px 14px", background: "transparent", border: `1px solid ${C.border}`, color: C.muted, borderRadius: 6, cursor: "pointer", fontSize: 11, fontFamily: C.mono }}>
              ↺ Demo (CalculateShipping)
            </button>
            <button onClick={() => setCode("")} style={{ padding: "6px 14px", background: "transparent", border: `1px solid ${C.border}`, color: C.muted, borderRadius: 6, cursor: "pointer", fontSize: 11, fontFamily: C.mono }}>
              ✕ Очистити
            </button>
          </div>
          <textarea
            value={code}
            onChange={e => setCode(e.target.value)}
            style={{ width: "100%", minHeight: 200, background: "#030c13", border: `1px solid ${C.border}`, color: "#a8d8ea", fontFamily: C.mono, fontSize: 12, lineHeight: 1.6, padding: 14, borderRadius: 8, outline: "none" }}
            placeholder="Вставте або введіть код для аналізу..."
            spellCheck={false}
          />
          <div style={{ marginTop: 12, display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap" }}>
            {analyzed && hal && (
              <button onClick={() => exportJSON(code, hal, mc)} style={{ padding: "10px 20px", background: "transparent", border: `1px solid ${C.accent}44`, color: C.accent, borderRadius: 8, cursor: "pointer", fontSize: 11, fontFamily: C.mono }}>
                ↓ JSON
              </button>
            )}
            <button onClick={runAudit} style={{ padding: "10px 28px", background: `linear-gradient(135deg, #00d4ff22, #00d4ff11)`, border: `1px solid ${C.accent}`, color: C.accent, borderRadius: 8, cursor: "pointer", fontSize: 12, fontFamily: C.mono, fontWeight: 700, letterSpacing: "0.08em" }}>
              ▶ ЗАПУСТИТИ АУДИТ
            </button>
          </div>
        </div>

        {analyzed && hal && mc && (
          <>
            {/* KPI ROW */}
            <div style={{ display: "flex", gap: 10, marginBottom: 20, flexWrap: "wrap" }}>
              <KPI label="Об'єм V" value={hal.V} sub="біт інформації" color={C.accent} />
              <KPI label="Складність D" value={hal.D} sub="концептуальна" color={C.yellow} />
              <KPI label="Зусилля E" value={hal.E.toLocaleString()} sub="елементарних оп." color={C.orange} />
              <KPI label="Помилки B" value={hal.B} sub={hal.B < 0.5 ? "✓ норма" : "⚠ підвищений"} color={hal.B < 0.5 ? C.green : C.red} />
              <KPI label="V(G)" value={mc.VG} sub={mc.risk} color={mc.riskColor} />
              <KPI label="Час тестування" value={mc.testHours + "г"} sub={`${mc.VG} тест-кейсів × 0.5г`} color={C.accent} />
            </div>

            {/* TABS */}
            <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 12, overflow: "hidden" }}>
              <div style={{ display: "flex", borderBottom: `1px solid ${C.border}` }}>
                {TABS.map((t, i) => (
                  <button key={i} onClick={() => setActiveTab(i)} style={{ flex: 1, padding: "13px 6px", background: activeTab === i ? "#0a1f30" : "transparent", border: "none", borderBottom: activeTab === i ? `2px solid ${C.accent}` : "2px solid transparent", color: activeTab === i ? C.accent : C.muted, cursor: "pointer", fontSize: 11, fontFamily: C.mono, letterSpacing: "0.04em", transition: "all 0.2s" }}>
                    {t}
                  </button>
                ))}
              </div>

              <div style={{ padding: 22 }}>

                {/* TAB 0 — HALSTEAD */}
                {activeTab === 0 && (
                  <div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                      {/* Operators */}
                      <div>
                        <SectionHead icon="⚙️" title={`Оператори (n1=${hal.n1}, N1=${hal.N1})`} />
                        <div style={{ maxHeight: 240, overflowY: "auto" }}>
                          <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: C.mono, fontSize: 11 }}>
                            <thead><tr style={{ background: "#0d1f2d" }}>
                              <th style={{ padding: "6px 10px", color: C.muted, textAlign: "left", fontSize: 9, textTransform: "uppercase" }}>Оператор</th>
                              <th style={{ padding: "6px 10px", color: C.muted, textAlign: "right", fontSize: 9, textTransform: "uppercase" }}>Кількість</th>
                            </tr></thead>
                            <tbody>{hal.operators.map((op, i) => (
                              <tr key={i} style={{ background: i % 2 === 0 ? C.panel : "#050f18" }}>
                                <td style={{ padding: "5px 10px", color: C.accent }}>{op.name}</td>
                                <td style={{ padding: "5px 10px", color: C.text, textAlign: "right" }}>{op.count}</td>
                              </tr>
                            ))}</tbody>
                          </table>
                        </div>
                      </div>
                      {/* Operands */}
                      <div>
                        <SectionHead icon="📦" title={`Операнди (n2=${hal.n2}, N2=${hal.N2})`} />
                        <div style={{ maxHeight: 240, overflowY: "auto" }}>
                          <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: C.mono, fontSize: 11 }}>
                            <thead><tr style={{ background: "#0d1f2d" }}>
                              <th style={{ padding: "6px 10px", color: C.muted, textAlign: "left", fontSize: 9, textTransform: "uppercase" }}>Операнд</th>
                              <th style={{ padding: "6px 10px", color: C.muted, textAlign: "right", fontSize: 9, textTransform: "uppercase" }}>Кількість</th>
                            </tr></thead>
                            <tbody>{hal.operands.map((op, i) => (
                              <tr key={i} style={{ background: i % 2 === 0 ? C.panel : "#050f18" }}>
                                <td style={{ padding: "5px 10px", color: C.green }}>{op.name}</td>
                                <td style={{ padding: "5px 10px", color: C.text, textAlign: "right" }}>{op.count}</td>
                              </tr>
                            ))}</tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                    {/* Chart */}
                    <div style={{ marginTop: 20 }}>
                      <SectionHead icon="📊" title="Метрики Холстеда" />
                      <ResponsiveContainer width="100%" height={200}>
                        <BarChart data={[
                          { name: "n (словник)", value: hal.n },
                          { name: "N (довжина)", value: hal.N },
                          { name: "V (об'єм)", value: hal.V },
                          { name: "D (склад.)", value: hal.D },
                        ]} margin={{ top: 5, right: 20, bottom: 20, left: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
                          <XAxis dataKey="name" tick={{ fontSize: 10, fill: C.muted, fontFamily: C.mono }} angle={-10} textAnchor="end" />
                          <YAxis tick={{ fontSize: 10, fill: C.muted }} />
                          <Tooltip content={<CustomTT />} />
                          <Bar dataKey="value" name="Значення" fill={C.accent} radius={[4,4,0,0]} fillOpacity={0.8} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    {/* Formula trace */}
                    <div style={{ marginTop: 16, background: "#030c13", borderRadius: 8, padding: "14px 16px", fontFamily: C.mono, fontSize: 11, color: C.muted, lineHeight: 2 }}>
                      <div>n = n1 + n2 = {hal.n1} + {hal.n2} = <b style={{ color: C.text }}>{hal.n}</b></div>
                      <div>N = N1 + N2 = {hal.N1} + {hal.N2} = <b style={{ color: C.text }}>{hal.N}</b></div>
                      <div>V = N × log₂(n) = {hal.N} × log₂({hal.n}) = <b style={{ color: C.accent }}>{hal.V}</b></div>
                      <div>D = (n1/2) × (N2/n2) = ({hal.n1}/2) × ({hal.N2}/{hal.n2}) = <b style={{ color: C.yellow }}>{hal.D}</b></div>
                      <div>E = V × D = {hal.V} × {hal.D} = <b style={{ color: C.orange }}>{hal.E}</b></div>
                      <div>T = E / 18 = {hal.E} / 18 = <b style={{ color: C.text }}>{hal.T}</b> сек</div>
                      <div>B = E²/³ / 3000 = <b style={{ color: hal.B < 0.5 ? C.green : C.red }}>{hal.B}</b> {hal.B < 0.5 ? "✓" : "⚠"}</div>
                    </div>
                  </div>
                )}

                {/* TAB 1 — McCABE */}
                {activeTab === 1 && (
                  <div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                      <div>
                        <SectionHead icon="🌿" title={`Предикатні вузли (P=${mc.P})`} />
                        <div style={{ maxHeight: 320, overflowY: "auto" }}>
                          {mc.predicates.map((p, i) => (
                            <div key={i} style={{ display: "flex", gap: 10, padding: "7px 10px", background: i % 2 === 0 ? C.panel : "#050f18", borderRadius: 4, marginBottom: 3, fontFamily: C.mono, fontSize: 11, alignItems: "center" }}>
                              <span style={{ color: C.accent, minWidth: 28 }}>P{i+1}</span>
                              <span style={{ color: C.muted, minWidth: 32 }}>:{p.line}</span>
                              <span style={{ color: C.text, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.code}</span>
                              <span style={{ color: C.orange, fontSize: 9 }}>[{p.keywords.join(",")}]</span>
                            </div>
                          ))}
                        </div>
                        <div style={{ marginTop: 14, background: "#030c13", borderRadius: 8, padding: "12px 14px", fontFamily: C.mono, fontSize: 11, color: C.muted, lineHeight: 1.9 }}>
                          <div>P = {mc.P} предикатних вузлів</div>
                          <div>V(G) = P + 1 = {mc.P} + 1 = <b style={{ color: mc.riskColor, fontSize: 15 }}>{mc.VG}</b></div>
                          <div>Категорія NIST: <b style={{ color: mc.riskColor }}>{mc.risk}</b> (1-10: проста, 11-20: складна)</div>
                          <div>Тест-кейсів: <b style={{ color: C.text }}>{mc.VG}</b> (Basis Path Testing)</div>
                          <div>Час QA: {mc.VG} × 0.5г = <b style={{ color: C.text }}>{mc.testHours}г</b></div>
                        </div>
                        <Tip kind={mc.VG <= 10 ? "ok" : mc.VG <= 20 ? "warn" : "warn"}>
                          {mc.VG <= 10 ? `✅ V(G)=${mc.VG} ≤ 10 — Release Recommended за NIST.` : `⚠️ V(G)=${mc.VG} > 10 — Рекомендується рефакторинг (декомпозиція).`}
                        </Tip>
                      </div>
                      {/* CFG */}
                      <div>
                        <SectionHead icon="🗺️" title="Control Flow Graph (CFG)" />
                        <div style={{ background: "#030c13", borderRadius: 8, padding: 14, overflowY: "auto", maxHeight: 420 }}>
                          <CfgVisualizer predicates={mc.predicates} />
                        </div>
                      </div>
                    </div>

                    {/* Test cases */}
                    <div style={{ marginTop: 20 }}>
                      <SectionHead icon="🧪" title="Basis Path Testing — тест-кейси" />
                      <Tip kind="info">
                        Мінімум <b>{mc.VG} тест-кейсів</b> для 100% покриття всіх логічних шляхів. Кожен предикатний вузол має бути перевірений у True та False станах.
                      </Tip>
                    </div>
                  </div>
                )}

                {/* TAB 2 — CHEPIN */}
                {activeTab === 2 && (
                  <div>
                    <SectionHead icon="📊" title="Класифікація змінних (метрика Чепіна)" />
                    <Tip kind="info">
                      Змінюйте категорію кожної змінної через dropdown — показник Q перераховується миттєво. P=Input(1), M=Modified(2), C=Control(3), T=Trash(0.5)
                    </Tip>
                    <div style={{ marginTop: 14 }}>
                      <ChepinTable code={code} />
                    </div>
                  </div>
                )}

                {/* TAB 3 — REPORT */}
                {activeTab === 3 && (
                  <div>
                    <SectionHead icon="📋" title="Managerial Report" />
                    {/* Radar */}
                    <div style={{ display: "grid", gridTemplateColumns: "280px 1fr", gap: 20 }}>
                      <div style={{ background: "#030c13", borderRadius: 8, padding: 10 }}>
                        <ResponsiveContainer width="100%" height={220}>
                          <RadarChart data={radarData}>
                            <PolarGrid stroke={C.border} />
                            <PolarAngleAxis dataKey="metric" tick={{ fontSize: 10, fill: C.muted, fontFamily: C.mono }} />
                            <Radar dataKey="value" stroke={C.accent} fill={C.accent} fillOpacity={0.15} strokeWidth={2} />
                          </RadarChart>
                        </ResponsiveContainer>
                      </div>

                      <div style={{ fontFamily: C.sans, fontSize: 11, lineHeight: 1.7, color: C.text }}>
                        <div style={{ ...VERDICT_CFG[overallVerdict], border: `1px solid`, padding: "10px 16px", borderRadius: 8, marginBottom: 14, fontFamily: C.mono, fontSize: 13, fontWeight: 700 }}>
                          {VERDICT_CFG[overallVerdict].label}
                        </div>

                        <div style={{ background: "#030c13", borderRadius: 8, padding: "14px 16px" }}>
                          <div style={{ color: C.accent, fontWeight: 700, marginBottom: 8, fontFamily: C.mono, fontSize: 11 }}>МЕТРИКИ ХОЛСТЕДА</div>
                          <div>• Об'єм V = <b>{hal.V}</b> — {hal.V < 300 ? "невеликий, код легко читати" : "великий, підвищена когнітивна складність"}</div>
                          <div>• Складність D = <b>{hal.D}</b> — {hal.D < 15 ? "помірна" : "висока"}</div>
                          <div>• Зусилля E = <b>{hal.E.toLocaleString()}</b> елементарних операцій</div>
                          <div>• Час розробки T ≈ <b>{(hal.T / 60).toFixed(1)} хв</b></div>
                          <div>• Прогноз помилок B = <b style={{ color: hal.B < 0.5 ? C.green : C.red }}>{hal.B}</b> {hal.B < 0.5 ? "— модуль надійний ✓" : "— потрібен Code Review ⚠"}</div>

                          <div style={{ color: C.orange, fontWeight: 700, marginBottom: 8, marginTop: 14, fontFamily: C.mono, fontSize: 11 }}>МАК-КЕЙБ V(G)</div>
                          <div>• Цикломатичне число V(G) = <b style={{ color: mc.riskColor }}>{mc.VG}</b></div>
                          <div>• Категорія NIST: <b style={{ color: mc.riskColor }}>{mc.risk}</b></div>
                          <div>• Мінімум тест-кейсів: <b>{mc.VG}</b> (Basis Path Testing)</div>
                          <div>• Бюджет QA: <b>{mc.testHours} людино-годин</b></div>

                          <div style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${C.border}`, color: C.muted, fontSize: 10.5, lineHeight: 1.8 }}>
                            <b style={{ color: C.text }}>Рекомендація PM:</b>{" "}
                            {overallVerdict === "safe"
                              ? `Модуль готовий до інтеграції. B=${hal.B} < 0.5 та V(G)=${mc.VG} ≤ 10 — обидва показники в нормі. Достатньо стандартного Unit-тестування.`
                              : overallVerdict === "warning"
                              ? `Модуль потребує Code Review перед релізом. Показники на межі норми. Рекомендується провести всі ${mc.VG} Basis Path тест-кейси.`
                              : `REFACTORING REQUIRED. Показники перевищують норму. Рекомендується декомпозиція на менші функції та повторний аудит.`
                            }
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {!analyzed && (
          <div style={{ textAlign: "center", padding: "60px 20px", color: C.muted, fontFamily: C.mono, fontSize: 13 }}>
            Вставте код вище та натисніть <span style={{ color: C.accent }}>▶ ЗАПУСТИТИ АУДИТ</span>
          </div>
        )}
      </div>

      <div style={{ textAlign: "center", padding: "14px", fontFamily: C.mono, fontSize: 9, color: "#0d2535", borderTop: `1px solid ${C.border}` }}>
        Software Metrics Auditor · Холстед · Мак-Кейб · Чепін · Лабораторна 5 · ElectroSoftware
      </div>
    </div>
  );
}
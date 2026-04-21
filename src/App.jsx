import { useState, useMemo, useRef, useEffect } from "react";

const uid = () => Math.random().toString(36).slice(2, 10);
const CATS = ["Work", "Finance", "Study", "Health", "Personal", "Admin"];
const CC = { Work: "#6C8EEF", Finance: "#50C878", Study: "#C792EA", Health: "#FF8A80", Personal: "#FFD54F", Admin: "#80DEEA" };
const ENERGIES = ["Deep Work", "Medium", "Low Energy"];
const E_ICON = { "Deep Work": "🔴", "Medium": "🟡", "Low Energy": "🟢" };
const TODAY_STR = new Date().toISOString().slice(0, 10);

function fmtDate(d) {
  if (!d) return "—";
  return new Date(d + "T12:00").toLocaleDateString("es-AR", { day: "numeric", month: "short" });
}

function getScoreColor(score, allScores) {
  const vals = Object.values(allScores).sort((a, b) => a - b);
  if (vals.length === 0) return "#888";
  const idx = vals.findIndex(v => v >= score);
  const pct = vals.length > 1 ? (idx < 0 ? 1 : idx / (vals.length - 1)) : 0.5;
  if (pct < 0.5) {
    const t = pct * 2;
    return `rgb(${Math.round(80 + t * 175)},${Math.round(200 - t * 55)},${Math.round(120 - t * 50)})`;
  }
  const t = (pct - 0.5) * 2;
  return `rgb(255,${Math.round(145 - t * 100)},${Math.round(70 - t * 30)})`;
}

function getScoreLabel(score, allScores) {
  const vals = Object.values(allScores).sort((a, b) => a - b);
  if (vals.length === 0) return "";
  const idx = vals.findIndex(v => v >= score);
  const pct = vals.length > 1 ? (idx < 0 ? 1 : idx / (vals.length - 1)) : 0.5;
  if (pct >= 0.75) return "Crítica";
  if (pct >= 0.5) return "Alta";
  if (pct >= 0.25) return "Media";
  return "Baja";
}

const DEFAULT_WEIGHTS = { urgency: 3, impact: 3, deadline: 2, energy: 0.8, postpone: 2 };

function calcRaw(t, weights) {
  const w = weights || DEFAULT_WEIGHTS;
  const U = t.urgency || 1;
  const I = t.impact || 1;
  let DP = 0;
  if (t.deadline) {
    const days = (new Date(t.deadline) - new Date()) / 864e5;
    DP = days <= 0 ? 5 : days <= 1 ? 4.5 : days <= 3 ? 3.5 : days <= 7 ? 2.5 : days <= 14 ? 1.5 : 0.5;
  }
  const PP = Math.min((t.postponed || 0) * w.postpone, 8);
  const EB = t.energy === "Deep Work" ? 1.5 : t.energy === "Medium" ? 0.5 : 0;
  return U * w.urgency + I * w.impact + DP * w.deadline + PP + EB * w.energy;
}

function scoreAllTasks(tasks, weights) {
  const active = tasks.filter(t => t.status === "active");
  if (active.length === 0) return {};
  const raws = {};
  active.forEach(t => { raws[t.id] = calcRaw(t, weights); });
  const vals = Object.values(raws);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const range = max - min || 1;
  const out = {};
  active.forEach(t => { out[t.id] = Math.round(15 + ((raws[t.id] - min) / range) * 85); });
  return out;
}

function deriveWeights(calibrationData) {
  if (calibrationData.length < 3) return DEFAULT_WEIGHTS;
  const n = calibrationData.length;
  const keys = ["urgency", "impact", "consequence", "effort"];
  const weights = { ...DEFAULT_WEIGHTS };
  keys.forEach(k => {
    let sumXY = 0, sumX = 0, sumY = 0, sumX2 = 0;
    calibrationData.forEach(d => {
      const x = d[k] || 1;
      const y = d.overall || 1;
      sumXY += x * y; sumX += x; sumY += y; sumX2 += x * x;
    });
    const correlation = (n * sumXY - sumX * sumY) / Math.sqrt((n * sumX2 - sumX * sumX) * n || 1);
    const w = Math.max(0.5, Math.min(5, 1 + correlation * 3));
    if (k === "urgency") weights.urgency = w;
    if (k === "impact") weights.impact = w;
    if (k === "consequence") weights.deadline = w * 0.7;
    if (k === "effort") weights.energy = w * 0.4;
  });
  return weights;
}

const BATCH_RULES = [
  { name: "🏠 Hogar / Mantenimiento", match: t => t.cat === "Personal" && t.energy === "Low Energy" },
  { name: "📞 Llamadas / Hablar", match: t => /hablar|llamar|contestar/i.test(t.title) },
  { name: "🏦 Trámites / Finanzas", match: t => t.cat === "Finance" || t.cat === "Admin" },
  { name: "📚 Estudio / Deep Work", match: t => t.cat === "Study" && t.energy === "Deep Work" },
  { name: "💼 Networking / Carrera", match: t => t.cat === "Work" && t.impact >= 4 },
];

function getBatches(tasks) {
  const active = tasks.filter(t => t.status === "active");
  return BATCH_RULES.map(r => ({
    ...r,
    items: active.filter(r.match),
    totalMin: active.filter(r.match).reduce((s, t) => s + (t.minutes || 0), 0),
  })).filter(b => b.items.length >= 2);
}

const INIT = [
  { id: uid(), title: "Contestar Accenture", cat: "Work", urgency: 5, impact: 4, deadline: null, minutes: 15, energy: "Medium", nextStep: "", status: "active", postponed: 0, created: "2026-04-21", modified: "2026-04-21" },
  { id: uid(), title: "Hablar con head trader y Coki", cat: "Work", urgency: 4, impact: 5, deadline: null, minutes: 15, energy: "Medium", nextStep: "", status: "active", postponed: 0, created: "2026-04-06", modified: "2026-04-06" },
  { id: uid(), title: "UTDT Portfolio Optimization problem set", cat: "Study", urgency: 4, impact: 4, deadline: "2026-04-28", minutes: 150, energy: "Deep Work", nextStep: "", status: "active", postponed: 0, created: "2026-04-06", modified: "2026-04-06" },
  { id: uid(), title: "Network — outreach LinkedIn", cat: "Work", urgency: 3, impact: 5, deadline: null, minutes: 40, energy: "Medium", nextStep: "", status: "active", postponed: 1, created: "2026-04-03", modified: "2026-04-15" },
  { id: uid(), title: "Objetivos — definir medibles y accionables", cat: "Work", urgency: 3, impact: 5, deadline: null, minutes: 60, energy: "Deep Work", nextStep: "", status: "active", postponed: 0, created: "2026-04-06", modified: "2026-04-06" },
  { id: uid(), title: "Hacer Arca Master", cat: "Finance", urgency: 3, impact: 4, deadline: null, minutes: 30, energy: "Medium", nextStep: "", status: "active", postponed: 0, created: "2026-04-21", modified: "2026-04-21" },
  { id: uid(), title: "Hacer template de tracking objetivos", cat: "Work", urgency: 2, impact: 4, deadline: null, minutes: 60, energy: "Deep Work", nextStep: "", status: "active", postponed: 0, created: "2026-04-21", modified: "2026-04-21" },
  { id: uid(), title: "CFA candidacy — registrar", cat: "Study", urgency: 3, impact: 4, deadline: null, minutes: 20, energy: "Low Energy", nextStep: "", status: "active", postponed: 0, created: "2026-04-06", modified: "2026-04-06" },
  { id: uid(), title: "Subir cierres de cuenta", cat: "Finance", urgency: 3, impact: 3, deadline: null, minutes: 20, energy: "Low Energy", nextStep: "", status: "active", postponed: 0, created: "2026-04-21", modified: "2026-04-21" },
  { id: uid(), title: "Hacer task manager JP Morgan", cat: "Work", urgency: 3, impact: 3, deadline: null, minutes: 45, energy: "Medium", nextStep: "", status: "active", postponed: 0, created: "2026-04-21", modified: "2026-04-21" },
  { id: uid(), title: "Hablar con Pablo", cat: "Work", urgency: 3, impact: 3, deadline: null, minutes: 15, energy: "Low Energy", nextStep: "", status: "active", postponed: 0, created: "2026-04-21", modified: "2026-04-21" },
  { id: uid(), title: "Crédito bancario — averiguar", cat: "Finance", urgency: 2, impact: 3, deadline: null, minutes: 30, energy: "Medium", nextStep: "", status: "active", postponed: 0, created: "2026-04-06", modified: "2026-04-06" },
  { id: uid(), title: "Ver bancos", cat: "Finance", urgency: 2, impact: 3, deadline: null, minutes: 30, energy: "Medium", nextStep: "", status: "active", postponed: 0, created: "2026-04-21", modified: "2026-04-21" },
  { id: uid(), title: "Anthropic curso — avanzar", cat: "Study", urgency: 2, impact: 3, deadline: null, minutes: 45, energy: "Deep Work", nextStep: "", status: "active", postponed: 0, created: "2026-04-06", modified: "2026-04-06" },
  { id: uid(), title: "Anotaciones con Claude", cat: "Study", urgency: 2, impact: 3, deadline: null, minutes: 30, energy: "Medium", nextStep: "", status: "active", postponed: 0, created: "2026-04-21", modified: "2026-04-21" },
  { id: uid(), title: "Hacer organizador de tareas (Claude)", cat: "Study", urgency: 2, impact: 3, deadline: null, minutes: 90, energy: "Deep Work", nextStep: "", status: "active", postponed: 0, created: "2026-04-06", modified: "2026-04-06" },
  { id: uid(), title: "Hacer cuentas de X (Twitter)", cat: "Work", urgency: 1, impact: 3, deadline: null, minutes: 30, energy: "Medium", nextStep: "", status: "active", postponed: 0, created: "2026-04-06", modified: "2026-04-06" },
  { id: uid(), title: "Cédula del auto", cat: "Admin", urgency: 3, impact: 2, deadline: null, minutes: 60, energy: "Low Energy", nextStep: "", status: "active", postponed: 0, created: "2026-04-06", modified: "2026-04-06" },
  { id: uid(), title: "Turno registro civil", cat: "Admin", urgency: 3, impact: 2, deadline: null, minutes: 10, energy: "Low Energy", nextStep: "", status: "active", postponed: 0, created: "2026-04-06", modified: "2026-04-06" },
  { id: uid(), title: "Banco — trámite", cat: "Finance", urgency: 2, impact: 2, deadline: null, minutes: 45, energy: "Low Energy", nextStep: "", status: "active", postponed: 2, created: "2026-04-01", modified: "2026-04-14" },
  { id: uid(), title: "Ver beneficios Omint y psicóloga", cat: "Health", urgency: 2, impact: 2, deadline: null, minutes: 20, energy: "Low Energy", nextStep: "", status: "active", postponed: 0, created: "2026-04-21", modified: "2026-04-21" },
  { id: uid(), title: "Omint — psicóloga y anteojos", cat: "Health", urgency: 2, impact: 2, deadline: null, minutes: 20, energy: "Low Energy", nextStep: "", status: "active", postponed: 0, created: "2026-04-21", modified: "2026-04-21" },
  { id: uid(), title: "Deportes Di Tella", cat: "Health", urgency: 2, impact: 2, deadline: null, minutes: 15, energy: "Low Energy", nextStep: "", status: "active", postponed: 0, created: "2026-04-21", modified: "2026-04-21" },
  { id: uid(), title: "Peaje — resolver tag", cat: "Admin", urgency: 2, impact: 1, deadline: null, minutes: 15, energy: "Low Energy", nextStep: "", status: "active", postponed: 0, created: "2026-04-06", modified: "2026-04-06" },
  { id: uid(), title: "Sastre", cat: "Personal", urgency: 2, impact: 1, deadline: null, minutes: 45, energy: "Low Energy", nextStep: "", status: "active", postponed: 0, created: "2026-04-06", modified: "2026-04-06" },
  { id: uid(), title: "Ver yale (cerradura)", cat: "Personal", urgency: 2, impact: 1, deadline: null, minutes: 30, energy: "Low Energy", nextStep: "", status: "active", postponed: 0, created: "2026-04-06", modified: "2026-04-06" },
  { id: uid(), title: "Hablar con electricista", cat: "Personal", urgency: 2, impact: 1, deadline: null, minutes: 10, energy: "Low Energy", nextStep: "", status: "active", postponed: 0, created: "2026-04-21", modified: "2026-04-21" },
  { id: uid(), title: "Comprar piso silla (protector)", cat: "Personal", urgency: 1, impact: 1, deadline: null, minutes: 15, energy: "Low Energy", nextStep: "", status: "active", postponed: 0, created: "2026-04-21", modified: "2026-04-21" },
  { id: uid(), title: "Buscar discos de Mariano", cat: "Personal", urgency: 1, impact: 1, deadline: null, minutes: 20, energy: "Low Energy", nextStep: "", status: "active", postponed: 0, created: "2026-04-06", modified: "2026-04-06" },
  { id: uid(), title: "Wireless CarPlay — instalar", cat: "Personal", urgency: 1, impact: 1, deadline: null, minutes: 30, energy: "Low Energy", nextStep: "", status: "active", postponed: 0, created: "2026-04-06", modified: "2026-04-06" },
  { id: uid(), title: "Ordenar heladera", cat: "Personal", urgency: 1, impact: 1, deadline: null, minutes: 30, energy: "Low Energy", nextStep: "", status: "active", postponed: 0, created: "2026-04-06", modified: "2026-04-06" },
  { id: uid(), title: "Lavar sábanas extra", cat: "Personal", urgency: 1, impact: 1, deadline: null, minutes: 30, energy: "Low Energy", nextStep: "", status: "active", postponed: 0, created: "2026-04-21", modified: "2026-04-21" },
  { id: uid(), title: "Limpiar filtro aire acondicionado", cat: "Personal", urgency: 1, impact: 1, deadline: null, minutes: 20, energy: "Low Energy", nextStep: "", status: "active", postponed: 0, created: "2026-04-21", modified: "2026-04-21" },
  { id: uid(), title: "Arcos — ir", cat: "Personal", urgency: 1, impact: 1, deadline: null, minutes: 60, energy: "Low Energy", nextStep: "", status: "active", postponed: 0, created: "2026-04-06", modified: "2026-04-06" },
];

const CAP_STEPS = [
  { key: "title", label: "¿Qué necesitás hacer?", type: "text", ph: "Ej: Sacar turno registro civil" },
  { key: "cat", label: "Categoría", type: "cat" },
  { key: "energy", label: "Nivel de energía requerido", type: "energy" },
  { key: "deadline", label: "¿Tiene fecha límite?", type: "deadline" },
  { key: "minutes", label: "¿Cuántos minutos lleva?", type: "minutes" },
  { key: "urgency", label: "¿Qué tan urgente es?", type: "scale", lo: "sin apuro", hi: "urgente" },
  { key: "impact", label: "¿Cuánto impacta en tu carrera o finanzas?", type: "scale", lo: "nada", hi: "mucho" },
  { key: "consequence", label: "¿Qué tan grave es NO hacerlo?", type: "scale", lo: "no pasa nada", hi: "consecuencias serias" },
  { key: "effort", label: "¿Cuánto esfuerzo mental requiere?", type: "scale", lo: "mecánico", hi: "intenso" },
  { key: "overall", label: "Para VOS, ¿qué tan prioritaria sentís que es? (tu instinto)", type: "scale", lo: "baja", hi: "máxima" },
  { key: "nextStep", label: "Primer paso concreto (opcional)", type: "text", ph: "Ej: Abrir web → completar form", opt: true },
];

function SideBtn({ label, icon, active, onClick, count, dot, meta }) {
  return (
    <button onClick={onClick} style={{
      display: "flex", alignItems: "center", gap: 9, padding: "7px 10px",
      border: "none", borderRadius: 7, fontSize: 13, textAlign: "left", width: "100%",
      background: active ? "#1a1a2e" : "transparent", color: active ? "#e0e0e0" : "#777",
      cursor: "pointer", fontFamily: "inherit", transition: "all .12s",
    }}>
      {dot && <span style={{ width: 8, height: 8, borderRadius: "50%", background: dot, flexShrink: 0 }} />}
      {icon && !dot && <span style={{ fontSize: 14, width: 18, textAlign: "center" }}>{icon}</span>}
      <span style={{ flex: 1 }}>{label}</span>
      {meta && <span style={{ fontSize: 10, color: "#444" }}>{meta}</span>}
      {count > 0 && <span style={{ fontSize: 11, color: "#555", background: "#1a1a1e", padding: "1px 7px", borderRadius: 10 }}>{count}</span>}
    </button>
  );
}

function Chip({ label, active, onClick, color }) {
  return (
    <button onClick={onClick} style={{
      border: "1px solid", borderRadius: 6, padding: "4px 10px", fontSize: 12,
      background: active ? (color || "#6C8EEF") + "22" : "#1e1e22",
      borderColor: active ? (color || "#6C8EEF") : "#2a2a2e",
      color: active ? (color || "#6C8EEF") : "#888",
      cursor: "pointer", fontFamily: "inherit", transition: "all .12s",
    }}>{label}</button>
  );
}

function Det({ label, val, color }) {
  return (
    <div>
      <div style={{ fontSize: 10, color: "#555", textTransform: "uppercase", letterSpacing: 0.4 }}>{label}</div>
      <div style={{ fontSize: 13, color: color || "#ccc" }}>{val}</div>
    </div>
  );
}

function StatCard({ val, label, color }) {
  return (
    <div style={{ background: "#18181c", border: "1px solid #222226", borderRadius: 10, padding: 14, textAlign: "center" }}>
      <div style={{ fontFamily: "'Outfit'", fontSize: 26, fontWeight: 700, color }}>{val}</div>
      <div style={{ fontSize: 10, color: "#555", marginTop: 2, textTransform: "uppercase", letterSpacing: 0.5 }}>{label}</div>
    </div>
  );
}

function EditableScale({ label, val, taskId, field, editField, setEditField, doSaveField }) {
  const isEditing = editField && editField.id === taskId && editField.field === field;
  return (
    <div>
      <div style={{ fontSize: 10, color: "#555", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 4 }}>{label}</div>
      {isEditing ? (
        <div style={{ display: "flex", gap: 4 }}>
          {[1, 2, 3, 4, 5].map(n => (
            <button key={n} onClick={() => { doSaveField(taskId, field, n); }} style={{
              width: 26, height: 26, border: "1px solid", borderRadius: 6, fontSize: 12, fontWeight: 700,
              background: val === n ? "#6C8EEF22" : "#1e1e22",
              borderColor: val === n ? "#6C8EEF" : "#2a2a2e",
              color: val === n ? "#6C8EEF" : "#aaa", cursor: "pointer", fontFamily: "inherit",
            }}>{n}</button>
          ))}
        </div>
      ) : (
        <div style={{ fontSize: 13, color: "#ccc", cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}
          onClick={() => setEditField({ id: taskId, field })}>
          <span>{val}/5</span>
          <span style={{ fontSize: 10, color: "#555" }}>✎</span>
        </div>
      )}
    </div>
  );
}

function FilterGroup({ label, children }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <span style={{ fontSize: 11, color: "#555", whiteSpace: "nowrap" }}>{label}</span>
      <div style={{ display: "flex", gap: 4 }}>{children}</div>
    </div>
  );
}

export default function TimeOS() {
  const [tasks, setTasks] = useState(INIT);
  const [view, setView] = useState("tasks");
  const [expandedId, setExpandedId] = useState(null);
  const [editField, setEditField] = useState(null);
  const [editVal, setEditVal] = useState("");
  const [capturing, setCapturing] = useState(false);
  const [capStep, setCapStep] = useState(0);
  const [draft, setDraft] = useState({});
  const [showCompleted, setShowCompleted] = useState(false);
  const [showEliminated, setShowEliminated] = useState(false);
  const [toast, setToast] = useState(null);
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({ cat: null, energy: null, urgMin: null, impMin: null, scoreRange: null, dateFrom: null });
  const [calibrationData, setCalibrationData] = useState([]);
  const inputRef = useRef(null);

  useEffect(() => {
    if (capturing && inputRef.current) inputRef.current.focus();
  }, [capturing, capStep]);

  const flash = (m) => { setToast(m); setTimeout(() => setToast(null), 2800); };
  const weights = useMemo(() => deriveWeights(calibrationData), [calibrationData]);
  const scores = useMemo(() => scoreAllTasks(tasks, weights), [tasks, weights]);

  const doComplete = (id) => {
    setTasks(ts => ts.map(t => t.id === id ? { ...t, status: "done", modified: TODAY_STR } : t));
    flash("✓ Completada");
  };
  const doEliminate = (id) => {
    setTasks(ts => ts.map(t => t.id === id ? { ...t, status: "eliminated", modified: TODAY_STR } : t));
    setExpandedId(null);
    flash("✕ Eliminada");
  };
  const doRestore = (id) => {
    setTasks(ts => ts.map(t => t.id === id ? { ...t, status: "active", modified: TODAY_STR } : t));
  };
  const doPermDelete = (id) => setTasks(ts => ts.filter(t => t.id !== id));
  const doPostpone = (id) => {
    setTasks(ts => ts.map(t => t.id === id ? { ...t, postponed: (t.postponed || 0) + 1, modified: TODAY_STR } : t));
    flash("↻ Pospuesta — sube en prioridad");
  };
  const doSaveField = (id, field, val) => {
    setTasks(ts => ts.map(t => t.id === id ? { ...t, [field]: val, modified: TODAY_STR } : t));
    setEditField(null);
  };

  const startCapture = () => { setDraft({}); setCapStep(0); setCapturing(true); };
  const setD = (k, v) => setDraft(d => ({ ...d, [k]: v }));
  const capNext = () => {
    if (capStep < CAP_STEPS.length - 1) {
      setCapStep(s => s + 1);
    } else {
      if (draft.urgency && draft.impact && draft.overall) {
        setCalibrationData(cd => [...cd, {
          urgency: draft.urgency, impact: draft.impact,
          consequence: draft.consequence || 1, effort: draft.effort || 1,
          overall: draft.overall,
        }]);
      }
      const t = {
        id: uid(), title: draft.title || "Sin título", cat: draft.cat || "Personal",
        energy: draft.energy || "Medium", deadline: draft.deadline || null,
        urgency: draft.urgency || 2, impact: draft.impact || 2,
        minutes: draft.minutes || 30, nextStep: draft.nextStep || "",
        status: "active", postponed: 0, created: TODAY_STR, modified: TODAY_STR,
      };
      setTasks(ts => [t, ...ts]);
      setCapturing(false);
      flash("✓ Tarea agregada");
    }
  };
  const capBack = () => { if (capStep > 0) setCapStep(s => s - 1); };

  const active = useMemo(() => {
    let f = tasks.filter(t => t.status === "active");
    if (search) { const q = search.toLowerCase(); f = f.filter(t => t.title.toLowerCase().includes(q)); }
    if (filters.cat) f = f.filter(t => t.cat === filters.cat);
    if (filters.energy) f = f.filter(t => t.energy === filters.energy);
    if (filters.urgMin) f = f.filter(t => t.urgency >= filters.urgMin);
    if (filters.impMin) f = f.filter(t => t.impact >= filters.impMin);
    if (filters.scoreRange) f = f.filter(t => {
      const s = scores[t.id] || 0;
      return s >= filters.scoreRange[0] && s <= filters.scoreRange[1];
    });
    if (filters.dateFrom) f = f.filter(t => t.created >= filters.dateFrom);
    return f.sort((a, b) => (scores[b.id] || 0) - (scores[a.id] || 0));
  }, [tasks, search, filters, scores]);

  const completed = useMemo(() => tasks.filter(t => t.status === "done").sort((a, b) => b.modified.localeCompare(a.modified)), [tasks]);
  const eliminated = useMemo(() => tasks.filter(t => t.status === "eliminated"), [tasks]);
  const activeAll = useMemo(() => tasks.filter(t => t.status === "active"), [tasks]);
  const batches = useMemo(() => getBatches(tasks), [tasks]);
  const postponedTasks = useMemo(() => activeAll.filter(t => t.postponed > 0).sort((a, b) => b.postponed - a.postponed), [activeAll]);
  const totalActiveMin = activeAll.reduce((s, t) => s + (t.minutes || 0), 0);
  const hasFilters = Object.values(filters).some(v => v !== null);

  const catStats = useMemo(() => {
    const r = {};
    CATS.forEach(c => {
      const ct = activeAll.filter(t => t.cat === c);
      r[c] = { count: ct.length, mins: ct.reduce((s, t) => s + (t.minutes || 0), 0) };
    });
    return r;
  }, [activeAll]);

  const clearFilters = () => setFilters({ cat: null, energy: null, urgMin: null, impMin: null, scoreRange: null, dateFrom: null });

  const previewScore = useMemo(() => {
    if (!draft.title) return null;
    const p = { ...draft, urgency: draft.urgency || 2, impact: draft.impact || 2, minutes: draft.minutes || 30, energy: draft.energy || "Medium", postponed: 0, status: "active", id: "__preview" };
    const tempTasks = [...tasks, p];
    const tempScores = scoreAllTasks(tempTasks, weights);
    return tempScores["__preview"] || 50;
  }, [draft, tasks, weights]);

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#111114", color: "#e0e0e0", fontFamily: "'DM Sans', 'Outfit', sans-serif", fontSize: 14 }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&family=DM+Sans:ital,wght@0,400;0,500;0,600;1,400&display=swap');
        *{box-sizing:border-box;margin:0;padding:0}
        ::-webkit-scrollbar{width:5px}::-webkit-scrollbar-track{background:transparent}::-webkit-scrollbar-thumb{background:#2a2a2e;border-radius:10px}
        button{cursor:pointer;font-family:inherit;transition:all .12s}button:hover{filter:brightness(1.12)}
        input:focus,textarea:focus{outline:none;border-color:#6C8EEF!important}
        @keyframes fadeUp{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
        @keyframes fadeIn{from{opacity:0}to{opacity:1}}
        @keyframes toastIn{from{opacity:0;transform:translate(-50%,16px)}to{opacity:1;transform:translate(-50%,0)}}
      `}</style>

      <nav style={{ width: 230, background: "#0d0d10", borderRight: "1px solid #1e1e22", display: "flex", flexDirection: "column", padding: "16px 0", flexShrink: 0, position: "sticky", top: 0, height: "100vh", overflowY: "auto" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 16px", marginBottom: 24 }}>
          <div style={{ width: 30, height: 30, borderRadius: 9, background: "linear-gradient(135deg,#6C8EEF,#C792EA)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Outfit'", fontWeight: 700, fontSize: 15, color: "#fff" }}>T</div>
          <span style={{ fontFamily: "'Outfit'", fontWeight: 600, fontSize: 17, letterSpacing: -0.5 }}>TimeOS</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 1, padding: "0 8px" }}>
          <SideBtn label="Tareas" icon="☰" active={view === "tasks"} onClick={() => { setView("tasks"); clearFilters(); }} count={activeAll.length} />
          <SideBtn label="Batches" icon="📦" active={view === "batches"} onClick={() => setView("batches")} count={batches.length} />
          <SideBtn label="Progreso" icon="📊" active={view === "progress"} onClick={() => setView("progress")} />
        </div>

        <div style={{ height: 1, background: "#1e1e22", margin: "10px 16px" }} />
        <div style={{ fontSize: 11, color: "#555", fontWeight: 600, letterSpacing: 0.5, textTransform: "uppercase", padding: "6px 18px 2px" }}>Categorías</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 1, padding: "0 8px" }}>
          {CATS.map(c => {
            const st = catStats[c];
            const minsLabel = st.mins >= 60 ? `${Math.floor(st.mins / 60)}h${st.mins % 60 > 0 ? st.mins % 60 + "m" : ""}` : st.mins + "m";
            return (
              <SideBtn key={c} label={c} dot={CC[c]}
                active={filters.cat === c}
                onClick={() => { setFilters(f => ({ ...f, cat: f.cat === c ? null : c })); setView("tasks"); }}
                count={st.count}
                meta={st.count > 0 ? minsLabel : undefined} />
            );
          })}
        </div>

        <div style={{ height: 1, background: "#1e1e22", margin: "10px 16px" }} />
        <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 16px", fontSize: 12 }}>
          <span style={{ color: "#666" }}>Total activo</span>
          <span style={{ color: "#aaa", fontWeight: 600 }}>{Math.floor(totalActiveMin / 60)}h {totalActiveMin % 60}m</span>
        </div>

        <div style={{ flex: 1 }} />

        <div style={{ margin: "0 12px", padding: 10, background: "#111114", borderRadius: 8, border: "1px solid #1e1e22" }}>
          <div style={{ fontSize: 10, color: "#555", fontWeight: 600, letterSpacing: 0.5, marginBottom: 4 }}>Fórmula{calibrationData.length >= 3 ? " (calibrada)" : ""}</div>
          <div style={{ fontSize: 10, color: "#444", lineHeight: 1.7 }}>
            U×{weights.urgency.toFixed(1)} + I×{weights.impact.toFixed(1)} + DL×{weights.deadline.toFixed(1)}<br />
            + Postpone×{weights.postpone.toFixed(1)} + Energy×{weights.energy.toFixed(1)}<br />
            <span style={{ color: "#6C8EEF" }}>→ normalizado relativo</span>
            {calibrationData.length > 0 && calibrationData.length < 3 && <><br /><span style={{ color: "#FFD54F" }}>{3 - calibrationData.length} tareas más para calibrar</span></>}
          </div>
        </div>
      </nav>

      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 24px", borderBottom: "1px solid #1e1e22", gap: 10, flexWrap: "wrap" }}>
          <h1 style={{ fontFamily: "'Outfit'", fontSize: 20, fontWeight: 600, letterSpacing: -0.5 }}>
            {view === "tasks" ? "Tareas" : view === "batches" ? "Batches" : "Progreso"}
          </h1>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            {view === "tasks" && (
              <>
                <div style={{ display: "flex", alignItems: "center", gap: 6, background: "#1a1a1e", border: "1px solid #2a2a2e", borderRadius: 8, padding: "5px 10px" }}>
                  <span style={{ fontSize: 13 }}>🔍</span>
                  <input style={{ background: "none", border: "none", color: "#ccc", fontSize: 13, width: 150, fontFamily: "'DM Sans'" }} placeholder="Buscar..." value={search} onChange={e => setSearch(e.target.value)} />
                  {search && <button style={{ background: "none", border: "none", color: "#666", fontSize: 12 }} onClick={() => setSearch("")}>✕</button>}
                </div>
                <button onClick={() => setShowFilters(!showFilters)} style={{
                  background: showFilters ? "#6C8EEF11" : "transparent", color: showFilters ? "#6C8EEF" : "#666",
                  border: `1px solid ${showFilters ? "#6C8EEF44" : "#2a2a2e"}`, borderRadius: 8, padding: "5px 12px", fontSize: 12
                }}>
                  ⚙ Filtros{hasFilters ? ` (${Object.values(filters).filter(v => v).length})` : ""}
                </button>
              </>
            )}
            <button onClick={startCapture} style={{ background: "#6C8EEF", color: "#fff", border: "none", borderRadius: 8, padding: "7px 16px", fontSize: 13, fontWeight: 500 }}>
              + Nueva
            </button>
          </div>
        </header>

        {showFilters && view === "tasks" && (
          <div style={{ padding: "10px 24px", borderBottom: "1px solid #1e1e22", display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center", background: "#0d0d10", animation: "fadeIn .15s" }}>
            <FilterGroup label="Energía">
              {ENERGIES.map(e => <Chip key={e} label={`${E_ICON[e]} ${e.split(" ")[0]}`} active={filters.energy === e} onClick={() => setFilters(f => ({ ...f, energy: f.energy === e ? null : e }))} />)}
            </FilterGroup>
            <FilterGroup label="Urgencia mín">
              {[2, 3, 4, 5].map(n => <Chip key={n} label={`≥${n}`} active={filters.urgMin === n} onClick={() => setFilters(f => ({ ...f, urgMin: f.urgMin === n ? null : n }))} />)}
            </FilterGroup>
            <FilterGroup label="Impacto mín">
              {[2, 3, 4, 5].map(n => <Chip key={n} label={`≥${n}`} active={filters.impMin === n} onClick={() => setFilters(f => ({ ...f, impMin: f.impMin === n ? null : n }))} />)}
            </FilterGroup>
            <FilterGroup label="Score">
              {[[60, 100, "60+"], [30, 59, "30-59"], [0, 29, "0-29"]].map(([lo, hi, l]) => (
                <Chip key={l} label={l} active={filters.scoreRange && filters.scoreRange[0] === lo}
                  onClick={() => setFilters(f => ({ ...f, scoreRange: f.scoreRange && f.scoreRange[0] === lo ? null : [lo, hi] }))} />
              ))}
            </FilterGroup>
            <FilterGroup label="Desde">
              <input type="date" style={{ background: "#1a1a1e", border: "1px solid #2a2a2e", borderRadius: 6, color: "#ccc", padding: "3px 8px", fontSize: 11, fontFamily: "'DM Sans'" }}
                value={filters.dateFrom || ""} onChange={e => setFilters(f => ({ ...f, dateFrom: e.target.value || null }))} />
            </FilterGroup>
            {hasFilters && <button onClick={clearFilters} style={{ background: "none", border: "1px solid #FF6B6B33", borderRadius: 6, color: "#FF6B6B", padding: "3px 10px", fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}>✕ Limpiar</button>}
          </div>
        )}

        <div style={{ padding: "8px 24px", flex: 1, overflowY: "auto" }}>
          {view === "tasks" && (
            <>
              {active.length === 0 && <div style={{ textAlign: "center", padding: 50, color: "#444" }}>{search || hasFilters ? "Sin resultados." : "No hay tareas activas."}</div>}

              {active.map((t, i) => {
                const s = scores[t.id] || 0;
                const sc = getScoreColor(s, scores);
                const sl = getScoreLabel(s, scores);
                const isExp = expandedId === t.id;
                return (
                  <div key={t.id} style={{ borderBottom: "1px solid #1a1a1e", animation: `fadeUp .2s ease ${i * 15}ms both` }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", cursor: "pointer" }} onClick={() => setExpandedId(isExp ? null : t.id)}>
                      <button style={{ background: "none", border: "none", padding: 0, flexShrink: 0 }} onClick={e => { e.stopPropagation(); doComplete(t.id); }}>
                        <div style={{ width: 18, height: 18, border: "2px solid #444", borderRadius: "50%" }} />
                      </button>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14, fontWeight: 500, color: "#e8e8e8", marginBottom: 3 }}>{t.title}</div>
                        <div style={{ display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center" }}>
                          <span style={{ fontSize: 10, padding: "2px 7px", borderRadius: 4, fontWeight: 500, background: CC[t.cat] + "1a", color: CC[t.cat] }}>{t.cat}</span>
                          <span style={{ fontSize: 11, color: "#555" }}>{E_ICON[t.energy]} {t.energy}</span>
                          <span style={{ fontSize: 11, color: "#555" }}>{t.minutes}m</span>
                          {t.deadline && <span style={{ fontSize: 11, color: "#555" }}>📅 {fmtDate(t.deadline)}</span>}
                          {t.postponed > 0 && <span style={{ fontSize: 11, color: "#FF6B6B" }}>↻{t.postponed}x</span>}
                          <span style={{ fontSize: 10, color: "#555" }}>creada {fmtDate(t.created)}{t.modified !== t.created ? ` · mod ${fmtDate(t.modified)}` : ""}</span>
                        </div>
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2, minWidth: 48 }}>
                        <div style={{ fontSize: 16, fontWeight: 700, fontFamily: "'Outfit'", color: sc }}>{s}</div>
                        <div style={{ width: 48, height: 3, background: "#1e1e22", borderRadius: 2, overflow: "hidden" }}>
                          <div style={{ width: `${s}%`, height: "100%", borderRadius: 2, background: sc, transition: "width .4s" }} />
                        </div>
                        <div style={{ fontSize: 10, color: sc, fontWeight: 500 }}>{sl}</div>
                      </div>
                    </div>

                    {!isExp && t.nextStep && (
                      <div style={{ fontSize: 12, color: "#777", padding: "0 0 8px 32px", cursor: "pointer", lineHeight: 1.4 }} onClick={() => setExpandedId(t.id)}>
                        <span style={{ color: "#6C8EEF", fontWeight: 600, marginRight: 4 }}>→</span> {t.nextStep}
                      </div>
                    )}

                    {isExp && (
                      <div style={{ padding: "4px 0 14px 32px", animation: "fadeIn .15s" }}>
                        <div style={{ background: "#16161a", borderRadius: 8, padding: 12, marginBottom: 10, borderLeft: "3px solid #6C8EEF" }}>
                          <div style={{ fontSize: 10, color: "#6C8EEF", fontWeight: 600, letterSpacing: 1, marginBottom: 4 }}>PRÓXIMO PASO</div>
                          {editField && editField.id === t.id && editField.field === "nextStep" ? (
                            <div style={{ display: "flex", gap: 6 }}>
                              <input style={{ flex: 1, background: "#111114", border: "1px solid #2a2a2e", borderRadius: 6, color: "#e0e0e0", padding: "7px 10px", fontSize: 13, fontFamily: "'DM Sans'" }}
                                value={editVal} onChange={e => setEditVal(e.target.value)}
                                onKeyDown={e => e.key === "Enter" && doSaveField(t.id, "nextStep", editVal)}
                                placeholder="¿Qué es lo mínimo para avanzar?" autoFocus />
                              <button style={{ background: "#6C8EEF", color: "#fff", border: "none", borderRadius: 6, padding: "7px 12px", fontSize: 13 }}
                                onClick={() => doSaveField(t.id, "nextStep", editVal)}>✓</button>
                            </div>
                          ) : (
                            <div style={{ fontSize: 13, color: "#ccc", cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center", lineHeight: 1.5 }}
                              onClick={() => { setEditField({ id: t.id, field: "nextStep" }); setEditVal(t.nextStep || ""); }}>
                              {t.nextStep || <span style={{ color: "#555", fontStyle: "italic" }}>Click para definir...</span>}
                              <span style={{ color: "#555", fontSize: 12, marginLeft: 8 }}>✎</span>
                            </div>
                          )}
                        </div>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8, marginBottom: 12 }}>
                          <EditableScale label="Urgencia" val={t.urgency} taskId={t.id} field="urgency" editField={editField} setEditField={setEditField} doSaveField={doSaveField} />
                          <EditableScale label="Impacto" val={t.impact} taskId={t.id} field="impact" editField={editField} setEditField={setEditField} doSaveField={doSaveField} />
                          <Det label="Energía" val={`${E_ICON[t.energy]} ${t.energy}`} />
                          <Det label="Score" val={`${s}/100 (${sl})`} color={sc} />
                          <Det label="Creada" val={fmtDate(t.created)} />
                          <Det label="Modificada" val={fmtDate(t.modified)} />
                        </div>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button style={{ background: "#50C878", color: "#000", border: "none", borderRadius: 8, padding: "7px 16px", fontSize: 12, fontWeight: 600 }} onClick={() => doComplete(t.id)}>✓ Completar</button>
                          <button style={{ background: "transparent", color: "#FFD54F", border: "1px solid #FFD54F33", borderRadius: 8, padding: "7px 16px", fontSize: 12 }} onClick={() => doPostpone(t.id)}>↻ Posponer</button>
                          <button style={{ background: "transparent", color: "#FF6B6B", border: "1px solid #FF6B6B22", borderRadius: 8, padding: "7px 14px", fontSize: 12 }} onClick={() => doEliminate(t.id)}>✕ Eliminar</button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {completed.length > 0 && (
                <div style={{ marginTop: 16, paddingTop: 10, borderTop: "1px solid #1e1e22" }}>
                  <button style={{ background: "none", border: "none", color: "#555", fontSize: 13, padding: "6px 0", width: "100%", textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}
                    onClick={() => setShowCompleted(!showCompleted)}>
                    {showCompleted ? "▾" : "▸"} Completadas ({completed.length})
                  </button>
                  {showCompleted && completed.map(t => (
                    <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderBottom: "1px solid #141416" }}>
                      <span style={{ color: "#50C878", fontSize: 12, width: 20, textAlign: "center" }}>✓</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, color: "#555" }}>{t.title}</div>
                        <div style={{ fontSize: 10, color: "#333" }}>{fmtDate(t.modified)}</div>
                      </div>
                      <span style={{ fontSize: 10, padding: "2px 7px", borderRadius: 4, background: CC[t.cat] + "1a", color: CC[t.cat] }}>{t.cat}</span>
                      <button style={{ background: "none", border: "1px solid #2a2a2e", borderRadius: 6, color: "#888", fontSize: 12, padding: "3px 8px", cursor: "pointer", fontFamily: "inherit" }}
                        onClick={() => doRestore(t.id)}>↩</button>
                    </div>
                  ))}
                </div>
              )}

              {eliminated.length > 0 && (
                <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid #1e1e22" }}>
                  <button style={{ background: "none", border: "none", color: "#555", fontSize: 13, padding: "6px 0", width: "100%", textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}
                    onClick={() => setShowEliminated(!showEliminated)}>
                    {showEliminated ? "▾" : "▸"} Eliminadas ({eliminated.length})
                  </button>
                  {showEliminated && eliminated.map(t => (
                    <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderBottom: "1px solid #141416" }}>
                      <span style={{ color: "#FF6B6B", fontSize: 12, width: 20, textAlign: "center" }}>✕</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, color: "#444", textDecoration: "line-through" }}>{t.title}</div>
                      </div>
                      <button style={{ background: "none", border: "1px solid #2a2a2e", borderRadius: 6, color: "#888", fontSize: 12, padding: "3px 8px", cursor: "pointer", fontFamily: "inherit" }}
                        onClick={() => doRestore(t.id)}>↩</button>
                      <button style={{ background: "none", border: "1px solid #FF6B6B22", borderRadius: 6, color: "#FF6B6B", fontSize: 11, padding: "3px 8px", cursor: "pointer", fontFamily: "inherit" }}
                        onClick={() => doPermDelete(t.id)}>🗑</button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {view === "batches" && (
            <>
              <p style={{ fontSize: 13, color: "#888", marginBottom: 16, lineHeight: 1.5 }}>Tareas similares agrupadas para reducir switching cost mental.</p>
              {batches.length === 0 && <div style={{ textAlign: "center", padding: 50, color: "#444" }}>No hay batches disponibles.</div>}
              {batches.map(b => (
                <div key={b.name} style={{ background: "#18181c", border: "1px solid #222226", borderRadius: 10, marginBottom: 10, overflow: "hidden" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 14px", borderBottom: "1px solid #1e1e22" }}>
                    <span style={{ fontSize: 14, fontWeight: 500 }}>{b.name}</span>
                    <span style={{ fontSize: 12, color: "#555" }}>{b.items.length} tareas · {b.totalMin}m</span>
                  </div>
                  {b.items.sort((x, y) => (scores[y.id] || 0) - (scores[x.id] || 0)).map(t => (
                    <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 14px", borderBottom: "1px solid #141416" }}>
                      <button style={{ background: "none", border: "none", padding: 0, flexShrink: 0 }} onClick={() => doComplete(t.id)}>
                        <div style={{ width: 14, height: 14, border: "2px solid #444", borderRadius: "50%" }} />
                      </button>
                      <span style={{ flex: 1, fontSize: 13, color: "#ccc" }}>{t.title}</span>
                      <span style={{ fontSize: 11, color: "#555" }}>{t.minutes}m</span>
                      <span style={{ fontSize: 12, fontWeight: 600, color: getScoreColor(scores[t.id] || 0, scores), fontFamily: "'Outfit'", width: 28, textAlign: "right" }}>{scores[t.id] || 0}</span>
                    </div>
                  ))}
                </div>
              ))}
            </>
          )}

          {view === "progress" && (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8, marginBottom: 16 }}>
                <StatCard val={activeAll.length} label="Activas" color="#6C8EEF" />
                <StatCard val={completed.length} label="Completadas" color="#50C878" />
                <StatCard val={eliminated.length} label="Eliminadas" color="#FF6B6B" />
                <StatCard val={postponedTasks.length} label="Pospuestas" color="#FFD54F" />
              </div>

              <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 20 }}>
                <div style={{ flex: 1, height: 6, background: "#1e1e22", borderRadius: 3, overflow: "hidden", display: "flex" }}>
                  <div style={{ width: `${tasks.length ? (completed.length / tasks.length) * 100 : 0}%`, height: "100%", background: "#50C878", transition: "width .6s" }} />
                  <div style={{ width: `${tasks.length ? (eliminated.length / tasks.length) * 100 : 0}%`, height: "100%", background: "#FF6B6B44", transition: "width .6s" }} />
                </div>
                <span style={{ fontSize: 12, color: "#888", fontFamily: "'Outfit'", whiteSpace: "nowrap" }}>{tasks.length ? Math.round((completed.length / tasks.length) * 100) : 0}%</span>
              </div>

              <div style={{ marginBottom: 20 }}>
                <h3 style={{ fontFamily: "'Outfit'", fontSize: 13, fontWeight: 600, color: "#888", marginBottom: 10 }}>Distribución por energía</h3>
                {ENERGIES.map(e => {
                  const ct = activeAll.filter(t => t.energy === e);
                  const mins = ct.reduce((s, t) => s + (t.minutes || 0), 0);
                  return (
                    <div key={e} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 5 }}>
                      <span style={{ width: 90, fontSize: 12, color: "#aaa", textAlign: "right" }}>{E_ICON[e]} {e}</span>
                      <div style={{ flex: 1, height: 6, background: "#1e1e22", borderRadius: 3, overflow: "hidden" }}>
                        <div style={{ width: `${totalActiveMin ? (mins / totalActiveMin) * 100 : 0}%`, height: "100%", borderRadius: 3, background: e === "Deep Work" ? "#FF8A80" : e === "Medium" ? "#FFD54F" : "#50C878", transition: "width .6s" }} />
                      </div>
                      <span style={{ fontSize: 11, color: "#555", width: 60 }}>{ct.length} · {mins}m</span>
                    </div>
                  );
                })}
              </div>

              <div style={{ marginBottom: 20 }}>
                <h3 style={{ fontFamily: "'Outfit'", fontSize: 13, fontWeight: 600, color: "#888", marginBottom: 10 }}>Por categoría</h3>
                {CATS.map(c => {
                  const total = tasks.filter(t => t.cat === c).length;
                  const done = tasks.filter(t => t.cat === c && t.status === "done").length;
                  if (total === 0) return null;
                  return (
                    <div key={c} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 5 }}>
                      <span style={{ width: 65, fontSize: 12, fontWeight: 500, textAlign: "right", color: CC[c] }}>{c}</span>
                      <div style={{ flex: 1, height: 6, background: "#1e1e22", borderRadius: 3, overflow: "hidden" }}>
                        <div style={{ width: `${(done / total) * 100}%`, height: "100%", borderRadius: 3, background: CC[c], transition: "width .6s" }} />
                      </div>
                      <span style={{ fontSize: 11, color: "#555", width: 30 }}>{done}/{total}</span>
                    </div>
                  );
                })}
              </div>

              {calibrationData.length > 0 && (
                <div style={{ marginBottom: 20 }}>
                  <h3 style={{ fontFamily: "'Outfit'", fontSize: 13, fontWeight: 600, color: "#888", marginBottom: 10 }}>Calibración personal</h3>
                  <div style={{ background: "#18181c", border: "1px solid #222226", borderRadius: 8, padding: 12, fontSize: 12, color: "#888", lineHeight: 1.6 }}>
                    <p>Tareas calibradas: {calibrationData.length}{calibrationData.length < 3 ? ` (necesitás ${3 - calibrationData.length} más para activar pesos personalizados)` : " ✓ pesos activos"}</p>
                    {calibrationData.length >= 3 && (
                      <p style={{ marginTop: 4 }}>
                        Tus pesos: Urgencia={weights.urgency.toFixed(1)}, Impacto={weights.impact.toFixed(1)}, Deadline={weights.deadline.toFixed(1)}, Energy={weights.energy.toFixed(1)}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {postponedTasks.length > 0 && (
                <div style={{ marginBottom: 20 }}>
                  <h3 style={{ fontFamily: "'Outfit'", fontSize: 13, fontWeight: 600, color: "#FF6B6B", marginBottom: 10 }}>⚠ Procrastinación</h3>
                  {postponedTasks.map(t => (
                    <div key={t.id} style={{ background: "#1e1418", border: "1px solid #FF6B6B18", borderRadius: 8, padding: 10, marginBottom: 6 }}>
                      <div style={{ fontSize: 13, fontWeight: 500, color: "#FF8A80" }}>{t.title} <span style={{ fontSize: 11, color: "#FF6B6B" }}>↻{t.postponed}x</span></div>
                      <div style={{ fontSize: 12, color: "#888", lineHeight: 1.4, marginTop: 3 }}>
                        {t.postponed >= 3 ? "3+ veces → eliminala o delegala." : t.nextStep ? `Hacé esto: ${t.nextStep}` : "Definí un próximo paso mínimo."}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ background: "#18181c", border: "1px solid #222226", borderRadius: 10, padding: 14, fontSize: 13, color: "#aaa", lineHeight: 1.6 }}>
                {completed.length === 0 && <p>Sin tareas completadas. Arrancá por la de menor esfuerzo.</p>}
                {completed.length > 0 && completed.length < 5 && <p>{completed.length} completada{completed.length > 1 ? "s" : ""}. Priorizá las de alto impacto.</p>}
                {completed.length >= 5 && <p>{completed.length} resueltas. Revisá pospuestas y limpiá eliminables.</p>}
                {eliminated.length > 0 && <p style={{ marginTop: 4, color: "#888" }}>Eliminar es decidir. {eliminated.length} eliminada{eliminated.length > 1 ? "s" : ""}.</p>}
              </div>
            </>
          )}
        </div>
      </main>

      {capturing && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.65)", backdropFilter: "blur(3px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, animation: "fadeIn .15s", padding: 20 }}
          onClick={() => setCapturing(false)}>
          <div style={{ background: "#16161a", border: "1px solid #2a2a2e", borderRadius: 14, width: "100%", maxWidth: 480, animation: "fadeUp .2s ease" }}
            onClick={e => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 20px", borderBottom: "1px solid #1e1e22" }}>
              <span style={{ fontFamily: "'Outfit'", fontWeight: 600, fontSize: 16 }}>Nueva tarea</span>
              <button style={{ background: "none", border: "none", color: "#666", fontSize: 16, padding: 4 }} onClick={() => setCapturing(false)}>✕</button>
            </div>

            <div style={{ display: "flex", gap: 4, padding: "12px 20px 4px", justifyContent: "center" }}>
              {CAP_STEPS.map((_, i) => (
                <div key={i} style={{ width: 7, height: 7, borderRadius: "50%", background: i <= capStep ? "#6C8EEF" : "#2a2a2e", transition: "background .2s" }} />
              ))}
            </div>

            <div style={{ padding: "12px 20px 16px" }}>
              <div style={{ fontSize: 14, color: "#ccc", fontWeight: 500, marginBottom: 12 }}>{CAP_STEPS[capStep].label}</div>

              {CAP_STEPS[capStep].type === "text" && (
                <input ref={inputRef} style={{ width: "100%", background: "#111114", border: "1px solid #2a2a2e", borderRadius: 8, color: "#e0e0e0", padding: "10px 12px", fontSize: 14, fontFamily: "'DM Sans'" }}
                  placeholder={CAP_STEPS[capStep].ph} value={draft[CAP_STEPS[capStep].key] || ""}
                  onChange={e => setD(CAP_STEPS[capStep].key, e.target.value)}
                  onKeyDown={e => e.key === "Enter" && (CAP_STEPS[capStep].opt || draft[CAP_STEPS[capStep].key]) && capNext()} />
              )}

              {CAP_STEPS[capStep].type === "cat" && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {CATS.map(c => (
                    <button key={c} onClick={() => { setD("cat", c); setTimeout(capNext, 120); }} style={{
                      border: "1px solid", borderRadius: 8, padding: "7px 14px", fontSize: 13, cursor: "pointer", fontFamily: "inherit", transition: "all .12s",
                      background: draft.cat === c ? CC[c] + "22" : "#1e1e22", borderColor: draft.cat === c ? CC[c] : "#2a2a2e", color: draft.cat === c ? CC[c] : "#aaa",
                    }}>{c}</button>
                  ))}
                </div>
              )}

              {CAP_STEPS[capStep].type === "energy" && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {ENERGIES.map(e => (
                    <button key={e} onClick={() => { setD("energy", e); setTimeout(capNext, 120); }} style={{
                      border: "1px solid", borderRadius: 8, padding: "7px 14px", fontSize: 13, cursor: "pointer", fontFamily: "inherit", transition: "all .12s",
                      background: draft.energy === e ? "#6C8EEF22" : "#1e1e22", borderColor: draft.energy === e ? "#6C8EEF" : "#2a2a2e", color: draft.energy === e ? "#6C8EEF" : "#aaa",
                    }}>{E_ICON[e]} {e}</button>
                  ))}
                </div>
              )}

              {CAP_STEPS[capStep].type === "deadline" && (
                <div style={{ display: "flex", gap: 10 }}>
                  <input type="date" style={{ width: "100%", background: "#111114", border: "1px solid #2a2a2e", borderRadius: 8, color: "#e0e0e0", padding: "10px 12px", fontSize: 14, fontFamily: "'DM Sans'" }}
                    value={draft.deadline || ""} onChange={e => setD("deadline", e.target.value)} />
                  <button onClick={() => { setD("deadline", null); capNext(); }} style={{
                    background: "none", border: "1px solid #2a2a2e", borderRadius: 8, color: "#666", padding: "8px 14px", fontSize: 12, whiteSpace: "nowrap", cursor: "pointer", fontFamily: "inherit",
                  }}>Sin fecha</button>
                </div>
              )}

              {CAP_STEPS[capStep].type === "scale" && (
                <div>
                  <div style={{ display: "flex", gap: 8 }}>
                    {[1, 2, 3, 4, 5].map(n => (
                      <button key={n} onClick={() => { setD(CAP_STEPS[capStep].key, n); setTimeout(capNext, 120); }} style={{
                        width: 50, height: 50, border: "1px solid", borderRadius: 10, fontSize: 18, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center",
                        cursor: "pointer", fontFamily: "inherit", transition: "all .12s",
                        background: draft[CAP_STEPS[capStep].key] === n ? "#6C8EEF22" : "#1e1e22",
                        borderColor: draft[CAP_STEPS[capStep].key] === n ? "#6C8EEF" : "#2a2a2e",
                        color: draft[CAP_STEPS[capStep].key] === n ? "#6C8EEF" : "#aaa",
                      }}>{n}</button>
                    ))}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "#555", marginTop: 6, padding: "0 4px" }}>
                    <span>{CAP_STEPS[capStep].lo}</span>
                    <span>{CAP_STEPS[capStep].hi}</span>
                  </div>
                </div>
              )}

              {CAP_STEPS[capStep].type === "minutes" && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {[10, 15, 30, 45, 60, 90, 120].map(m => (
                    <button key={m} onClick={() => { setD("minutes", m); setTimeout(capNext, 120); }} style={{
                      border: "1px solid", borderRadius: 8, padding: "7px 14px", fontSize: 13, cursor: "pointer", fontFamily: "inherit", transition: "all .12s",
                      background: draft.minutes === m ? "#6C8EEF22" : "#1e1e22",
                      borderColor: draft.minutes === m ? "#6C8EEF" : "#2a2a2e",
                      color: draft.minutes === m ? "#6C8EEF" : "#aaa",
                    }}>{m}m</button>
                  ))}
                </div>
              )}

              {capStep === CAP_STEPS.length - 1 && draft.title && previewScore !== null && (
                <div style={{ background: "#111114", border: "1px solid #2a2a2e", borderRadius: 8, padding: 12, marginTop: 12 }}>
                  <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 4 }}>{draft.title}</div>
                  <div style={{ fontSize: 12, color: "#888" }}>
                    {draft.cat || "Personal"} · {E_ICON[draft.energy || "Medium"]} {draft.energy || "Medium"} · {draft.minutes || 30}m · U:{draft.urgency || "?"} I:{draft.impact || "?"} C:{draft.consequence || "?"} E:{draft.effort || "?"}
                  </div>
                  <div style={{ fontSize: 14, marginTop: 8, fontFamily: "'Outfit'", fontWeight: 600, color: getScoreColor(previewScore, scores) }}>
                    Prioridad: {previewScore}/100
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: "flex", padding: "12px 20px", borderTop: "1px solid #1e1e22", gap: 8 }}>
              {capStep > 0 && (
                <button onClick={capBack} style={{ background: "none", border: "1px solid #2a2a2e", borderRadius: 8, color: "#888", padding: "8px 14px", fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}>← Atrás</button>
              )}
              <div style={{ flex: 1 }} />
              {CAP_STEPS[capStep].opt && (
                <button onClick={capNext} style={{ background: "none", border: "1px solid #2a2a2e", borderRadius: 8, color: "#666", padding: "8px 14px", fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>Saltar</button>
              )}
              <button onClick={capNext} disabled={capStep === 0 && !draft.title} style={{
                background: "#6C8EEF", color: "#fff", border: "none", borderRadius: 8, padding: "8px 20px", fontSize: 13, fontWeight: 500, cursor: "pointer", fontFamily: "inherit",
                opacity: capStep === 0 && !draft.title ? 0.5 : 1,
              }}>
                {capStep < CAP_STEPS.length - 1 ? "Continuar →" : "Agregar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div style={{ position: "fixed", bottom: 28, left: "50%", transform: "translateX(-50%)", background: "#222226", color: "#e0e0e0", padding: "10px 22px", borderRadius: 10, fontSize: 13, fontWeight: 500, boxShadow: "0 8px 30px rgba(0,0,0,.5)", animation: "toastIn .25s ease", zIndex: 200 }}>
          {toast}
        </div>
      )}
    </div>
  );
}

import React, { useState, useEffect } from "https://esm.sh/react@18.3.1";
import { createRoot } from "https://esm.sh/react-dom@18.3.1/client";
import { Target, Trophy, ListOrdered, CalendarDays, Send, Lock, LogOut, RefreshCw, X, ChevronRight, Plus, Check, Trash2, Sparkles, Filter, AlertTriangle, Copy, BookOpen } from "https://esm.sh/lucide-react@0.383.0?deps=react@18.3.1";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import { getDatabase, ref, onValue, set, runTransaction } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-database.js";
const C = {
  green: "#114D0E",
  greenDeep: "#0A2E08",
  gold: "#D1A009",
  amber: "#E9B824",
  cream: "#F5F0E1",
  chalk: "#FBF9F3",
  ink: "#12220F",
  baize: "#14663A",
  line: "#D8D0BC"
};
const accentFor = lg => lg === "darts" ? C.gold : C.baize;
const MONO = "ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
const SANS = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const DEFAULT_CONFIG = {
  seasonName: "2026 Summer League",
  adminPassword: "fwcc180"
};
let _db = null,
  _init = false;
function fbDb() {
  if (_init) return _db;
  _init = true;
  const cfg = typeof window !== "undefined" && window.__FIREBASE_CONFIG__ || null;
  if (!cfg || !cfg.databaseURL) return null;
  try {
    _db = getDatabase(initializeApp(cfg));
  } catch (e) {
    _db = null;
  }
  return _db;
}
const clean = obj => JSON.parse(JSON.stringify(obj));
function subscribeHub(cb) {
  const db = fbDb();
  if (!db) {
    cb(null, "noconfig");
    return () => {};
  }
  const r = ref(db, "hub");
  return onValue(r, snap => cb(snap.val(), null), err => cb(null, err && err.message ? err.message : "error"));
}
async function seedIfEmpty() {
  const db = fbDb();
  if (!db) return;
  try {
    await runTransaction(ref(db, "hub"), current => {
      if (current && current.darts && current.pool) return current;
      return clean({
        config: DEFAULT_CONFIG,
        darts: seedLeague("darts"),
        pool: seedLeague("pool")
      });
    });
  } catch (e) {}
}
function writeLeague(league, obj) {
  const db = fbDb();
  if (!db) return;
  set(ref(db, "hub/" + league), clean(obj)).catch(() => {});
}
function writeConfig(cfg) {
  const db = fbDb();
  if (!db) return;
  set(ref(db, "hub/config"), clean(cfg)).catch(() => {});
}
function normLeague(o) {
  o = o || {};
  const rounds = r => (r && r.rounds || []).map(x => ({
    ...x,
    matches: x.matches || []
  }));
  return {
    rules: o.rules || "",
    notes: o.notes || "",
    players: o.players || [],
    groups: (o.groups || []).map(g => ({
      ...g,
      players: g.players || []
    })),
    fixtures: o.fixtures || [],
    brackets: {
      cup: {
        size: o.brackets && o.brackets.cup && o.brackets.cup.size || 0,
        rounds: rounds(o.brackets && o.brackets.cup)
      },
      plate: {
        size: o.brackets && o.brackets.plate && o.brackets.plate.size || 0,
        rounds: rounds(o.brackets && o.brackets.plate)
      }
    },
    summary: o.summary || {
      text: "",
      generatedAt: null
    }
  };
}
const DARTS_PLAYERS = ["James Stephenson", "Giles Woodcraft", "Chris Wyatt", "Jonah Woodcraft", "Daryl Baines", "Jake Brooks", "Miles Lewis", "Freddie Pittaway", "Alex Sansom", "Dean Elsworthy", "Eric Linge", "Dylan Nelson"];
const POOL_PLAYERS = ["John Hopwood", "Jake Brooks", "Lucinda", "Rob Stammas", "Chris Wyatt", "Jonah Woodcraft", "Lucas Cameron", "Steve Pittaway", "Rob Bowering", "Freddie Pittaway", "Lee Cattanach", "Dean Elsworthy", "Dylan Nelson"];
const COMPS = ["cup", "plate"];
const COMP_LABEL = {
  cup: "Cup",
  plate: "Plate"
};
const RULES = {
  darts: "301, straight start. Bull-up to decide who throws first. Double to finish (double out). Best of 5 legs — first to 3 legs wins the match.",
  pool: "English 8-ball (reds & yellows), standard rules. Lag to decide the break. Best of 3 frames — first to 2 frames wins the match."
};
let _id = 0;
const nid = () => `f${Date.now().toString(36)}${(_id++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
function roundRobin(players, groupId) {
  const fx = [];
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      fx.push({
        id: nid(),
        stage: "group",
        groupId: groupId || null,
        koMatchId: null,
        home: players[i],
        away: players[j],
        date: "",
        round: null,
        status: "scheduled",
        submission: null,
        result: null,
        report: null
      });
    }
  }
  return fx;
}
function bracketMatchById(bracket, id) {
  if (!bracket) return null;
  for (const r of bracket.rounds) {
    const m = r.matches.find(x => x.id === id);
    if (m) return m;
  }
  return null;
}
function resolveSide(side, bracket, fixtures) {
  if (!side) return null;
  if (side.type === "seed") return side.name || null;
  if (side.type === "winner") {
    const bm = bracketMatchById(bracket, side.matchId);
    if (!bm || !bm.fixtureId) return null;
    const fx = fixtures.find(f => f.id === bm.fixtureId);
    if (fx && fx.status === "confirmed" && fx.result) return fx.result.winner;
    return null;
  }
  return null;
}
function nextPow2(n) {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}
function seedSlots(P) {
  let seeds = [1, 2];
  while (seeds.length < P) {
    const sum = seeds.length * 2 + 1;
    const next = [];
    seeds.forEach(s => {
      next.push(s);
      next.push(sum - s);
    });
    seeds = next;
  }
  return seeds;
}
function roundLabels(P) {
  const map = {
    2: ["Final"],
    4: ["Semi-finals", "Final"],
    8: ["Quarter-finals", "Semi-finals", "Final"],
    16: ["Round of 16", "Quarter-finals", "Semi-finals", "Final"]
  };
  return map[P] || Array.from({
    length: Math.round(Math.log2(P))
  }, (_, i) => `Round ${i + 1}`);
}
function buildBracketN(names) {
  const N = names.length;
  if (N < 2) return {
    size: N,
    rounds: []
  };
  const P = nextPow2(N);
  const labels = roundLabels(P);
  let entrants = seedSlots(P).map(seedNo => seedNo <= N ? {
    type: "seed",
    name: names[seedNo - 1]
  } : {
    type: "bye"
  });
  const rounds = [];
  while (entrants.length > 1) {
    const matches = [];
    const next = [];
    for (let i = 0; i < entrants.length; i += 2) {
      const a = entrants[i],
        b = entrants[i + 1];
      if (a.type === "bye" && b.type === "bye") {
        next.push({
          type: "bye"
        });
        continue;
      }
      if (a.type === "bye") {
        next.push(b);
        continue;
      }
      if (b.type === "bye") {
        next.push(a);
        continue;
      }
      const m = {
        id: `bm_${nid()}`,
        home: a,
        away: b,
        fixtureId: null
      };
      matches.push(m);
      next.push({
        type: "winner",
        matchId: m.id
      });
    }
    if (matches.length) rounds.push({
      name: labels[rounds.length],
      matches
    });
    entrants = next;
  }
  return {
    size: N,
    rounds
  };
}
function syncBracket(league) {
  const fixtures = league.fixtures.map(f => ({
    ...f
  }));
  const brackets = {
    ...(league.brackets || {})
  };
  COMPS.forEach(comp => {
    const b = league.brackets && league.brackets[comp];
    if (!b || !b.rounds || !b.rounds.length) return;
    const nb = {
      ...b,
      rounds: b.rounds.map(r => ({
        ...r,
        matches: r.matches.map(m => ({
          ...m
        }))
      }))
    };
    nb.rounds.forEach(round => {
      round.matches.forEach(bm => {
        const h = resolveSide(bm.home, nb, fixtures);
        const a = resolveSide(bm.away, nb, fixtures);
        let fx = bm.fixtureId ? fixtures.find(f => f.id === bm.fixtureId) : null;
        if (h && a) {
          if (!fx) {
            fx = {
              id: nid(),
              stage: "knockout",
              comp,
              groupId: null,
              koMatchId: bm.id,
              home: h,
              away: a,
              date: "",
              round: round.name,
              status: "scheduled",
              submission: null,
              result: null,
              report: null
            };
            fixtures.push(fx);
            bm.fixtureId = fx.id;
          } else if (fx.status !== "confirmed") {
            fx.home = h;
            fx.away = a;
          }
        }
      });
    });
    brackets[comp] = nb;
  });
  return {
    ...league,
    fixtures,
    brackets
  };
}
function seedLeague(lg) {
  const emptyBrackets = {
    cup: {
      size: 0,
      rounds: []
    },
    plate: {
      size: 0,
      rounds: []
    }
  };
  if (lg === "darts") {
    const A = DARTS_PLAYERS.slice(0, 6),
      B = DARTS_PLAYERS.slice(6);
    const groups = [{
      id: "gA",
      name: "Group A",
      players: [...A]
    }, {
      id: "gB",
      name: "Group B",
      players: [...B]
    }];
    let fixtures = [];
    groups.forEach(g => {
      fixtures = fixtures.concat(roundRobin(g.players, g.id));
    });
    return {
      rules: RULES.darts,
      players: [...DARTS_PLAYERS],
      groups,
      fixtures,
      brackets: emptyBrackets,
      summary: {
        text: "",
        generatedAt: null
      }
    };
  }
  const PA = POOL_PLAYERS.slice(0, 7),
    PB = POOL_PLAYERS.slice(7);
  const groups = [{
    id: "gA",
    name: "Group A",
    players: [...PA]
  }, {
    id: "gB",
    name: "Group B",
    players: [...PB]
  }];
  let fixtures = [];
  groups.forEach(g => {
    fixtures = fixtures.concat(roundRobin(g.players, g.id));
  });
  return {
    rules: RULES.pool,
    players: [...POOL_PLAYERS],
    groups,
    fixtures,
    brackets: emptyBrackets,
    summary: {
      text: "",
      generatedAt: null
    }
  };
}
function computeGroupTable(league, groupFixtures, players) {
  const blank = p => ({
    player: p,
    P: 0,
    W: 0,
    L: 0,
    F: 0,
    A: 0,
    Pts: 0,
    bestCO: 0
  });
  const rows = {};
  players.forEach(p => rows[p] = blank(p));
  const played = groupFixtures.filter(f => f.status === "confirmed" && f.result);
  played.forEach(f => {
    const r = f.result;
    const hs = league === "darts" ? r.homeScore : r.homeFrames;
    const as = league === "darts" ? r.awayScore : r.awayFrames;
    if (!rows[f.home]) rows[f.home] = blank(f.home);
    if (!rows[f.away]) rows[f.away] = blank(f.away);
    const H = rows[f.home],
      V = rows[f.away];
    H.P++;
    V.P++;
    H.F += hs;
    H.A += as;
    V.F += as;
    V.A += hs;
    if (hs > as) {
      H.W++;
      V.L++;
      H.Pts++;
    } else if (as > hs) {
      V.W++;
      H.L++;
      V.Pts++;
    }
    if (league === "darts" && r.highestCheckoutValue) {
      const co = Number(r.highestCheckoutValue) || 0;
      if (r.highestCheckoutPlayer === f.home) H.bestCO = Math.max(H.bestCO, co);else if (r.highestCheckoutPlayer === f.away) V.bestCO = Math.max(V.bestCO, co);
    }
  });
  const h2h = (p1, p2) => {
    const m = played.find(f => f.home === p1 && f.away === p2 || f.home === p2 && f.away === p1);
    if (!m) return 0;
    const w = m.result.winner;
    return w === p1 ? -1 : w === p2 ? 1 : 0;
  };
  return Object.values(rows).sort((a, b) => b.Pts - a.Pts || b.F - b.A - (a.F - a.A) || h2h(a.player, b.player) || (league === "darts" ? b.bestCO - a.bestCO : b.F - a.F) || a.player.localeCompare(b.player));
}
function buildResultsBlock(league, data) {
  const rows = data.fixtures.filter(f => f.status === "confirmed" && f.result && !(f.report && f.report.text));
  if (!rows.length) return "";
  const groupName = id => (data.groups.find(g => g.id === id) || {}).name || "";
  const stageOf = f => f.stage === "knockout" ? `${COMP_LABEL[f.comp] || "KO"} ${f.round || ""}`.trim() : groupName(f.groupId) || "Group";
  const results = rows.map(f => {
    const r = f.result;
    const head = `${f.home} v ${f.away}`;
    const tag = `[${stageOf(f)}]`;
    if (league === "darts") {
      return `${head} ${tag} — ${f.home} ${r.homeScore}-${r.awayScore} ${f.away} (legs); winner ${r.winner}; bull-up ${r.bullUpWinner}; 3-dart avgs ${r.homeAvg}/${r.awayAvg}; top scores ${r.homeTopScore}/${r.awayTopScore}; 180s ${r.home180s}/${r.away180s}; highest checkout ${r.highestCheckoutValue} (${r.highestCheckoutPlayer}); checkout% ${r.homeCheckoutPct}/${r.awayCheckoutPct}${r.notes ? `; note: ${r.notes}` : ""}`;
    }
    return `${head} ${tag} — ${f.home} ${r.homeFrames}-${r.awayFrames} ${f.away} (frames); winner ${r.winner}; standout ${r.standout || "n/a"}; break-and-dishes ${r.breaksHome || 0}/${r.breaksAway || 0}${r.notes ? `; note: ${r.notes}` : ""}`;
  }).join("\n");
  const standings = data.groups.map(g => {
    const gf = data.fixtures.filter(f => f.stage === "group" && f.groupId === g.id);
    const tbl = computeGroupTable(league, gf, g.players).map((t, i) => `${i + 1}. ${t.player} — ${t.Pts}pts (P${t.P} W${t.W} L${t.L}, ${t.F - t.A >= 0 ? "+" : ""}${t.F - t.A})`).join("\n");
    return `${g.name}:\n${tbl}`;
  }).join("\n\n");
  return `NEW RESULTS:\n${results}\n\nCURRENT STANDINGS:\n${standings || "no games played yet"}`;
}
function parseReportsBlock(text) {
  const out = {
    overview: null,
    reports: []
  };
  const t = (text || "").replace(/\r/g, "");
  const parts = t.split(/\n(?=\[(?:OVERVIEW|REPORT)\])/i);
  parts.forEach(seg => {
    const s = seg.trim();
    if (!s) return;
    const mOver = s.match(/^\[OVERVIEW\]\s*([\s\S]*)$/i);
    if (mOver) {
      out.overview = mOver[1].trim();
      return;
    }
    const mRep = s.match(/^\[REPORT\]\s*(.+?)\n([\s\S]*)$/i);
    if (mRep) {
      const vs = mRep[1].split(/\s+v(?:s)?\.?\s+/i);
      if (vs.length >= 2) out.reports.push({
        home: vs[0].trim(),
        away: vs.slice(1).join(" v ").trim(),
        text: mRep[2].trim()
      });
    }
  });
  return out;
}
function App() {
  const [view, setView] = useState("landing");
  const [league, setLeague] = useState("darts");
  const [tab, setTab] = useState("table");
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [darts, setDarts] = useState(null);
  const [pool, setPool] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [ready, setReady] = useState(false);
  const [toast, setToast] = useState(null);
  const [reportFx, setReportFx] = useState(null);
  const [conn, setConn] = useState(null);
  useEffect(() => {
    const unsub = subscribeHub((val, err) => {
      if (err === "noconfig") {
        setConn("noconfig");
        setReady(true);
        return;
      }
      if (err) {
        setConn(err);
        return;
      }
      setConn(null);
      if (val && val.darts && val.pool) {
        setConfig(val.config || DEFAULT_CONFIG);
        setDarts(normLeague(val.darts));
        setPool(normLeague(val.pool));
        setReady(true);
      } else {
        seedIfEmpty();
      }
    });
    return () => unsub && unsub();
  }, []);
  const cur = league === "darts" ? darts : pool;
  const setCur = updater => {
    const next = typeof updater === "function" ? updater(cur) : updater;
    if (league === "darts") setDarts(next);else setPool(next);
    writeLeague(league, next);
  };
  const flash = msg => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };
  function applyReports(text) {
    const parsed = parseReportsBlock(text);
    const norm = s => (s || "").trim().toLowerCase();
    const fixtures = cur.fixtures.map(f => ({
      ...f
    }));
    let applied = 0;
    const unmatched = [];
    parsed.reports.forEach(rep => {
      const f = fixtures.find(x => x.status === "confirmed" && (norm(x.home) === norm(rep.home) && norm(x.away) === norm(rep.away) || norm(x.home) === norm(rep.away) && norm(x.away) === norm(rep.home)));
      if (f) {
        f.report = {
          text: rep.text,
          generatedAt: Date.now()
        };
        applied++;
      } else unmatched.push(`${rep.home} v ${rep.away}`);
    });
    const next = {
      ...cur,
      fixtures,
      summary: parsed.overview != null ? {
        text: parsed.overview,
        generatedAt: Date.now()
      } : cur.summary
    };
    setCur(next);
    return {
      applied,
      unmatched,
      hasOverview: parsed.overview != null
    };
  }
  function saveOverview(text) {
    setCur({
      ...cur,
      summary: {
        text: text.trim(),
        generatedAt: Date.now()
      }
    });
  }
  if (conn === "noconfig") return React.createElement(NoConfig, null);
  if (!ready) return React.createElement(Splash, null);
  return React.createElement("div", {
    style: {
      fontFamily: SANS,
      background: C.chalk,
      minHeight: "100vh",
      color: C.ink
    }
  }, conn && conn !== "noconfig" && React.createElement(Banner, {
    text: "Reconnecting to the live database…"
  }), view === "landing" ? React.createElement(Landing, {
    onPick: lg => {
      setLeague(lg);
      setView("league");
      setTab("table");
    },
    season: config.seasonName
  }) : React.createElement(React.Fragment, null, React.createElement(Header, {
    league: league,
    season: config.seasonName,
    isAdmin: isAdmin,
    onHome: () => setView("landing"),
    onSwitch: lg => {
      setLeague(lg);
      setTab("table");
    }
  }), React.createElement(Nav, {
    tab: tab,
    setTab: setTab,
    league: league,
    isAdmin: isAdmin
  }), React.createElement("main", {
    style: {
      maxWidth: 960,
      margin: "0 auto",
      padding: "18px 16px 80px"
    }
  }, tab === "table" && React.createElement(GroupsView, {
    league: league,
    data: cur
  }), tab === "bracket" && React.createElement(BracketView, {
    league: league,
    data: cur,
    onOpenReport: f => setReportFx(f)
  }), tab === "fixtures" && React.createElement(FixturesView, {
    league: league,
    data: cur,
    onOpenReport: f => setReportFx(f)
  }), tab === "rules" && React.createElement(RulesView, {
    league: league,
    data: cur
  }), tab === "submit" && React.createElement(SubmitView, {
    league: league,
    data: cur,
    onSubmit: fx => {
      setCur(fx);
      flash("Result submitted — it's now awaiting admin confirmation.");
      setTab("fixtures");
    }
  }), tab === "admin" && React.createElement(AdminView, {
    league: league,
    data: cur,
    config: config,
    isAdmin: isAdmin,
    resultsBlock: buildResultsBlock(league, cur),
    onApplyReports: applyReports,
    onSaveOverview: saveOverview,
    onLogin: pw => {
      if (pw === config.adminPassword) {
        setIsAdmin(true);
        flash("Signed in as admin.");
      } else flash("Wrong password.");
    },
    onLogout: () => setIsAdmin(false),
    setCur: setCur,
    setConfig: c => {
      setConfig(c);
      writeConfig(c);
    },
    onConfirm: (fx, confirmedLeagueData) => {
      setCur(syncBracket(confirmedLeagueData));
      flash("Result confirmed and live.");
    },
    onReset: async () => {
      const s = seedLeague(league);
      setCur(s);
      flash("Reloaded the default squad and groups.");
    },
    onClear: async () => {
      const empty = {
        rules: RULES[league],
        players: [],
        groups: [],
        fixtures: [],
        brackets: {
          cup: {
            size: 0,
            rounds: []
          },
          plate: {
            size: 0,
            rounds: []
          }
        },
        summary: {
          text: "",
          generatedAt: null
        }
      };
      setCur(empty);
      flash("All data cleared for this league.");
    },
    flash: flash
  }))), reportFx && React.createElement(ReportModal, {
    league: league,
    fixture: reportFx,
    season: config.seasonName,
    isAdmin: isAdmin,
    onClose: () => setReportFx(null),
    onSaved: updatedFx => {
      setCur(d => ({
        ...d,
        fixtures: d.fixtures.map(f => f.id === updatedFx.id ? updatedFx : f)
      }));
      setReportFx(updatedFx);
    }
  }), toast && React.createElement("div", {
    style: {
      position: "fixed",
      bottom: 18,
      left: "50%",
      transform: "translateX(-50%)",
      background: C.ink,
      color: C.cream,
      padding: "10px 16px",
      borderRadius: 999,
      fontSize: 14,
      zIndex: 60,
      boxShadow: "0 6px 24px rgba(0,0,0,.25)"
    }
  }, toast));
}
function DartboardIcon({
  size = 24,
  color = "currentColor"
}) {
  return React.createElement("svg", {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: color,
    strokeWidth: "1.6",
    strokeLinecap: "round"
  }, React.createElement("circle", {
    cx: "12",
    cy: "12",
    r: "10"
  }), React.createElement("circle", {
    cx: "12",
    cy: "12",
    r: "6.4"
  }), React.createElement("circle", {
    cx: "12",
    cy: "12",
    r: "2.8"
  }), React.createElement("circle", {
    cx: "12",
    cy: "12",
    r: "0.5",
    fill: color,
    stroke: "none"
  }), React.createElement("path", {
    d: "M12 2v2.6M12 19.4V22M2 12h2.6M19.4 12H22"
  }));
}
function PoolBallIcon({
  size = 24,
  color = "currentColor"
}) {
  return React.createElement("svg", {
    width: size,
    height: size,
    viewBox: "0 0 24 24"
  }, React.createElement("circle", {
    cx: "12",
    cy: "12",
    r: "10",
    fill: color,
    stroke: C.cream,
    strokeWidth: "1.3"
  }), React.createElement("circle", {
    cx: "12",
    cy: "10.4",
    r: "4.5",
    fill: C.cream
  }), React.createElement("text", {
    x: "12",
    y: "12.7",
    textAnchor: "middle",
    fontSize: "6.2",
    fontWeight: "900",
    fill: color,
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
  }, "8"));
}
function Landing({
  onPick,
  season
}) {
  return React.createElement("div", {
    style: {
      minHeight: "100vh",
      display: "flex",
      flexDirection: "column"
    }
  }, React.createElement("div", {
    style: {
      textAlign: "center",
      padding: "34px 16px 10px"
    }
  }, React.createElement("div", {
    style: {
      fontSize: 11,
      letterSpacing: 4,
      textTransform: "uppercase",
      color: C.green,
      fontWeight: 700
    }
  }, "Ferndown Wayfarers CC"), React.createElement("h1", {
    style: {
      fontSize: 34,
      fontWeight: 900,
      letterSpacing: -0.5,
      margin: "6px 0 2px",
      color: C.ink
    }
  }, "Summer Leagues"), React.createElement("div", {
    style: {
      fontSize: 13,
      color: "#5a6b52"
    }
  }, season, " · Dolmans Farm")), React.createElement("div", {
    style: {
      flex: 1,
      display: "grid",
      gridTemplateColumns: "1fr",
      gap: 14,
      maxWidth: 760,
      width: "100%",
      margin: "0 auto",
      padding: 16
    }
  }, React.createElement(ArenaCard, {
    onClick: () => onPick("darts"),
    accent: C.gold,
    icon: React.createElement(DartboardIcon, {
      size: 34
    }),
    title: "Darts League",
    sub: "180s, checkouts & three-dart averages"
  }), React.createElement(ArenaCard, {
    onClick: () => onPick("pool"),
    accent: C.baize,
    icon: React.createElement(PoolBallIcon, {
      size: 34
    }),
    title: "Pool League",
    sub: "Frames, breaks & clearances"
  })), React.createElement("div", {
    style: {
      textAlign: "center",
      padding: 16,
      fontSize: 11,
      color: "#8a9683",
      letterSpacing: 1
    }
  }, "#UPTHEFERN · #GREENANDGOLD"));
}
function ArenaCard({
  onClick,
  accent,
  icon,
  title,
  sub
}) {
  return React.createElement("button", {
    onClick: onClick,
    style: {
      display: "flex",
      alignItems: "stretch",
      textAlign: "left",
      border: "none",
      cursor: "pointer",
      borderRadius: 16,
      overflow: "hidden",
      boxShadow: "0 4px 18px rgba(17,77,14,.12)",
      minHeight: 118
    }
  }, React.createElement("div", {
    style: {
      width: 96,
      background: C.green,
      color: accent,
      display: "grid",
      placeItems: "center",
      flexShrink: 0
    }
  }, icon), React.createElement("div", {
    style: {
      flex: 1,
      background: C.cream,
      padding: "18px 18px",
      display: "flex",
      flexDirection: "column",
      justifyContent: "center",
      position: "relative"
    }
  }, React.createElement("div", {
    style: {
      height: 4,
      width: 46,
      background: accent,
      borderRadius: 2,
      marginBottom: 10
    }
  }), React.createElement("div", {
    style: {
      fontSize: 22,
      fontWeight: 900,
      color: C.ink,
      letterSpacing: -0.3
    }
  }, title), React.createElement("div", {
    style: {
      fontSize: 13,
      color: "#5a6b52",
      marginTop: 2
    }
  }, sub), React.createElement(ChevronRight, {
    size: 22,
    color: accent,
    style: {
      position: "absolute",
      right: 16,
      top: "50%",
      transform: "translateY(-50%)"
    }
  })));
}
function Header({
  league,
  season,
  isAdmin,
  onHome,
  onSwitch
}) {
  const accent = accentFor(league);
  return React.createElement("header", {
    style: {
      background: C.green,
      color: C.cream,
      padding: "12px 16px",
      position: "sticky",
      top: 0,
      zIndex: 40,
      boxShadow: "0 2px 10px rgba(0,0,0,.18)"
    }
  }, React.createElement("div", {
    style: {
      maxWidth: 960,
      margin: "0 auto",
      display: "flex",
      alignItems: "center",
      gap: 12
    }
  }, React.createElement("button", {
    onClick: onHome,
    title: "Home",
    style: {
      background: "transparent",
      border: "none",
      cursor: "pointer",
      color: C.cream,
      display: "flex",
      alignItems: "center",
      gap: 8
    }
  }, league === "darts" ? React.createElement(DartboardIcon, {
    size: 22,
    color: accent
  }) : React.createElement(PoolBallIcon, {
    size: 22,
    color: accent
  }), React.createElement("div", {
    style: {
      textAlign: "left"
    }
  }, React.createElement("div", {
    style: {
      fontSize: 9,
      letterSpacing: 3,
      textTransform: "uppercase",
      opacity: 0.8
    }
  }, "Ferndown Wayfarers CC"), React.createElement("div", {
    style: {
      fontSize: 16,
      fontWeight: 900,
      letterSpacing: -0.3
    }
  }, league === "darts" ? "Darts" : "Pool", " League"))), React.createElement("div", {
    style: {
      marginLeft: "auto",
      display: "flex",
      alignItems: "center",
      gap: 6
    }
  }, React.createElement(SwitchPill, {
    active: league === "darts",
    onClick: () => onSwitch("darts"),
    label: "Darts"
  }), React.createElement(SwitchPill, {
    active: league === "pool",
    onClick: () => onSwitch("pool"),
    label: "Pool"
  }), isAdmin && React.createElement("span", {
    style: {
      fontSize: 10,
      background: accent,
      color: C.green,
      padding: "3px 8px",
      borderRadius: 999,
      fontWeight: 800,
      letterSpacing: 0.5
    }
  }, "ADMIN"))));
}
function SwitchPill({
  active,
  onClick,
  label
}) {
  return React.createElement("button", {
    onClick: onClick,
    style: {
      background: active ? C.cream : "transparent",
      color: active ? C.green : C.cream,
      border: `1px solid ${active ? C.cream : "rgba(245,240,225,.4)"}`,
      borderRadius: 999,
      padding: "4px 10px",
      fontSize: 12,
      fontWeight: 700,
      cursor: "pointer"
    }
  }, label);
}
function Nav({
  tab,
  setTab,
  league,
  isAdmin
}) {
  const accent = accentFor(league);
  const items = [{
    k: "table",
    label: "Groups",
    icon: React.createElement(ListOrdered, {
      size: 16
    })
  }, {
    k: "bracket",
    label: "Knockouts",
    icon: React.createElement(Trophy, {
      size: 16
    })
  }, {
    k: "fixtures",
    label: "Fixtures & Results",
    icon: React.createElement(CalendarDays, {
      size: 16
    })
  }, {
    k: "rules",
    label: "Rules & Info",
    icon: React.createElement(BookOpen, {
      size: 16
    })
  }, {
    k: "submit",
    label: "Submit Result",
    icon: React.createElement(Send, {
      size: 16
    })
  }, {
    k: "admin",
    label: isAdmin ? "Admin" : "Admin",
    icon: React.createElement(Lock, {
      size: 16
    })
  }];
  return React.createElement("nav", {
    style: {
      background: "#fff",
      borderBottom: `1px solid ${C.line}`,
      position: "sticky",
      top: 56,
      zIndex: 30,
      overflowX: "auto"
    }
  }, React.createElement("div", {
    style: {
      maxWidth: 960,
      margin: "0 auto",
      display: "flex",
      gap: 2,
      padding: "0 8px"
    }
  }, items.map(it => React.createElement("button", {
    key: it.k,
    onClick: () => setTab(it.k),
    style: {
      display: "flex",
      alignItems: "center",
      gap: 6,
      padding: "12px 12px",
      background: "transparent",
      border: "none",
      borderBottom: `3px solid ${tab === it.k ? accent : "transparent"}`,
      color: tab === it.k ? C.ink : "#7a8672",
      fontWeight: tab === it.k ? 800 : 600,
      fontSize: 13,
      cursor: "pointer",
      whiteSpace: "nowrap"
    }
  }, it.icon, it.label))));
}
function GroupsView({
  league,
  data
}) {
  const accent = accentFor(league);
  const forHdr = league === "darts" ? "Legs" : "Frames";
  const groups = data.groups || [];
  return React.createElement("div", null, React.createElement("section", {
    style: {
      borderRadius: 14,
      overflow: "hidden",
      border: `1px solid ${C.line}`,
      marginBottom: 18,
      background: "#fff"
    }
  }, React.createElement("div", {
    style: {
      background: C.greenDeep,
      color: C.cream,
      padding: "10px 14px",
      display: "flex",
      alignItems: "center",
      gap: 8
    }
  }, React.createElement(Sparkles, {
    size: 16,
    color: accent
  }), React.createElement("span", {
    style: {
      fontWeight: 800,
      fontSize: 13,
      letterSpacing: 0.3
    }
  }, "The Wayfarer Round-Up")), React.createElement("div", {
    style: {
      padding: "14px 16px",
      fontSize: 14,
      lineHeight: 1.55,
      color: "#33402d"
    }
  }, data.summary?.text ? React.createElement(React.Fragment, null, data.summary.text, React.createElement("div", {
    style: {
      fontSize: 11,
      color: "#9aa590",
      marginTop: 8
    }
  }, "Updated ", timeAgo(data.summary.generatedAt))) : React.createElement("span", {
    style: {
      color: "#8a9683"
    }
  }, "The weekly round-up will appear here once the admin posts it."))), groups.length === 0 && React.createElement(Empty, {
    text: "No groups set up yet. An admin can create groups and seed players in Admin."
  }), React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 18
    }
  }, groups.map(g => {
    const gf = data.fixtures.filter(f => f.stage === "group" && f.groupId === g.id);
    const rows = computeGroupTable(league, gf, g.players);
    const cupCount = Math.floor(rows.length / 2);
    return React.createElement("div", {
      key: g.id,
      style: {
        borderRadius: 14,
        overflow: "hidden",
        border: `1px solid ${C.line}`,
        background: "#fff"
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "12px 14px",
        borderBottom: `1px solid ${C.line}`
      }
    }, React.createElement("span", {
      style: {
        width: 6,
        height: 16,
        background: accent,
        borderRadius: 2
      }
    }), React.createElement("span", {
      style: {
        fontWeight: 800,
        fontSize: 14
      }
    }, g.name), rows.length > 0 && React.createElement("span", {
      style: {
        marginLeft: "auto",
        fontSize: 11,
        color: "#9aa590"
      }
    }, "top half → Cup · bottom half → Plate")), React.createElement("div", {
      style: {
        overflowX: "auto"
      }
    }, React.createElement("table", {
      style: {
        width: "100%",
        borderCollapse: "collapse",
        fontVariantNumeric: "tabular-nums"
      }
    }, React.createElement("thead", null, React.createElement("tr", {
      style: {
        background: C.cream,
        fontSize: 11,
        textTransform: "uppercase",
        letterSpacing: 0.5,
        color: "#5a6b52"
      }
    }, React.createElement(Th, {
      style: {
        textAlign: "left",
        paddingLeft: 14
      }
    }, "#"), React.createElement(Th, {
      style: {
        textAlign: "left"
      }
    }, "Player"), React.createElement(Th, null, "P"), React.createElement(Th, null, "W"), React.createElement(Th, null, "L"), React.createElement(Th, null, forHdr, " +/-"), React.createElement(Th, null, "Pts"))), React.createElement("tbody", null, rows.length === 0 && React.createElement("tr", null, React.createElement("td", {
      colSpan: 7,
      style: {
        padding: 20,
        textAlign: "center",
        color: "#8a9683",
        fontSize: 13
      }
    }, "No players in this group yet.")), rows.map((r, i) => {
      const cup = i < cupCount;
      return React.createElement("tr", {
        key: r.player,
        style: {
          borderTop: `1px solid ${C.line}`,
          background: cup ? "rgba(209,160,9,.09)" : "#fff"
        }
      }, React.createElement(Td, {
        style: {
          textAlign: "left",
          paddingLeft: 14,
          fontFamily: MONO,
          color: cup ? C.gold : "#9aa590",
          fontWeight: 800
        }
      }, i + 1), React.createElement(Td, {
        style: {
          textAlign: "left",
          fontWeight: 700
        }
      }, r.player, React.createElement("span", {
        style: {
          marginLeft: 6,
          fontSize: 9,
          background: cup ? C.gold : "#c9cdbe",
          color: cup ? C.green : "#4a5544",
          padding: "1px 5px",
          borderRadius: 4,
          fontWeight: 900,
          verticalAlign: "middle"
        }
      }, cup ? "CUP" : "PLATE")), React.createElement(Td, {
        mono: true
      }, r.P), React.createElement(Td, {
        mono: true
      }, r.W), React.createElement(Td, {
        mono: true
      }, r.L), React.createElement(Td, {
        mono: true,
        style: {
          color: r.F - r.A > 0 ? C.green : r.F - r.A < 0 ? "#b03a2e" : "#7a8672"
        }
      }, r.F - r.A > 0 ? "+" : "", r.F - r.A), React.createElement(Td, {
        mono: true,
        style: {
          fontWeight: 900,
          fontSize: 15
        }
      }, r.Pts));
    })))));
  })), React.createElement("p", {
    style: {
      fontSize: 11,
      color: "#9aa590",
      marginTop: 14
    }
  }, "Tie-breakers: match wins, then ", forHdr.toLowerCase(), " difference, then head-to-head, then ", league === "darts" ? "highest checkout" : `${forHdr.toLowerCase()} won`, "."));
}
const Th = ({
  children,
  style
}) => React.createElement("th", {
  style: {
    padding: "9px 8px",
    textAlign: "center",
    fontWeight: 700,
    ...style
  }
}, children);
const Td = ({
  children,
  mono,
  style
}) => React.createElement("td", {
  style: {
    padding: "11px 8px",
    textAlign: "center",
    fontSize: 14,
    fontFamily: mono ? MONO : SANS,
    ...style
  }
}, children);
function BracketView({
  league,
  data,
  onOpenReport
}) {
  const accent = accentFor(league);
  const [comp, setComp] = useState("cup");
  const brackets = data.brackets || {};
  const bracket = brackets[comp];
  const sideName = side => {
    const n = resolveSide(side, bracket, data.fixtures);
    if (n) return n;
    return side.type === "winner" ? "Winner of tie" : "TBC";
  };
  const Toggle = () => React.createElement("div", {
    style: {
      display: "inline-flex",
      background: "#eef1e8",
      borderRadius: 999,
      padding: 3,
      marginBottom: 16
    }
  }, COMPS.map(c => React.createElement("button", {
    key: c,
    onClick: () => setComp(c),
    style: {
      border: "none",
      cursor: "pointer",
      borderRadius: 999,
      padding: "6px 18px",
      fontSize: 13,
      fontWeight: 800,
      background: comp === c ? c === "cup" ? C.gold : C.green : "transparent",
      color: comp === c ? c === "cup" ? C.green : C.cream : "#5a6b52"
    }
  }, COMP_LABEL[c])));
  return React.createElement("div", null, React.createElement(IntroCard, {
    accent: accent,
    title: "Knockouts",
    body: "Top half of each group goes into the Cup, bottom half into the Plate. Winners advance automatically as results are confirmed — tap a played tie to read its report."
  }), React.createElement(Toggle, null), !bracket || !bracket.rounds || !bracket.rounds.length ? React.createElement(Empty, {
    text: `The ${COMP_LABEL[comp]} draw hasn't been built yet. Once the groups finish, an admin seeds it in Admin.`
  }) : React.createElement("div", {
    style: {
      display: "flex",
      gap: 14,
      overflowX: "auto",
      paddingBottom: 8
    }
  }, bracket.rounds.map((round, ri) => React.createElement("div", {
    key: ri,
    style: {
      minWidth: 210,
      flex: "0 0 auto",
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-around",
      gap: 12
    }
  }, React.createElement("div", {
    style: {
      fontSize: 11,
      fontWeight: 800,
      textTransform: "uppercase",
      letterSpacing: 0.6,
      color: comp === "cup" ? C.gold : C.green,
      textAlign: "center"
    }
  }, round.name), round.matches.map(bm => {
    const fx = bm.fixtureId ? data.fixtures.find(f => f.id === bm.fixtureId) : null;
    const confirmed = fx && fx.status === "confirmed" && fx.result;
    const hs = confirmed ? league === "darts" ? fx.result.homeScore : fx.result.homeFrames : null;
    const as = confirmed ? league === "darts" ? fx.result.awayScore : fx.result.awayFrames : null;
    const hName = fx ? fx.home : sideName(bm.home);
    const aName = fx ? fx.away : sideName(bm.away);
    const win = confirmed ? fx.result.winner : null;
    return React.createElement("button", {
      key: bm.id,
      onClick: () => confirmed && onOpenReport(fx),
      disabled: !confirmed,
      style: {
        textAlign: "left",
        background: "#fff",
        border: `1px solid ${C.line}`,
        borderRadius: 10,
        overflow: "hidden",
        cursor: confirmed ? "pointer" : "default",
        padding: 0
      }
    }, React.createElement(BracketRow, {
      name: hName,
      score: hs,
      winner: confirmed && win === hName,
      accent: accent
    }), React.createElement("div", {
      style: {
        height: 1,
        background: C.line
      }
    }), React.createElement(BracketRow, {
      name: aName,
      score: as,
      winner: confirmed && win === aName,
      accent: accent
    }));
  })))));
}
function BracketRow({
  name,
  score,
  winner,
  accent
}) {
  return React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      padding: "9px 11px",
      background: winner ? "rgba(209,160,9,.1)" : "transparent"
    }
  }, React.createElement("span", {
    style: {
      flex: 1,
      fontSize: 13,
      fontWeight: winner ? 900 : 600,
      color: name === "TBC" || name === "Winner of tie" ? "#a7b09c" : C.ink
    }
  }, name), React.createElement("span", {
    style: {
      fontFamily: MONO,
      fontWeight: 800,
      fontSize: 14,
      color: winner ? accent : "#9aa590"
    }
  }, score == null ? "–" : score));
}
function RulesView({
  league,
  data
}) {
  const accent = accentFor(league);
  const isDarts = league === "darts";
  const unit = isDarts ? "legs" : "frames";
  const groups = data.groups || [];
  const nPlayers = (data.players || []).length;
  const Section = ({
    title,
    children
  }) => React.createElement("div", {
    style: {
      background: "#fff",
      border: `1px solid ${C.line}`,
      borderRadius: 14,
      overflow: "hidden",
      marginBottom: 14
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 8,
      padding: "11px 14px",
      borderBottom: `1px solid ${C.line}`
    }
  }, React.createElement("span", {
    style: {
      width: 6,
      height: 16,
      background: accent,
      borderRadius: 2
    }
  }), React.createElement("span", {
    style: {
      fontWeight: 800,
      fontSize: 14
    }
  }, title)), React.createElement("div", {
    style: {
      padding: "12px 16px",
      fontSize: 14,
      lineHeight: 1.6,
      color: "#33402d"
    }
  }, children));
  const Item = ({
    children
  }) => React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      marginBottom: 7
    }
  }, React.createElement("span", {
    style: {
      color: accent,
      fontWeight: 900,
      lineHeight: 1.5
    }
  }, "›"), React.createElement("span", null, children));
  return React.createElement("div", null, React.createElement("div", {
    style: {
      textAlign: "center",
      marginBottom: 16
    }
  }, React.createElement("div", {
    style: {
      fontSize: 20,
      fontWeight: 900,
      color: C.ink
    }
  }, isDarts ? "Darts" : "Pool", " League — how it works"), React.createElement("div", {
    style: {
      fontSize: 13,
      color: "#5a6b52"
    }
  }, "Everything you need to know")), React.createElement(Section, {
    title: "Match rules"
  }, data.rules || RULES[league]), React.createElement(Section, {
    title: "Format"
  }, React.createElement(Item, null, nPlayers, " players split into ", groups.length || 2, " groups", groups.length ? ` (${groups.map(g => `${g.name}: ${g.players.length}`).join(", ")})` : "", "."), React.createElement(Item, null, "In the group stage you play everyone in your group ", React.createElement("strong", null, "once"), "."), React.createElement(Item, null, "There's no fixed schedule — play your matches whenever suits, then submit the result."), React.createElement(Item, null, "After the groups, it splits into two knockouts: the ", React.createElement("strong", null, "Cup"), " and the ", React.createElement("strong", null, "Plate"), ".")), React.createElement(Section, {
    title: "Scoring & standings"
  }, React.createElement(Item, null, React.createElement("strong", null, "1 point"), " for a win, nothing for a loss."), React.createElement(Item, null, "Groups are ranked by: match wins, then ", unit, " difference, then head-to-head, then ", isDarts ? "highest checkout" : `${unit} won`, ".")), React.createElement(Section, {
    title: "Who goes through — Cup, Plate & byes"
  }, React.createElement(Item, null, "Everyone progresses: the ", React.createElement("strong", null, "top half"), " of each group goes into the ", React.createElement("strong", null, "Cup"), ", the ", React.createElement("strong", null, "bottom half"), " into the ", React.createElement("strong", null, "Plate"), "."), React.createElement(Item, null, "Both knockouts are seeded by group finish — win your group and you're a top seed."), React.createElement(Item, null, "When a draw isn't a neat 4, 8 or 16, the highest seeds (the group winners) get a ", React.createElement("strong", null, "bye"), " through the first round. It's a reward for topping your group.")), React.createElement(Section, {
    title: "Submitting your score"
  }, React.createElement(Item, null, "Go to ", React.createElement("strong", null, "Submit Result"), ", pick your name to see just your matches, and choose the one you played."), React.createElement(Item, null, "Fill in the score", isDarts ? " and your stats (averages, checkouts, 180s and so on)" : " and frames", " and hit submit."), React.createElement(Item, null, "It shows as ", React.createElement("strong", null, "Pending"), " until an admin confirms it — then it's live on the table and a match report can be added.")), React.createElement(Section, {
    title: "Match reports"
  }, React.createElement(Item, null, "Tap any confirmed result — in Fixtures & Results or on the bracket — to read its write-up.")), data.notes ? React.createElement(Section, {
    title: "From the organiser"
  }, React.createElement("div", {
    style: {
      whiteSpace: "pre-wrap"
    }
  }, data.notes)) : null, React.createElement("div", {
    style: {
      textAlign: "center",
      fontSize: 11,
      color: "#9aa590",
      letterSpacing: 1,
      marginTop: 8
    }
  }, "#UPTHEFERN · #GREENANDGOLD"));
}
function FixturesView({
  league,
  data,
  onOpenReport
}) {
  const accent = accentFor(league);
  const [playerF, setPlayerF] = useState("all");
  const [statusF, setStatusF] = useState("all");
  const [stageF, setStageF] = useState("all");
  const groupName = id => (data.groups.find(g => g.id === id) || {}).name || "Group";
  const stageLabel = f => f.stage === "knockout" ? COMP_LABEL[f.comp] || "KO" : groupName(f.groupId);
  const list = data.fixtures.filter(f => playerF === "all" || f.home === playerF || f.away === playerF).filter(f => statusF === "all" || f.status === statusF).filter(f => stageF === "all" || f.stage === stageF).sort((a, b) => (a.stage === "knockout" ? 1 : 0) - (b.stage === "knockout" ? 1 : 0) || (a.date || "").localeCompare(b.date || ""));
  return React.createElement("div", null, React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      marginBottom: 14,
      flexWrap: "wrap",
      alignItems: "center"
    }
  }, React.createElement(Filter, {
    size: 15,
    color: "#7a8672"
  }), React.createElement(Select, {
    value: stageF,
    onChange: setStageF
  }, React.createElement("option", {
    value: "all"
  }, "All stages"), React.createElement("option", {
    value: "group"
  }, "Group stage"), React.createElement("option", {
    value: "knockout"
  }, "Knockouts")), React.createElement(Select, {
    value: playerF,
    onChange: setPlayerF
  }, React.createElement("option", {
    value: "all"
  }, "All players"), data.players.map(p => React.createElement("option", {
    key: p,
    value: p
  }, p))), React.createElement(Select, {
    value: statusF,
    onChange: setStatusF
  }, React.createElement("option", {
    value: "all"
  }, "All statuses"), React.createElement("option", {
    value: "scheduled"
  }, "Scheduled"), React.createElement("option", {
    value: "pending"
  }, "Pending"), React.createElement("option", {
    value: "confirmed"
  }, "Confirmed"))), list.length === 0 && React.createElement(Empty, {
    text: "No fixtures match that filter."
  }), React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 8
    }
  }, list.map(f => {
    const confirmed = f.status === "confirmed" && f.result;
    const ko = f.stage === "knockout";
    const score = confirmed ? league === "darts" ? `${f.result.homeScore}–${f.result.awayScore}` : `${f.result.homeFrames}–${f.result.awayFrames}` : "v";
    return React.createElement("button", {
      key: f.id,
      onClick: () => confirmed && onOpenReport(f),
      disabled: !confirmed,
      style: {
        width: "100%",
        boxSizing: "border-box",
        minWidth: 0,
        textAlign: "left",
        background: ko ? "rgba(209,160,9,.06)" : "#fff",
        border: `1px solid ${ko ? accent : C.line}`,
        borderRadius: 12,
        padding: "12px 14px",
        cursor: confirmed ? "pointer" : "default",
        display: "flex",
        alignItems: "center",
        gap: 10
      }
    }, React.createElement("div", {
      style: {
        fontSize: 9,
        fontFamily: MONO,
        color: ko ? accent : "#9aa590",
        width: 54,
        flexShrink: 0,
        fontWeight: ko ? 800 : 600,
        textTransform: "uppercase",
        lineHeight: 1.3
      }
    }, f.date ? React.createElement(React.Fragment, null, fmtDate(f.date), React.createElement("br", null)) : null, stageLabel(f)), React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8
      }
    }, React.createElement("span", {
      style: {
        flex: 1,
        minWidth: 0,
        overflowWrap: "anywhere",
        textAlign: "right",
        fontWeight: confirmed && f.result.winner === f.home ? 900 : 600,
        fontSize: 14
      }
    }, f.home), React.createElement("span", {
      style: {
        fontFamily: MONO,
        fontWeight: 900,
        fontSize: 15,
        minWidth: 40,
        flexShrink: 0,
        textAlign: "center",
        color: confirmed ? C.ink : "#b8c0ac"
      }
    }, score), React.createElement("span", {
      style: {
        flex: 1,
        minWidth: 0,
        overflowWrap: "anywhere",
        textAlign: "left",
        fontWeight: confirmed && f.result.winner === f.away ? 900 : 600,
        fontSize: 14
      }
    }, f.away)), React.createElement(StatusChip, {
      status: f.status,
      accent: accent
    }));
  })), React.createElement("p", {
    style: {
      fontSize: 12,
      color: "#9aa590",
      marginTop: 14
    }
  }, "Knockout ties are highlighted in gold. Tap any confirmed result to open its match report."));
}
function StatusChip({
  status,
  accent
}) {
  const map = {
    scheduled: {
      bg: "#eef1e8",
      fg: "#7a8672",
      t: "Scheduled"
    },
    pending: {
      bg: "#fff4d6",
      fg: "#a9791a",
      t: "Pending"
    },
    confirmed: {
      bg: "rgba(17,77,14,.1)",
      fg: C.green,
      t: "Confirmed"
    }
  };
  const s = map[status] || map.scheduled;
  return React.createElement("span", {
    style: {
      background: s.bg,
      color: s.fg,
      fontSize: 10,
      fontWeight: 800,
      padding: "4px 9px",
      borderRadius: 999,
      textTransform: "uppercase",
      letterSpacing: 0.5,
      flexShrink: 0
    }
  }, s.t);
}
function SubmitView({
  league,
  data,
  onSubmit
}) {
  const [me, setMe] = useState("all");
  const allOpen = data.fixtures.filter(f => f.status !== "confirmed");
  const options = allOpen.filter(f => me === "all" || f.home === me || f.away === me);
  const [fxId, setFxId] = useState(options[0]?.id || "");
  const currentValid = options.some(f => f.id === fxId);
  const activeId = currentValid ? fxId : options[0]?.id || "";
  const fx = data.fixtures.find(f => f.id === activeId);
  const handle = payload => {
    const next = {
      ...data,
      fixtures: data.fixtures.map(f => f.id === activeId ? {
        ...f,
        status: "pending",
        submission: payload
      } : f)
    };
    onSubmit(next);
  };
  return React.createElement("div", null, React.createElement(IntroCard, {
    accent: accentFor(league),
    title: "Submit a result",
    body: "Pick your name to see just your matches, fill in the details and send. It'll show as Pending until an admin confirms it — then it goes live."
  }), React.createElement(Label, null, "Your name (filters to your matches)"), React.createElement(Select, {
    value: me,
    onChange: v => setMe(v),
    full: true
  }, React.createElement("option", {
    value: "all"
  }, "Everyone"), data.players.map(p => React.createElement("option", {
    key: p,
    value: p
  }, p))), options.length === 0 ? React.createElement("div", {
    style: {
      marginTop: 12
    }
  }, React.createElement(Empty, {
    text: me === "all" ? "No open fixtures to submit." : "No open matches for you — either they're all played, or fixtures haven't been generated yet."
  })) : React.createElement(React.Fragment, null, React.createElement(Label, {
    style: {
      marginTop: 14
    }
  }, "Which match?"), React.createElement(Select, {
    value: activeId,
    onChange: setFxId,
    full: true
  }, options.map(f => React.createElement("option", {
    key: f.id,
    value: f.id
  }, f.home, " v ", f.away, f.status === "pending" ? " (already pending)" : ""))), fx && React.createElement(ResultForm, {
    key: fx.id,
    league: league,
    fixture: fx,
    initial: fx.submission,
    submitLabel: "Submit for confirmation",
    onDone: handle
  })));
}
function ResultForm({
  league,
  fixture,
  initial,
  submitLabel,
  onDone
}) {
  const blankDarts = {
    bullUpWinner: fixture.home,
    winner: fixture.home,
    homeScore: "",
    awayScore: "",
    homeAvg: "",
    awayAvg: "",
    homeTopScore: "",
    awayTopScore: "",
    highestCheckoutValue: "",
    highestCheckoutPlayer: fixture.home,
    homeCheckoutPct: "",
    awayCheckoutPct: "",
    home180s: "",
    away180s: "",
    notes: ""
  };
  const blankPool = {
    winner: fixture.home,
    homeFrames: "",
    awayFrames: "",
    breaksHome: "",
    breaksAway: "",
    standout: fixture.home,
    notes: ""
  };
  const [v, setV] = useState(initial || (league === "darts" ? blankDarts : blankPool));
  const set = (k, val) => setV(s => ({
    ...s,
    [k]: val
  }));
  const num = x => x === "" || x === null || x === undefined ? "" : Number(x);
  const submit = () => {
    const payload = league === "darts" ? {
      ...v,
      homeScore: num(v.homeScore),
      awayScore: num(v.awayScore),
      homeAvg: num(v.homeAvg),
      awayAvg: num(v.awayAvg),
      homeTopScore: num(v.homeTopScore),
      awayTopScore: num(v.awayTopScore),
      highestCheckoutValue: num(v.highestCheckoutValue),
      homeCheckoutPct: num(v.homeCheckoutPct),
      awayCheckoutPct: num(v.awayCheckoutPct),
      home180s: num(v.home180s),
      away180s: num(v.away180s)
    } : {
      ...v,
      homeFrames: num(v.homeFrames),
      awayFrames: num(v.awayFrames),
      breaksHome: num(v.breaksHome),
      breaksAway: num(v.breaksAway)
    };
    onDone(payload);
  };
  const bothPlayers = [fixture.home, fixture.away];
  return React.createElement("div", {
    style: {
      background: "#fff",
      border: `1px solid ${C.line}`,
      borderRadius: 14,
      padding: 16,
      marginTop: 12
    }
  }, league === "darts" ? React.createElement(React.Fragment, null, React.createElement(Row, null, React.createElement(Field, {
    label: `Bull-up won by`
  }, React.createElement(Choice, {
    options: bothPlayers,
    value: v.bullUpWinner,
    onChange: x => set("bullUpWinner", x)
  }))), React.createElement(Row, null, React.createElement(Field, {
    label: `${fixture.home} legs`
  }, React.createElement(Num, {
    value: v.homeScore,
    onChange: x => set("homeScore", x)
  })), React.createElement(Field, {
    label: `${fixture.away} legs`
  }, React.createElement(Num, {
    value: v.awayScore,
    onChange: x => set("awayScore", x)
  }))), React.createElement(Row, null, React.createElement(Field, {
    label: "Match winner"
  }, React.createElement(Choice, {
    options: bothPlayers,
    value: v.winner,
    onChange: x => set("winner", x)
  }))), React.createElement(Row, null, React.createElement(Field, {
    label: `${fixture.home} 3-dart avg`
  }, React.createElement(Num, {
    value: v.homeAvg,
    onChange: x => set("homeAvg", x),
    step: "0.01"
  })), React.createElement(Field, {
    label: `${fixture.away} 3-dart avg`
  }, React.createElement(Num, {
    value: v.awayAvg,
    onChange: x => set("awayAvg", x),
    step: "0.01"
  }))), React.createElement(Row, null, React.createElement(Field, {
    label: `${fixture.home} top score`
  }, React.createElement(Num, {
    value: v.homeTopScore,
    onChange: x => set("homeTopScore", x)
  })), React.createElement(Field, {
    label: `${fixture.away} top score`
  }, React.createElement(Num, {
    value: v.awayTopScore,
    onChange: x => set("awayTopScore", x)
  }))), React.createElement(Row, null, React.createElement(Field, {
    label: `${fixture.home} 180s`
  }, React.createElement(Num, {
    value: v.home180s,
    onChange: x => set("home180s", x)
  })), React.createElement(Field, {
    label: `${fixture.away} 180s`
  }, React.createElement(Num, {
    value: v.away180s,
    onChange: x => set("away180s", x)
  }))), React.createElement(Row, null, React.createElement(Field, {
    label: "Highest checkout"
  }, React.createElement(Num, {
    value: v.highestCheckoutValue,
    onChange: x => set("highestCheckoutValue", x)
  })), React.createElement(Field, {
    label: "…by"
  }, React.createElement(Choice, {
    options: bothPlayers,
    value: v.highestCheckoutPlayer,
    onChange: x => set("highestCheckoutPlayer", x)
  }))), React.createElement(Row, null, React.createElement(Field, {
    label: `${fixture.home} checkout %`
  }, React.createElement(Num, {
    value: v.homeCheckoutPct,
    onChange: x => set("homeCheckoutPct", x)
  })), React.createElement(Field, {
    label: `${fixture.away} checkout %`
  }, React.createElement(Num, {
    value: v.awayCheckoutPct,
    onChange: x => set("awayCheckoutPct", x)
  })))) : React.createElement(React.Fragment, null, React.createElement(Row, null, React.createElement(Field, {
    label: `${fixture.home} frames`
  }, React.createElement(Num, {
    value: v.homeFrames,
    onChange: x => set("homeFrames", x)
  })), React.createElement(Field, {
    label: `${fixture.away} frames`
  }, React.createElement(Num, {
    value: v.awayFrames,
    onChange: x => set("awayFrames", x)
  }))), React.createElement(Row, null, React.createElement(Field, {
    label: "Match winner"
  }, React.createElement(Choice, {
    options: bothPlayers,
    value: v.winner,
    onChange: x => set("winner", x)
  }))), React.createElement(Row, null, React.createElement(Field, {
    label: `${fixture.home} break & dishes`
  }, React.createElement(Num, {
    value: v.breaksHome,
    onChange: x => set("breaksHome", x)
  })), React.createElement(Field, {
    label: `${fixture.away} break & dishes`
  }, React.createElement(Num, {
    value: v.breaksAway,
    onChange: x => set("breaksAway", x)
  }))), React.createElement(Row, null, React.createElement(Field, {
    label: "Standout player"
  }, React.createElement(Choice, {
    options: bothPlayers,
    value: v.standout,
    onChange: x => set("standout", x)
  })))), React.createElement(Row, null, React.createElement(Field, {
    label: "Notes for the report (optional)"
  }, React.createElement("textarea", {
    value: v.notes,
    onChange: e => set("notes", e.target.value),
    rows: 2,
    style: inputStyle,
    placeholder: "Any banter, comebacks or drama worth a mention…"
  }))), React.createElement("button", {
    onClick: submit,
    style: {
      marginTop: 6,
      width: "100%",
      background: C.green,
      color: C.cream,
      border: "none",
      borderRadius: 10,
      padding: "12px",
      fontWeight: 800,
      fontSize: 14,
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 8
    }
  }, React.createElement(Send, {
    size: 16
  }), submitLabel));
}
function AdminView({
  league,
  data,
  config,
  isAdmin,
  resultsBlock,
  onApplyReports,
  onSaveOverview,
  onLogin,
  onLogout,
  setCur,
  setConfig,
  onConfirm,
  onReset,
  onClear,
  flash
}) {
  const [pw, setPw] = useState("");
  const accent = accentFor(league);
  if (!isAdmin) {
    return React.createElement("div", {
      style: {
        maxWidth: 360,
        margin: "20px auto"
      }
    }, React.createElement(IntroCard, {
      accent: accent,
      title: "Admin sign-in",
      body: "Confirm submitted results, add fixtures and manage players. Default password is fwcc180 — change it once you're in."
    }), React.createElement(Label, null, "Password"), React.createElement("input", {
      type: "password",
      value: pw,
      onChange: e => setPw(e.target.value),
      style: inputStyle,
      placeholder: "••••••",
      onKeyDown: e => e.key === "Enter" && onLogin(pw)
    }), React.createElement("button", {
      onClick: () => onLogin(pw),
      style: {
        marginTop: 10,
        width: "100%",
        background: C.green,
        color: C.cream,
        border: "none",
        borderRadius: 10,
        padding: 12,
        fontWeight: 800,
        cursor: "pointer",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8
      }
    }, React.createElement(Lock, {
      size: 15
    }), "Sign in"));
  }
  const pending = data.fixtures.filter(f => f.status === "pending");
  const confirmSubmission = f => {
    const next = {
      ...data,
      fixtures: data.fixtures.map(x => x.id === f.id ? {
        ...x,
        status: "confirmed",
        result: x.submission,
        submission: null
      } : x)
    };
    onConfirm(f, next);
  };
  const reject = f => setCur({
    ...data,
    fixtures: data.fixtures.map(x => x.id === f.id ? {
      ...x,
      status: "scheduled",
      submission: null
    } : x)
  });
  return React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 22
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center"
    }
  }, React.createElement("span", {
    style: {
      fontWeight: 900,
      fontSize: 18
    }
  }, "Admin · ", league === "darts" ? "Darts" : "Pool"), React.createElement("button", {
    onClick: onLogout,
    style: ghostBtn
  }, React.createElement(LogOut, {
    size: 14
  }), "Sign out")), React.createElement(Panel, {
    title: `Pending approvals (${pending.length})`,
    accent: accent
  }, pending.length === 0 ? React.createElement(Muted, null, "Nothing waiting. Submitted results will queue here.") : pending.map(f => React.createElement(PendingRow, {
    key: f.id,
    league: league,
    f: f,
    onConfirm: () => confirmSubmission(f),
    onReject: () => reject(f)
  }))), React.createElement(Panel, {
    title: "Match reports (weekly)",
    accent: accent
  }, React.createElement(ReportsPanel, {
    resultsBlock: resultsBlock,
    onApplyReports: onApplyReports,
    onSaveOverview: onSaveOverview,
    currentOverview: data.summary?.text || "",
    flash: flash
  })), React.createElement(Panel, {
    title: "Enter or edit a result directly",
    accent: accent
  }, React.createElement(DirectResult, {
    league: league,
    data: data,
    onSave: next => {
      setCur(next);
      flash("Result saved and confirmed.");
    }
  })), React.createElement(Panel, {
    title: "Rules & announcements",
    accent: accent
  }, React.createElement(TournamentSetup, {
    data: data,
    onSave: next => setCur(next),
    flash: flash
  })), React.createElement(Panel, {
    title: "Groups & players",
    accent: accent
  }, React.createElement(GroupsManager, {
    league: league,
    data: data,
    onSave: next => setCur(next),
    flash: flash
  })), React.createElement(Panel, {
    title: "Knockout draws — Cup & Plate",
    accent: accent
  }, React.createElement(Muted, {
    style: {
      marginBottom: 12
    }
  }, "Build these once the groups have finished. Seed the top half of each group into the Cup, the bottom half into the Plate. 6-player draws automatically give the top two seeds a bye."), React.createElement(OneBracketBuilder, {
    comp: "cup",
    data: data,
    onSave: next => setCur(next),
    flash: flash
  }), React.createElement("div", {
    style: {
      height: 14
    }
  }), React.createElement(OneBracketBuilder, {
    comp: "plate",
    data: data,
    onSave: next => setCur(next),
    flash: flash
  })), React.createElement(Panel, {
    title: "Settings",
    accent: accent
  }, React.createElement(SettingsForm, {
    config: config,
    onSave: setConfig,
    flash: flash
  })), React.createElement(Panel, {
    title: "Danger zone",
    accent: "#b03a2e"
  }, React.createElement("div", {
    style: {
      display: "flex",
      gap: 10,
      flexWrap: "wrap"
    }
  }, React.createElement("button", {
    onClick: onReset,
    style: {
      ...ghostBtn,
      borderColor: "#b03a2e",
      color: "#b03a2e"
    }
  }, React.createElement(RefreshCw, {
    size: 14
  }), "Reset to default squad"), React.createElement("button", {
    onClick: onClear,
    style: {
      ...ghostBtn,
      borderColor: "#b03a2e",
      color: "#b03a2e"
    }
  }, React.createElement(Trash2, {
    size: 14
  }), "Clear all ", league, " data")), React.createElement(Muted, {
    style: {
      marginTop: 8
    }
  }, "These affect the ", league, " league only.")));
}
function ReportsPanel({
  resultsBlock,
  onApplyReports,
  onSaveOverview,
  currentOverview,
  flash
}) {
  const [paste, setPaste] = useState("");
  const [status, setStatus] = useState(null);
  const [ov, setOv] = useState(currentOverview || "");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(resultsBlock);
      flash("Results copied — paste into your Project.");
    } catch {
      flash("Tap the box, select all, and copy.");
    }
  };
  const apply = () => {
    const res = onApplyReports(paste);
    const bits = [`${res.applied} report${res.applied === 1 ? "" : "s"} applied`];
    if (res.hasOverview) bits.push("round-up updated");
    if (res.unmatched.length) bits.push(`couldn't match: ${res.unmatched.join(", ")}`);
    setStatus(bits.join(" · "));
    if (res.applied || res.hasOverview) setPaste("");
  };
  return React.createElement("div", null, React.createElement(Muted, {
    style: {
      marginBottom: 10
    }
  }, "Each week: copy the results below into your Claude Project, ask for the reports, then paste what comes back into step 2. Reports and the round-up go live instantly."), React.createElement(Label, null, "1 · Results awaiting a report"), resultsBlock ? React.createElement(React.Fragment, null, React.createElement("textarea", {
    readOnly: true,
    value: resultsBlock,
    rows: 5,
    onFocus: e => e.target.select(),
    style: {
      ...inputStyle,
      fontFamily: MONO,
      fontSize: 12
    }
  }), React.createElement("button", {
    onClick: copy,
    style: {
      ...ghostBtn,
      marginTop: 8
    }
  }, React.createElement(Copy, {
    size: 14
  }), "Copy results")) : React.createElement(Muted, null, "No confirmed results are waiting for a report."), React.createElement(Label, {
    style: {
      marginTop: 16
    }
  }, "2 · Paste the finished reports back"), React.createElement("textarea", {
    value: paste,
    onChange: e => setPaste(e.target.value),
    rows: 7,
    placeholder: "[OVERVIEW]\nLeague round-up text…\n\n[REPORT] Player A v Player B\nMatch report text…",
    style: {
      ...inputStyle,
      fontFamily: MONO,
      fontSize: 12
    }
  }), React.createElement("button", {
    onClick: apply,
    disabled: !paste.trim(),
    style: {
      ...smallBtn,
      background: C.green,
      color: C.cream,
      marginTop: 8,
      opacity: paste.trim() ? 1 : 0.5
    }
  }, React.createElement(Check, {
    size: 14
  }), "Apply to hub"), status && React.createElement(Muted, {
    style: {
      marginTop: 8
    }
  }, status), React.createElement(Label, {
    style: {
      marginTop: 16
    }
  }, "Or edit the round-up by hand"), React.createElement("textarea", {
    value: ov,
    onChange: e => setOv(e.target.value),
    rows: 3,
    style: inputStyle
  }), React.createElement("button", {
    onClick: () => {
      onSaveOverview(ov);
      flash("Round-up updated.");
    },
    style: {
      ...ghostBtn,
      marginTop: 8
    }
  }, React.createElement(Check, {
    size: 14
  }), "Save round-up"));
}
function PendingRow({
  league,
  f,
  onConfirm,
  onReject
}) {
  const s = f.submission || {};
  const line = league === "darts" ? `${s.homeScore}–${s.awayScore} legs · avgs ${s.homeAvg}/${s.awayAvg} · HC ${s.highestCheckoutValue}` : `${s.homeFrames}–${s.awayFrames} frames`;
  return React.createElement("div", {
    style: {
      border: `1px solid ${C.line}`,
      borderRadius: 10,
      padding: 12,
      marginBottom: 8
    }
  }, React.createElement("div", {
    style: {
      fontWeight: 800,
      fontSize: 14
    }
  }, f.home, " v ", f.away, " ", React.createElement("span", {
    style: {
      color: "#9aa590",
      fontWeight: 500
    }
  }, "· ", fmtDate(f.date))), React.createElement("div", {
    style: {
      fontSize: 12,
      color: "#5a6b52",
      margin: "4px 0 10px",
      fontFamily: MONO
    }
  }, "Winner: ", s.winner, " · ", line), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8
    }
  }, React.createElement("button", {
    onClick: onConfirm,
    style: {
      ...smallBtn,
      background: C.green,
      color: C.cream
    }
  }, React.createElement(Check, {
    size: 14
  }), "Confirm & publish"), React.createElement("button", {
    onClick: onReject,
    style: {
      ...ghostBtn
    }
  }, React.createElement(X, {
    size: 14
  }), "Reject")));
}
function DirectResult({
  league,
  data,
  onSave
}) {
  const [fxId, setFxId] = useState(data.fixtures[0]?.id || "");
  const fx = data.fixtures.find(f => f.id === fxId);
  if (!fx) return React.createElement(Muted, null, "No fixtures yet.");
  return React.createElement(React.Fragment, null, React.createElement(Select, {
    value: fxId,
    onChange: setFxId,
    full: true
  }, data.fixtures.map(f => React.createElement("option", {
    key: f.id,
    value: f.id
  }, f.home, " v ", f.away, " · ", fmtDate(f.date), " · ", f.status))), React.createElement(ResultForm, {
    league: league,
    fixture: fx,
    initial: fx.result || fx.submission,
    submitLabel: "Save as confirmed",
    onDone: payload => onSave({
      ...data,
      fixtures: data.fixtures.map(f => f.id === fxId ? {
        ...f,
        status: "confirmed",
        result: payload,
        submission: null
      } : f)
    })
  }));
}
function AddFixture({
  data,
  onAdd
}) {
  const [home, setHome] = useState(data.players[0] || "");
  const [away, setAway] = useState(data.players[1] || "");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [round, setRound] = useState(1);
  const add = () => {
    if (!home || !away || home === away) return;
    const f = {
      id: nid(),
      home,
      away,
      date,
      round: Number(round) || 1,
      status: "scheduled",
      submission: null,
      result: null,
      report: null
    };
    onAdd({
      ...data,
      fixtures: [...data.fixtures, f]
    });
    setHome(data.players[0] || "");
    setAway(data.players[1] || "");
  };
  return React.createElement("div", null, React.createElement(Row, null, React.createElement(Field, {
    label: "Home"
  }, React.createElement(Choice, {
    options: data.players,
    value: home,
    onChange: setHome
  })), React.createElement(Field, {
    label: "Away"
  }, React.createElement(Choice, {
    options: data.players,
    value: away,
    onChange: setAway
  }))), React.createElement(Row, null, React.createElement(Field, {
    label: "Date"
  }, React.createElement("input", {
    type: "date",
    value: date,
    onChange: e => setDate(e.target.value),
    style: inputStyle
  })), React.createElement(Field, {
    label: "Round"
  }, React.createElement(Num, {
    value: round,
    onChange: setRound
  }))), React.createElement("button", {
    onClick: add,
    style: {
      ...smallBtn,
      background: C.green,
      color: C.cream,
      marginTop: 4
    }
  }, React.createElement(Plus, {
    size: 14
  }), "Add fixture"));
}
function TournamentSetup({
  data,
  onSave,
  flash
}) {
  const [rules, setRules] = useState(data.rules || "");
  const [notes, setNotes] = useState(data.notes || "");
  return React.createElement("div", null, React.createElement(Label, null, "Match rules (shown at the top of the Rules & Info tab)"), React.createElement("textarea", {
    value: rules,
    onChange: e => setRules(e.target.value),
    rows: 3,
    style: inputStyle
  }), React.createElement(Label, {
    style: {
      marginTop: 14
    }
  }, "Organiser notes / announcements (optional — shown on the Rules tab)"), React.createElement("textarea", {
    value: notes,
    onChange: e => setNotes(e.target.value),
    rows: 3,
    style: inputStyle,
    placeholder: "e.g. deadlines, prize details, where to play, who to chase for scores…"
  }), React.createElement(Muted, {
    style: {
      marginTop: 8
    }
  }, "Format, scoring, Cup/Plate and byes are explained automatically on the Rules tab — the split is fixed: top half of each group to the Cup, bottom half to the Plate."), React.createElement("button", {
    onClick: () => {
      onSave({
        ...data,
        rules: rules.trim(),
        notes: notes.trim()
      });
      flash("Rules & notes saved.");
    },
    style: {
      ...smallBtn,
      background: C.green,
      color: C.cream,
      marginTop: 10
    }
  }, React.createElement(Check, {
    size: 14
  }), "Save"));
}
function GroupsManager({
  league,
  data,
  onSave,
  flash
}) {
  const [roster, setRoster] = useState((data.players || []).join("\n"));
  const [newGroup, setNewGroup] = useState("");
  const saveRoster = () => {
    const players = roster.split("\n").map(s => s.trim()).filter(Boolean);
    const set = new Set(players);
    const groups = (data.groups || []).map(g => ({
      ...g,
      players: g.players.filter(p => set.has(p))
    }));
    onSave({
      ...data,
      players,
      groups
    });
    flash("Roster saved.");
  };
  const addGroup = () => {
    const name = newGroup.trim();
    if (!name) return;
    onSave({
      ...data,
      groups: [...(data.groups || []), {
        id: nid(),
        name,
        players: []
      }]
    });
    setNewGroup("");
    flash(`Added ${name}.`);
  };
  const delGroup = id => onSave({
    ...data,
    groups: data.groups.filter(g => g.id !== id),
    fixtures: data.fixtures.filter(f => !(f.stage === "group" && f.groupId === id))
  });
  const assign = (gid, name) => {
    if (!name || name === "+ add player") return;
    const groups = data.groups.map(g => g.id === gid ? {
      ...g,
      players: g.players.includes(name) ? g.players : [...g.players, name]
    } : {
      ...g,
      players: g.players.filter(p => p !== name)
    });
    onSave({
      ...data,
      groups
    });
  };
  const removeFromGroup = (gid, name) => onSave({
    ...data,
    groups: data.groups.map(g => g.id === gid ? {
      ...g,
      players: g.players.filter(p => p !== name)
    } : g)
  });
  const genFixtures = () => {
    const ko = data.fixtures.filter(f => f.stage === "knockout");
    const groupFix = data.fixtures.filter(f => f.stage === "group");
    const kept = groupFix.filter(f => {
      const g = (data.groups || []).find(x => x.id === f.groupId);
      return g && g.players.includes(f.home) && g.players.includes(f.away);
    });
    const exists = (gid, a, b) => kept.some(f => f.groupId === gid && (f.home === a && f.away === b || f.home === b && f.away === a));
    const added = [];
    (data.groups || []).forEach(g => {
      for (let i = 0; i < g.players.length; i++) for (let j = i + 1; j < g.players.length; j++) if (!exists(g.id, g.players[i], g.players[j])) added.push({
        id: nid(),
        stage: "group",
        groupId: g.id,
        koMatchId: null,
        home: g.players[i],
        away: g.players[j],
        date: "",
        round: null,
        status: "scheduled",
        submission: null,
        result: null,
        report: null
      });
    });
    onSave({
      ...data,
      fixtures: [...kept, ...added, ...ko]
    });
    const pruned = groupFix.length - kept.length;
    flash(added.length || pruned ? `Added ${added.length} new, kept ${kept.length}${pruned ? `, removed ${pruned}` : ""}.` : "Fixtures already up to date.");
  };
  const assigned = new Set((data.groups || []).flatMap(g => g.players));
  const unassigned = (data.players || []).filter(p => !assigned.has(p));
  return React.createElement("div", null, React.createElement(Label, null, "Master roster — one player per line"), React.createElement("textarea", {
    value: roster,
    onChange: e => setRoster(e.target.value),
    rows: 5,
    style: {
      ...inputStyle,
      fontFamily: MONO
    }
  }), React.createElement("button", {
    onClick: saveRoster,
    style: {
      ...smallBtn,
      background: C.green,
      color: C.cream,
      marginTop: 8
    }
  }, React.createElement(Check, {
    size: 14
  }), "Save roster"), React.createElement(Label, {
    style: {
      marginTop: 16
    }
  }, "Groups (seed players manually)"), (data.groups || []).length === 0 && React.createElement(Muted, null, "No groups yet — add one below."), (data.groups || []).map(g => React.createElement("div", {
    key: g.id,
    style: {
      border: `1px solid ${C.line}`,
      borderRadius: 10,
      padding: 12,
      marginBottom: 8
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 8,
      marginBottom: 8
    }
  }, React.createElement("span", {
    style: {
      fontWeight: 800,
      fontSize: 14
    }
  }, g.name), React.createElement("span", {
    style: {
      fontSize: 11,
      color: "#9aa590"
    }
  }, "(", g.players.length, ")"), React.createElement("button", {
    onClick: () => delGroup(g.id),
    style: {
      ...ghostBtn,
      marginLeft: "auto",
      padding: "4px 8px",
      borderColor: "#b03a2e",
      color: "#b03a2e"
    }
  }, React.createElement(Trash2, {
    size: 12
  }), "Delete")), React.createElement("div", {
    style: {
      display: "flex",
      flexWrap: "wrap",
      gap: 6,
      marginBottom: 8
    }
  }, g.players.length === 0 && React.createElement(Muted, null, "No players assigned."), g.players.map(p => React.createElement("span", {
    key: p,
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: 4,
      background: C.cream,
      borderRadius: 999,
      padding: "3px 8px",
      fontSize: 12,
      fontWeight: 600
    }
  }, p, React.createElement("button", {
    onClick: () => removeFromGroup(g.id, p),
    style: {
      border: "none",
      background: "transparent",
      cursor: "pointer",
      color: "#b03a2e",
      padding: 0,
      display: "inline-flex"
    }
  }, React.createElement(X, {
    size: 12
  }))))), unassigned.length > 0 && React.createElement(Choice, {
    options: ["+ add player", ...unassigned],
    value: "+ add player",
    onChange: v => assign(g.id, v)
  }))), React.createElement(Row, null, React.createElement(Field, {
    label: "New group name"
  }, React.createElement("input", {
    value: newGroup,
    onChange: e => setNewGroup(e.target.value),
    style: inputStyle,
    placeholder: "e.g. Group A"
  }))), React.createElement("button", {
    onClick: addGroup,
    style: ghostBtn
  }, React.createElement(Plus, {
    size: 14
  }), "Add group"), React.createElement("div", {
    style: {
      marginTop: 16
    }
  }, React.createElement("button", {
    onClick: genFixtures,
    style: {
      ...smallBtn,
      background: C.green,
      color: C.cream
    }
  }, React.createElement(RefreshCw, {
    size: 14
  }), "Generate / update group fixtures"), React.createElement(Muted, {
    style: {
      marginTop: 8
    }
  }, "Adds any missing round-robin matches and keeps existing results — safe to run again when a late entrant joins during the group stage. Fixtures for anyone removed from a group are cleared.")));
}
function OneBracketBuilder({
  comp,
  data,
  onSave,
  flash
}) {
  const current = data.brackets && data.brackets[comp];
  const built = current && current.rounds && current.rounds.length;
  const [count, setCount] = useState(current?.size || 6);
  const [seeds, setSeeds] = useState(() => Array.from({
    length: 16
  }, () => ""));
  const roster = data.players || [];
  const setSeed = (i, v) => {
    const s = [...seeds];
    s[i] = v;
    setSeeds(s);
  };
  const build = () => {
    const names = seeds.slice(0, count).map(s => s.trim()).filter(Boolean);
    if (names.length !== count) {
      flash(`Pick all ${count} ${COMP_LABEL[comp]} seeds first.`);
      return;
    }
    if (new Set(names).size !== count) {
      flash("Each seed must be a different player.");
      return;
    }
    const brackets = {
      ...(data.brackets || {}),
      [comp]: buildBracketN(names)
    };
    onSave(syncBracket({
      ...data,
      brackets
    }));
    flash(`${COMP_LABEL[comp]} draw built — round one is now in Fixtures.`);
  };
  const clear = () => {
    const brackets = {
      ...(data.brackets || {}),
      [comp]: {
        size: 0,
        rounds: []
      }
    };
    onSave({
      ...data,
      brackets,
      fixtures: data.fixtures.filter(f => !(f.stage === "knockout" && f.comp === comp))
    });
    flash(`${COMP_LABEL[comp]} draw cleared.`);
  };
  return React.createElement("div", {
    style: {
      border: `1px solid ${C.line}`,
      borderRadius: 10,
      padding: 12
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 8,
      marginBottom: 8
    }
  }, React.createElement("span", {
    style: {
      width: 6,
      height: 16,
      background: comp === "cup" ? C.gold : C.green,
      borderRadius: 2
    }
  }), React.createElement("span", {
    style: {
      fontWeight: 800,
      fontSize: 14
    }
  }, COMP_LABEL[comp], " draw"), built ? React.createElement("span", {
    style: {
      marginLeft: "auto",
      fontSize: 11,
      color: "#9aa590"
    }
  }, current.size, " players — built") : null), React.createElement(Row, null, React.createElement(Field, {
    label: "How many players"
  }, React.createElement(Num, {
    value: count,
    onChange: x => setCount(Math.max(2, Math.min(16, Number(x) || 2)))
  }))), Array.from({
    length: count
  }).map((_, i) => React.createElement(Row, {
    key: i
  }, React.createElement(Field, {
    label: `Seed ${i + 1}`
  }, React.createElement("select", {
    value: seeds[i] || "",
    onChange: e => setSeed(i, e.target.value),
    style: inputStyle
  }, React.createElement("option", {
    value: ""
  }, "— pick —"), roster.map(p => React.createElement("option", {
    key: p,
    value: p
  }, p)))))), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      marginTop: 6,
      flexWrap: "wrap"
    }
  }, React.createElement("button", {
    onClick: build,
    style: {
      ...smallBtn,
      background: C.green,
      color: C.cream
    }
  }, React.createElement(Trophy, {
    size: 14
  }), "Build ", COMP_LABEL[comp]), built ? React.createElement("button", {
    onClick: clear,
    style: {
      ...ghostBtn,
      borderColor: "#b03a2e",
      color: "#b03a2e"
    }
  }, React.createElement(Trash2, {
    size: 14
  }), "Clear ", COMP_LABEL[comp]) : null));
}
function SettingsForm({
  config,
  onSave,
  flash
}) {
  const [c, setC] = useState(config);
  return React.createElement("div", null, React.createElement(Row, null, React.createElement(Field, {
    label: "Season name"
  }, React.createElement("input", {
    value: c.seasonName,
    onChange: e => setC({
      ...c,
      seasonName: e.target.value
    }),
    style: inputStyle
  }))), React.createElement(Row, null, React.createElement(Field, {
    label: "Admin password"
  }, React.createElement("input", {
    value: c.adminPassword,
    onChange: e => setC({
      ...c,
      adminPassword: e.target.value
    }),
    style: inputStyle
  }))), React.createElement("button", {
    onClick: () => {
      onSave(c);
      flash("Settings saved.");
    },
    style: {
      ...smallBtn,
      background: C.green,
      color: C.cream,
      marginTop: 4
    }
  }, React.createElement(Check, {
    size: 14
  }), "Save settings"));
}
function ReportModal({
  league,
  fixture,
  season,
  isAdmin,
  onClose,
  onSaved
}) {
  const accent = accentFor(league);
  const [manual, setManual] = useState(false);
  const [draft, setDraft] = useState(fixture.report?.text || "");
  const r = fixture.result;
  const score = league === "darts" ? `${r.homeScore}–${r.awayScore}` : `${r.homeFrames}–${r.awayFrames}`;
  return React.createElement("div", {
    onClick: onClose,
    style: {
      position: "fixed",
      inset: 0,
      background: "rgba(10,20,8,.55)",
      zIndex: 70,
      display: "flex",
      alignItems: "flex-start",
      justifyContent: "center",
      padding: 16,
      overflowY: "auto"
    }
  }, React.createElement("div", {
    onClick: e => e.stopPropagation(),
    style: {
      maxWidth: 560,
      width: "100%",
      marginTop: 30,
      borderRadius: 16,
      overflow: "hidden",
      boxShadow: "0 20px 60px rgba(0,0,0,.4)"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      background: C.green,
      color: C.cream,
      position: "relative"
    }
  }, React.createElement("div", {
    style: {
      flex: 1,
      padding: "18px 18px"
    }
  }, React.createElement("div", {
    style: {
      fontSize: 10,
      letterSpacing: 3,
      textTransform: "uppercase",
      color: accent,
      fontWeight: 800
    }
  }, league, " · match report"), React.createElement("div", {
    style: {
      fontSize: 20,
      fontWeight: 900,
      marginTop: 6,
      lineHeight: 1.15
    }
  }, fixture.home, " ", React.createElement("span", {
    style: {
      color: accent,
      fontFamily: MONO
    }
  }, score), " ", fixture.away), React.createElement("div", {
    style: {
      fontSize: 12,
      opacity: 0.85,
      marginTop: 4
    }
  }, fmtDate(fixture.date), " · Round ", fixture.round, " · ", season)), React.createElement("button", {
    onClick: onClose,
    style: {
      position: "absolute",
      top: 10,
      right: 10,
      background: "rgba(255,255,255,.12)",
      border: "none",
      color: C.cream,
      borderRadius: 8,
      width: 30,
      height: 30,
      cursor: "pointer",
      display: "grid",
      placeItems: "center"
    }
  }, React.createElement(X, {
    size: 16
  }))), React.createElement("div", {
    style: {
      height: 5,
      background: accent
    }
  }), React.createElement("div", {
    style: {
      background: C.cream,
      padding: "18px 20px"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      flexWrap: "wrap",
      gap: 8,
      marginBottom: 14
    }
  }, league === "darts" ? [["Winner", r.winner], ["Bull-up", r.bullUpWinner], [`${fixture.home} avg`, r.homeAvg], [`${fixture.away} avg`, r.awayAvg], ["High checkout", `${r.highestCheckoutValue} (${r.highestCheckoutPlayer})`], ["180s", `${r.home180s}–${r.away180s}`]].map(([k, val]) => React.createElement(Stat, {
    key: k,
    k: k,
    v: val,
    accent: accent
  })) : [["Winner", r.winner], ["Frames", `${r.homeFrames}–${r.awayFrames}`], ["Standout", r.standout], ["Break & dishes", `${r.breaksHome || 0}–${r.breaksAway || 0}`]].map(([k, val]) => React.createElement(Stat, {
    key: k,
    k: k,
    v: val,
    accent: accent
  }))), manual ? React.createElement("div", null, React.createElement("textarea", {
    value: draft,
    onChange: e => setDraft(e.target.value),
    rows: 7,
    style: {
      ...inputStyle,
      fontFamily: SANS,
      lineHeight: 1.5
    },
    placeholder: "Write or paste the match report here…"
  }), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      marginTop: 10,
      flexWrap: "wrap"
    }
  }, React.createElement("button", {
    onClick: () => onSaved({
      ...fixture,
      report: {
        text: draft.trim(),
        generatedAt: Date.now()
      }
    }),
    disabled: !draft.trim(),
    style: {
      ...smallBtn,
      background: C.green,
      color: C.cream,
      opacity: draft.trim() ? 1 : 0.5
    }
  }, React.createElement(Check, {
    size: 14
  }), "Save report"), React.createElement("button", {
    onClick: () => setManual(false),
    style: ghostBtn
  }, React.createElement(X, {
    size: 14
  }), "Cancel"))) : fixture.report?.text ? React.createElement(React.Fragment, null, React.createElement("p", {
    style: {
      fontSize: 15,
      lineHeight: 1.6,
      color: "#2b361f",
      whiteSpace: "pre-wrap"
    }
  }, fixture.report.text), React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 10,
      marginTop: 14,
      flexWrap: "wrap"
    }
  }, isAdmin && React.createElement("button", {
    onClick: () => {
      setDraft(fixture.report.text);
      setManual(true);
    },
    style: ghostBtn
  }, "Edit"), React.createElement("span", {
    style: {
      fontSize: 11,
      color: "#9aa590"
    }
  }, "Posted ", timeAgo(fixture.report.generatedAt)))) : React.createElement("div", {
    style: {
      textAlign: "center",
      padding: "10px 0 4px"
    }
  }, React.createElement("p", {
    style: {
      fontSize: 13,
      color: "#5a6b52",
      marginBottom: isAdmin ? 12 : 0
    }
  }, isAdmin ? "No report yet — write one, or post it from the weekly reports panel in Admin." : "Match report coming soon."), isAdmin && React.createElement("button", {
    onClick: () => {
      setDraft("");
      setManual(true);
    },
    style: {
      ...smallBtn,
      background: C.green,
      color: C.cream
    }
  }, React.createElement(Plus, {
    size: 14
  }), "Write report")))));
}
function Stat({
  k,
  v,
  accent
}) {
  return React.createElement("div", {
    style: {
      background: "#fff",
      border: `1px solid ${C.line}`,
      borderRadius: 8,
      padding: "6px 10px",
      minWidth: 78
    }
  }, React.createElement("div", {
    style: {
      fontSize: 9,
      textTransform: "uppercase",
      letterSpacing: 0.5,
      color: "#9aa590",
      fontWeight: 700
    }
  }, k), React.createElement("div", {
    style: {
      fontSize: 13,
      fontWeight: 800,
      color: C.ink,
      fontFamily: MONO
    }
  }, v));
}
const inputStyle = {
  width: "100%",
  boxSizing: "border-box",
  border: `1px solid ${C.line}`,
  borderRadius: 8,
  padding: "9px 11px",
  fontSize: 14,
  fontFamily: SANS,
  background: "#fff",
  color: C.ink,
  outline: "none"
};
const ghostBtn = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  background: "transparent",
  border: `1px solid ${C.line}`,
  color: C.ink,
  borderRadius: 8,
  padding: "8px 12px",
  fontSize: 13,
  fontWeight: 700,
  cursor: "pointer"
};
const smallBtn = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  border: "none",
  borderRadius: 8,
  padding: "9px 14px",
  fontSize: 13,
  fontWeight: 800,
  cursor: "pointer"
};
const Row = ({
  children
}) => React.createElement("div", {
  style: {
    display: "flex",
    gap: 10,
    flexWrap: "wrap",
    marginBottom: 10
  }
}, children);
const Field = ({
  label,
  children
}) => React.createElement("label", {
  style: {
    flex: 1,
    minWidth: 120,
    display: "block"
  }
}, React.createElement("div", {
  style: {
    fontSize: 11,
    fontWeight: 700,
    color: "#5a6b52",
    marginBottom: 4,
    textTransform: "uppercase",
    letterSpacing: 0.3
  }
}, label), children);
const Label = ({
  children,
  style
}) => React.createElement("div", {
  style: {
    fontSize: 12,
    fontWeight: 700,
    color: "#5a6b52",
    margin: "6px 0 4px",
    textTransform: "uppercase",
    letterSpacing: 0.3,
    ...style
  }
}, children);
const Num = ({
  value,
  onChange,
  step
}) => React.createElement("input", {
  type: "number",
  step: step || "1",
  value: value,
  onChange: e => onChange(e.target.value),
  style: inputStyle
});
const Choice = ({
  options,
  value,
  onChange
}) => React.createElement("select", {
  value: value,
  onChange: e => onChange(e.target.value),
  style: inputStyle
}, options.map(o => React.createElement("option", {
  key: o,
  value: o
}, o)));
const Select = ({
  value,
  onChange,
  children,
  full
}) => React.createElement("select", {
  value: value,
  onChange: e => onChange(e.target.value),
  style: {
    ...inputStyle,
    width: full ? "100%" : "auto",
    minWidth: 150
  }
}, children);
const Muted = ({
  children,
  style
}) => React.createElement("div", {
  style: {
    fontSize: 12,
    color: "#8a9683",
    ...style
  }
}, children);
const Empty = ({
  text
}) => React.createElement("div", {
  style: {
    textAlign: "center",
    padding: 30,
    color: "#8a9683",
    fontSize: 14,
    background: "#fff",
    border: `1px dashed ${C.line}`,
    borderRadius: 12
  }
}, text);
function Panel({
  title,
  accent,
  children
}) {
  return React.createElement("section", {
    style: {
      background: "#fff",
      border: `1px solid ${C.line}`,
      borderRadius: 14,
      overflow: "hidden"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 8,
      padding: "11px 14px",
      borderBottom: `1px solid ${C.line}`
    }
  }, React.createElement("span", {
    style: {
      width: 6,
      height: 16,
      background: accent,
      borderRadius: 2
    }
  }), React.createElement("span", {
    style: {
      fontWeight: 800,
      fontSize: 14
    }
  }, title)), React.createElement("div", {
    style: {
      padding: 14
    }
  }, children));
}
function IntroCard({
  accent,
  title,
  body
}) {
  return React.createElement("div", {
    style: {
      background: C.cream,
      borderRadius: 12,
      padding: "14px 16px",
      marginBottom: 14,
      borderLeft: `4px solid ${accent}`
    }
  }, React.createElement("div", {
    style: {
      fontWeight: 800,
      fontSize: 15
    }
  }, title), React.createElement("div", {
    style: {
      fontSize: 13,
      color: "#5a6b52",
      marginTop: 3,
      lineHeight: 1.5
    }
  }, body));
}
function Banner({
  text
}) {
  return React.createElement("div", {
    style: {
      background: "#fff4d6",
      color: "#8a6d15",
      fontSize: 12,
      padding: "8px 14px",
      display: "flex",
      gap: 8,
      alignItems: "center",
      justifyContent: "center"
    }
  }, React.createElement(AlertTriangle, {
    size: 14
  }), text);
}
function Splash() {
  return React.createElement("div", {
    style: {
      minHeight: "100vh",
      display: "grid",
      placeItems: "center",
      background: C.green,
      color: C.cream,
      fontFamily: SANS
    }
  }, React.createElement("div", {
    style: {
      textAlign: "center"
    }
  }, React.createElement(Target, {
    size: 34,
    color: C.gold
  }), React.createElement("div", {
    style: {
      marginTop: 10,
      fontWeight: 800,
      letterSpacing: 2
    }
  }, "LOADING…")));
}
function NoConfig() {
  return React.createElement("div", {
    style: {
      minHeight: "100vh",
      display: "grid",
      placeItems: "center",
      background: C.green,
      color: C.cream,
      fontFamily: SANS,
      padding: 24
    }
  }, React.createElement("div", {
    style: {
      maxWidth: 440,
      textAlign: "center"
    }
  }, React.createElement(Target, {
    size: 34,
    color: C.gold
  }), React.createElement("div", {
    style: {
      fontSize: 22,
      fontWeight: 900,
      margin: "12px 0 8px"
    }
  }, "Almost there"), React.createElement("div", {
    style: {
      fontSize: 14,
      lineHeight: 1.6,
      opacity: 0.92
    }
  }, "This hub needs its free Firebase database connected. Open ", React.createElement("strong", null, "index.html"), ", paste your Firebase config into the ", React.createElement("strong", null, "__FIREBASE_CONFIG__"), " block, and reload. The step-by-step is in the setup guide (README).")));
}
function fmtDate(iso) {
  if (!iso) return "TBC";
  try {
    return new Date(iso).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short"
    });
  } catch {
    return iso;
  }
}
function timeAgo(ts) {
  if (!ts) return "just now";
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
if (typeof document !== "undefined" && !document.getElementById("fwcc-spin")) {
  const st = document.createElement("style");
  st.id = "fwcc-spin";
  st.textContent = "@keyframes fwccspin{to{transform:rotate(360deg)}}.spin{animation:fwccspin .8s linear infinite}";
  document.head.appendChild(st);
}
const rootEl = document.getElementById("root");
if (rootEl) createRoot(rootEl).render(React.createElement(App, null));
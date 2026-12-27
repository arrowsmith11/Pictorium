// Northern and Victoria line status from TfL's open API, worst status of each line, with the reason.
const LINES = ["northern", "victoria"], NAMES = { northern: "Northern", victoria: "Victoria" };
const M = Modifier, { Normal, Medium, SemiBold } = FontWeight, middle = Alignment.CenterVertically, gap = Arrangement.spacedBy;
const K = { ground: ColorProvider("#9E0117", "#69040D"), ink: ColorProvider("#FFFFFF", "#FFFFFF"), soft: ColorProvider("#EAC7CC", "#D5B9BC"), muted: ColorProvider("#E7BFC5", "#C6A0A3"), box: ColorProvider("#810010", "#4F0107"), line: ColorProvider("#C3626F", "#A26369"), accent: ColorProvider("#FFD57B", "#FFD57B"), onAccent: ColorProvider("#69040D", "#69040D"), track: ColorProvider("#AE2C3E", "#90454C"), mate: ColorProvider("#A5DDFE", "#A5DDFE"), onMate: ColorProvider("#69040D", "#69040D") };
// TfL severities: 10 good service, 18 no issues, 19 information. Closures, suspensions and severe delays rank worst.
const SEVERE = [1, 2, 3, 4, 5, 6, 11, 16, 20], GOOD = [10, 18, 19];
const rankOf = s => (GOOD.includes(s) ? 2 : SEVERE.includes(s) ? 0 : 1);
const edge = ctx => (ctx.width < 150 || ctx.height < 130 ? 16 : 20);
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...(more?.maxLines > 1 && size < 20 ? { lineHeight: size * 1.3 } : {}), ...more });
const label = (K, text, icon, m = M) => Row(m, { verticalAlignment: Alignment.CenterVertically, horizontalArrangement: Arrangement.spacedBy(6) }, icon ? Icon(icon, M.size(20), { tint: K.ink }) : null, say(text, 15, FontWeight.Normal, K.soft));
const disc = (icon, says, onClick, fill, ink, m = M, size = 40, enabled = true) => FilledIconButton(m.size(size), { onClick, enabled, colors: IconButtonDefaults.filledIconButtonColors({ containerColor: fill, contentColor: ink }) }, Icon(icon, M.size(20), { bold: true, contentDescription: says }));
// Each line has its own box color; the status is in words and an icon.
const FILL = { northern: K.accent, victoria: K.mate }, INK = { northern: K.onAccent, victoria: K.onMate };
const shortStatus = l => (l.rank === 2 ? "Good service" : l.status);
const lockWord = l => ["Severe", "Minor", "Good"][l.rank];

widget = {
  initialState: { lines: [], at: 0, failed: 0 }, refreshMinutes: 15,
  leftOut: { small: ["refresh"] },
  async load(ctx) {
    const r = await fetch("https://api.tfl.gov.uk/Line/" + LINES.join(",") + "/Status");
    if (!r.ok) throw new Error("TfL " + r.status);
    const data = await r.json();
    if (!Array.isArray(data)) throw new Error("bad reply");
    ctx.state.lines = LINES.map(id => {
      const l = data.find(x => x && x.id === id);
      if (!l) throw new Error("no " + id);
      const ss = (l.lineStatuses || []).filter(s => typeof s.statusSeverity === "number");
      const rank = ss.length ? Math.min(...ss.map(s => rankOf(s.statusSeverity))) : 2;
      const worst = ss.filter(s => rankOf(s.statusSeverity) === rank);
      const status = [...new Set(worst.map(s => String(s.statusSeverityDescription || "")).filter(Boolean).map(t => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase()))].join(", ") || "Good service";
      const reason = rank === 2 ? "" : [...new Set(worst.map(s => String(s.reason || "").replace(/^[^:]{0,40}:\s*/, "").trim()).filter(Boolean))].join(" ").slice(0, 400);
      return { id, name: NAMES[id], rank, status, reason };
    });
    ctx.state.at = ctx.now;
  },
  actions: { async refresh(ctx) { try { await widget.load(ctx); ctx.state.failed = 0; } catch (e) { ctx.state.failed = (ctx.state.failed || 0) + 1; } } },
  render(ctx) {
    const E = edge(ctx), W = ctx.width, H = ctx.height, f = ctx.size, small = f === "small", flat = H < 160 && W >= 250, side = f === "wide" && !flat;
    const lines = ctx.state.lines, has = lines.length > 0, bad = lines.filter(l => l.rank < 2);
    const summary = !has ? (ctx.loadError || ctx.state.failed ? "No status now" : "Getting status") : !bad.length ? "Good service" : count(bad.length);
    const age = has && ctx.now - ctx.state.at > 2 * 15 * 60000 ? ago(ctx.now - ctx.state.at) : null;
    const refresh = disc("arrowClockwise", "Refresh", action("refresh"), K.track, K.ink, M, 32);
    const top = Row(M.fillMaxWidth(), { verticalAlignment: middle }, label(K, W < 170 ? "Tube" : "Tube status", null, M.weight(1)), refresh);
    const root = x => Surface({ color: K.ground, contentColor: K.ink }, x);
    const fs = ctx.fontScale, narrow = W < 170 || flat, tight = small && H < 200;
    const cell = (l, m, size, reasonLines) => { const ink = INK[l.id];
      return Column(m.clip(RoundedCornerShape(16)).background(FILL[l.id]).clickable(openUrl("https://tfl.gov.uk/tube/route/" + l.id + "/")).padding({ horizontal: narrow ? 10 : 12, vertical: tight || flat ? 6 : 10 }), { verticalArrangement: gap(tight || flat ? 2 : 4) },
        Row(M.fillMaxWidth(), { horizontalArrangement: gap(6), verticalAlignment: middle }, say(l.name, size, SemiBold, ink, M.weight(1), { autoSize: TextAutoSize.StepBased({ minFontSize: 11, maxFontSize: size }) }), narrow ? null : Icon(l.rank === 2 ? "checkCircle" : "warning", M.size(20), { tint: ink })),
        say(shortStatus(l), size, l.rank === 2 ? Normal : FontWeight.Bold, ink, M, { maxLines: tight || flat ? 1 : 2, autoSize: TextAutoSize.StepBased({ minFontSize: 11, maxFontSize: size }) }),
        reasonLines > 0 && l.reason ? say(l.reason, 13, Normal, ink, M, { maxLines: reasonLines }) : null); };
    const linesFor = (room, statusLines) => Math.max(0, Math.min(8, Math.floor((room - 28 - 20 * fs - statusLines * 18 * fs - 4) / (17 * fs))));
    const empty = m => Column(m, { verticalArrangement: Arrangement.Center }, say(summary, 20, SemiBold, K.ink, M, { maxLines: 2 }));
    if (flat) return root(Row(M.fillMaxSize().padding({ horizontal: 16, vertical: 10 }), { horizontalArrangement: gap(10), verticalAlignment: middle },
      has ? lines.map(l => cell(l, M.weight(1).fillMaxHeight(), 15, 0)) : empty(M.weight(1)), refresh));
    if (small) return root(Column(M.fillMaxSize().padding(E), { verticalArrangement: gap(8) }, tight ? null : label(K, "Tube status"),
      has ? lines.map(l => cell(l, M.weight(1).fillMaxWidth(), tight ? 13 : 15, 0)) : empty(M.weight(1))));
    if (side) { const rl = 0; return root(Column(M.fillMaxSize().padding(E), { verticalArrangement: gap(8) },
      Row(M.fillMaxWidth(), { verticalAlignment: middle }, say(summary + (age && W >= 320 ? " · " + age : ""), 17, SemiBold, K.ink, M.weight(1)), refresh),
      has ? Row(M.weight(1).fillMaxWidth(), { horizontalArrangement: gap(12) }, lines.map(l => cell(l, M.weight(1).fillMaxHeight(), 15, rl))) : empty(M.weight(1)))); }
    const showHero = W >= 250 || H >= 360, heroH = showHero ? (W < 250 ? 52 : 40) * fs + 12 : 8, ageH = age ? 22 * fs : 0;
    const rl = f === "large" ? linesFor((H - 2 * E - 32 - heroH - ageH - 12) / 2, 1) : 0;   // the reason shows only in large
    return root(Column(M.fillMaxSize().padding(E), top,
      showHero ? say(summary, W < 250 ? 20 : 28, FontWeight.Bold, K.ink, M.padding({ top: 4, bottom: age ? 2 : 12 }), { maxLines: 2 }) : Spacer(M.height(8)),
      age ? say("As of " + age, 15, Normal, K.soft, M.padding({ bottom: 8 })) : null,
      has ? Column(M.weight(1).fillMaxWidth(), { verticalArrangement: gap(12) }, lines.map(l => cell(l, M.weight(1).fillMaxWidth(), 15, rl))) : empty(M.weight(1))));
  },
  lockScreen: {
    circular: ctx => { const lines = ctx.state.lines, bad = lines.filter(l => l.rank < 2).length;
      return Box(M.fillMaxSize().padding(10).semantics({ contentDescription: !lines.length ? "Tube status" : bad ? "Tube, " + count(bad) : "Tube, good service" }), { contentAlignment: Alignment.Center },
        Column({ horizontalAlignment: Alignment.CenterHorizontally }, Icon(bad ? "warning" : "check", M.size(18)), Text(!lines.length ? "Tube" : bad ? String(bad) : "OK", { fontSize: 15, fontWeight: 700 }))); },
    rectangular: ctx => Column(M.fillMaxSize().padding({ start: 18, end: 10, vertical: 8 }), { verticalArrangement: Arrangement.Center },
      ctx.state.lines.length ? ctx.state.lines.map(l => Row(M.fillMaxWidth(), Text(l.name, M.weight(1), { fontSize: 12, maxLines: 1 }), Text(lockWord(l), { fontSize: 12, fontWeight: l.rank === 2 ? 400 : 700, maxLines: 1 }))) : Text("Tube status", { fontSize: 14 })),
  },
};
function count(n) { return n + (n === 1 ? " line disrupted" : " lines disrupted"); }
function ago(ms) { const m = Math.round(ms / 60000); return m < 60 ? m + " min ago" : Math.round(m / 60) + "h ago"; }

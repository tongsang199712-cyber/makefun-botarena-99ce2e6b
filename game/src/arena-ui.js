// BotArena screens, all driven by the real duel engine: live arena, replay,
// round-robin leaderboard, bot-version comparison and the developer page.
import { runDuel, START_CAPACITY, COST_PER_UNIT } from "./duel-engine.js";
import { BUILT_IN_BOTS, botById, botLabel } from "./bots-and-bot-interface.js";
import { exportDuelLogJson, importDuelLogJson, downloadDuelLog } from "./duel-log-export-import.js";

const q = new URLSearchParams(location.search);
const state = {
  screen: q.get("screen") || "arena",
  seed: Number(q.get("seed") || 4242),
  botAId: q.get("a") || "taktik-v2",
  botBId: q.get("b") || "sprint",
  step: Number(q.get("step") || 44), // orders revealed, 0..60 across both playings
  playing: false,
  compareX: q.get("x") || "taktik-v1",
  compareY: q.get("y") || "taktik-v2",
  importNote: "",
};
let timer = null;
const app = document.getElementById("app");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const duel = () => runDuel(state.seed, botById(state.botAId), botById(state.botBId));
const allRounds = (log) => [...log.playings[0].rounds, ...log.playings[1].rounds];

function header() {
  const tabs = [["arena", "Arena"], ["replay", "Replay"], ["leaderboard", "Leaderboard"],
                ["compare", "Compare versions"], ["developer", "Developer"]];
  return `<header><div><div class="logo">BOT<span>ARENA</span></div>
    <div class="tagline">Sealed-bid delivery duels for autonomous bots — deterministic, replayable.</div></div>
    <nav>${tabs.map(([id, label]) =>
      `<button data-screen="${id}" class="${state.screen === id ? "on" : ""}">${label}</button>`).join("")}</nav></header>`;
}

function seedBar(log, big) {
  if (big) return `<div class="bigseed">
    <div><div class="lab">SEED</div><div class="val">${log.seed}</div></div>
    <div><div class="lab">DUEL-LOG HASH</div><div class="val hash">${log.hash}</div></div>
    <div class="note dim" style="margin-left:auto;text-align:right">Same seed + same bots<br>= same log, same hash.</div></div>`;
  return `<div class="seedbar"><span class="lab">SEED</span><span class="val">${log.seed}</span>
    <span class="lab">LOG HASH</span><span class="val hash">${log.hash}</span>
    <span class="note">30 orders · played twice, seats swapped<br>Equal bids: <b style="color:#ffb020">seat A priority</b> (fixed)</span></div>`;
}

function botOptions(selected) {
  return BUILT_IN_BOTS.map((b) =>
    `<option value="${b.id}" ${b.id === selected ? "selected" : ""}>${botLabel(b)}</option>`).join("");
}

function revealedTotals(log, step) {
  const totals = { [log.botIds[0]]: 0, [log.botIds[1]]: 0 };
  allRounds(log).slice(0, step).forEach((r) => { if (r.winnerBotId) totals[r.winnerBotId] += r.profit; });
  return totals;
}

function botCard(bot, seat, capacity, totalScore, bidInfo, isWinner) {
  const pips = Array.from({ length: START_CAPACITY }, (_, i) =>
    `<span class="pip ${i < capacity ? "full" : ""}"></span>`).join("");
  const verdict = !bidInfo ? `<span class="dim">waiting for the order…</span>`
    : bidInfo.problem ? `<span class="lose">${esc(bidInfo.problem)}</span>`
    : isWinner ? `<span class="win">WINS the order</span>` : `<span class="dim">valid, but not lowest</span>`;
  return `<div class="card" style="color:${bot.color}">
    <div class="seat">SEAT <b>${seat}</b>${seat === "A" ? " · wins equal bids" : ""}</div>
    <div class="botname" style="color:${bot.color}">${esc(botLabel(bot))}</div>
    <div class="blurb">${esc(bot.blurb)}</div>
    <div class="score" style="color:#fff">${totalScore}<small> pts total</small></div>
    <div class="caplab"><span>CAPACITY LEFT</span><span>${capacity} / ${START_CAPACITY} units</span></div>
    <div class="pips">${pips}</div>
    <div class="bidbox"><div class="lab">SEALED BID, REVEALED</div>
      <div class="bid" style="color:#fff">${bidInfo ? (bidInfo.bid ?? "PASS") : "—"}</div>
      <div class="verdict">${verdict}</div></div></div>`;
}

function duelStage(log, step) {
  const rounds = allRounds(log);
  const cur = rounds[Math.max(0, Math.min(59, step - 1))];
  const playingIdx = step > 30 ? 1 : 0;
  const seatBots = playingIdx === 0
    ? [botById(log.botIds[0]), botById(log.botIds[1])]
    : [botById(log.botIds[1]), botById(log.botIds[0])];
  const started = step > 0;
  const cap = started && cur.playing === playingIdx + 1 ? cur.capacityAfter
    : { A: START_CAPACITY, B: START_CAPACITY };
  const totals = revealedTotals(log, step);
  const bidOf = (seat) => (started && cur.playing === playingIdx + 1)
    ? cur.bids.find((b) => b.seat === seat) : null;
  const chips = log.playings[playingIdx].rounds.map((r, i) => {
    const revealed = playingIdx * 30 + i < step;
    const winnerBot = r.winnerBotId ? botById(r.winnerBotId) : null;
    const style = revealed && winnerBot ? `background:${winnerBot.color};color:#10131f` : "";
    return `<span class="chip ${revealed && !winnerBot ? "none" : ""} ${playingIdx * 30 + i === step - 1 ? "cur" : ""}"
      style="${style}" title="Order ${i + 1}">${i + 1}</span>`;
  }).join("");
  const done = step >= 60;
  const winner = log.winnerBotId ? botById(log.winnerBotId) : null;
  return `<div class="grid3">
    ${botCard(seatBots[0], "A", cap.A, totals[seatBots[0].id], bidOf("A"), cur.winnerSeat === "A" && started)}
    <div class="card ordercard">
      <div class="orderno">PLAYING ${playingIdx + 1} OF 2 · ORDER ${started ? cur.orderIndex + 1 : 1} / 30</div>
      <div class="orderbig">${done ? (winner ? `🏆 ${esc(botLabel(winner))} wins the duel` : "Drawn duel")
        : "Delivery order"}</div>
      <div class="orderfacts">
        <div class="fact"><div class="n">${cur.size}</div><div class="l">CAPACITY UNITS</div></div>
        <div class="fact"><div class="n">${cur.ceiling}</div><div class="l">PRICE CEILING</div></div>
        <div class="fact"><div class="n">${cur.cost}</div><div class="l">COST (${COST_PER_UNIT}/UNIT)</div></div>
      </div>
      <div class="reason">${started ? esc(cur.reason) + (cur.winnerBotId ? ` Profit +${cur.profit} pts.` : "") : "Press play or step to reveal the first sealed bids."}</div>
      <div class="playing">${playingIdx === 0
        ? "Playing 1: seats as chosen. Then the <b>same 30 orders</b> are replayed with <b>seats swapped</b> and capacity reset to 24."
        : "Playing 2: <b>seats swapped</b>, same 30 orders, capacity reset to 24 each. Higher total wins."}<br>
        A bid counts only above cost, at most the ceiling, with capacity to spare. No valid bid → nobody gets the order.</div>
    </div>
    ${botCard(seatBots[1], "B", cap.B, totals[seatBots[1].id], bidOf("B"), cur.winnerSeat === "B" && started)}
  </div>
  <div class="timeline"><div class="lab">ORDERS THIS PLAYING — COLOUR = WINNER · GREY = NOBODY (NO VALID BID)</div>
    <div class="chips">${chips}</div></div>`;
}

function renderArena() {
  const log = duel();
  app.innerHTML = header() + seedBar(log) + `
  <div class="controls">
    <label>BOT A</label><select id="botA">${botOptions(state.botAId)}</select>
    <label>VS</label><select id="botB">${botOptions(state.botBId)}</select>
    <label>SEED</label><input id="seed" type="number" value="${state.seed}" style="width:110px">
    <button class="btn" id="newDuel">New duel</button>
    <span style="flex:1"></span>
    <button class="btn" id="back">◀ Back</button>
    <button class="btn primary" id="play">${state.playing ? "❚❚ Pause" : "▶ Play duel"}</button>
    <button class="btn" id="fwd">Forward ▶</button>
    <label>ORDER ${state.step} / 60</label>
  </div>` + duelStage(log, state.step) + `
  <div class="rules">Rules: 30 orders (1–5 units, ceiling 8–28) · 24 capacity each playing · cost ${COST_PER_UNIT}/unit ·
  lowest valid bid wins, earns bid − cost · equal bids → seat A · played twice, seats swapped · higher total wins.</div>`;
  bindCommon();
  document.getElementById("botA").onchange = (e) => { state.botAId = e.target.value; state.step = 0; render(); };
  document.getElementById("botB").onchange = (e) => { state.botBId = e.target.value; state.step = 0; render(); };
  document.getElementById("newDuel").onclick = () => {
    state.seed = Number(document.getElementById("seed").value) || 1; state.step = 0; render();
  };
  document.getElementById("back").onclick = () => { stop(); state.step = Math.max(0, state.step - 1); render(); };
  document.getElementById("fwd").onclick = () => { stop(); state.step = Math.min(60, state.step + 1); render(); };
  document.getElementById("play").onclick = () => (state.playing ? (stop(), render()) : play());
}

function renderReplay() {
  const log = duel();
  const step = Math.max(1, Math.min(60, state.step || 44));
  const rounds = allRounds(log);
  const cur = rounds[step - 1];
  const rows = rounds.map((r, i) => {
    const w = r.winnerBotId ? botById(r.winnerBotId) : null;
    return `<tr ${i === step - 1 ? 'id="curRow" style="background:#1d2a58"' : ""}>
      <td>${r.playing}.${r.orderIndex + 1}</td><td class="num">${r.size}u / ≤${r.ceiling}</td>
      <td class="num">${r.bids[0].bid ?? "pass"}</td><td class="num">${r.bids[1].bid ?? "pass"}</td>
      <td>${w ? `<b style="color:${w.color}">${esc(botLabel(w))}</b> +${r.profit}` : `<span class="dim">nobody</span>`}</td></tr>`;
  }).join("");
  app.innerHTML = header() + seedBar(log, true) + `
  <div class="controls">
    <label>BOT A</label><select id="botA">${botOptions(state.botAId)}</select>
    <label>VS</label><select id="botB">${botOptions(state.botBId)}</select>
    <label>SEED</label><input id="seed" type="number" value="${state.seed}" style="width:110px">
    <button class="btn primary" id="openReplay">Open replay from seed</button>
    <span style="flex:1"></span>
    <button class="btn" id="back">◀ Prev</button>
    <label>ORDER ${step} / 60</label>
    <input id="scrub" type="range" min="1" max="60" value="${step}" style="width:150px">
    <button class="btn" id="fwd">Next ▶</button>
  </div>
  <div class="cols2">
    <div class="card"><div class="orderno">WHY ORDER ${cur.playing}.${cur.orderIndex + 1} WENT THIS WAY</div>
      <div class="orderbig">${cur.size} units · ceiling ${cur.ceiling} · cost ${cur.cost}</div>
      <p class="sub" style="font-size:18px;color:#ffe1a1;font-weight:800">${esc(cur.reason)}</p>
      <p class="sub">Seat A bid <b>${cur.bids[0].bid ?? "pass"}</b>${cur.bids[0].problem ? ` (${esc(cur.bids[0].problem)})` : " (valid)"} ·
      Seat B bid <b>${cur.bids[1].bid ?? "pass"}</b>${cur.bids[1].problem ? ` (${esc(cur.bids[1].problem)})` : " (valid)"}.<br>
      Capacity after: A ${cur.capacityAfter.A} · B ${cur.capacityAfter.B} &nbsp;|&nbsp;
      Playing score: A ${cur.scoreAfter.A} · B ${cur.scoreAfter.B}<br>
      Final totals: ${esc(botLabel(botById(log.botIds[0])))} <b>${log.total[log.botIds[0]]}</b> —
      <b>${log.total[log.botIds[1]]}</b> ${esc(botLabel(botById(log.botIds[1])))}
      ${log.winnerBotId ? `· winner <b>${esc(botLabel(botById(log.winnerBotId)))}</b>` : "· draw"}</p>
      <button class="btn" id="exportLog">⬇ Export duel log (JSON)</button>
      <span class="dim" style="margin-left:10px">Reopen this exact duel any time from seed ${log.seed}.</span>
    </div>
    <div id="replayTable" style="max-height:430px;overflow:auto;border-radius:14px"><table>
      <tr><th>ORDER</th><th class="num">SIZE/CEIL</th><th class="num">BID A</th><th class="num">BID B</th><th>WINNER</th></tr>
      ${rows}</table></div>
  </div>`;
  bindCommon();
  document.getElementById("botA").onchange = (e) => { state.botAId = e.target.value; render(); };
  document.getElementById("botB").onchange = (e) => { state.botBId = e.target.value; render(); };
  document.getElementById("openReplay").onclick = () => {
    state.seed = Number(document.getElementById("seed").value) || 1; render();
  };
  document.getElementById("back").onclick = () => { state.step = Math.max(1, step - 1); render(); };
  document.getElementById("fwd").onclick = () => { state.step = Math.min(60, step + 1); render(); };
  document.getElementById("scrub").oninput = (e) => { state.step = Number(e.target.value); render(); };
  document.getElementById("exportLog").onclick = () => downloadDuelLog(log);
  const curRow = document.getElementById("curRow");
  if (curRow) document.getElementById("replayTable").scrollTop = curRow.offsetTop - 150;
}

export function computeLeaderboard(seedsPerPair = 20) {
  const table = new Map(BUILT_IN_BOTS.map((b) => [b.id,
    { bot: b, w: 0, d: 0, l: 0, points: 0, scoreSum: 0, duels: 0 }]));
  for (let i = 0; i < BUILT_IN_BOTS.length; i++) {
    for (let j = i + 1; j < BUILT_IN_BOTS.length; j++) {
      for (let s = 0; s < seedsPerPair; s++) {
        const log = runDuel(1000 + s * 17, BUILT_IN_BOTS[i], BUILT_IN_BOTS[j]);
        for (const id of log.botIds) {
          const row = table.get(id);
          row.duels++; row.scoreSum += log.total[id];
          if (!log.winnerBotId) { row.d++; row.points += 1; }
          else if (log.winnerBotId === id) { row.w++; row.points += 3; }
          else row.l++;
        }
      }
    }
  }
  return [...table.values()].sort((a, b) => b.points - a.points || b.scoreSum - a.scoreSum);
}

function renderLeaderboard() {
  const rows = computeLeaderboard(20);
  const maxPts = Math.max(...rows.map((r) => r.points));
  app.innerHTML = header() + `<h2>Leaderboard — round-robin</h2>
  <p class="sub">Every built-in bot duels every other over <b>20 seeds per pair</b>. Each duel plays its 30 orders
  <b>twice with seats swapped</b> (24 capacity each playing), so seat-A tie priority can never decide a pairing.
  League points: <b>3 per win, 1 per draw</b>. Average score is points earned per duel.</p>
  <table><tr><th>#</th><th>BOT</th><th class="num">W</th><th class="num">D</th><th class="num">L</th>
  <th class="num">LEAGUE PTS</th><th></th><th class="num">AVG SCORE</th><th>STYLE</th></tr>
  ${rows.map((r, i) => `<tr><td>${i + 1}</td>
    <td><b style="color:${r.bot.color};font-size:19px">${esc(botLabel(r.bot))}</b></td>
    <td class="num">${r.w}</td><td class="num">${r.d}</td><td class="num">${r.l}</td>
    <td class="num"><b>${r.points}</b></td>
    <td><div class="bar"><i style="width:${(r.points / maxPts) * 100}%;background:${r.bot.color}"></i></div></td>
    <td class="num">${(r.scoreSum / r.duels).toFixed(1)}</td>
    <td class="dim" style="font-size:14px">${esc(r.bot.blurb)}</td></tr>`).join("")}
  </table>
  <h2 style="font-size:22px">Pair matrix — duels won (row vs column, 20 seeds)</h2>
  <table><tr><th></th>${BUILT_IN_BOTS.map((b) => `<th class="num" style="color:${b.color}">${esc(botLabel(b))}</th>`).join("")}</tr>
  ${BUILT_IN_BOTS.map((a) => `<tr><td><b style="color:${a.color}">${esc(botLabel(a))}</b></td>${
    BUILT_IN_BOTS.map((b) => {
      if (a.id === b.id) return `<td class="num dim">—</td>`;
      let wins = 0;
      for (let s = 0; s < 20; s++) if (runDuel(1000 + s * 17, a, b).winnerBotId === a.id) wins++;
      return `<td class="num ${wins >= 10 ? "pos" : "neg"}">${wins}</td>`;
    }).join("")}</tr>`).join("")}
  </table>
  <div class="rules">Computed live by the duel engine on this page — ${rows[0].duels} duels per bot, no stored results.
  Pick any two bots in the Arena to watch the pairing order by order.</div>`;
  bindCommon();
}

export function compareBotVersions(xId, yId) {
  const opponents = ["sprint", "marge", "zufall-fix"].filter((id) => id !== xId && id !== yId);
  const seeds = Array.from({ length: 12 }, (_, i) => 100 + i * 13);
  const perOpponent = [], changedOrders = [];
  let xWins = 0, yWins = 0, draws = 0, xScore = 0, yScore = 0, duels = 0;
  for (const oppId of opponents) {
    let ox = 0, oy = 0;
    for (const seed of seeds) {
      const logX = runDuel(seed, botById(xId), botById(oppId));
      const logY = runDuel(seed, botById(yId), botById(oppId));
      duels++; ox += logX.total[xId]; oy += logY.total[yId];
      xScore += logX.total[xId]; yScore += logY.total[yId];
      if (logX.total[xId] > logY.total[yId]) xWins++;
      else if (logY.total[yId] > logX.total[xId]) yWins++; else draws++;
      const rx = allRounds(logX), ry = allRounds(logY);
      rx.forEach((r, i) => {
        const mineX = r.winnerBotId === xId, mineY = ry[i].winnerBotId === yId;
        if (mineX !== mineY || (mineX && r.profit !== ry[i].profit)) {
          changedOrders.push({ seed, oppId, playing: r.playing, order: r.orderIndex + 1,
            size: r.size, ceiling: r.ceiling,
            x: mineX ? `won +${r.profit}` : "lost/passed", y: mineY ? `won +${ry[i].profit}` : "lost/passed" });
        }
      });
    }
    perOpponent.push({ oppId, xAvg: ox / seeds.length, yAvg: oy / seeds.length });
  }
  return { opponents, seeds, perOpponent, changedOrders, xWins, yWins, draws,
           xAvg: xScore / duels, yAvg: yScore / duels, duels };
}

function renderCompare() {
  const c = compareBotVersions(state.compareX, state.compareY);
  const x = botById(state.compareX), y = botById(state.compareY);
  const diff = c.yAvg - c.xAvg;
  app.innerHTML = header() + `<h2>Version comparison — same opponents, same seeds</h2>
  <div class="controls"><label>VERSION X</label><select id="cmpX">${botOptions(state.compareX)}</select>
    <label>VERSION Y</label><select id="cmpY">${botOptions(state.compareY)}</select>
    <span class="dim">vs Sprint, Marge, Zufall-fix · 12 seeds each · ${c.duels} duels per version, seats swapped in every duel</span></div>
  <table><tr><th>OPPONENT</th><th class="num">${esc(botLabel(x))} AVG</th><th class="num">${esc(botLabel(y))} AVG</th><th class="num">DIFFERENCE (Y − X)</th></tr>
  ${c.perOpponent.map((r) => `<tr><td><b style="color:${botById(r.oppId).color}">${esc(botLabel(botById(r.oppId)))}</b></td>
    <td class="num">${r.xAvg.toFixed(1)}</td><td class="num">${r.yAvg.toFixed(1)}</td>
    <td class="num ${r.yAvg - r.xAvg >= 0 ? "pos" : "neg"}">${r.yAvg - r.xAvg >= 0 ? "+" : ""}${(r.yAvg - r.xAvg).toFixed(1)}</td></tr>`).join("")}
  <tr><td><b>Overall</b> — head-to-head on identical tasks: X ahead ${c.xWins} · Y ahead ${c.yWins} · level ${c.draws}</td>
    <td class="num"><b>${c.xAvg.toFixed(1)}</b></td><td class="num"><b>${c.yAvg.toFixed(1)}</b></td>
    <td class="num ${diff >= 0 ? "pos" : "neg"}">${diff >= 0 ? "+" : ""}${diff.toFixed(1)} pts/duel</td></tr></table>
  <h2 style="font-size:22px">Orders where the result changed (${c.changedOrders.length})</h2>
  <table><tr><th>SEED</th><th>VS</th><th>ORDER</th><th>SIZE/CEILING</th><th>${esc(botLabel(x))}</th><th>${esc(botLabel(y))}</th></tr>
  ${c.changedOrders.slice(0, 5).map((r) => `<tr><td>${r.seed}</td><td>${esc(botLabel(botById(r.oppId)))}</td>
    <td>${r.playing}.${r.order}</td><td>${r.size}u / ≤${r.ceiling}</td><td>${r.x}</td><td>${r.y}</td></tr>`).join("")}
  </table>
  <div class="devstrip"><span><b style="color:#fff">Developer:</b> a bot is one function —
    <code>decideBid(visibleState) → integer bid | null</code> — see the Developer tab for the full interface,
    plus <b style="color:#fff">JSON export / import</b> of a full duel log with hash verification.</span>
    <button class="btn" id="goDev">Open developer page</button></div>`;
  bindCommon();
  document.getElementById("cmpX").onchange = (e) => { state.compareX = e.target.value; render(); };
  document.getElementById("cmpY").onchange = (e) => { state.compareY = e.target.value; render(); };
  document.getElementById("goDev").onclick = () => { state.screen = "developer"; render(); };
}

function renderDeveloper() {
  const log = duel();
  app.innerHTML = header() + `<h2>Developer page — write a bot, move a log</h2>
  <div class="cols2">
    <div><p class="sub">A bot is a plain JavaScript object. The engine calls <b>decideBid</b> once per order with
    only what that bot may see, and takes back one hidden integer bid — or <b>null</b> to pass.</p>
    <pre>export const myBot = {
  id: "my-bot", name: "MyBot", version: "v1",
  decideBid(visibleState) {
    // visibleState: orderSize, priceCeiling,
    // costPerUnit (3), ownCapacityLeft,
    // ordersLeft, ownScore, seat, seed,
    // playing, orderIndex
    const cost = 3 * visibleState.orderSize;
    if (visibleState.priceCeiling &lt;= cost) return null;
    return cost + 2; // bid, or null to pass
  },
};</pre>
    <p class="sub" style="margin-top:12px">Add it to <b>BUILT_IN_BOTS</b> in
    <code>src/bots-and-bot-interface.js</code> and it appears in the Arena, the leaderboard and comparisons.
    Keep it deterministic: derive any randomness from <code>visibleState.seed</code>, like Zufall-fix does,
    or replays will not reproduce.</p></div>
    <div><p class="sub">Export the current duel (${esc(botLabel(botById(state.botAId)))} vs
    ${esc(botLabel(botById(state.botBId)))}, seed ${log.seed}, hash <b>${log.hash}</b>) as JSON,
    or paste a log to import it — import re-runs the duel from its seed and verifies the hash.</p>
    <div class="controls"><button class="btn primary" id="exportLog">⬇ Export duel log JSON</button>
    <button class="btn" id="copyLog">Copy to box</button>
    <button class="btn" id="importLog">Import + verify hash</button></div>
    <textarea id="logBox" placeholder="Paste an exported BotArena duel log JSON here…"></textarea>
    <p class="sub" id="importNote" style="margin-top:10px">${esc(state.importNote)}</p></div>
  </div>`;
  bindCommon();
  document.getElementById("exportLog").onclick = () => downloadDuelLog(log);
  document.getElementById("copyLog").onclick = () => {
    document.getElementById("logBox").value = exportDuelLogJson(log);
  };
  document.getElementById("importLog").onclick = () => {
    try {
      const { log: imported, verified } = importDuelLogJson(document.getElementById("logBox").value);
      state.seed = imported.seed; state.botAId = imported.botIds[0]; state.botBId = imported.botIds[1];
      state.importNote = verified
        ? `Imported and verified: seed ${imported.seed}, hash ${imported.hash} reproduced exactly. Open Replay to step through it.`
        : "Imported, but the stored hash does not match a re-run — treat this log as tampered.";
    } catch (err) { state.importNote = `Import failed: ${err.message}`; }
    render();
  };
}

function stop() { state.playing = false; if (timer) { clearInterval(timer); timer = null; } }
function play() {
  if (state.step >= 60) state.step = 0;
  state.playing = true; render();
  timer = setInterval(() => {
    state.step = Math.min(60, state.step + 1);
    if (state.step >= 60) stop();
    render();
  }, 650);
}
function bindCommon() {
  app.querySelectorAll("nav button").forEach((b) => {
    b.onclick = () => { stop(); state.screen = b.dataset.screen; render(); };
  });
}
function render() {
  ({ arena: renderArena, replay: renderReplay, leaderboard: renderLeaderboard,
     compare: renderCompare, developer: renderDeveloper })[state.screen]();
}
render();

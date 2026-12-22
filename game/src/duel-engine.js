// BotArena duel engine: deterministic sealed-bid delivery-order duels.
// Rules: 30 orders (size 1-5, ceiling 8-28), 24 capacity per bot per playing,
// cost 3/unit, a valid bid is an integer above cost, at most the ceiling, with
// enough capacity left. Lowest valid bid wins and earns bid minus cost; no
// valid bid means the order goes to nobody. Equal bids: seat A has priority
// (fixed). The same order sequence is played twice with seats swapped.
export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_PRIORITY_SEAT = "A"; // fixed: seat A wins equal bids

export function seededRng(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

export function generateOrderSequence(seed) {
  const rand = seededRng(seed * 2654435761);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    orders.push({
      index: i,
      size: 1 + Math.floor(rand() * 5),        // 1..5 capacity units
      ceiling: 8 + Math.floor(rand() * 21),    // 8..28 points
    });
  }
  return orders;
}

export function bidProblem(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return capacityLeft < order.size ? "no capacity left" : "passed";
  if (!Number.isInteger(bid)) return "not an integer";
  if (capacityLeft < order.size) return "not enough capacity";
  if (bid <= COST_PER_UNIT * order.size) return "at or below cost";
  if (bid > order.ceiling) return "above the ceiling";
  return null; // valid
}

function playOneSequence(orders, seatABot, seatBBot, seed, playing) {
  const seats = [
    { seat: "A", bot: seatABot, capacity: START_CAPACITY, score: 0, won: 0 },
    { seat: "B", bot: seatBBot, capacity: START_CAPACITY, score: 0, won: 0 },
  ];
  const rounds = [];
  for (const order of orders) {
    const bids = seats.map((s) => {
      const visibleState = {
        seed, playing, orderIndex: order.index,
        orderSize: order.size, priceCeiling: order.ceiling,
        costPerUnit: COST_PER_UNIT, ownCapacityLeft: s.capacity,
        ordersLeft: ORDERS_PER_DUEL - order.index, ownScore: s.score,
        seat: s.seat,
      };
      let bid = null;
      try { bid = s.bot.decideBid(visibleState); } catch { bid = null; }
      return { seat: s.seat, botId: s.bot.id, bid: bid ?? null,
               problem: bidProblem(bid, order, s.capacity) };
    });
    const valid = bids.filter((b) => b.problem === null);
    let winner = null, reason;
    if (valid.length === 0) {
      reason = "No valid bid — the order goes to nobody.";
    } else if (valid.length === 1) {
      winner = valid[0];
      reason = `Only ${winner.seat === "A" ? seatABot.name : seatBBot.name} bid validly.`;
    } else if (valid[0].bid === valid[1].bid) {
      winner = valid[0]; // seat A priority on equal bids (fixed rule)
      reason = `Equal bids at ${winner.bid} — seat A priority decides.`;
    } else {
      winner = valid[0].bid < valid[1].bid ? valid[0] : valid[1];
      reason = `Lowest valid bid wins: ${winner.bid} beats ${valid[0] === winner ? valid[1].bid : valid[0].bid}.`;
    }
    let profit = 0;
    if (winner) {
      const s = seats[winner.seat === "A" ? 0 : 1];
      profit = winner.bid - COST_PER_UNIT * order.size;
      s.capacity -= order.size;
      s.score += profit;
      s.won += 1;
    }
    rounds.push({
      playing, orderIndex: order.index, size: order.size, ceiling: order.ceiling,
      cost: COST_PER_UNIT * order.size, bids,
      winnerSeat: winner ? winner.seat : null,
      winnerBotId: winner ? winner.botId : null, profit, reason,
      capacityAfter: { A: seats[0].capacity, B: seats[1].capacity },
      scoreAfter: { A: seats[0].score, B: seats[1].score },
    });
  }
  return { playing, seatABotId: seatABot.id, seatBBotId: seatBBot.id, rounds,
           finalScore: { A: seats[0].score, B: seats[1].score },
           capacityLeft: { A: seats[0].capacity, B: seats[1].capacity } };
}

export function runDuel(seed, botX, botY) {
  const orders = generateOrderSequence(seed);
  // Playing 1: X in seat A. Playing 2: same orders, seats swapped, fresh 24 each.
  const playings = [
    playOneSequence(orders, botX, botY, seed, 1),
    playOneSequence(orders, botY, botX, seed, 2),
  ];
  const total = {
    [botX.id]: playings[0].finalScore.A + playings[1].finalScore.B,
    [botY.id]: playings[0].finalScore.B + playings[1].finalScore.A,
  };
  const winnerBotId = total[botX.id] === total[botY.id] ? null
    : (total[botX.id] > total[botY.id] ? botX.id : botY.id);
  const log = { app: "BotArena", version: 1, seed, botIds: [botX.id, botY.id],
                tiePrioritySeat: TIE_PRIORITY_SEAT, orders, playings, total, winnerBotId };
  log.hash = hashDuelLog(log);
  return log;
}

export function hashDuelLog(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 0x01000193) >>> 0;
    h2 = Math.imul(h2 + text.charCodeAt(i), 0x85ebca6b) >>> 0;
  }
  return (h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0")).toUpperCase();
}

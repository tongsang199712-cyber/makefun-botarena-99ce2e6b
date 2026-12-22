// Bot interface: a bot is { id, name, version, blurb, decideBid(visibleState) }.
// decideBid returns one hidden integer bid, or null to pass. visibleState holds
// orderSize, priceCeiling, costPerUnit, ownCapacityLeft, ordersLeft, ownScore,
// seat, seed, playing and orderIndex. Every built-in bot is deterministic.
import { seededRng } from "./duel-engine.js";

const clampBid = (bid, s) => {
  const cost = s.costPerUnit * s.orderSize;
  if (s.ownCapacityLeft < s.orderSize || s.priceCeiling <= cost) return null;
  return Math.max(cost + 1, Math.min(s.priceCeiling, Math.round(bid)));
};

// Sprint: bids one point above cost to win volume while capacity lasts.
export const sprintBot = {
  id: "sprint", name: "Sprint", version: "v1", color: "#ffb020",
  blurb: "Bids cost + 1. Wins almost everything until its 24 units run out.",
  decideBid(s) { return clampBid(s.costPerUnit * s.orderSize + 1, s); },
};

// Marge: bids near the ceiling; only plays when the margin is fat.
export const margeBot = {
  id: "marge", name: "Marge", version: "v1", color: "#38e1c6",
  blurb: "Bids the ceiling and passes thin orders. Few wins, big profit each.",
  decideBid(s) {
    const cost = s.costPerUnit * s.orderSize;
    if (s.priceCeiling - cost < 7) return null;
    return clampBid(s.priceCeiling, s);
  },
};

// Taktik: prices by scarcity — capacity left versus orders still to come.
export function makeTaktikBot(version, aggression) {
  return {
    id: `taktik-${version}`, name: "Taktik", version, color: "#7aa2ff",
    blurb: version === "v2"
      ? "v2: bolder scarcity pricing, thin-order passes, late capacity dump."
      : "v1: scarcity pricing, steady all duel long.",
    decideBid(s) {
      const cost = s.costPerUnit * s.orderSize;
      const margin = s.priceCeiling - cost;
      if (margin <= 0) return null;
      const scarcity = s.ownCapacityLeft / Math.max(1, s.ordersLeft); // units per order
      let share = scarcity >= 1.2 ? 0.18 : scarcity >= 0.7 ? 0.42 : 0.72;
      if (version === "v2" && s.ordersLeft <= 6 && s.ownCapacityLeft >= s.orderSize) share = 0.08;
      if (version === "v2" && margin < 3 && s.ordersLeft > 8) return null;
      return clampBid(cost + margin * share * aggression, s);
    },
  };
}
export const taktikV1Bot = makeTaktikBot("v1", 1.0);
export const taktikV2Bot = makeTaktikBot("v2", 1.3);

// Zufall-fix: seeded pseudo-random bids — same seed, same bids, every time.
export const zufallFixBot = {
  id: "zufall-fix", name: "Zufall-fix", version: "v1", color: "#ff7ab8",
  blurb: "Seeded pseudo-random bids. Chaotic to face, perfectly replayable.",
  decideBid(s) {
    const cost = s.costPerUnit * s.orderSize;
    const rand = seededRng(s.seed * 97 + s.playing * 1009 + s.orderIndex * 31 + 7);
    if (rand() < 0.15) return null;
    return clampBid(cost + 1 + rand() * (s.priceCeiling - cost - 1), s);
  },
};

// Guard: protects capacity for high-ceiling orders, passes the rest.
export const guardBot = {
  id: "guard", name: "Guard", version: "v1", color: "#9be15d",
  blurb: "Only bids when the ceiling clears cost by 10+, then bids mid-range.",
  decideBid(s) {
    const cost = s.costPerUnit * s.orderSize;
    if (s.priceCeiling - cost < 10) return null;
    return clampBid(cost + (s.priceCeiling - cost) * 0.55, s);
  },
};

export const BUILT_IN_BOTS = [sprintBot, margeBot, taktikV1Bot, taktikV2Bot, zufallFixBot, guardBot];
export const botById = (id) => BUILT_IN_BOTS.find((b) => b.id === id) ?? BUILT_IN_BOTS[0];
export const botLabel = (bot) => `${bot.name} ${bot.version}`;

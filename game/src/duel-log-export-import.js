// Duel log export / import: a finished duel as one JSON document.
// exportDuelLogJson(log) -> string; importDuelLogJson(text) -> verified log.
import { hashDuelLog, runDuel } from "./duel-engine.js";
import { botById } from "./bots-and-bot-interface.js";

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (log.app !== "BotArena" || typeof log.seed !== "number" || !Array.isArray(log.botIds)) {
    throw new Error("Not a BotArena duel log.");
  }
  // Re-run the duel from its seed and bots: the import only counts as verified
  // when the recomputed log hash matches the hash stored in the file.
  const rerun = runDuel(log.seed, botById(log.botIds[0]), botById(log.botIds[1]));
  const verified = rerun.hash === log.hash && hashDuelLog(log) === log.hash;
  return { log: rerun, verified };
}

export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `botarena-duel-seed-${log.seed}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

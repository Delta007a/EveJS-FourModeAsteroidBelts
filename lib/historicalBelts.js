"use strict";

const { belts } = require("../data/historical-belts.json");
const tag = "[FourModeAsteroidBelts] Historical belts";

function project(payload, claimableSystemIDs) {
  if (!Array.isArray(payload.belts) || !payload.belts.length || !Array.isArray(claimableSystemIDs)) {
    console.warn(`${tag}: asteroid belt or sovereignty data is unavailable`);
    return payload;
  }
  const claimable = new Set(claimableSystemIDs);
  const occupiedSystems = new Set();
  const occupiedIDs = new Set();
  for (const row of payload.belts) {
    occupiedSystems.add(row.solarSystemID);
    occupiedIDs.add(row.itemID);
  }
  for (const belt of belts) {
    // Keep a historical system intact if one of its IDs has been reused.
    if (occupiedIDs.has(belt.itemID)) occupiedSystems.add(belt.solarSystemID);
  }
  const restored = belts.filter(belt => claimable.has(belt.solarSystemID) &&
    !occupiedSystems.has(belt.solarSystemID));
  console.log(`${tag}: ${restored.length} in ${new Set(restored.map(belt => belt.solarSystemID)).size} systems`);
  if (!restored.length) return payload;
  const combined = payload.belts.concat(restored);
  return { ...payload, belts: combined, count: combined.length };
}

const systemIDs = [...new Set(belts.map(belt => belt.solarSystemID))];

module.exports = { project, systemIDs };

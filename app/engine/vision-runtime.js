"use strict";
const Vision = require("./vision");

// viewer is { heroId, darkvisionFeet, companionIds: [] }.
// companionIds are sheet IDs belonging to this hero, resolved by the caller.
// tokens must already be scoped to the map whose configuration is supplied.
// No mutation, persistence, network access or server state dependencies.
function visibleTokensFor({config, grid, tokens, viewer, isDM, enabled}) {
  if (isDM) return tokens.slice();
  const publicTokens = tokens.filter(t => !t.hidden);
  if (!enabled || !config || !viewer?.heroId) return publicTokens;
  const hero = publicTokens.find(t => t.sheetId === viewer.heroId);
  if (!hero) return publicTokens;
  const engine = Vision.createVision(config, grid);
  const origin = {position: {x: hero.x, y: hero.y}, darkvisionFeet: viewer.darkvisionFeet ?? 0};
  const allied = new Set([viewer.heroId, ...(viewer.companionIds || [])]);
  return publicTokens.filter(t => {
    if (allied.has(t.sheetId)) return true;
    const level = engine.classify(origin, {x:t.x,y:t.y});
    return level === "bright" || level === "dim";
  });
}
module.exports = {visibleTokensFor};

// Diabolic VTT - the session status at the end of the room line: "· N players connected" for everyone, from the presence
// list (a count only, never a name), and for the DM "· vision on" or "· vision off" for the map being viewed (state.visionOn,
// sent to the DM alone). Redrawn when somebody joins or leaves, on every update and when the DM looks at another map.
const SessionStatus = (() => {
  function text() {
    const n = (Array.isArray(users) ? users : []).filter(u => u && !u.dm).length;
    let line = `· ${n} ${n === 1 ? "player" : "players"} connected`;
    if (isDM()) {
      const v = (state.visionOn || {})[viewMap()];
      line += v === "on" ? " · vision on" : v === "failed" ? " · vision on, not working (players see their own tokens only)" : " · vision off";
    }
    return line;
  }
  function render() { const el = $("#sessionStatus"); if (el) el.textContent = text(); }
  return { render, text };
})();
// renderChannels runs on every presence message, renderAll on every update and on a change of the map being viewed (app.js)
renderChannels = (base => function () { base(); SessionStatus.render(); })(renderChannels);
renderAll = (base => function () { base(); SessionStatus.render(); })(renderAll);

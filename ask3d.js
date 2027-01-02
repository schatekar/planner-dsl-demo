// The box under the 3D views where the homeowner says what to change in the design
// they are looking at. It sends their words with where they stand and what they
// clicked; the engine names those (`standing`), and the model only writes DSL.
//
//   mountAsk(host, {esc, name, change, undo, start, key, state, compare}, view)
//     view: {here(), mark(loops)?, hint, stale()?}
//     .pick(p)   what was clicked: {point, on}, or null
//     .show()    the design or the file is another now
export function mountAsk(host, app, view) {
  const { esc } = app;
  host.innerHTML = `<form class="ask3d">
    <label><b>Change something</b><textarea rows="2" placeholder="e.g. make this window wider, or paint this room blue"></textarea></label>
    <p class="sub" data-ask="at"></p>
    <div class="actions"><button type="submit">Make the change</button></div>
    <div data-ask="said" role="status"></div>
  </form>
  <p class="ask3d" data-ask="off" hidden></p>`;
  const form = host.querySelector("form"), text = host.querySelector("textarea"), go = host.querySelector("[type=submit]");
  const el = (k) => host.querySelector(`[data-ask=${k}]`);
  // What is picked; what was asked and is waiting for an answer; the last change.
  let picked = null, waiting = null, last = null, busy = false;

  function at() {
    if (picked) {
      el("at").innerHTML = `You picked: <b>${esc(picked.thing.label)}</b>. <button type="button" class="linky">Clear</button>`;
      el("at").querySelector("button").onclick = () => pick(null);
    } else el("at").textContent = view.hint;
  }
  function pick(p) {
    picked = null;
    if (p) {
      const r = app.name(p);
      if (r.thing && view.stale && !view.stale(p, r.thing)) {
        at(); view.mark?.([]);
        el("at").textContent = "That has changed since this was made. Make it again, or click it in the 3D view above.";
        return;
      }
      if (r.thing) picked = { ...p, thing: r.thing };
    }
    view.mark?.(picked ? picked.thing.outline : []);
    at();
  }
  const list = (title, xs) => (xs?.length ? `<p><b>${title}</b></p><ul>${xs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
  function say(r) {
    const old = view.compare && r.changed;
    el("said").innerHTML = r.error ? `<p class="bad">${esc(r.error)}</p>` : `
      ${r.changed ? `<p><b>Done.</b> ${esc(view.done)}</p>` : `<p>Nothing was changed.</p>`}
      ${list("We need to know", r.clarify?.map((q) => q.question + (q.choices.length ? ` (${q.choices.join(", or ")})` : "")))}${r.clarify?.length ? `<p class="sub">Answer in the box above.</p>` : ""}
      ${list("We couldn't do this", r.not_captured)}
      ${list("Worth knowing", r.points)}
      ${r.changed ? `<div class="actions">${old ? `<button type="button" class="secondary" data-ask="was" aria-pressed="false">Show it as it was</button>` : ""}<button type="button" class="secondary" data-ask="undo">Undo this change</button></div>` : ""}`;
    if (el("undo")) el("undo").onclick = () => { last = null; app.undo(); el("said").innerHTML = "<p>Undone.</p>"; };
    if (el("was")) el("was").onclick = () => {
      const on = el("was").getAttribute("aria-pressed") !== "true";
      view.compare(on ? r.was : null);
      el("was").setAttribute("aria-pressed", String(on));
      el("was").textContent = on ? "Show it as it is now" : "Show it as it was";
    };
  }
  form.onsubmit = async (e) => {
    e.preventDefault();
    const request = text.value.trim();
    if (!request || busy) return;
    // An answer goes with what was asked, from where it was asked.
    const from = waiting && !picked ? waiting.at : { ...view.here(), ...(picked && { point: picked.point, on: picked.on }) };
    const before = waiting ? [...waiting.before, { request: waiting.request, questions: waiting.questions }] : [];
    busy = true; go.disabled = true; go.textContent = "Changing it…"; el("said").innerHTML = "";
    const r = await app.change({ request, at: from, before });
    busy = false; go.disabled = false; go.textContent = "Make the change";
    last = r.error ? null : r;
    // What they typed stays when it did not work, to be put another way.
    if (!r.error) { text.value = ""; pick(null); }
    if (!r.error) waiting = r.clarify?.length ? { request, questions: r.clarify.map((q) => q.question), at: from, before } : null;
    text.placeholder = waiting ? "Your answer" : "e.g. make this window wider, or paint this room blue";
    say(r);
  };
  const box = {
    pick,
    show() {
      const s = app.state();
      form.hidden = s !== "ready";
      el("off").hidden = s === "ready";
      if (s === "house") {
        el("off").innerHTML = `This is your house as it is. To try a change, start a design from it. <button type="button">Start a design</button>`;
        el("off").querySelector("button").onclick = app.start;
      } else if (s === "key") {
        el("off").innerHTML = `To change this in words, add an Anthropic API key. <button type="button">Add a key</button>`;
        el("off").querySelector("button").onclick = app.key;
      }
      const now = app.now();
      if (now !== box.now) {
        // Another file or design: what was picked or said is about the last one.
        if (picked) pick(null);
        if (!busy && !(last && last.now === now)) { waiting = null; last = null; el("said").innerHTML = ""; text.placeholder = "e.g. make this window wider, or paint this room blue"; }
      }
      box.now = now;
    },
  };
  at();
  box.show();
  return box;
}

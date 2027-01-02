// Realistic pictures of a room, made by the render service (Blender) from the
// same 3D scene the live view shows. Slow and good, where the live view is
// quick and plain. Two designs can be pictured from the same place.
//
//   mountPictures(host, {call, esc, words, designs, enlarge, look})
//     .show(src, stage, light, dress)   the design on the drawing now, in one of its scene's
//                                       lights, with the example furniture or without
//
// `designs()` gives [{id, name}]; `look(view)` stands the live view there.
import { dressed } from "./example.js?v=41b32c64";

const WAIT = 2000;

// Asks the render service for a job (`pictures` or `walks`) and waits until it is
// done, saying how it is getting on. Gives back the finished job, or null when no
// longer wanted (`alive()` is false).
export async function finish(kind, body, { alive, say, making }) {
  const ask = async (path, sent) => {
    const r = await fetch(`./api/${kind}${path}`, sent ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sent) } : {});
    const j = await r.json().catch(() => ({}));
    if (!j.ok) throw new Error(j.error || "That could not be made. Try again.");
    return j;
  };
  let j = await ask("", body), misses = 0;
  for (;;) {
    if (!alive()) return null;
    if (j.state === "failed") throw new Error("That could not be made. Try again.");
    if (j.state === "done") return j;
    say(j.state === "waiting" ? `Waiting: ${j.ahead === 1 ? "1 job is" : `${j.ahead} jobs are`} ahead of yours.` : making(j.seconds));
    await new Promise((r) => setTimeout(r, WAIT));
    // One lost reply is no reason to give up on something that is being made.
    try { j = await ask("/" + j.id); misses = 0; } catch (e) { if (++misses > 4) throw e; }
  }
}

// Says that something was made before the last change, with a way to make it again.
export function remake(p, go) {
  p.innerHTML = `Made before your last change. <button>Make it again</button> to see the change.`;
  p.querySelector("button").onclick = () => go.click();
}

// What in a picture is the person's own house, and what we chose.
export const whose = (light, more) => `
  <p class="picnote"><b>From your plans:</b> the walls, windows, doors, stairs and fittings, where they are and how big, and what the outside is made of where you have said. <b>Chosen by us:</b> the colours and finishes inside, the lamps, ${more}, and the light: ${light.when}. The sun is where it would be then, but next door is only a plain block, so its shadow is rough. This is a picture, not a daylight or overshadowing assessment, and it does not go to the council.</p>`;

export function mountPictures(host, { call, esc, words, designs, enlarge, look, ondone }) {
  host.innerHTML = `
    <div class="picbar">
      <strong>Realistic picture</strong>
      <label>Room <select data-pic="room"></select></label>
      <label>From <select data-pic="view"></select></label>
      <label>Compare with <select data-pic="with"></select></label>
      <button data-pic="go">Make the picture</button>
    </div>
    <div class="picsay" role="status"></div>
    <div class="picout"></div>
    <div data-pic="ask"></div>`;
  const el = (k) => host.querySelector(`[data-pic=${k}]`);
  const say = host.querySelector(".picsay"), out = host.querySelector(".picout");
  let src = "", stage = "", light = null, dress = true, views = [], room = null, other = "", run = 0, made = null;

  const roomName = (v) => `${words(v.room.split(".").pop())} (${words(v.storey)} floor)`;
  const nameOf = (id) => designs().find((d) => d.id === id)?.name || words(id);

  function fill() {
    const others = designs().filter((d) => d.id !== stage);
    if (!others.some((d) => d.id === other)) other = "";
    el("with").innerHTML = `<option value="">nothing</option>` + others.map((d) => `<option value="${esc(d.id)}"${d.id === other ? " selected" : ""}>${esc(d.name)}</option>`).join("");
    el("with").parentElement.hidden = !others.length;
    // Compared, only the rooms both designs have, from places clear in both.
    const r = other ? call({ cmd: "views", src, a: stage, b: other }) : call({ cmd: "scene", src, stage });
    views = (r.ok ? (other ? r.views : r.scene.views) : []) || [];
    const rooms = views.filter((v) => v.n === 1);
    if (!rooms.some((v) => v.room === room)) room = (rooms.find((v) => /kitchen|family|living/.test(v.room)) || rooms[0])?.room ?? null;
    el("room").innerHTML = rooms.map((v) => `<option value="${esc(v.room)}"${v.room === room ? " selected" : ""}>${esc(roomName(v))}</option>`).join("");
    places();
    el("go").disabled = !room;
    if (!room) say.textContent = other ? "These two designs have no room in common to compare." : "We can picture a room once we know a little more about it.";
  }
  function places() {
    const here = views.filter((v) => v.room === room);
    const at = Number(el("view").value || 1);
    el("view").innerHTML = here.map((v) => `<option value="${v.n}"${v.n === at ? " selected" : ""}>${v.n === 1 ? "the best place" : "another side"}</option>`).join("");
    el("view").parentElement.hidden = here.length < 2;
  }
  const view = () => views.find((v) => v.room === room && v.n === Number(el("view").value || 1));

  el("room").onchange = () => { room = el("room").value; el("view").value = 1; places(); look(view()); };
  el("view").onchange = () => look(view());
  el("with").onchange = () => { other = el("with").value; say.textContent = ""; fill(); };

  el("go").onclick = async () => {
    const mine = ++run, ids = other ? [stage, other] : [stage];
    let v = view();
    // Made again after a change: from the same place, if it is still clear to
    // stand in, with the picture from before it beside the new one.
    let before = null;
    if (made && !other && !made.other && made.stage === stage && made.src !== src && made.view.room === v.room && made.view.n === v.n) {
      const there = call({ cmd: "standing", src, stage, eye: made.view.eye, look: made.view.look });
      if (there.ok && there.clear && there.room === v.room) { v = made.view; before = out.querySelector("figure"); }
    }
    const from = src, lit = light, full = dress;
    el("go").disabled = true;
    try {
      const scenes = ids.map((id) => {
        const r = call({ cmd: "scene", src, stage: id });
        if (!r.ok) throw new Error("We can picture this once we know a little more about the house.");
        return r.scene;
      });
      const notes = [...new Set(scenes.flatMap((s) => s.notes))];
      // Shapes and colours only: no address, no names.
      const bare = scenes.map(({ meshes, storeys, lamps }) => ({ meshes: dressed(meshes, full), storeys, lamps }));
      say.textContent = "Sending the room…";
      const j = await finish("pictures", { scenes: bare, view: { storey: v.storey, eye: v.eye, look: v.look, lens: v.lens }, light: lit }, {
        alive: () => mine === run,
        say: (t) => { say.textContent = t; },
        making: (n) => `Making ${ids.length > 1 ? "your pictures" : "your picture"}: ${n} seconds so far. It usually takes about two minutes${ids.length > 1 ? " each" : ""}; you can carry on meanwhile.`,
      });
      if (!j) return;
      made = { src: from, stage: ids[0], light: lit, dress: full, view: v, other: ids[1] || "" };
      say.textContent = "";
      out.innerHTML = `
        <div class="pics">${ids.map((id, n) => `<figure><button class="pic" aria-label="Enlarge"><img src="./api/pictures/${j.id}/${n}.jpg" alt="${esc(roomName(v))}, ${esc(nameOf(id))}"></button><figcaption>${esc(roomName(v))}: ${esc(nameOf(id))}. ${esc(lit.name)}.</figcaption></figure>`).join("")}</div>
        <p class="picstale" hidden></p>
        ${whose(lit, "the garden")}
        <p class="picnote">A wide lens is used to fit the room in, so it looks bigger than it is.</p>
        ${notes.length ? `<details class="picnote"><summary>What we had to assume (${notes.length})</summary><ul>${notes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}`;
      if (before) {
        before.querySelector("figcaption").textContent = "Before your change.";
        out.querySelector(".pics").prepend(before);
        out.querySelector("figure:last-child figcaption").prepend("After it. ");
      }
      for (const b of out.querySelectorAll(".pic")) b.onclick = () => enlarge(b.querySelector("img"));
      stale();
      ondone?.();
    } catch (e) {
      if (mine === run) say.textContent = e.message;
    } finally {
      if (mine === run) el("go").disabled = !room;
    }
  };
  function stale() {
    const s = out.querySelector(".picstale");
    if (!s) return;
    const old = made && made.src !== src;
    const lit = !made || made.light.id === light.id, same = !made || made.dress === dress;
    s.hidden = !old && lit && same;
    if (old) remake(s, el("go"));
    else s.textContent = !lit ? "Make it again for the light you have chosen now." : `Make it again to see it ${dress ? "with" : "without"} the furniture and planting.`;
  }

  return {
    // Where the request box goes, and where the picture is taken from.
    ask: el("ask"),
    get made() { return made; },
    here: () => { const v = made?.view || view(); return v ? { eye: v.eye, look: v.look } : {}; },
    show(s, st, l, d) {
      light = l;
      dress = d;
      if (s === src && st === stage) return stale();
      src = s;
      stage = st;
      fill();
      stale();
    },
  };
}

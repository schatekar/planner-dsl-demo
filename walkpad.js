// The controls of the walkthrough (walk.js): the thumb stick, the places to go to, and the
// rooms' names in the view from above. All of it is made from the rooms in the engine's scene.

// A stick for the thumb: push it the way to walk. Tells how far, right and forward, each -1 to 1.
export function mountStick(host, push) {
  const knob = host.firstElementChild;
  let finger = null;
  const to = (x, y) => { knob.style.transform = `translate(${x * 32}px, ${-y * 32}px)`; push(x, y); };
  const at = (e) => {
    const b = host.getBoundingClientRect(), r = b.width / 2;
    let x = (e.clientX - b.left - r) / (r * 0.7), y = -(e.clientY - b.top - r) / (r * 0.7);
    const far = Math.hypot(x, y);
    if (far > 1) { x /= far; y /= far; }
    // A thumb at rest is not a step.
    far < 0.15 ? to(0, 0) : to(x, y);
  };
  host.addEventListener("pointerdown", (e) => { if (finger !== null) return; e.preventDefault(); finger = e.pointerId; host.setPointerCapture(finger); at(e); });
  host.addEventListener("pointermove", (e) => { if (e.pointerId === finger) at(e); });
  for (const k of ["pointerup", "pointercancel", "lostpointercapture"]) host.addEventListener(k, (e) => { if (e.pointerId === finger) { finger = null; to(0, 0); } });
}

const holds = (r, x, y, by = 0) => r.floor.some(([x0, y0, x1, y1]) => x >= x0 - by && x <= x1 + by && y >= y0 - by && y <= y1 + by);

// The room a point is in, in the scene's millimetres; in a doorway, the one it was in last.
export function roomAt(rooms, storey, x, y, last) {
  const on = rooms.filter((r) => r.storey === storey);
  return on.find((r) => holds(r, x, y)) || (last && on.includes(last) && holds(last, x, y, 500) ? last : on.find((r) => holds(r, x, y, 300))) || null;
}

// Buttons for the places, a line for each floor. `groups`: [{name, storey, places: [{name, room}]}].
export function mountPlaces(host, groups, { esc, go }) {
  host.innerHTML = groups.map((g, i) => `<div class="walkfloor" role="group" aria-label="${esc(g.name)}"><b>${esc(g.name)}</b>${g.places.map((p, j) => `<button data-place="${i}.${j}">${esc(p.name)}</button>`).join("")}<span class="sub" hidden></span></div>`).join("");
  const each = (f) => [...host.children].forEach((row, i) => f(groups[i], row, [...row.querySelectorAll("button")], i));
  each((g, row, buttons) => buttons.forEach((b, j) => { b.onclick = () => go(g.places[j]); }));
  return {
    // The one you are in.
    mark(room) { each((g, row, buttons) => buttons.forEach((b, j) => { const on = !!room && g.places[j].room === room; b.classList.toggle("on", on); on ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"); })); },
    // A floor that is not here yet says so.
    ready(storey, ok, say = "Loading…") { each((g, row, buttons) => { if (g.storey !== storey) return; for (const b of buttons) b.disabled = !ok; const s = row.lastElementChild; s.hidden = ok; s.textContent = say; }); },
  };
}

// The names over the view from above. They take no touches, so a finger on one still pinches.
export function mountNames(host, rooms, name) {
  const all = rooms.map((r) => {
    const s = document.createElement("span");
    s.textContent = name(r);
    host.append(s);
    // In the middle of its largest part.
    const [x0, y0, x1, y1] = r.floor.reduce((a, b) => ((b[2] - b[0]) * (b[3] - b[1]) > (a[2] - a[0]) * (a[3] - a[1]) ? b : a));
    return { r, s, x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
  });
  return {
    // `place` gives a point's place on the picture, `scale` the dots a millimetre.
    show(storey, place, scale) {
      for (const n of all) {
        const on = n.r.storey === storey;
        n.s.hidden = !on;
        if (!on) continue;
        const [x, y] = place(n.x, n.y, n.r.level), fits = (long, wide) => { n.s.style.maxWidth = Math.max(long * scale - 4, 10) + "px"; return n.s.scrollWidth <= long * scale + 1 && n.s.offsetHeight <= wide * scale; };
        // Along a narrow room rather than across it; one that does not fit waits until you are closer.
        const across = fits(n.w, n.h), along = !across && fits(n.h, n.w);
        n.s.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)${along ? " rotate(-90deg)" : ""}`;
        n.s.style.visibility = across || along ? "" : "hidden";
      }
    },
  };
}

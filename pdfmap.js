// Where the map is on a map seller's PDF page, so the location plan gets the map
// and not the seller's margins, title box and legend.
//
// Sellers print the map at scale on the page, so cropping keeps the scale: the
// ground the crop covers is its width on paper times the scale. The map is found
// from the PDF itself: the largest image painted on the page, else the largest
// rectangle the page clips its drawing to (a vector map is clipped to its frame).
// Either must cover at least a fifth of the page and not all of it; otherwise the
// whole page is used. Returns { x, y, w, h } in PDF points from the page's top
// left, or null for the whole page.

const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const box = (m, x0, y0, x1, y1) => {
  const ps = [apply(m, x0, y0), apply(m, x1, y0), apply(m, x0, y1), apply(m, x1, y1)];
  const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
};

/// The bounding box of a constructPath's points, whatever shape pdf.js gives its
/// arguments: a min/max array where it has one, else the coordinates.
function pathBounds(args) {
  const mm = args.find((a) => a && a.length === 4 && !Array.isArray(a[0]) && args.indexOf(a) === args.length - 1);
  if (mm && Number.isFinite(mm[0])) return { x0: mm[0], y0: mm[1], x1: mm[2], y1: mm[3] };
  return null;
}

export async function findMap(pdfjs, page) {
  const view = page.view; // [x0, y0, x1, y1] in points
  const pw = view[2] - view[0], ph = view[3] - view[1];
  const ops = await page.getOperatorList();
  const O = pdfjs.OPS;
  let ctm = [1, 0, 0, 1, 0, 0];
  const stack = [];
  const images = [], clips = [];
  // pdf.js 6 puts the clip before its path; older versions after it.
  let lastPath = null, clipNext = false, prev = -1;
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i], args = ops.argsArray[i] || [];
    if (fn === O.save) stack.push(ctm);
    else if (fn === O.restore) ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
    else if (fn === O.transform) ctm = mul(ctm, args);
    else if (fn === O.paintFormXObjectBegin && args[0]) { stack.push(ctm); ctm = mul(ctm, args[0]); }
    else if (fn === O.paintFormXObjectEnd) ctm = stack.pop() || ctm;
    else if (fn === O.paintImageXObject || fn === O.paintInlineImageXObject || fn === O.paintImageXObjectRepeat) images.push(box(ctm, 0, 0, 1, 1));
    else if (fn === O.constructPath) {
      const b = pathBounds(args);
      lastPath = b && box(ctm, b.x0, b.y0, b.x1, b.y1);
      if (clipNext && lastPath) clips.push(lastPath);
      clipNext = false;
    } else if (fn === O.clip || fn === O.eoClip) {
      if (prev === O.constructPath && lastPath) clips.push(lastPath);
      else clipNext = true;
    }
    prev = fn;
  }
  const area = (r) => (r.x1 - r.x0) * (r.y1 - r.y0);
  const page_ = pw * ph;
  // Clamp to the page, then keep what is a fifth of the page or more but short of all of it.
  const fit = (r) => ({ x0: Math.max(r.x0, view[0]), y0: Math.max(r.y0, view[1]), x1: Math.min(r.x1, view[2]), y1: Math.min(r.y1, view[3]) });
  const usable = (r) => r.x1 > r.x0 && r.y1 > r.y0 && area(r) >= page_ / 5 && area(r) < page_ * 0.97;
  const pick = (list) => list.map(fit).filter(usable).sort((a, b) => area(b) - area(a))[0];
  const r = pick(images) || pick(clips);
  if (!r) return null;
  // PDF space runs up from the bottom; the page image runs down from the top.
  return { x: r.x0 - view[0], y: view[3] - r.y1, w: r.x1 - r.x0, h: r.y1 - r.y0 };
}

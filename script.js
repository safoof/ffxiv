const $ = (s) => document.querySelector(s);
const calm = matchMedia("(prefers-reduced-motion: reduce)");

/* ---------- commissions + discord ---------- */
const isOpen = SITE.commissions.trim().toLowerCase() === "open";
$("#status").textContent = isOpen ? "Open" : "Closed";
$("#status").classList.toggle("open", isOpen);
$("#discord .handle").textContent = SITE.discord;
$("#discord").addEventListener("click", async () => {
  const hint = $("#discord .hint");
  try {
    await navigator.clipboard.writeText(SITE.discord);
    hint.textContent = "Copied";
  } catch {
    getSelection().selectAllChildren($("#discord .handle"));
    hint.textContent = "Press Ctrl+C";
  }
  setTimeout(() => (hint.textContent = "Copy"), 2000);
});

/* hide the scroll cue once someone scrolls */
const cue = () => document.body.classList.toggle("scrolled", scrollY > 60);
addEventListener("scroll", cue, { passive: true });
cue();

/* ---------- gallery ---------- */
const grid = $("#grid");
const sets = GALLERY.map((set) => set.map(([file, w, h]) => ({ file, w, h })));
const reveal = new IntersectionObserver((entries) => {
  let n = 0;
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    e.target.style.transitionDelay = `${n++ * 70}ms`;
    e.target.classList.add("seen");
    e.target.addEventListener("transitionend", () => (e.target.style.transitionDelay = ""), { once: true });
    reveal.unobserve(e.target);
  }
}, { rootMargin: "0px 0px -6% 0px" });

function tile(photo, list, index, label) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "tile";
  b.style.setProperty("--r", (photo.w / photo.h).toFixed(4));
  b.setAttribute("aria-label", label);
  const img = new Image();
  img.loading = "lazy";
  img.decoding = "async";
  img.alt = "";
  img.src = `images/thumb/${photo.file}`;
  b.append(img);
  b.addEventListener("click", () => openViewer(list, index));
  reveal.observe(b);
  return b;
}

function draw(view) {
  reveal.disconnect();
  if (view === "sets") {
    // the last take is usually the finished one, so it is the cover and opens first
    grid.replaceChildren(...sets.map((set, i) => {
      const takes = [...set].reverse();
      const b = tile(takes[0], takes, 0, `Open set ${i + 1}, ${set.length} ${set.length > 1 ? "photos" : "photo"}`);
      if (set.length > 1) {
        const tag = document.createElement("span");
        tag.className = "takes";
        tag.textContent = `${set.length} shots`;
        b.append(tag);
      }
      return b;
    }));
  } else {
    const all = sets.flatMap((s) => [...s].reverse());
    grid.replaceChildren(...all.map((p, i) => tile(p, all, i, `Open photo ${i + 1} of ${all.length}`)));
  }
}
document.querySelectorAll("[data-view]").forEach((btn) =>
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", b === btn));
    draw(btn.dataset.view);
  }));
draw("sets");

/* ---------- viewer ---------- */
const viewer = $("#viewer");
const photo = $("#photo");
let list = [], at = 0;

function show(i, dir = 0) {
  at = (i + list.length) % list.length;
  const p = list[at];
  photo.width = p.w;
  photo.height = p.h;
  // the thumbnail stands in until the large file arrives
  photo.style.background = `center / contain no-repeat url("images/thumb/${p.file}")`;
  photo.removeAttribute("src");
  photo.src = `images/full/${p.file}`;
  photo.alt = `Gpose ${at + 1} of ${list.length}`;
  $("#count").textContent = `${at + 1} / ${list.length}`;
  if (dir && !calm.matches) {
    photo.animate([{ opacity: 0, transform: `translateX(${dir * 50}px)` }, { opacity: 1, transform: "none" }],
      { duration: 320, easing: "cubic-bezier(.2,.7,.2,1)" });
  }
  for (const n of [1, -1]) new Image().src = `images/full/${list[(at + n + list.length) % list.length].file}`;
}
function openViewer(photos, i) {
  list = photos;
  viewer.querySelectorAll(".prev, .next, .count").forEach((el) => (el.hidden = list.length < 2));
  show(i);
  viewer.showModal();
}
const step = (d) => list.length > 1 && show(at + d, d);
$(".prev").addEventListener("click", () => step(-1));
$(".next").addEventListener("click", () => step(1));
$(".close").addEventListener("click", () => viewer.close());
viewer.addEventListener("click", (e) => e.target === viewer && viewer.close());
viewer.addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight") step(1);
  if (e.key === "ArrowLeft") step(-1);
});
let touch = null;
viewer.addEventListener("touchstart", (e) => {
  touch = e.touches.length === 1 ? e.touches[0] : null;
}, { passive: true });
viewer.addEventListener("touchend", (e) => {
  if (!touch || (window.visualViewport && visualViewport.scale > 1.05)) return;
  const dx = e.changedTouches[0].clientX - touch.clientX;
  const dy = e.changedTouches[0].clientY - touch.clientY;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
});

/* ---------- starfield ---------- */
const sky = $("#sky");
const ctx = sky.getContext("2d");
let W, H, stars = [], comet = null, nextComet = 2500, frame = 0;

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  if (innerWidth === W && Math.abs(innerHeight - H) < 120) return; // phone address bar
  W = innerWidth;
  H = innerHeight;
  sky.width = W * dpr;
  sky.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  stars = Array.from({ length: Math.min(420, (W * H) / 4200) }, () => {
    const z = Math.random() ** 3; // few near, many far
    return {
      x: Math.random() * W, y: Math.random() * H, z, r: 0.4 + z * 1.5,
      phase: Math.random() * 6.3, speed: 0.4 + Math.random() * 1.4,
      color: ["#ffffff", "#bcd0ff", "#8fb4ff", "#c9b8ff"][(Math.random() * 4) | 0],
    };
  });
  if (calm.matches) paint(0);
}
function paint(t) {
  ctx.clearRect(0, 0, W, H);
  for (const s of stars) {
    // nearer stars move more as you scroll
    const y = (((s.y - scrollY * (0.03 + s.z * 0.22)) % H) + H) % H;
    const x = (s.x + t * 0.001 * (0.6 + s.z * 4)) % W;
    ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(s.phase + t * 0.0006 * s.speed));
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(x, y, s.r, 0, 6.3);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (!calm.matches && t > nextComet) {
    comet = { x: Math.random() * W * 0.7, y: Math.random() * H * 0.4, start: t };
    nextComet = t + 5000 + Math.random() * 7000;
  }
  if (comet) {
    const k = (t - comet.start) / 1100;
    if (k >= 1) comet = null;
    else {
      const x = comet.x + k * 520, y = comet.y + k * 210;
      const g = ctx.createLinearGradient(x, y, x - 150, y - 60);
      g.addColorStop(0, `rgba(220,232,255,${Math.sin(k * Math.PI)})`);
      g.addColorStop(1, "rgba(110,162,255,0)");
      ctx.strokeStyle = g;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 150, y - 60);
      ctx.stroke();
    }
  }
}
function loop(t) {
  if (!viewer.open) paint(t);
  frame = requestAnimationFrame(loop);
}
function motion() {
  cancelAnimationFrame(frame);
  if (calm.matches) paint(0);
  else frame = requestAnimationFrame(loop);
}
addEventListener("resize", resize);
calm.addEventListener("change", motion);
resize();
motion();

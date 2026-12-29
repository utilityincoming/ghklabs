// Hand-placed heavy atoms in illustration units, not a crystallographic fit.
// Atom order follows the chain. Cu(II) contacts nitrogens at indices 0, 4 and 8.
export const atoms = [
  ["N",-2,0,0], ["C",-2.65,-1.3,.1], ["C",-1.45,-2.35,0], ["O",-1.7,-3.55,-.1],
  ["N",0,-2,0], ["C",1.1,-3,.25], ["C",2.4,-2.35,1], ["C",2.9,-1,.45],
  ["N",2,0,0], ["C",2.8,1,.1], ["N",4.1,.73,.6], ["C",4.18,-.55,.82],
  ["C",.75,-4.35,.95], ["O",1.6,-5.05,1.5],
  ["N",-.5,-4.7,.91], ["C",-.94,-6.06,1.28], ["C",-.56,-6.44,2.72],
  ["O",.59,-6.66,3.06], ["O",-1.52,-6.55,3.56],
  ["C",-2.45,-6.21,1.04], ["C",-3.06,-5.48,-.16], ["C",-4.57,-5.78,-.29],
  ["C",-5.23,-4.9,-1.38], ["N",-6.65,-5.25,-1.56], ["Cu",0,0,0]
];
export const bonds = [
  [0,1],[1,2],[2,3],[2,4],[4,5],[5,6],[6,7],[7,8],[8,9],[9,10],[10,11],[11,7],
  [5,12],[12,13],[12,14],[14,15],[15,16],[16,17],[16,18],[15,19],[19,20],[20,21],[21,22],[22,23]
];
export const donors = [0,4,8];
const colors = { C:"#364762", N:"#153dc9", O:"#b63248", Cu:"#ac4d19" };
const group = i => i < 4 ? "G" : i < 14 ? "H" : i < 24 ? "K" : "Cu";

export function project(yaw, pitch) {
  return atoms.map(([element,x,y,z], i) => {
    x += 1; y += 2.8; z -= .7;
    const u = x*Math.cos(yaw) + z*Math.sin(yaw);
    const depth = z*Math.cos(yaw) - x*Math.sin(yaw);
    return { i, element, x:u, y:y*Math.cos(pitch)-depth*Math.sin(pitch),
      z:y*Math.sin(pitch)+depth*Math.cos(pitch) };
  });
}

function model(root) {
  const plate = root.querySelector(".plate-diagram");
  const drawing = plate.querySelector("img");
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const tools = root.querySelector(".model-tools");
  const flat = tools.querySelector("[data-flat]");
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "GHK-Cu teaching model. Use arrow keys to rotate and Home to reset. Choose a residue or copper with the key.");
  let yaw = .22, pitch = .36, drag;
  function draw() {
    const w = plate.clientWidth, h = plate.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w*ratio);
    canvas.height = Math.round(h*ratio);
    ctx.scale(ratio,ratio);
    const selected = root.querySelector("dl > [aria-hidden=false]")?.dataset.symbol;
    const points = project(yaw,pitch);
    const xs = points.map(p=>p.x), ys = points.map(p=>p.y);
    const left = Math.min(...xs), top = Math.min(...ys);
    const dx = Math.max(...xs)-left, dy = Math.max(...ys)-top;
    const scale = Math.min(w/(dx+1.9), h/(dy+1.9), w/9);
    for (const p of points) {
      p.x = w/2 + (p.x-left-dx/2)*scale;
      p.y = h/2 + (p.y-top-dy/2)*scale;
    }
    function line(a,b,contact) {
      ctx.strokeStyle = contact ? "#a14b1e" : "#899ab5";
      ctx.lineWidth = Math.max(1.6, scale*(contact ? .075 : .14));
      ctx.setLineDash(contact ? [scale*.17,scale*.12] : []);
      ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke();
    }
    for (const [a,b] of bonds) line(points[a],points[b],false);
    for (const i of donors) line(points[24],points[i],true);
    ctx.setLineDash([]);
    for (const {i,element,x,y,z} of points.sort((a,b)=>a.z-b.z)) {
      const r = scale*(element === "Cu" ? .59 : element === "C" ? .29 : .4)*(1+z*.02);
      const active = group(i) === selected || (selected === "Cu" && donors.includes(i));
      if (active) {
        ctx.beginPath(); ctx.arc(x,y,r+scale*.09,0,2*Math.PI);
        ctx.lineWidth = 1.6; ctx.strokeStyle = selected === "Cu" ? "#a14b1e" : "#102fc4"; ctx.stroke();
      }
      const shade = ctx.createRadialGradient(x-r*.36,y-r*.44,0,x,y,r);
      shade.addColorStop(0,"#c6d6eb"); shade.addColorStop(.55,colors[element]); shade.addColorStop(1,"#132340");
      ctx.beginPath(); ctx.arc(x,y,r,0,2*Math.PI); ctx.fillStyle=shade; ctx.fill();
      if (element !== "C") {
        ctx.font = "600 "+Math.max(9,scale*.4)+"px system-ui";
        ctx.textAlign="center"; ctx.textBaseline="middle"; ctx.fillStyle="white";
        ctx.fillText(element,x,y);
      }
    }
  }
  function reset() { yaw=.22; pitch=.36; draw(); }
  canvas.onkeydown = e => {
    if (e.key === "Home") { e.preventDefault(); reset(); return; }
    if (!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    yaw += (Number(e.key==="ArrowRight")-Number(e.key==="ArrowLeft"))*.24;
    pitch += (Number(e.key==="ArrowDown")-Number(e.key==="ArrowUp"))*.24;
    draw();
  };
  canvas.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = {x:e.clientX,y:e.clientY,yaw,pitch,id:e.pointerId};
  };
  canvas.onpointermove = e => {
    if (drag?.id !== e.pointerId) return;
    yaw=drag.yaw+(e.clientX-drag.x)*.012;
    pitch=drag.pitch+(e.clientY-drag.y)*.012; draw();
  };
  canvas.onlostpointercapture = () => { drag=null; };
  tools.querySelectorAll("[data-turn]").forEach(b=>b.onclick=()=>{ yaw+=Number(b.dataset.turn)*.4; draw(); });
  tools.querySelector("[data-reset]").onclick=reset;
  flat.onclick=()=>{
    canvas.hidden=!canvas.hidden; drawing.hidden=!canvas.hidden;
    flat.textContent=canvas.hidden ? "3D model" : "2D drawing";
    for (const el of tools.children) if (el !== flat) el.hidden=canvas.hidden;
    if (!canvas.hidden) draw();
  };
  new ResizeObserver(draw).observe(plate);
  new MutationObserver(draw).observe(root.querySelector("dl"),{subtree:true,attributes:true,attributeFilter:["aria-hidden"]});
  draw();
  plate.append(canvas); drawing.hidden=true; tools.hidden=false;
}

export function marker(nm) { return 15 + (nm-400)*1.1; }
function spectrum(root) {
  const controls=root.querySelector(".band-controls");
  const slider=controls.querySelector("input");
  const cursor=root.querySelector("#cursor-nm");
  function update() {
    const nm=slider.valueAsNumber;
    const delta=nm-606;
    const label=nm+" nm · "+(delta ? Math.abs(delta)+" nm "+(delta<0?"below":"above")+" peak" : "Near peak");
    controls.querySelector("output").textContent=label;
    slider.setAttribute("aria-valuetext",label);
    cursor.setAttribute("transform","translate("+marker(nm)+" 0)");
    cursor.setAttribute("visibility","visible");
  }
  slider.oninput=update;
  controls.querySelector("button").onclick=()=>{slider.value="606"; update();};
  controls.hidden=false; update();
}

if (typeof document !== "undefined") {
  spectrum(document.querySelector(".wavelength"));
  model(document.querySelector("#molecule"));
}

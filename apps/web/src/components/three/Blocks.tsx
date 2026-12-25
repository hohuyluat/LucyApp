"use client";
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { BackSide, BufferGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, Shape, type PerspectiveCamera } from "three";

/** Khoảng cách từ camera tới mặt trước của khối (mét) và độ dày khối (pixel). */
const DIST = 5, DEPTH = 13, BEVEL = 5;
const TINT = ["#d3ecff", "#e7dcff", "#ffeabd", "#ffdbe6"];
const PANEL = "#fffaf0", GOOD = "#b4f0d1", BAD = "#ffc2cd", OFF = "#f3e6d6", ON = "#ffd36b";

/** Màu khối theo trạng thái nút HTML. Mặt kem và kẹo sáng: chữ tím than (--ink) trên mọi màu này đều đạt tương phản ≥ 4,5:1. */
export function blockColor(kind: string, cls: { contains: (c: string) => boolean }): string {
  if (cls.contains("good")) return GOOD;
  if (cls.contains("bad")) return BAD;
  if (cls.contains("alt")) return OFF;
  if (cls.contains("sel") || cls.contains("on")) return ON;
  return kind === "panel" ? PANEL : TINT[(Number(kind) || 0) % TINT.length]!;
}

function slab(w: number, h: number) {
  const r = Math.min(22, h / 2 - BEVEL, w / 2 - BEVEL), x = w / 2 - BEVEL, y = h / 2 - BEVEL, s = new Shape();
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  return new ExtrudeGeometry(s, { depth: DEPTH, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, -DEPTH - BEVEL);
}

interface Block { mesh: Mesh; ink: Mesh; face: MeshBasicMaterial; side: MeshLambertMaterial; w: number; h: number; born: number }

/**
 * Dựng khối 3D thật phía sau mọi phần tử `[data-b3]` trong `#main`: vị trí, kích thước, màu lấy từ chính nút HTML mỗi khung hình.
 * Nút HTML vẫn giữ chữ, bàn phím, trình đọc màn hình; mọi dạng câu hỏi (trắc nghiệm, xếp chữ, ghép cặp…) đều có khối mà không phải viết riêng.
 */
export function Blocks() {
  const { camera, scene, gl } = useThree();
  const root = useRef<Group | null>(null), live = useRef(new Map<Element, Block>());
  useEffect(() => {
    const g = new Group(), map = live.current;
    // khối luôn nằm trên cảnh (không bị mặt đất, cây che): xóa độ sâu ngay trước khi vẽ khối đầu tiên
    const wipe = new Mesh(new BufferGeometry().setAttribute("position", new Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)), new MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }));
    wipe.frustumCulled = false; wipe.renderOrder = 90; wipe.onBeforeRender = (r) => r.clearDepth();
    g.add(wipe);
    root.current = g; camera.add(g); scene.add(camera);
    return () => { map.forEach(drop); map.clear(); camera.remove(g); scene.remove(camera); root.current = null; };
  }, [camera, scene]);
  useFrame((st, raw) => {
    const g = root.current, main = document.getElementById("main");
    if (!g || !main) return;
    const dt = Math.min(raw, 0.1), P = (camera as PerspectiveCamera).projectionMatrix.elements, box = gl.domElement.getBoundingClientRect(), map = live.current;
    const els = main.querySelectorAll<HTMLElement>("[data-b3]");
    const seen = new Set<Element>(els);
    map.forEach((b, el) => { if (!seen.has(el)) { drop(b); map.delete(el); } });
    const px = (2 * DIST) / (P[5]! * box.height); // số mét ứng với 1 pixel tại mặt phẳng DIST
    els.forEach((el) => {
      const r = el.getBoundingClientRect();
      let b = map.get(el);
      const off = r.bottom < box.top - 40 || r.top > box.bottom + 40 || r.width < 16 || r.height < 16;
      if (off) { if (b) b.mesh.visible = false; return; }
      if (!b) {
        const face = new MeshBasicMaterial({ fog: false, toneMapped: false }), side = new MeshLambertMaterial({ fog: false, toneMapped: false });
        const mesh = new Mesh(undefined, [face, side]), ink = new Mesh(undefined, INK);
        mesh.renderOrder = ink.renderOrder = 91; mesh.add(ink); g.add(mesh);
        b = { mesh, ink, face, side, w: 0, h: 0, born: st.clock.elapsedTime };
        face.color.set(blockColor(el.dataset.b3 ?? "", el.classList));
        map.set(el, b);
      }
      // el.offsetWidth không đổi khi phần tử đang chạy hiệu ứng scale → không phải dựng lại hình liên tục
      const w = el.offsetWidth, h = el.offsetHeight;
      if (Math.abs(w - b.w) > 1 || Math.abs(h - b.h) > 1) {
        b.mesh.geometry.dispose(); b.w = w; b.h = h;
        b.mesh.geometry = b.ink.geometry = slab(w, h);
        b.ink.scale.set(1 + 7 / w, 1 + 7 / h, 1); b.ink.position.z = -3;
      }
      b.face.color.lerp(tmp.set(blockColor(el.dataset.b3 ?? "", el.classList)), Math.min(1, dt * 14));
      b.ink.material = inkOf(el.classList);
      b.side.color.copy(b.face.color).multiplyScalar(0.72);
      const nx = ((r.left + r.width / 2 - box.left) / box.width) * 2 - 1, ny = 1 - ((r.top + r.height / 2 - box.top) / box.height) * 2;
      const age = st.clock.elapsedTime - b.born, grow = Math.min(1, age / 0.28), spring = 1 + Math.sin(grow * Math.PI) * 0.06;
      b.mesh.visible = true;
      b.mesh.position.set(((nx + P[8]!) * DIST) / P[0]!, ((ny + P[9]!) * DIST) / P[5]!, -DIST);
      b.mesh.scale.set((r.width / w) * px * grow * spring, (r.height / h) * px * grow * spring, px);
    });
  });
  return null;
}
/** Viền quanh khối: nâu ấm khi chưa chọn; đúng, sai, đang chọn đổi cả viền để không chỉ phân biệt bằng màu mặt khối. */
const edge = (color: string) => new MeshBasicMaterial({ color, side: BackSide, toneMapped: false });
const INK = edge("#a9835f"), INK_GOOD = edge("#117a55"), INK_BAD = edge("#c02447"), INK_ON = edge("#7a4fe0");
const inkOf = (c: DOMTokenList) => (c.contains("good") ? INK_GOOD : c.contains("bad") ? INK_BAD : c.contains("sel") || c.contains("on") ? INK_ON : INK);
const tmp = new Color();
function drop(b: Block) { b.mesh.removeFromParent(); b.mesh.geometry.dispose(); b.face.dispose(); b.side.dispose(); }

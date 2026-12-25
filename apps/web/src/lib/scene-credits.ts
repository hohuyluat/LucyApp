"use client";
import { CHANNELS } from "./tv";

/** Nguồn của hình và phim trong thế giới 3D (dựng bằng `tex:build` và `tv:build`): đổi nguồn ở script thì sửa cả ở đây. */
export const SCENE_CREDITS: readonly { title: string; by: string; license: string; url: string }[] = [
  { title: "PBR textures: wood, fabric, plaster, stone, brick, grass, bark, roof", by: "Poly Haven", license: "CC0 1.0", url: "https://polyhaven.com/textures" },
  { title: "Blue Marble: Next Generation", by: "NASA Earth Observatory", license: "Public Domain", url: "https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/" },
  ...CHANNELS.map((c) => ({ title: c.title, by: c.credit, license: c.license, url: c.url })),
];

import type { ArcadeGame } from "@lucy/game-engine";

export interface GameInfo { name: string; desc: string; play: string; art: string; theme: string; /** ảnh chụp từ chính game, public/games */ shot: string; rules: string[]; rules2d: string[] }
/** Phần trình bày của từng game (tên, luật ngắn, ảnh). Luật tính điểm ở packages/game-engine/src/arcade.ts. */
export const GAME_INFO: Record<ArcadeGame, GameInfo> = {
  MONSTER: { name: "arcade.monster_name", desc: "arcade.monster_desc", play: "arcade.monster_play", art: "🐉", theme: "th-egg", shot: "/games/monster.webp", rules: ["arcade.ride_r1", "arcade.ride_r2", "arcade.ride_r3"], rules2d: ["arcade.egg_r1", "arcade.egg_r2", "arcade.egg_r3"] },
  DELIVERY: { name: "arcade.ship_name", desc: "arcade.ship_desc", play: "arcade.ship_play", art: "🚚", theme: "th-run", shot: "/games/delivery.webp", rules: ["arcade.ship_r1", "arcade.ship_r2", "arcade.ship_r3"], rules2d: ["arcade.quick_r1", "arcade.quick_r2"] },
  BEANSTALK: { name: "arcade.climb_name", desc: "arcade.climb_desc", play: "arcade.climb_play", art: "👑", theme: "th-egg", shot: "/games/beanstalk.webp", rules: ["arcade.climb_r1", "arcade.climb_r2", "arcade.climb_r3"], rules2d: ["arcade.quick_r1", "arcade.quick_r2"] },
  RUNNER: { name: "arcade.runner_name", desc: "arcade.runner_desc", play: "arcade.runner_play", art: "🚀", theme: "th-run", shot: "/games/runner.webp", rules: ["world.run_r1", "arcade.run_r2", "arcade.run_r3"], rules2d: ["arcade.run_r1", "arcade.run_r2", "arcade.run_r3"] },
};
export const GAME_ORDER: ArcadeGame[] = ["MONSTER", "DELIVERY", "BEANSTALK", "RUNNER"];

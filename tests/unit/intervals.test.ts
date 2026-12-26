import { describe, expect, it } from "vitest";
import { contains, intersect, merge, overlaps, subtract } from "@/domain/booking";

const at = (start: number, end: number) => ({ start, end });

describe("intervalles", () => {
  it("ne considère pas deux intervalles qui se touchent comme chevauchants", () => {
    expect(overlaps(at(0, 10), at(10, 20))).toBe(false);
    expect(overlaps(at(0, 11), at(10, 20))).toBe(true);
    expect(overlaps(at(0, 30), at(10, 20))).toBe(true);
  });

  it("accepte un intervalle inclus jusqu'aux bornes", () => {
    expect(contains(at(0, 10), at(0, 10))).toBe(true);
    expect(contains(at(0, 10), at(5, 11))).toBe(false);
  });

  it("fusionne, trie et écarte les intervalles vides", () => {
    expect(merge([at(20, 30), at(0, 10), at(10, 15), at(12, 14), at(40, 40)])).toEqual([
      at(0, 15),
      at(20, 30),
    ]);
  });

  it("ne modifie pas ses arguments", () => {
    const input = [at(0, 10), at(5, 20)];
    merge(input);
    expect(input).toEqual([at(0, 10), at(5, 20)]);
  });

  it("croise deux listes", () => {
    expect(intersect([at(0, 10), at(20, 30)], [at(5, 25)])).toEqual([at(5, 10), at(20, 25)]);
    expect(intersect([at(0, 10)], [])).toEqual([]);
  });

  it("retire des trous, y compris au bord et au-delà", () => {
    expect(subtract([at(0, 100)], [at(-5, 10), at(40, 50), at(45, 60), at(90, 200)])).toEqual([
      at(10, 40),
      at(60, 90),
    ]);
    expect(subtract([at(0, 10)], [at(0, 10)])).toEqual([]);
    expect(subtract([at(0, 10)], [])).toEqual([at(0, 10)]);
  });
});

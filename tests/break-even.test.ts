import { describe, expect, it } from "vitest";
import { breakEvenAt } from "@/lib/planner/budget";

// How many places have to sell before the event covers itself.
//
// The idea taken from the standalone finance module: a budget that only says what the event costs cannot
// tell a host whether it is worth doing. For a type that can sell, the missing number is places — and it
// is the group's whole outlay divided by what one place actually KEEPS, not by the price on the poster.
//
// The two edge cases are the ones that get this wrong in the wild: a price that nets nothing (the fee
// eats it) must not divide by zero and must not answer "1"; and an event with no price asked the
// question nobody asked, so it gets no break-even rather than a break-even of zero.

describe("the break-even", () => {
  it("rounds up, because a part-place is still a place to sell", () => {
    expect(breakEvenAt({ cost: 1000, price: 300 })?.places).toBe(4);
    expect(breakEvenAt({ cost: 900, price: 300 })?.places).toBe(3);
    expect(breakEvenAt({ cost: 901, price: 300 })?.places).toBe(4);
  });

  it("counts what the host keeps, not what the buyer pays", () => {
    // R200 on the door with R10 taken out of it covers R1,000 in five places, not four.
    const kept = breakEvenAt({ cost: 1000, price: 200, takenPerPlace: 10 });
    expect(kept?.net).toBe(190);
    expect(kept?.places).toBe(Math.ceil(1000 / 190));

    // On the gross it would be five — this is the whole reason the fee is in the sum.
    expect(breakEvenAt({ cost: 1000, price: 200 })?.places).toBe(5);
  });

  it("says why when a place brings nothing, instead of dividing by it", () => {
    const eaten = breakEvenAt({ cost: 1000, price: 20, takenPerPlace: 20 });
    expect(eaten?.places).toBeNull();
    expect(eaten?.reason).toContain("nothing");
    expect(eaten?.net).toBe(0);

    const worse = breakEvenAt({ cost: 1000, price: 20, takenPerPlace: 25 });
    expect(worse?.places).toBeNull();
  });

  it("is no question at all when nothing is being sold", () => {
    expect(breakEvenAt({ cost: 1000, price: 0 })).toBeNull();
    expect(breakEvenAt({ cost: 1000, price: 0, takenPerPlace: 5 })).toBeNull();
  });

  it("compares the places needed with the places expected", () => {
    const short = breakEvenAt({ cost: 3000, price: 100, planned: 25 });
    expect(short?.places).toBe(30);
    expect(short?.headroom).toBe(-5);

    const inHand = breakEvenAt({ cost: 3000, price: 100, planned: 40 });
    expect(inHand?.headroom).toBe(10);
  });

  it("has no headroom to report when nothing is planned", () => {
    // An event with no guest list and no roster yet: the break-even is still worth knowing.
    const unknown = breakEvenAt({ cost: 1000, price: 100, planned: 0 });
    expect(unknown?.places).toBe(10);
    expect(unknown?.headroom).toBeNull();
  });

  it("needs no places when there is nothing to cover", () => {
    expect(breakEvenAt({ cost: 0, price: 100 })?.places).toBe(0);
  });
});

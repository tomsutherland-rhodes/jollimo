import { describe, expect, it } from "vitest";
import { isPlaceholderName } from "@/lib/planner/names";

// The names the templates write before anybody has been named.
//
// Inside the app they read correctly — "You" is whoever is looking at the plan. The press link is the
// one surface that leaves the building, and there "Hello You" is not a greeting: it is a link that was
// handed to the wrong person. A real event was sent that way and the guest was the one who found out.

describe("a name the plan has not been told yet", () => {
  it("knows the ones the templates write", () => {
    expect(isPlaceholderName("You")).toBe(true);
    expect(isPlaceholderName("Your guest")).toBe(true);
    expect(isPlaceholderName("Person 3")).toBe(true);
    expect(isPlaceholderName("  Person 12  ")).toBe(true);
  });

  it("does not mistake a real name for one", () => {
    expect(isPlaceholderName("Nikki")).toBe(false);
    expect(isPlaceholderName("Sage")).toBe(false);
    // Somebody who types one of the words anyway is still somebody.
    expect(isPlaceholderName("Youwei")).toBe(false);
    expect(isPlaceholderName("Person")).toBe(false);
    expect(isPlaceholderName("Person three")).toBe(false);
    expect(isPlaceholderName("")).toBe(false);
    expect(isPlaceholderName(null)).toBe(false);
    expect(isPlaceholderName(undefined)).toBe(false);
  });
});

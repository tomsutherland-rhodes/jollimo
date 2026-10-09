import { describe, expect, it } from "vitest";
import { pressPath, pressToken, readPressToken } from "@/lib/planner/press";

// One person's press, as a link.
//
// The token is the whole of the authorisation, so these are the tests that matter most in the whole
// feature: a link that can be forged is a link that lets anybody answer as anybody, and the app would
// have no way to tell. Everything else about the press is a page.

const EVENT = "325b8fdb-24fd-42a6-8e0a-7b904e7476f7";

describe("a press link", () => {
  it("names the trip and the person, and reads back the same", () => {
    const token = pressToken(EVENT, "sage");
    expect(token).toBeTruthy();
    expect(readPressToken(token)).toEqual({ eventId: EVENT, participantId: "sage" });
  });

  it("is the same link every time, so two pages cannot mint two links for one person", () => {
    expect(pressToken(EVENT, "sage")).toBe(pressToken(EVENT, "sage"));
    expect(pressToken(EVENT, "sage")).not.toBe(pressToken(EVENT, "tom"));
  });

  it("refuses a token whose signature does not hold", () => {
    const token = pressToken(EVENT, "sage") as string;
    const [payload, signature] = token.split(".");

    // A flipped character in the signature.
    const wrong = signature.slice(0, -1) + (signature.endsWith("A") ? "B" : "A");
    expect(readPressToken(`${payload}.${wrong}`)).toBeNull();

    // A signature that is the right shape but from elsewhere entirely.
    expect(readPressToken(`${payload}.${"A".repeat(signature.length)}`)).toBeNull();
  });

  it("refuses a token whose claim was edited, which is the attack that matters", () => {
    // Somebody takes their own link and swaps the participant id for another. The signature covers
    // the claim, so this is null — not "somebody else's press".
    const mine = (pressToken(EVENT, "sage") as string).split(".")[0];
    const theirs = Buffer.from(`${EVENT}:tom`, "utf8").toString("base64url");
    const signature = (pressToken(EVENT, "sole") as string).split(".")[1];
    expect(mine).not.toBe(theirs);
    expect(readPressToken(`${theirs}.${signature}`)).toBeNull();
  });

  it("refuses nothing, rubbish, and a payload with no claim in it", () => {
    expect(readPressToken("")).toBeNull();
    expect(readPressToken(null)).toBeNull();
    expect(readPressToken(undefined)).toBeNull();
    expect(readPressToken("not-a-token")).toBeNull();
    expect(readPressToken("...")).toBeNull();
    const empty = Buffer.from("", "utf8").toString("base64url");
    expect(readPressToken(`${empty}.${empty}`)).toBeNull();
  });

  it("gives a path a person can be sent, and it carries the token", () => {
    const path = pressPath(EVENT, "sage") as string;
    expect(path.startsWith("/you/")).toBe(true);
    expect(readPressToken(path.replace("/you/", ""))).toEqual({ eventId: EVENT, participantId: "sage" });
  });
});

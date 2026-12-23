import { describe, expect, it } from "vitest";
import { allow, allowChat, allowPick, clientKey } from "./rateLimit";

describe("allow", () => {
  it("allows up to the limit, then refuses until the window ends", () => {
    const calls = [0, 1, 2, 3].map((ms) => allow("t:limit", 3, 1000, ms));

    expect(calls).toEqual([true, true, true, false]);
    expect(allow("t:limit", 3, 1000, 1000)).toBe(true);
  });

  it("counts each key on its own", () => {
    expect(allow("t:a", 1, 1000, 0)).toBe(true);
    expect(allow("t:b", 1, 1000, 0)).toBe(true);
    expect(allow("t:a", 1, 1000, 1)).toBe(false);
  });
});

describe("allow under a flood of addresses", () => {
  it("keeps working once the key table is full of live windows", () => {
    for (let index = 0; index < 5_100; index++) {
      expect(allow(`flood:${index}`, 1, 1000, 0)).toBe(true);
    }
  });
});

describe("clientKey", () => {
  it("takes the first forwarded address", () => {
    expect(
      clientKey(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))
    ).toBe("1.2.3.4");
    expect(clientKey(new Headers())).toBe("unknown");
  });
});

describe("allowChat", () => {
  it("lets one address ask 8 times a minute", () => {
    const headers = new Headers({ "x-forwarded-for": "9.9.9.9" });
    const calls = Array.from({ length: 9 }, () => allowChat(headers, 0));

    expect(calls.filter(Boolean)).toHaveLength(8);
    expect(allowChat(headers, 60_000)).toBe(true);
  });
});

describe("allowPick", () => {
  it("lets one address pick 20 times a minute, apart from chat", () => {
    const headers = new Headers({ "x-forwarded-for": "8.8.8.8" });
    const calls = Array.from({ length: 21 }, () => allowPick(headers, 0));

    expect(calls.filter(Boolean)).toHaveLength(20);
    expect(allowChat(headers, 0)).toBe(true);
    expect(allowPick(headers, 60_000)).toBe(true);
  });
});

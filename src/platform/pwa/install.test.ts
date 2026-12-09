import { describe, expect, it } from "vitest";
import { browserKind, installSteps, isHomeAddress, shortAddress } from "./install";

const HOME = "https://shijin.github.io/spiral-bound/";

describe("install", () => {
  it("tells browsers apart by what they can do", () => {
    const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";
    const edge = `${chrome} Edg/140.0`;
    const safari = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
    const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140 Mobile Safari/604.1";
    const firefox = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0";
    expect([chrome, edge, safari, iphone, firefox].map(browserKind)).toEqual(["chromium", "chromium", "safari-mac", "ios", "firefox"]);
    expect(installSteps("safari-mac")).toContain("Add to Dock");
  });

  it("knows the real address, whatever follows it", () => {
    expect(isHomeAddress(HOME, HOME)).toBe(true);
    expect(isHomeAddress("https://shijin.github.io/spiral-bound", HOME)).toBe(true);
    expect(isHomeAddress("https://shijin.github.io/spiral-bound/index.html?long#r/abc.def", HOME)).toBe(true);
    expect(isHomeAddress("http://localhost:4173/", HOME)).toBe(false);
    expect(isHomeAddress("http://127.0.0.1:5173/spiral-bound/", HOME)).toBe(false);
  });

  it("shows an address briefly", () => {
    expect(shortAddress("http://127.0.0.1:4173/")).toBe("127.0.0.1:4173");
    expect(shortAddress("https://shijin.github.io/spiral-bound/#x")).toBe("shijin.github.io/spiral-bound");
  });
});

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { parseOrigins, parseSameSite } from "../src/config.ts";

describe("config", () => {
  test("normalises CORS_ORIGINS", () => {
    assert.deepEqual(parseOrigins(undefined), []);
    assert.deepEqual(parseOrigins(" https://Atomc.test/ , http://localhost:8080"), ["https://atomc.test", "http://localhost:8080"]);
  });

  test("rejects origins that are not http(s) URLs", () => {
    assert.throws(() => parseOrigins("atomc.test"), /CORS_ORIGINS/);
    assert.throws(() => parseOrigins("ftp://atomc.test"), /CORS_ORIGINS/);
  });

  test("parses COOKIE_SAMESITE", () => {
    assert.equal(parseSameSite(undefined), "strict");
    assert.equal(parseSameSite("None"), "none");
    assert.throws(() => parseSameSite("sometimes"), /COOKIE_SAMESITE/);
  });
});

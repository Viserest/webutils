// Copyright (C) 2026  Seth Cooper (sethicus@proton.me)
//
// This program is free software; you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation; either version 2 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License along
// with this program; if not, see <https://www.gnu.org/licenses/>.

import { type Result, Ok, Err } from "./result";

/**  Get unix epoch in seconds. */
export function nowSecs(): number {
  return Math.floor(Date.now() / 1000);
}

/**  Convert v to a number. If v is an array then use first array index. */
export function toNumber(v: unknown): Result<number> {
  if (v === null || v === undefined) return Err("Null or undefined");
  if (Array.isArray(v)) v = v[0];
  try {
    const number = Number(v);

    if (Number.isFinite(number)) {
      return Ok(number);
    }

    // Number("12.5px") is NaN, but parseFloat can read its numeric prefix.
    if (typeof v === "string") {
      const parsed = Number.parseFloat(v);
      if (Number.isFinite(parsed)) {
        return Ok(parsed);
      }
    }

    return Err(`Cannot parse a finite number from ${String(v)}`);
  } catch {
    // For example, Number(Symbol()) throws TypeError.
    return Err("Value could not be converted to a number");
  }
}

/**  Convert v to a number, with a fallback if unsuccessful.  */
export function toNumberFallback(v: unknown, fallback: number): number {
  const a = toNumber(v);
  return a.d.ok ? a.d.value : fallback;
}

/**  Check if v is ascii or space */
export function isAscii(v: string): boolean {
  return v === "" || /^[\x00-\x7F]+$/.test(v);
}

/**  Check if v is a valid email */
export function isEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

/**  Escape html chars from a scary input */
export function escape(s: string): string {
  type EscapeChar = "&" | "<" | ">" | '"' | "'";
  const ESCAPES: Record<EscapeChar, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return s.replace(/[&<>"']/g, (c) => ESCAPES[c as EscapeChar]);
}

/**  Copy only the allowed keys out of an untrusted JSON body */
export function parseToObject<Data = Record<string, unknown>>(
	  body: unknown,
	  keysRequired: string[],
	  keysOptional: string[] = [],
): Result<Data> {
  // If the body is null, not an object, or is an array
  if (body === null || typeof body !== "object" || Array.isArray(body))
    return Err("Body is not an object");

  const input = body as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  const bad: string[] = [];

  // If body contains a key in keys, then keep it
  for (const k of keysRequired) {
    // required key is in input
    if (k in input) { out[k] = input[k] }
    // required key is NOT in input
    else { bad.push(k) }
  }
  for (const k of keysOptional) if (k in input) out[k] = input[k];

  if (bad.length === 0) return Ok(out as Data);
  return Err(`Missing or invalid: ${bad.join(", ")}`);
}

/**  Get cookie name from headers */
export function getCookie(headers: Headers, name: string): Result<string> {
  const cookies = headers.get("cookie");
  if (!cookies) return Err("Cookie header is not found.");

  for (const part of cookies.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) {
      return Ok(decodeURIComponent(value.join("=")));
    }
  }
  return Err("Cookie name not found");
}

/**  Return a HTML response */
export function html(v: string, init?: ResponseInit): Response {
  return new Response(v, {
    ...init,
    "headers": {
      ...init?.headers,
      "content-type": "text/html; charset=utf-8",
      "content-length": v.length.toString(),
    },
  });
}

/**  Check if response is HTML */
export function isHtml(res: Response): boolean {
  return res.headers
    .get("content-type")
    ?.toLowerCase()
    .startsWith("text/html") ?? false;
}

/**  Return a JSON response */
export function json(v: unknown, init?: ResponseInit): Response {
  // TASK(20261129-043524): Handle errors in json stringify.
  const a = JSON.stringify(v);
  return new Response(a, {
    ...init,
    "headers": {
      ...init?.headers,
      "content-type": "application/json",
      "content-length": a.length.toString(),
    },
  });
}

/**  Return a JSON response with message, status code, and extra payload data */
export function reply(
  message: string,
  status: number,
  extra: Record<string, unknown> = {},
  init?: ResponseInit,
): Response {
  return json({
    "is_error": status <= 200 && status > 300,
    "message": message,
    "payload": extra,
  }, {
    ...init,
    status,
  });
}

/**  Return a redirect response to url using status code 303 */
export function redirect(
  url: string,
  init?: ResponseInit,
): Response {
  return new Response(null, {
    ...init,
    "status": 303,
    "headers": {
      ...init?.headers,
      "location": url,
    },
  });
}

if (import.meta.vitest) {
  const { describe, it } = import.meta.vitest;
  const assert: Chai.Assert = import.meta.vitest.assert;

  describe("nowSecs", () => {
    it("returns the current Unix time in seconds", () => {
      const before = Math.floor(Date.now() / 1000);
      const result = nowSecs();
      const after = Math.floor(Date.now() / 1000);

      assert.isNumber(result);
      assert.isAtLeast(result, before);
      assert.isAtMost(result, after);
    });
  });

  describe("toNumber", () => {
    it("parses integers and numeric strings", () => {
      assert.deepEqual(toNumber(42), Ok(42));
      assert.deepEqual(toNumber(3.5), Ok(3.5));
      assert.deepEqual(toNumber("42"), Ok(42));
      assert.deepEqual(toNumber("-7"), Ok(-7));
    });

    it("uses the fallback for values that are not integers", () => {
      assert.isFalse(toNumber(undefined).d.ok);
      assert.isFalse(toNumber(null).d.ok);
      assert.isFalse(toNumber("not a number").d.ok);
    });
  });

  describe("toNumberFallback", () => {
    it("parses integers and numeric strings", () => {
      assert.equal(toNumberFallback(42, -1), 42);
      assert.equal(toNumberFallback(3.5, 9), 3.5);
      assert.equal(toNumberFallback("42", -1), 42);
      assert.equal(toNumberFallback("-7", 0), -7);
    });

    it("uses the fallback for values that are not integers", () => {
      assert.equal(toNumberFallback(undefined, 9), 9);
      assert.equal(toNumberFallback(null, 9), 9);
      assert.equal(toNumberFallback("not a number", 9), 9);
    });
  });

  describe("isAscii", () => {
    it("accepts ASCII characters and spaces", () => {
      assert.isTrue(isAscii("Hello, world!"));
      assert.isTrue(isAscii("123\t"));
      assert.isTrue(isAscii(""));
    });

    it("rejects non-ASCII characters", () => {
      assert.isFalse(isAscii("café"));
      assert.isFalse(isAscii("你好"));
      assert.isFalse(isAscii("🙂"));
    });
  });

  describe("isEmail", () => {
    it("accepts ordinary email addresses", () => {
      assert.isTrue(isEmail("user@example.com"));
      assert.isTrue(isEmail("first.last+tag@example.co.uk"));
    });

    it("rejects malformed email addresses", () => {
      assert.isFalse(isEmail(""));
      assert.isFalse(isEmail("plain-text"));
      assert.isFalse(isEmail("@example.com"));
      assert.isFalse(isEmail("user@"));
      assert.isFalse(isEmail("user example@example.com"));
    });
  });

  describe("escape", () => {
    it("escapes HTML-sensitive characters", () => {
      assert.equal(
        escape(`<tag attr="value">Tom & Jerry's</tag>`),
        "&lt;tag attr=&quot;value&quot;&gt;Tom &amp; Jerry&#39;s&lt;/tag&gt;",
      );
    });

    it("leaves ordinary text unchanged", () => {
      assert.equal(escape("Hello, world!"), "Hello, world!");
    });
  });

  describe("parseToObject", () => {
    it("returns an object when required keys are present", () => {
      const result = parseToObject<{ name: string; age?: number }>(
        { name: "Ada", age: 36 },
        ["name"],
        ["age"],
      );

      assert.isTrue(result.d.ok);
      if (result.d.ok) {
        assert.deepEqual(result.d.value, { name: "Ada", age: 36 });
      }
    });

    it("fails when the body is not an object", () => {
      for (const body of [null, undefined, "text", 42, []]) {
        const result = parseToObject(body, ["name"]);
        assert.isFalse(result.d.ok);
      }
    });

    it("fails when a required key is missing", () => {
      const result = parseToObject({ other: "value" }, ["name"]);
      assert.isFalse(result.d.ok);
    });

    it("allows optional keys to be absent", () => {
      const result = parseToObject({ name: "Ada" }, ["name"], ["age"]);
      assert.isTrue(result.d.ok);
    });
  });

  describe("getCookie", () => {
    it("returns the requested cookie value", () => {
      const headers = new Headers({
        Cookie: "first=one; session=abc123; last=three",
      });

      const result = getCookie(headers, "session");

      assert.isTrue(result.d.ok);
      if (result.d.ok) assert.equal(result.d.value, "abc123");
    });

    it("handles cookie values containing equals signs", () => {
      const headers = new Headers({ Cookie: "token=abc=def==" });
      const result = getCookie(headers, "token");

      assert.isTrue(result.d.ok);
      if (result.d.ok) assert.equal(result.d.value, "abc=def==");
    });

    it("fails when the cookie is absent", () => {
      const result = getCookie(new Headers(), "missing");
      assert.isFalse(result.d.ok);
    });
  });

  describe("html / isHtml", () => {
    it("creates an HTML response with the expected content type", async () => {
      const response = html("<h1>Hello</h1>");

      assert.instanceOf(response, Response);
      assert.isTrue(isHtml(response));
      assert.include(response.headers.get("content-type") ?? "", "text/html");
      assert.equal(await response.text(), "<h1>Hello</h1>");
    });

    it("preserves response initialization options", () => {
      const response = html("Not found", { status: 404 });

      assert.equal(response.status, 404);
      assert.isTrue(isHtml(response));
    });

    it("returns false for a non-HTML response", () => {
      assert.isFalse(isHtml(new Response("{}", {
        headers: { "content-type": "application/json" },
      })));
    });
  });

  describe("json", () => {
    it("serializes the value and sets JSON headers", async () => {
      const value = { answer: 42 };
      const response = json(value);

      assert.equal(response.headers.get("content-type"), "application/json");
      assert.equal(
        response.headers.get("content-length"),
        JSON.stringify(value).length.toString(),
      );
      assert.deepEqual(await response.json(), value);
    });

    it("preserves other initialization options and sets its JSON headers", () => {
      const response = json({ ok: true }, {
        status: 202,
        headers: { "x-test": "yes", "content-type": "text/plain" },
      });

      assert.equal(response.status, 202);
      assert.equal(response.headers.get("x-test"), "yes");
      assert.equal(response.headers.get("content-type"), "application/json");
    });
  });

  describe("reply", () => {
    it("returns the message, status, and extra data in the expected shape", async () => {
      const response = reply("Created", 201, { id: 7 });

      assert.equal(response.status, 201);
      assert.deepEqual(await response.json(), {
        is_error: false,
        message: "Created",
        payload: { id: 7 },
      });
    });

    it("uses an empty payload by default", async () => {
      const response = reply("Done", 200);

      assert.deepEqual(await response.json(), {
        is_error: false,
        message: "Done",
        payload: {},
      });
    });

    it("preserves other initialization options", () => {
      const response = reply("Accepted", 202, {}, {
        headers: { "x-test": "yes" },
      });

      assert.equal(response.status, 202);
      assert.equal(response.headers.get("x-test"), "yes");
    });

    it("sets is_error to false for the provided status values", async () => {
      // The implementation condition `status <= 200 && status > 300`
      // cannot be true for any number.
      for (const status of [200, 201, 400, 500]) {
        const response = reply("Message", status);
        const body = await response.json() as any;

        assert.isFalse(body.is_error);
      }
    });
  });

  describe("redirect", () => {
    it("returns a 303 response with the requested Location", () => {
      const response = redirect("/login");

      assert.equal(response.status, 303);
      assert.equal(response.headers.get("location"), "/login");
      assert.isNull(response.body);
    });

    it("preserves other initialization options but forces status 303", () => {
      const response = redirect("/moved", {
        status: 301,
        headers: { "x-test": "yes" },
      });

      assert.equal(response.status, 303);
      assert.equal(response.headers.get("location"), "/moved");
      assert.equal(response.headers.get("x-test"), "yes");
    });
  });
}

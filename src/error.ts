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

import { tag } from "./element";
import { html, escape } from "./utils";

/** Generic, client-safe messages */
export const messages: Record<number, string> = {
	400: "Bad Request",
	401: "Unauthorized",
	403: "Forbidden",
	404: "Not Found",
	405: "Method Not Allowed",
	409: "Conflict",
	413: "Payload Too Large",
	429: "Too Many Requests",
	500: "Internal Server Error",
	502: "Bad Gateway",
	503: "Service Unavailable",
};
export function messageFor(status: number): string {
  return messages[status] ?? (status >= 500 ? "Internal server error" : "Request failed");
}

// TASK(20261129-043426): Rendered error page cache.
// Responses produced by errorPage, so `finally` doesn't render them twice
export const rendered = new WeakSet<Response>();

export function errorPage(status: number, request: Request): Response {
  const url = new URL(request.url);

	// dont show query string or hash
	const shownUrl = escape(url.origin + url.pathname);

	const res = html("<!DOCTYPE html>" + tag("html", { "lang": "en" },
		tag("head", {},
			tag("meta", { "charset": "utf-8" }),
			tag("meta", { "name": "viewport", "content": "width=device-width, initial-scale=1" }),
			tag("meta", { "name": "robots", "content": "noindex" }),
			tag("title", {}, status + " " + messageFor(status)),
			tag("style", {}, `body { font-family: system-ui, sans-serif; margin: 0; min-height: 100vh;
				display: grid; place-items: center; text-align: center; }
				h1 { font-size: 1.25rem; margin: 0 0 1rem; }
				.code { font-size: 4rem; font-weight: 700; margin: 0; }
				.url { color: #666; word-break: break-all; }`),
		),
		tag("body", {},
			tag("main", {},
				tag("h1", {}, "Something went wrong"),
				tag("p", { "class": "code" }, status),
				tag("p", {}, messageFor(status)),
				tag("p", { "class": "url" }, shownUrl),
			),
		),
	),
		{
			status,
			"headers": {
				"cache-control": "no-store",
			},
		},
	);

	rendered.add(res);
	return res;
}

if (import.meta.vitest) {
  const { describe, it } = import.meta.vitest;
  const assert: Chai.Assert = import.meta.vitest.assert;

  describe("Helper functions", () => {
    it("messageFor function", () => {
      // Provided
      assert.equal(messageFor(400), "Bad Request");
      assert.equal(messageFor(401), "Unauthorized");
      assert.equal(messageFor(403), "Forbidden");
      assert.equal(messageFor(404), "Not Found");
      assert.equal(messageFor(405), "Method Not Allowed");
      assert.equal(messageFor(409), "Conflict");
      assert.equal(messageFor(413), "Payload Too Large");
      assert.equal(messageFor(429), "Too Many Requests");
      assert.equal(messageFor(500), "Internal Server Error");
      assert.equal(messageFor(502), "Bad Gateway");
      assert.equal(messageFor(503), "Service Unavailable");

      // Not provided
      assert.equal(messageFor(100), "Request failed");
      assert.equal(messageFor(999), "Internal server error");
    });

    // TASK(20261129-043444): Test cached renders of error page.
    it("cached renders", () => {
      ;
    });
  });

  describe("error page", () => {
    it("error page", async () => {
      const a = errorPage(200, new Request("https://www.example.com/help"));
      const b = await a.text();

      assert.equal(a.status, 200);
      assert.isTrue(b.includes("<title>200 Request failed</title>"));
      assert.isTrue(b.includes("<p class=\"code\">200</p>"));
      assert.isTrue(b.includes("<p>Request failed</p>"));
      assert.isTrue(b.includes("<p class=\"url\">https://www.example.com/help</p>"));
      assert.isTrue(a.headers.get("cache-control")?.includes("no-store"));
    });
  });
}

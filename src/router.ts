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

import { AutoRouter, json, type IRequest } from "itty-router";

import { html, reply } from "./utils";
import { errorPage, messageFor } from "./error";

/**  Get status of a response thats unknown. */
const statusOf = (err: unknown): number => {
	const s = (err as any)?.status;
	return Number.isInteger(s) && s >= 400 && s < 600 ? s : 500;
};

/** Create a router that serves HTML pages and uses the error page for every 4xx/5xx response. */
export function createRouterHtml<R extends IRequest, A extends any[]>() {
	return AutoRouter<R, A>({
		// Handler strings become HTML; other values are formatted as JSON.
		format: (value: unknown) =>
			typeof value === "string" ? html(value) : json(value),

		// Use the same error page for unmatched routes and thrown errors.
		missing: (req: R, ..._args: A) => errorPage(404, req),
		catch: (err: unknown, req: R, ..._args: A) => {
			console.error(err);
			return errorPage(statusOf(err), req);
		},

		// Normalize every error response, including ones returned directly by handlers.
		finally: [
			(res: Response, req: R, ..._args: A) =>
				res instanceof Response && res.status >= 400
					? errorPage(res.status, req)
					: res,
		],
	});
}

/** Create a router that returns a JSON reply for every 4xx/5xx response. */
export function createRouterApi<R extends IRequest, A extends any[]>() {
	return AutoRouter<R, A>({
		missing: () => reply("Not Found", 404),
		catch: (err: unknown, _req: R, ..._args: A) => {
			console.error(err);
			const status = statusOf(err);
			return reply(messageFor(status), status);
		},

		// Normalize error responses returned directly by handlers too.
		finally: [
			(res: unknown, _req: R, ..._args: A) =>
				res instanceof Response && res.status >= 400
					? reply(messageFor(res.status), res.status)
					: res,
		],
	});
}

if (import.meta.vitest) {
  const { describe, it } = import.meta.vitest;
  const assert: Chai.Assert = import.meta.vitest.assert;

  const sinon = await import("sinon");

  describe("createRouterHtml", () => {
    it("formats string handler results as HTML", async () => {
      const router = createRouterHtml();
      router.get("/page", () => "<h1>Hello</h1>");

      const response = await router.fetch(new Request("https://example.test/page"));

      assert.equal(response.status, 200);
      assert.include(response.headers.get("content-type") ?? "", "text/html");
      assert.equal(await response.text(), "<h1>Hello</h1>");
    });

    it("formats non-string handler results as JSON", async () => {
      const router = createRouterHtml();
      router.get("/data", () => ({ answer: 42 }));

      const response = await router.fetch(new Request("https://example.test/data"));

      assert.equal(response.status, 200);
      assert.include(response.headers.get("content-type") ?? "", "application/json");
      assert.deepEqual(await response.json(), { answer: 42 });
    });

    it("uses the error page for an unmatched route", async () => {
      const router = createRouterHtml();

      const response = await router.fetch(new Request("https://example.test/missing"));

      assert.equal(response.status, 404);
      assert.include(response.headers.get("content-type") ?? "", "text/html");
    });

    it("uses the error page when a handler throws", async () => {
      const router = createRouterHtml();
      const error = Object.assign(new Error("teapot"), { status: 418 });
      const consoleError = sinon.stub(console, "error");

      try {
        router.get("/error", () => {
          throw error;
        });

        const response = await router.fetch(new Request("https://example.test/error"));

        assert.equal(response.status, 418);
        assert.include(response.headers.get("content-type") ?? "", "text/html");
        assert.isTrue(consoleError.calledWith(error));
      } finally {
        consoleError.restore();
      }
    });

    it("replaces a handler's direct error response with the error page", async () => {
      const router = createRouterHtml();
      router.get("/error", () => new Response("raw error", { status: 400 }));

      const response = await router.fetch(new Request("https://example.test/error"));

      assert.equal(response.status, 400);
      assert.notEqual(await response.text(), "raw error");
      assert.include(response.headers.get("content-type") ?? "", "text/html");
    });

    it("leaves successful Response values unchanged", async () => {
      const router = createRouterHtml();
      router.get("/ok", () => new Response("custom body", { status: 201 }));

      const response = await router.fetch(new Request("https://example.test/ok"));

      assert.equal(response.status, 201);
      assert.equal(await response.text(), "custom body");
    });
  });

  describe("createRouterApi", () => {
    it("returns a JSON reply for an unmatched route", async () => {
      const router = createRouterApi();

      const response = await router.fetch(new Request("https://example.test/missing"));

      assert.equal(response.status, 404);
      assert.include(response.headers.get("content-type") ?? "", "application/json");
      assert.deepEqual(await response.json(), {
        is_error: false,
        message: "Not Found",
        payload: {},
      });
    });

    it("converts a thrown error into a JSON reply with its status", async () => {
        const router = createRouterApi();
        const error = Object.assign(new Error("teapot"), { status: 418 });
        const consoleError = sinon.stub(console, "error");

        try {
          router.get("/error", () => {
            throw error;
          });

          const response = await router.fetch(new Request("https://example.test/error"));

          assert.equal(response.status, 418);
          assert.include(response.headers.get("content-type") ?? "", "application/json");
          assert.isTrue(consoleError.calledWith(error));

          const body = await response.json() as {
            is_error: boolean;
            message: string;
            payload: Record<string, unknown>;
          };
          assert.equal(body.message, messageFor(418));
          assert.deepEqual(body.payload, {});
        } finally {
          consoleError.restore();
        }
      });

    it("replaces a handler's direct error response with a JSON reply", async () => {
      const router = createRouterApi();
      router.get("/error", () => new Response("raw error", { status: 400 }));

      const response = await router.fetch(new Request("https://example.test/error"));

      assert.equal(response.status, 400);
      assert.include(response.headers.get("content-type") ?? "", "application/json");

      const body = await response.json() as {
        message: string;
        payload: Record<string, unknown>;
      };
      assert.equal(body.message, messageFor(400));
      assert.deepEqual(body.payload, {});
    });

    it("leaves successful handler responses unchanged", async () => {
      const router = createRouterApi();
      router.get("/ok", () => new Response("custom body", { status: 201 }));

      const response = await router.fetch(new Request("https://example.test/ok"));

      assert.equal(response.status, 201);
      assert.equal(await response.text(), "custom body");
    });
  });
}

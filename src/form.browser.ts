/// <reference types="vitest/importMeta" />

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

/**
 * Browser script for the forms made by `form()`. It sends each form with its
 * real method and fills ":id" in the action from the "id" input.
 *
 * Build it as a classic script and pass its URL as `script_src`:
 * ```sh
 * esbuild form-client.ts --bundle --format=iife --minify \
 *   --define:import.meta.vitest=undefined --outfile=public/form.js
 * ```
 */

export interface FormRequest {
	url: string;
	init: RequestInit;
}

/** Turns a form's method, action and entries into a fetch request. */
export function buildRequest(
	method: string,
	action: string,
	entries: Iterable<readonly [string, unknown]>,
): FormRequest {
	const verb = method.toUpperCase();

	// Empty inputs are left out, so optional columns stay unchanged.
	const values: Record<string, string> = {};
	for (const [key, value] of entries) {
		if (typeof value === "string" && value !== "") values[key] = value;
	}

	let url = action;
	const idParam = /:id(?=[/?#]|$)/;
	if (idParam.test(url)) {
		const id = values["id"]?.trim();
		if (!id) throw new Error("Missing required field, id");
		// URL parsing treats "." and ".." as path steps, even when encoded.
		if (id === "." || id === "..") throw new Error("Invalid id");
		url = url.replace(idParam, () => encodeURIComponent(id));
		delete values["id"];
	}

	if (verb === "GET" || verb === "DELETE") {
		const query = new URLSearchParams(values).toString();
		if (query) url += (url.includes("?") ? "&" : "?") + query;
		return { url, init: { method: verb } };
	}

	return {
		url,
		init: {
			method: verb,
			headers: { "content-type": "application/json" },
			body: JSON.stringify(values),
		},
	};
}

/**
 * Connects the script's form. Shows the reply's message in the message element
 * and emits "form:response" on the form with `{ ok, status, data }`.
 */
export function attachForm(script: HTMLScriptElement): void {
	const form = document.getElementById(script.getAttribute("data-form_id") ?? "");
	if (!(form instanceof HTMLFormElement)) return;
	const message = document.getElementById(script.getAttribute("data-message_id") ?? "");

	const show = (text: string) => {
		if (message) message.textContent = text;
	};

	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		try {
			// getAttribute: `form.method` reports PUT and DELETE as "get".
			const { url, init } = buildRequest(
				form.getAttribute("method") ?? "GET",
				form.getAttribute("action") ?? "",
				new FormData(form),
			);
			const response = await fetch(url, init);
			const data = await response.json().catch(() => undefined);
			show(typeof data?.message === "string" ? data.message : `HTTP ${response.status}`);
			form.dispatchEvent(new CustomEvent("form:response", {
				bubbles: true,
				detail: { ok: response.ok, status: response.status, data },
			}));
		} catch (error) {
			show(error instanceof Error ? error.message : "Request failed");
		}
	});
}

// Runs only when loaded by a <script> tag in a browser.
if (typeof document !== "undefined" && document.currentScript instanceof HTMLScriptElement) {
	attachForm(document.currentScript);
}

if (import.meta.vitest) {
	const { describe, it } = import.meta.vitest;
	const assert: Chai.Assert = import.meta.vitest.assert;

	describe("buildRequest function", () => {
		it("Fills the id into the path and keeps the method", () => {
			const { url, init } = buildRequest("DELETE", "/items/:id", [["id", " a/b "]]);

			assert.equal(url, "/items/a%2Fb");
			assert.equal(init.method, "DELETE");
			assert.isUndefined(init.body);
		});

		it("Sends other values as JSON, without the id or empty inputs", () => {
			const { url, init } = buildRequest("put", "/items/:id", [
				["id", "abc"],
				["title", "New"],
				["qty", ""],
			]);

			assert.equal(url, "/items/abc");
			assert.equal(init.method, "PUT");
			assert.equal(init.body, JSON.stringify({ title: "New" }));
		});

		it("Keeps the id in the body when the path has no :id", () => {
			const { init } = buildRequest("POST", "/items", [["id", "abc"]]);

			assert.equal(init.body, JSON.stringify({ id: "abc" }));
		});

		it("Puts GET values in the query string", () => {
			assert.equal(buildRequest("GET", "/items", [["limit", "5"]]).url, "/items?limit=5");
			assert.equal(buildRequest("GET", "/items", [["limit", ""]]).url, "/items");
		});

		it("Rejects a missing or path-like id", () => {
			assert.throws(() => buildRequest("GET", "/items/:id", []));
			assert.throws(() => buildRequest("GET", "/items/:id", [["id", ".."]]));
		});
	});
}

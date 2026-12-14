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

import { type ChildNames, Element, type Node, type RequireNames, tag } from "./element";
import { Err, Ok, Result } from "./result";
import { reply } from "./utils";
import { Uuid } from "./uuid";

/**
 *
 * Form element creation.
 *
 * This only creates the element of the form.
 *
 */

/**  HTTP Method */
export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

type Placement = "top" | "bottom";

/**  Either give `id` or `placement` as "top" or "bottom" and `text` */
export type Special =
  // If id is defined
  | {
      id: string;
      placement?: never;
      text?: never;
  }
  // If id is not defined
  | {
      id?: never;
      placement?: Placement;
      text?: string;
    };

/**
 * Form element options:
 *
 * ```typescript
 * interface FormFnOption {
 *   scriptSrc: string,
 *   href: string,
 *   method: Method,
 *   submit?: Special,
 *   message?: Special,
 * }
 * ```
 */
export interface FormFnOption {
  scriptSrc: string,
  href: string,
  method: Method,
  submit?: Special,
  message?: Special,
}

/**
 * Generates the form element with an optional submit button and message paragraph.
 * A script element is added for every form generated.
 */
export function form<C extends Node[]>(
  options: FormFnOption,
  ...children: C
): Element<"form", ChildNames<C>> {
  const idForm = Uuid.randomv4().toHex();
  const idSubmit = options.submit?.id ?? Uuid.randomv4().toHex();
  const idMessage = options.message?.id ?? Uuid.randomv4().toHex();
  const result = tag("form", {
    "id": idForm,
    "action": options.href,
    "method": options.method,
  });

  const place = (
    placement: Placement,
    fallback: Placement,
    id: string,
    special?: Special,
  ) => {
    // A provided id means the caller renders that element.
    if (special?.id !== undefined) return;
    if ((special?.placement ?? fallback) === placement) {
      result.childrenAppend(tag("p", { "id": id }, special?.text ?? ""));
    }
  };

  place("top", "bottom", idSubmit, options.submit);
  place("top", "top", idMessage, options.message);

  result.childrenAppend(...children);

  place("bottom", "bottom", idSubmit, options.submit);
  place("bottom", "top", idMessage, options.message);

  result.childrenAppend(tag("script", {
    "src": options.scriptSrc,
    "data-form_id": idForm,
    "data-message_id": idMessage,
  }));
  return result as Element<"form", any>;
}

/**
 *
 * Define form creation.
 *
 * This creates the form element (render function) and the ability
 * to parse the form object (parseBody or parseRequest function).
 *
 */

/**
 * Function ran on incoming requests.
 *
 * Return types:
 * - (i: T) -> true:               continue to next function using T
 * - (i: T) -> false:              stop and return error response
 * - (i: T) -> T:                  then use T for next
 * - (i: T) -> O:                  then use O for next
 * - (i: T) -> Result<T | O, E>:   if T, then use T for next; if O, then use O for next; if E, stop and return error response
 * - (i: T) -> Response:           stop and return response
 */
type Step<Current, Return = unknown> =
  (i: Current) => Return | Promise<Return>;

type NextInput<Current, Return> =
  Awaited<Return> extends Response ? never           // if response then never
  : Awaited<Return> extends Result<infer T, any> ? T // if result then T
  : Awaited<Return> extends boolean ? Current        // if boolean then Current
  : Awaited<Return>;                                 // otherwise

/**  Checks that each later step accepts the previous step’s output type. */
type ValidTail<
  Steps extends readonly Step<any, any>[], // Remaining steps to check
  PreviousOutput, // Type of previous step
> =
  Steps extends readonly [
    infer First, // Try to get the first remaining step
    ...infer Rest // And all steps after it
  ]
    ? First extends Step<any, any> // Make sure First is a step
      ? Rest extends readonly Step<any, any>[] // Make sure Rest is a list of steps
        ? ([PreviousOutput] extends [Parameters<First>[0]] ? true : false) extends true // The prevous output must fit
          ? readonly [
            First, // keep this step in the resulting tuple
            ...ValidTail<
              Rest, // check the remaining steps
              NextInput<
                Parameters<First>[0], // current input type
                ReturnType<First> // current steps return type
              >
            >
          ]
        : never // incompatible input/output
      : never // rest isnt a step list
    : never // first isnt a step
  : readonly []; // no steps left, succeeded

/**  Accepts the first step without restricting its input type, then checks the rest. */
type ValidSteps<
  Steps extends readonly [Step<any, any>, ...Step<any, any>[]],
> =
  Steps extends readonly [infer First, ...infer Rest] // split first step from the rest
    ? First extends Step<any, any> // ensure it is a step
      ? Rest extends readonly Step<any, any>[] // ensure the rest are steps
        ? readonly [
            First, // keep the first step as is
            ...ValidTail<
              Rest, // validate steps after the first
              NextInput<
                Parameters<First>[0], // first steps input
                ReturnType<First> // first steps return
              >
            >
          ]
        : never // invalid rest
      : never // invalid first step
    : never; // empty list

type Steps = readonly [Step<any, any>, ...Step<any, any>[]];
type Fields = Record<string, Steps>;

/**  Optional fields are declared with a "?" suffix on the key: "username?": ... */
type OptionalKeys<F> = {
  [K in keyof F]: K extends `${string}?` ? K : never
}[keyof F];

/**  Required fields are everything thats not optional. */
type RequiredKeys<F> = Exclude<keyof F, OptionalKeys<F>>;

/**  Remove the optional question mark. */
type StripQ<K> = K extends `${infer N}?` ? N : K;

type Last<T extends readonly unknown[]> =
  T extends readonly [...unknown[], infer L] ? L : never;

type Output<S extends readonly [Step<any, any>, ...Step<any, any>[]]> =
  Last<S> extends Step<infer I, infer R>
    ? NextInput<I, R>
    : never;

/**  Combines required and optional fields, typed by each field's last step. */
export type FormValue<F extends Fields> =
  { [K in RequiredKeys<F> & string]: Output<F[K]> } &
  { [K in OptionalKeys<F> & string as StripQ<K> & string]?: Output<F[K]> };

/**
 * ```typescript
 * interface DefineFormOptions<F extends Fields> {
 *   href: string;
 *   method: Method;
 *   fields: F & { [K in keyof F]: Readonly<Chain<F[K]>> };
 * }
 * ```
 */
export interface DefineFormOptions<F extends Fields> {
	href: string;
	method: Method;
	fields: F;
}

/**
 * ```typescript
 * interface RendererOptions {
 *   href?: string;
 *   method?: Method;
 * }
 * ```
 */
export interface RendererOptions {
	href?: string;
	method?: Method;
}

/**
 * ```typescript
 * interface FormResult<F extends Fields> {
 *	 href: string;
 *	 method: Method;
 *   fields: F;
 *   render<C extends Node[]>(
 *      options: DefineFormOptions<F>,
 *      ...children: C
 *   ): Element<"form", ChildNames<C>>;
 *   parseBody(body: unknown): Result<FormValue<F>, Response>;
 *   parseRequest(req: Request): Promise<Result<FormValue<F>, Response>>;
 * }
 * ```
 */
export interface FormResult<F extends Fields> {
	href: string;
	method: Method;
  fields: F;

	/**  Frontend: HTML form for this operation. Every field needs an input. */
  render<C extends Node[]>(
    scriptSrc: string,
    overrides?: RendererOptions,
    ...children: C
  ): Element<"form", ChildNames<C>>;
	/**  Backend: validate an already-parsed body. */
	parseBody(body: unknown): Result<FormValue<F>, Response>;
	/**  Backend: read JSON from the request, then validate. */
	parseRequest(req: Request): Promise<Result<FormValue<F>, Response>>;
}

/**
 * Form frontend and backend creation
 *
 * ```typescript
 * const loginForm = defineForm({
 *   scriptSrc: "/static/login.js",
 *   href: "/api/login",
 *   method: "POST",
 *   fields: {
 *     "username?": [(i: string) => i.trim(), (i: string) => maxLength(i, 256)],
 *     "id":        [(i: string) => Uuid.fromString(i)], // parsed as Uuid
 *     "password":  [(i: string) => maxLength(i, 1024), (i: string) => hashPassword(i)],
 *   },
 * });
 * loginForm.render(
 *   "/login.js",
 *   {},
 *   tag("input", { type: "text", name: "username" }),
 *   tag("input", { type: "hidden", name: "id" }),
 *   tag("input", { type: "password", name: "password", required: "true" }),
 *   tag("input", { type: "submit" }),
 * );
 * loginForm.parseBody({ id: "...", password: "hunter2" });
 * ```
 */
export function defineForm<const F extends Fields>(
  options: DefineFormOptions<F>,
): FormResult<F> {
  const specs = Object.entries(options.fields).map(([key, steps]) => {
    const optional = key.endsWith("?");
    return { name: optional ? key.slice(0, -1) : key, optional, steps };
  });

	/** Frontend: Render a form using form() */
  function render<C extends Node[]>(
    scriptSrc: string,
    overrides?: RendererOptions,
    ...children: C
  ): Element<"form", ChildNames<C>> {
    return form({
      scriptSrc,
      href: overrides?.href ?? options.href,
      method: overrides?.method ?? options.method,
    }, ...children);
  }

	/** Backend: Validate an already-parsed body */
	function parseBody(body: unknown): Result<FormValue<F>> {
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return Err("Body must be an object");
    }
    const data = body as Record<string, unknown>;

    // Report every missing or non-string field before running any step.
    const present: { name: string; raw: string; steps: Fields }[] = [];
    const errors: string[] = [];
    for (const { name, optional, steps } of specs) {
      const raw = data[name];
      if (raw === undefined || raw === null || raw === "") {
        if (!optional) errors.push(name + " required.");
      } else if (typeof raw !== "string") {
        errors.push(name + " must be a string.");
      } else {
        present.push({ name, raw, steps });
      }
    }
    if (errors.length) return Err(errors.join(" "));

    // The first failing step decides the response.
    const value: Record<string, unknown> = {};
    for (const { name, raw, steps } of present) {
      let current: unknown = raw;
      for (const [k, step] of steps.entries()) {
        const out = (step as (i: unknown) => unknown)(current);
        if (out instanceof Result) {
          if (!out.d.ok) {
            return out as unknown as Result<FormValue<F>>;
          }
          current = out.d.value ?? current;
        } else if (out === false) {
          return Err(`${name} validation failed at step ${k + 1}`);
        } else if (out !== true) {
          current = out ?? current;
        }
      }
      value[name] = current;
    }

    return Ok(value as FormValue<F>);
  };

	/** Backend: Parse JSON from the request, then validate */
	async function parseRequest(req: Request): Promise<Result<FormValue<F>, Response>> {
		let body: unknown;
		try {
			body = await req.json();
		} catch {
			return Err(reply("Invalid JSON", 400));
		}
		return parseBody(body).mapErr(f => reply(f, 400));
  };

  return {
    href: options.href,
    method: options.method,
    fields: options.fields,
    render,
    parseBody,
    parseRequest,
  };
}

if (import.meta.vitest) {
  const { describe, it } = import.meta.vitest;
  const assert: Chai.Assert = import.meta.vitest.assert;

  const unwrap = <T, E>(result: Result<T, E>): T => {
    if (!result.d.ok) throw new Error("Expected an ok result");
    return result.d.value;
  };

  /** Checks that a result failed, and returns its error response. */
  const failure = (result: Result<unknown, Response>): Response => {
    assert.isFalse(result.d.ok);
    let response: Response | undefined;
    result.mapErr((e) => (response = e));
    assert.instanceOf(response, Response);
    return response;
  };

  const options: FormOption = { href: "/api", method: "POST", script_src: "/form.js" };

  describe("form function", () => {
    it("Sets the form attributes", () => {
      const f = form(options);

      assert.equal(f.name, "form");
      assert.equal(f.attributes.action, "/api");
      assert.equal(f.attributes.method, "POST");
      assert.isDefined(f.attributes.id);
      assert.notEqual(f.attributes.id, form(options).attributes.id);
    });

    it("Appends a script linked to the form and message", () => {
      const f = form({ ...options, message: { id: "msg" } }, tag("input", { name: "a" }));
      const script = f.children.at(-1);

      assert.instanceOf(script, Element);
      assert.equal(script.name, "script");
      assert.equal(script.attributes.src, "/form.js");
      assert.equal(script.attributes["data-form_id"], f.attributes.id);
      assert.equal(script.attributes["data-message_id"], "msg");
    });

    it("Adds no paragraphs when both ids are provided", () => {
      const f = form({ ...options, submit: { id: "s" }, message: { id: "m" } });

      assert.equal(f.queryAll("p").length, 0);
    });

    it("Places paragraphs above and below the children", () => {
      const f = form({
        ...options,
        submit: { placement: "bottom", text: "Send" },
        message: { placement: "top", text: "Hello" },
      }, tag("input", { name: "a" }));

      assert.deepEqual(
        f.children.map((c) => c instanceof Element ? c.name : c),
        ["p", "input", "p", "script"],
      );
      assert.include(String(f.children[0]), "Hello");
      assert.include(String(f.children[2]), "Send");
    });
  });

  describe("defineForm function", () => {
    const calls: string[] = [];
    const subject = defineForm({
      href: "/api/user",
      method: "PUT",
      fields: {
        "id": [(i: string) => Uuid.fromString(i)],
        "age": [
          (i: string) => Number(i),
          (i: number) => Number.isInteger(i),
          (i: number) => i >= 0 ? Ok(null) : Err("age must be positive"),
          (i: number) => { calls.push("last"); return i + 1; },
        ],
        "nick?": [
          (i: string) => i.trim(),
          (i: string) => i === "admin"
            ? Err(new Response("reserved", { status: 409 }))
            : Ok(i),
        ],
      },
    });
    const hex = Uuid.randomv4().toHex();
    const inputs = [
      tag("input", { name: "id" }),
      tag("input", { name: "age" }),
      tag("input", { name: "nick" }),
    ] as const;

    it("Exposes its definition", () => {
      assert.equal(subject.href, "/api/user");
      assert.equal(subject.method, "PUT");
      assert.deepEqual(Object.keys(subject.fields), ["id", "age", "nick?"]);
    });

    it("Renders with defaults and overrides", () => {
      const a = subject.render("/a.js", {}, ...inputs);
      const b = subject.render("/a.js", { href: "/other", method: "PATCH" },
        tag("div", {}, ...inputs),
      );

      assert.equal(a.attributes.action, "/api/user");
      assert.equal(a.attributes.method, "PUT");
      assert.equal(b.attributes.action, "/other");
      assert.equal(b.attributes.method, "PATCH");
      assert.equal(b.queryAll("input").length, 3);
    });

    it("Rejects missing input names at compile time", () => {
      // Never called: the type checker is what runs these.
      () => {
        // @ts-expect-error no children
        subject.render("/a.js", {});
        // @ts-expect-error "nick" is missing
        subject.render("/a.js", {}, inputs[0], inputs[1]);
        // @ts-expect-error a div's name is not an input
        subject.render("/a.js", {}, inputs[0], inputs[1], tag("div", { name: "nick" }));
      };
    });

    it("Rejects broken step chains at compile time", () => {
      () => {
        defineForm({ href: "/", method: "GET", fields: {
          // @ts-expect-error the second step receives a number
          a: [(i: string) => Number(i), (i: string) => i],
        } });
        defineForm({ href: "/", method: "GET", fields: {
          // @ts-expect-error a number error cannot become a Response
          a: [(_: string) => Err(1)],
        } });
      };
    });

    it("Converts values through the steps", () => {
      const value = unwrap(subject.parseBody({ id: hex, age: "41", nick: " bo " }));
      const id: Uuid = value.id;
      const age: number = value.age;
      const nick: string | undefined = value.nick;
      // @ts-expect-error age is a number, not a string
      const wrong: string = value.age;

      assert.equal(id.toHex(), hex);
      assert.equal(age, 42);
      assert.equal(nick, "bo");
    });

    it("Allows optional fields to be absent", () => {
      const value = unwrap(subject.parseBody({ id: hex, age: "1", nick: "" }));

      assert.isUndefined(value.nick);
    });

    it("Reports all missing and non-string fields", async () => {
      const response = failure(subject.parseBody({ age: 5 }));

      assert.equal(response.status, 400);
      assert.equal(await response.text(), "id required. age must be a string.");
    });

    it("Rejects bodies that are not objects", () => {
      for (const body of [null, [], "text", 1]) {
        assert.equal(failure(subject.parseBody(body)).status, 400);
      }
    });

    it("Converts a string error into a 400 response", async () => {
      const response = failure(subject.parseBody({ id: hex, age: "-1" }));

      assert.equal(response.status, 400);
      assert.equal(await response.text(), "age must be positive");
    });

    it("Returns a custom response unchanged", async () => {
      const response = failure(subject.parseBody({ id: hex, age: "1", nick: "admin" }));

      assert.equal(response.status, 409);
      assert.equal(await response.text(), "reserved");
    });

    it("Stops at the first failing step", async () => {
      calls.length = 0;
      const response = failure(subject.parseBody({ id: hex, age: "1.5" }));

      assert.equal(await response.text(), "age validation failed at step 2");
      assert.equal(calls.length, 0);
    });

    it("Parses a JSON request", async () => {
      const request = (body: string) =>
        new Request("http://localhost/", { method: "POST", body });

      const good = await subject.parseRequest(request(JSON.stringify({ id: hex, age: "1" })));
      assert.equal(unwrap(good).age, 2);

      const bad = failure(await subject.parseRequest(request("{")));
      assert.equal(await bad.text(), "Invalid JSON");
    });
  });
}

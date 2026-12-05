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

import { type IRequest, type RouterType } from "itty-router";
import * as d from "drizzle-orm";
import { type DrizzleD1Database } from "drizzle-orm/d1";
import type * as s from "drizzle-orm/sqlite-core";

import { nowSecs, parseToObject, reply, toNumberFallback } from "../utils";
import { Uuid } from "../uuid";
import { defineForm, type Fields, type FormMethod, type FormResult } from "../form";
import { tag, type Element, type Node } from "../element";

type BodyFields<C, K extends keyof C & string, All extends boolean> = {
  [P in K as [All] extends [false]
    ? C[P] extends { notNull: true; hasDefault: false } ? P : `${P}?`
    : `${P}?`]: [];
};

//
// Handlers
//

/** A before step: may return a Response (stop), fields to add to req, or nothing. */
type BeforeHandler<In = IRequest, A extends any[] = any[], Add extends object = {}> = (
	req: In,
	...args: A
) => Response | Add | void | Promise<Response | Add | void>;

type MainHandler<Req = IRequest, A extends any[] = any[]> = (
	req: Req,
	...args: A
) => Response | Promise<Response>;

type AfterHandler<Req = IRequest, A extends any[] = any[]> = (
	res: Response,
	req: Req,
	...args: A
) => Response | void | Promise<Response | void>;

//
// Request type modifications
//

/** Fields a step adds. Response/void-only steps add nothing ({}). */
type Added<H> = H extends (...a: any[]) => infer R
	? [Exclude<Awaited<R>, Response | void | undefined | null>] extends [never]
		? {}
		: Exclude<Awaited<R>, Response | void | undefined | null>
	: {};

/** Request type after running every step in the tuple. */
type Accum<Base, Hs extends readonly unknown[]> =
	Hs extends readonly [infer H, ...infer Rest] ? Accum<Base & Added<H>, Rest> : Base;

/** Each step must accept the request as built by the steps before it. */
type Checked<Base, A extends any[], Hs extends readonly unknown[]> =
	Hs extends readonly [infer H, ...infer Rest]
		? readonly [BeforeHandler<Base, A, object>, ...Checked<Base & Added<H>, A, Rest>]
		: readonly [];

/** `any` stays `any`, so loosely typed options still work. */
type ReqOf<Base, B extends readonly any[]> = 0 extends 1 & B ? any : Accum<Base, B>;

//
// Options
//

/** A Drizzle sqliteTable that has an `id` column. */
type TableWithId = s.SQLiteTable & { id: s.SQLiteColumn };

/** Column keys of a table, e.g. "id" | "name" | "email". */
type Field<T extends s.SQLiteTable> = keyof T["$inferSelect"] & string;

interface HandlerOption<Base, A extends any[], B extends readonly BeforeHandler<any, A, any>[] = any> {
	/** Handlers that run before the main handler. Their returned fields are merged into req. */
	before?: B & Checked<Base, A, B>;
	/** Handlers that run after the main handler. Receive the fully extended req. */
	after?: readonly AfterHandler<ReqOf<Base, B>, A>[];
	/** Custom main handler. When omitted, the default handler for this operation runs. */
	handler?: MainHandler<ReqOf<Base, B>, A>;
	/** Success message used by the default handler. Ignored when `handler` is provided. */
	message?: string;
}

/** `fields` limits which columns are used. Omit it to use the entire table. */
interface FieldOption<
	T extends s.SQLiteTable,
	Base = IRequest,
	A extends any[] = any[],
  B extends readonly BeforeHandler<any, A, any>[] = any,
> extends HandlerOption<Base, A, B> {
	fields?: readonly Field<T>[];
}

interface DeleteOption<
	Base = IRequest,
	A extends any[] = any[],
	B extends readonly BeforeHandler<any, A, any>[] = any,
> extends HandlerOption<Base, A, B> {
	/**
	 * true  -> UPDATE <table> SET deleted_at = <now> WHERE id = ?
	 * false -> DELETE FROM <table> WHERE id = ?   (default)
	 * Soft delete requires a `deleted_at` column on the table.
	 */
	soft?: boolean;
}

/** Every key is required. Set one to `null` to skip that route. */
interface RouteOptions<T extends TableWithId, Base = IRequest, A extends any[] = any[]> {
	table: T;
	list: FieldOption<T, Base, A> | null;
	create: FieldOption<T, Base, A> | null;
	read: FieldOption<T, Base, A> | null;
	update: FieldOption<T, Base, A> | null;
	delete: DeleteOption<Base, A> | null;
}

type OpType = "list" | "create" | "read" | "update" | "delete";

/** Optional changes to where and how a rendered form submits. */
export type RenderOverrides = { href?: string; method?: FormMethod };

/** Renders one operation's form with an input for each of its fields. */
export type Renderer = (script_src: string, overrides?: RenderOverrides) => Element;

/** `null` for a skipped operation, otherwise `R`. */
type IfConfigured<Option, R> = Option extends null ? null : R;

/** Each handler key maps to its FormResult, or null when it was skipped. */
type HandlerResult<T extends TableWithId, O extends RouteOptions<T>> = {
	[K in OpType]: IfConfigured<O[K], FormResult<Fields>>;
} & {
	/** Render a single form: `render.create?.("/create.js")`. */
	render: { [K in OpType]: IfConfigured<O[K], Renderer> };
	/** All configured forms, wrapped in a single <div>. Overrides are per operation. */
	renderAll(script_src: string, overrides?: Partial<Record<OpType, RenderOverrides>>): Element;
};

//
// The Handler
//

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

/** The `:id` route parameter as stored in the id column, or a 400 Response. */
function parseId(raw: string | undefined) {
	if (!raw) return reply("Missing required field, id", 400);
	const parsed = Uuid.fromString(raw);
	if (!parsed.d.ok) return reply("Invalid id", 400);
	return parsed.d.value.toBytes();
}

/**
 *
 * One line per project:
 * ```typescript
 * export const { handler, op } = createHandlers<IRequest, [Bindings, ExecutionContext]>({
 *   getDb: (req, env) => (req as any).db ?? createD1Database(env),
 * });
 * ```
 *
 * @param cfg
 * @returns
 */
export function createHandlers<Base extends IRequest, A extends any[]>(cfg: {
	/** Where the default handlers get their db. Replaces the hard-coded `req.db ?? createDb(env)`. */
	getDb: (req: Base, ...args: A) => DrizzleD1Database;
}) {
	const chain =
		(opt: HandlerOption<Base, A, any>, fallback: MainHandler<Base, A>): MainHandler<Base, A> =>
		async (req, ...args) => {
			for (const before of (opt.before ?? []) as readonly BeforeHandler<any, A, any>[]) {
				const out = await before(req, ...args);
				if (out instanceof Response) return out;
				if (out) Object.assign(req, out);
			}
			let res = await (opt.handler ?? fallback)(req, ...args);
			for (const after of (opt.after ?? []) as readonly AfterHandler<any, A>[]) {
				res = (await after(res, req, ...args)) ?? res;
			}
			return res;
		};

	/** Infers the request type per operation. Wrap an operation's options in this. */
	const op = <const B extends readonly BeforeHandler<any, A, any>[]>(
		o: HandlerOption<Base, A, B> & { fields?: readonly any[]; soft?: boolean },
	) => o;

	function handler<R extends RouterType<any, A>, T extends TableWithId, O extends RouteOptions<T>>(
		router: R, path: string, options: O & RouteOptions<T>,
	): HandlerResult<T, O> {
		// body as before, but default handlers use:
		//   async (req, ...args) => { const db = cfg.getDb(req, ...args); ... }
		// Get table
		const { table } = options;
		const columns = d.getTableColumns(table) as Record<string, s.SQLiteColumn>;

		// Get id column
		const idColumn = columns["id"]!;

		// Get deleted at column
		const deletedKey = Object.keys(columns).find((k) => columns[k]!.name === "deleted_at");
		const deletedColumn = deletedKey ? columns[deletedKey] : undefined;

		// Soft-deleted rows are hidden from list/read/update
		const notDeleted = deletedColumn ? d.isNull(deletedColumn) : undefined;

		// Table must have deleted at column for a soft delete
		if (options.delete?.soft && !deletedColumn) {
			throw new Error("handler: soft delete needs a `deleted_at` column on the table");
		}

		/**
		 * Columns to select: chosen fields or the entire table (default).
		 * If fields is provided then filter columns to only those fields.
		 */
		const columnSelect = (fields?: readonly string[]) => {
			const keys = (fields ?? Object.keys(columns)).filter((k) => k in columns);
			return Object.fromEntries(keys.map((k) => [k, columns[k]!])) as Record<string, s.SQLiteColumn>;
		};

		/**
		 * Keys a client may write: chosen fields or the entire table.
		 * Skips id and deleted_at columns
		 */
		const columnWritableKeys = (fields?: readonly string[]) =>
			(fields ?? Object.keys(columns)).filter((k) => k in columns && k !== "id" && k !== deletedKey);

		/** Build form fields for a set of columns. */
    const bodyFields = <const K extends keyof typeof columns & string, const All extends boolean>(
      keys: readonly K[],
      allOptional: All,
    ) =>
      Object.fromEntries(
        keys.map((k) => {
          const col = columns[k]!;
          const optional = allOptional || !col.notNull || col.hasDefault;
          return [optional ? `${k}?` : k, []];
        }),
      ) as BodyFields<typeof columns, K, All>;

    const idField = {
			id: [(i: string) => Uuid.fromString(i).mapErr((e) => reply(e, 400))],
		} as const satisfies Fields;

		const forms: Record<OpType, FormResult<Fields> | null> = {
			list: null,
			create: null,
			read: null,
			update: null,
			delete: null,
		};

		/** One renderer per configured operation, in the order renderAll uses. */
		const render: Record<OpType, Renderer | null> = {
			list: null,
			create: null,
			read: null,
			update: null,
			delete: null,
		};

		/** An input for a field key. A "?" suffix means it isn't required. */
		const fieldInput = (op: OpType, key: string) => {
			const optional = key.endsWith("?");
			const name = optional ? key.slice(0, -1) : key;
			const numeric = op === "list" || columns[name]?.dataType === "number";
			const input = tag("input", { name, type: numeric ? "number" : "text" });
			if (!optional) input.attributeAppend({ required: "true" });
			return tag("label", {}, name, input);
		};

		/** Store an operation's form and add its renderer. */
		const addForm = (op: OpType, form: FormResult<Fields>) => {
			forms[op] = form;
			// The inputs are built from `form.fields`, so every name is present.
			// Their names are only known at runtime, so the type check is bypassed.
			const renderWith = form.render as unknown as (
				script_src: string,
				overrides: RenderOverrides,
				...children: Node[]
			) => Element;
			render[op] = (script_src, overrides = {}) =>
				renderWith(
					script_src,
					overrides,
					...Object.keys(form.fields).map((key) => fieldInput(op, key)),
					tag("input", { type: "submit", value: op }),
				);
		};

		// LIST
		if (options.list) {
			const opt = options.list;
			router.get(
				path,
				chain(opt, async (req, ...args) => {
          const db = cfg.getDb(req, ...args);
					const limit = Math.min(toNumberFallback(req.query?.limit, DEFAULT_LIMIT), MAX_LIMIT);
					const offset = toNumberFallback(req.query?.offset, 0);

					const items = await db
						.select(columnSelect(opt.fields))
						.from(table)
						.where(notDeleted)
						.limit(limit)
						.offset(offset);
					const [{ total } = { total: 0 }] = await db
						.select({ total: d.count() })
						.from(table)
						.where(notDeleted);

					return reply(opt.message ?? "Found items", 200, {
						offset,
						limit,
						total,
						items,
					});
				}),
			);
			addForm("list", defineForm({
				method: "GET",
				href: path,
				fields: {
					"limit?": [],
					"offset?": [],
				},
			}));
		}

		// CREATE
		if (options.create) {
			const opt = options.create;
			const createFields = bodyFields(columnWritableKeys(opt.fields), false);
			const createKeys = Object.keys(createFields);
			const requiredKeys = createKeys.filter((k) => !k.endsWith("?"));
			const optionalKeys = createKeys.filter((k) => k.endsWith("?")).map((k) => k.slice(0, -1));
			router.post(
				path,
				chain(opt, async (req, ...args) => {
          const db = cfg.getDb(req, ...args);
					const body = await req.json().catch(() => undefined);
					const data = parseToObject(body, requiredKeys, optionalKeys);
					if (!data) return reply("Body must be a JSON object", 400);

					const id = Uuid.randomv4();
					await db.insert(table).values({
						...data,
						id: id.toBytes(),
					} as unknown as T["$inferInsert"]);

					return reply(opt.message ?? "Created", 201, {
						id: id.toString(),
					});
				}),
			);
			addForm("create", defineForm({
				method: "POST",
				href: path,
				fields: createFields,
			}));
		}

		// READ
		if (options.read) {
			const opt = options.read;
			router.get(
				path + "/:id",
				chain(opt, async (req, ...args) => {
          const db = cfg.getDb(req, ...args);
					const id = parseId(req.params["id"]);
					if (id instanceof Response) return id;

					const [item] = await db
						.select(columnSelect(opt.fields))
						.from(table)
						.where(d.and(d.eq(idColumn, id), notDeleted))
						.limit(1);
					if (!item) return reply("Not found", 404);

					return reply(opt.message ?? "Found item", 200, {
						item,
					});
				}),
			);
			addForm("read", defineForm({
				method: "GET",
				href: path + "/:id",
				fields: idField,
			}));
		}

		// UPDATE
		if (options.update) {
			const opt = options.update;
			router.put(
				path + "/:id",
				chain(opt, async (req, ...args) => {
          const db = cfg.getDb(req, ...args);
					const id = parseId(req.params["id"]);
					if (id instanceof Response) return id;

					const body = await req.json().catch(() => undefined);
					const data = parseToObject(body, [], columnWritableKeys(opt.fields));
					if (!data) return reply("Body must be a JSON object", 400);
					if (Object.keys(data).length === 0) return reply("No updatable fields provided", 400);

					const updated = await db
						.update(table)
						.set(data as unknown as Partial<T["$inferInsert"]>)
						.where(d.and(d.eq(idColumn, id), notDeleted))
						.returning({ id: idColumn });
					if (updated.length === 0) return reply("Not found", 404);

					return reply(opt.message ?? "Updated", 200);
				}),
			);
			addForm("update", defineForm({
				method: "PUT",
				href: path + "/:id",
			  fields: {
					...idField,
					// every field optional
					...bodyFields(columnWritableKeys(opt.fields), true),
				},
			}));
		}

		// DELETE
		if (options.delete) {
			const opt = options.delete;
			router.delete(
				path + "/:id",
				chain(opt, async (req, ...args) => {
          const db = cfg.getDb(req, ...args);
					const id = parseId(req.params["id"]);
					if (id instanceof Response) return id;

					const deleted = opt.soft
						? await db
								.update(table)
								.set({ [deletedKey!]: nowSecs() } as unknown as Partial<T["$inferInsert"]>)
								.where(d.and(d.eq(idColumn, id), notDeleted))
								.returning({ id: idColumn })
						: await db.delete(table).where(d.eq(idColumn, id)).returning({ id: idColumn });
					if (deleted.length === 0) return reply("Not found", 404);

					return reply(opt.message ?? "Deleted", 200);
				}),
			);
			addForm("delete", defineForm({
				method: "DELETE",
				href: path + "/:id",
				fields: idField,
			}));
		}

		const renderAll = (
			script_src: string,
			overrides: Partial<Record<OpType, RenderOverrides>> = {},
		) =>
			tag(
				"div",
				{},
				...(Object.keys(render) as OpType[]).flatMap((op) => {
					const one = render[op];
					return one ? [one(script_src, overrides[op])] : [];
				}),
			);

		return { ...forms, render, renderAll } as unknown as HandlerResult<T, O>;
	}

	return { handler, op, chain };
}

if (import.meta.vitest) {
  const { describe, it } = import.meta.vitest;
  const assert: Chai.Assert = import.meta.vitest.assert;

	type Call = [method: string, args: unknown[]];

	/** A db that records each query call and resolves queries with `results` in order. */
	const fakeDb = (...results: unknown[][]) => {
		const calls: Call[] = [];
		const query: any = new Proxy({}, {
			get: (_, key: string) => key === "then"
				? (resolve: (rows: unknown[]) => void) => resolve(results.shift() ?? [])
				: (...args: unknown[]) => { calls.push([key, args]); return query; },
		});
		const arg = (method: string): any => calls.find(([m]) => m === method)?.[1][0];
		return { db: query as DrizzleD1Database, calls, arg };
	};

	type Route = (req: any) => Promise<Response>;

	/** A router that only records what was registered. */
	const fakeRouter = () => {
		const routes = new Map<string, Route>();
		const add = (method: string) => (path: string, route: Route) => {
			routes.set(`${method} ${path}`, route);
		};
		const router: any = { get: add("GET"), post: add("POST"), put: add("PUT"), delete: add("DELETE") };
		return { router, routes };
	};

	const request = (init: { id?: string; query?: object; body?: unknown } = {}): any => ({
		params: init.id === undefined ? {} : { id: init.id },
		query: init.query ?? {},
		json: async () => init.body,
	});

	const tables = async () => {
		const { sqliteTable, text, integer, blob, SQLiteSyncDialect } =
			await import("drizzle-orm/sqlite-core");
		const columns = () => ({
			id: blob("id", { mode: "buffer" }).primaryKey(),
			title: text("title").notNull(),
			qty: integer("qty"),
		});
		const items = sqliteTable("items", { ...columns(), deletedAt: integer("deleted_at") });
		const plain = sqliteTable("plain", columns());

		/** Byte parameters bound by a `where` condition. */
		const boundBytes = (where: any): number[][] =>
			new SQLiteSyncDialect().sqlToQuery(where).params
				.filter((p) => typeof p === "object" && p !== null)
				.map((p) => Array.from(new Uint8Array(p as Uint8Array)));

		return { items, plain, boundBytes };
	};

	/** Routes for every operation, backed by a fake db. */
	const setup = async (soft: boolean, ...results: unknown[][]) => {
		const t = await tables();
		const db = fakeDb(...results);
		const { router, routes } = fakeRouter();
		const { handler } = createHandlers({ getDb: () => db.db });
		const result = handler(router, "/items", {
			table: t.items, list: {}, create: {}, read: {}, update: {}, delete: { soft },
		});
		const call = (route: string, req = request()) => routes.get(route)!(req);
		return { ...t, ...db, routes, result, call };
	};

	const uuid = Uuid.randomv4();
	const bytes = () => Array.from(new Uint8Array(uuid.toBytes()));

  describe("createHandlers function", () => {
		it("Returns its helpers", () => {
			const { handler, op, chain } = createHandlers({ getDb: () => fakeDb().db });
			const options = { message: "hi" };

			assert.equal(typeof handler, "function");
			assert.equal(typeof chain, "function");
			assert.equal(op(options), options);
		});

		it("Runs before, main and after steps in order", async () => {
			const { chain } = createHandlers({ getDb: () => fakeDb().db });
			const order: string[] = [];
			const run = chain({
				before: [
					() => { order.push("first"); return { user: "ann" }; },
					(req: any) => { order.push(`second ${req.user}`); },
				],
				handler: () => { order.push("main"); return new Response("main"); },
				after: [
					() => { order.push("keep"); },
					() => new Response("replaced", { status: 202 }),
				],
			}, () => new Response("fallback"));

			const response = await run(request());

			assert.deepEqual(order, ["first", "second ann", "main", "keep"]);
			assert.equal(response.status, 202);
			assert.equal(await response.text(), "replaced");
		});

		it("Stops when a before step returns a Response", async () => {
			const { chain } = createHandlers({ getDb: () => fakeDb().db });
			let ran = false;
			const run = chain(
				{ before: [() => new Response("no", { status: 401 })] },
				() => { ran = true; return new Response("yes"); },
			);

			assert.equal((await run(request())).status, 401);
			assert.isFalse(ran);
		});

		it("Passes the request and extra arguments to getDb", async () => {
			const t = await tables();
			const seen: unknown[][] = [];
			const { router, routes } = fakeRouter();
			const { handler } = createHandlers<IRequest, [string]>({
				getDb: (req, env) => { seen.push([req, env]); return fakeDb().db; },
			});
			handler(router, "/items", {
				table: t.items, list: {}, create: null, read: null, update: null, delete: null,
			});
			const req = request();

			await (routes.get("GET /items") as any)(req, "env");

			assert.equal(seen[0]![0], req);
			assert.equal(seen[0]![1], "env");
		});
  });

  describe("handler function", () => {
		it("Registers a route for each operation", async () => {
			const { routes } = await setup(false);

			assert.deepEqual([...routes.keys()], [
				"GET /items", "POST /items", "GET /items/:id", "PUT /items/:id", "DELETE /items/:id",
			]);
		});

		it("Skips operations set to null", async () => {
			const t = await tables();
			const { router, routes } = fakeRouter();
			const { handler } = createHandlers({ getDb: () => fakeDb().db });
			const result = handler(router, "/items", {
				table: t.items, list: null, create: {}, read: null, update: null, delete: null,
			});

			assert.deepEqual([...routes.keys()], ["POST /items"]);
			assert.isNull(result.list);
			assert.isNull(result.render.list);
			assert.equal(result.renderAll("/form.js").children.length, 1);
		});

		it("Requires a deleted_at column for soft delete", async () => {
			const t = await tables();
			const { handler } = createHandlers({ getDb: () => fakeDb().db });

			assert.throws(() => handler(fakeRouter().router, "/plain", {
				table: t.plain, list: null, create: null, read: null, update: null, delete: { soft: true },
			}));
		});

		it("Renders a form for each operation", async () => {
			const { result } = await setup(false);
			const forms = result.renderAll("/form.js", { create: { href: "/other" } }).queryAll("form");

			assert.deepEqual(
				forms.map((f) => `${f.attributes.method} ${f.attributes.action}`),
				["GET /items", "POST /other", "GET /items/:id", "PUT /items/:id", "DELETE /items/:id"],
			);
			assert.deepEqual(
				result.render.update!("/form.js").queryAll("input").map((i) => i.attributes.name),
				["id", "title", "qty", undefined],
			);
		});

		it("Lists with a capped limit", async () => {
			const { call, arg } = await setup(false, [], [{ total: 0 }]);

			const response = await call("GET /items", request({ query: { limit: "500", offset: "5" } }));

			assert.equal(response.status, 200);
			assert.equal(arg("limit"), 100);
			assert.equal(arg("offset"), 5);
		});

		it("Creates a row with a byte id", async () => {
			const { call, arg } = await setup(false);

			const response = await call("POST /items", request({ body: { title: "Pen", qty: "2" } }));

			assert.equal(response.status, 201);
			assert.equal(arg("values").title, "Pen");
			assert.equal(new Uint8Array(arg("values").id).length, bytes().length);
		});

		it("Rejects a create body that is not an object", async () => {
			const { call, calls } = await setup(false);

			assert.equal((await call("POST /items")).status, 400);
			assert.equal(calls.length, 0);
		});

		it("Rejects a missing or invalid id before querying", async () => {
			const { call, calls } = await setup(false);

			for (const route of ["GET /items/:id", "PUT /items/:id", "DELETE /items/:id"]) {
				assert.equal((await call(route)).status, 400);
				assert.equal((await call(route, request({ id: "nope" }))).status, 400);
			}
			assert.equal(calls.length, 0);
		});

		it("Reads by the id bytes", async () => {
			const { call, arg, boundBytes } = await setup(false, [{ title: "Pen" }]);

			const response = await call("GET /items/:id", request({ id: uuid.toString() }));

			assert.equal(response.status, 200);
			assert.deepEqual(boundBytes(arg("where")), [bytes()]);
		});

		it("Updates by the id bytes without changing the id", async () => {
			const { call, arg, boundBytes } = await setup(false, [{ id: 1 }]);
			const req = request({ id: uuid.toString(), body: { title: "New", id: "other" } });

			const response = await call("PUT /items/:id", req);

			assert.equal(response.status, 200);
			assert.equal(arg("set").title, "New");
			assert.isUndefined(arg("set").id);
			assert.deepEqual(boundBytes(arg("where")), [bytes()]);
		});

		it("Rejects an update with no fields", async () => {
			const { call, calls } = await setup(false);

			const response = await call("PUT /items/:id", request({ id: uuid.toString(), body: {} }));

			assert.equal(response.status, 400);
			assert.equal(calls.length, 0);
		});

		it("Returns 404 when no row matches", async () => {
			const { call } = await setup(false);
			const id = uuid.toString();

			assert.equal((await call("GET /items/:id", request({ id }))).status, 404);
			assert.equal((await call("PUT /items/:id", request({ id, body: { title: "x" } }))).status, 404);
			assert.equal((await call("DELETE /items/:id", request({ id }))).status, 404);
		});

		it("Hard deletes by the id bytes", async () => {
			const { call, arg, boundBytes } = await setup(false, [{ id: 1 }]);

			const response = await call("DELETE /items/:id", request({ id: uuid.toString() }));

			assert.equal(response.status, 200);
			assert.isDefined(arg("delete"));
			assert.isUndefined(arg("update"));
			assert.deepEqual(boundBytes(arg("where")), [bytes()]);
		});

		it("Soft deletes by setting deleted_at", async () => {
			const { call, arg, boundBytes } = await setup(true, [{ id: 1 }]);

			const response = await call("DELETE /items/:id", request({ id: uuid.toString() }));

			assert.equal(response.status, 200);
			assert.isUndefined(arg("delete"));
			assert.equal(typeof arg("set").deletedAt, "number");
			assert.deepEqual(boundBytes(arg("where")), [bytes()]);
		});
  });
}

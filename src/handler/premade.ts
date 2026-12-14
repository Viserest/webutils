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

import { sql } from "drizzle-orm";
import * as s from "drizzle-orm/sqlite-core";
import type { AutoRouterType } from "itty-router";

function timestamps() {
  return {
    createdAt: s.integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
    accessedAt: s.integer("accessed_at", { mode: "timestamp" }),
    updatedAt: s.integer("updated_at", { mode: "timestamp" }),
    deletedAt: s.integer("deleted_at", { mode: "timestamp" }),
  };
}

type EnumLike = Record<string, string | number>;

interface TableOption {
  name: string,
  extraFields: Record<string, s.AnySQLiteColumn>,
  extraChecks: (t: s.SQLiteTable) => (s.AnySQLiteCheck)[],
}

export function premadeUserSession<Role extends EnumLike>(
  router: AutoRouterType,
  handler: (),
  role: Role,
  usersTableOptions: TableOption & {
    uniqueId: string,
    uniqueLowercase: boolean,
  },
  sessionsTableOptions: TableOption,
) {
  // Enum can equal string but it should only be numbers for this case.
  const roleIds = Object.values(role).filter(
    (value): value is number => typeof value === "number",
  );

  // Create users table, but it can be named anything
  const uniqueIdColumn = usersTableOptions.uniqueId;
  const usersTable = s.sqliteTable(
    usersTableOptions.name,
    {
      // ids
      id: s.blob("id", { mode: "buffer" })
        .primaryKey(),

      // details
      [uniqueIdColumn]: s.text(uniqueIdColumn).notNull(),
      password: s.text("password").notNull(),
      role: s.integer("role").$type<Role>().notNull(),

      ...usersTableOptions.extraFields,
      ...timestamps(),
    },
    (t) => [
      // indexes
      s.uniqueIndex(`${usersTableOptions.name}_${uniqueIdColumn}_unique`)
        .on(t[uniqueIdColumn])
        .where(sql`${t.deletedAt} IS NULL`),
      // length check
      s.check(usersTableOptions.name + "_id_length", sql`length(${t.id}) = 16`),
      // insert check
      s.check(usersTableOptions.name + "_role_check",
        sql`${t.role} IN (${sql.raw(roleIds.join(", "))})`),

      ...(usersTableOptions.uniqueLowercase
        ? [
            s.check(
              `${usersTableOptions.name}_${uniqueIdColumn}_lowercase`,
              sql`${t[uniqueIdColumn]} = lower(${t[uniqueIdColumn]})`,
            ),
          ]
        : []),
      ...usersTableOptions.extraChecks(t),
    ],
  );

  // TODO: Option for modifying this handler.
  const usersHandler = handler(router, "/users", {
	  table: usersTable,
	  list: {
	  	before: [setUser, adminOnly],
	  	message: "Found users",
	  },
	  // register is an alias of create
	  create: null,
	  read: {
	  	before: [setUser, adminOnly],
	  	message: "Found user",
	  },
	  update: {
	  	before: [setUser, adminOnly],
	  	fields: ["name", "email", "role"],
	  	message: "Updated user",
	  },
	  delete: {
	  	before: [setUser, adminOnly],
	  	soft: true,
	  	message: "Deleted user",
	  },
  });
  // create
  export const registerForm = defineForm({
	  href: "/users/register",
	  method: "POST",
	  fields: {
	  	name: [(i) => i.trim()],
	  	phone: [(i) => i.trim()],
	  	email: [
	  		(i) => i.trim().toLowerCase(),
	  		(i) => isEmail(i) ? true : reply("Invalid email", 400),
	  	],
	  	password: [
	  		(i) => new TextEncoder().encode(i).byteLength > 1024 ? true : reply("Password is too long", 400),
	  		async (i) => await hashPassword(i),
	  	],
	  },
  });
  usersHandler.forms.create = registerForm;
  router.post(registerForm.href, setDb(), async (req, env, ctx) => {
  	const result = await registerForm.parseRequest(req);
  	if (!result.d.ok) return result.d.error;

  	const { name, phone, email, password } = result.d.value;

  	// Requires a UNIQUE constraint/index on users.email.
  	const inserted = await req.db
  		.insert(usersTable)
  		.values({
  			id: Buffer.from(Uuid.randomv4().toBytes()),
  			name,
  			phone,
  			email,
        password,
        // TODO: Option for user role on register
  			role: schema.Role.User,
  		})
  		.onConflictDoNothing()
  		.returning({ id: schema.users.id })
  		.get();
  	if (!inserted) return reply("Email is already registered", 409);

  	return reply("Registered", 201, {
  		location: "/account/login",
  	});
  });

  // Create sessions table, but it can be named anything
  const userIdColumn = usersTableOptions.name;
  const sessionsTable = s.sqliteTable(
  	sessionsTableOptions.name,
  	{
  		// ids
  		id: s.blob("id", { mode: "buffer" })
  			.primaryKey(),
  		[`${userIdColumn}Id`]: s.blob(userIdColumn + "_id", { mode: "buffer" })
  			.notNull()
  			.references(() => usersTable.id, { onDelete: "cascade" }),
  		ipAddress: s.text("ip_addr"),

  		// timestamps
  		createdAt: s.integer("created_at", { mode: "timestamp" })
  			.notNull()
  			.default(sql`(unixepoch())`),
  		expiresAt: s.integer("expires_at", { mode: "timestamp" })
  			.notNull(),
  	},
  	(t) => [
  		// indexes
  		s.index(`${sessionsTableOptions.name}_${userIdColumn}_id_idx`).on(t.adminId),
  		s.index(sessionsTableOptions.name + "_expires_at_idx").on(t.expiresAt),
  		// length check
  		s.check(sessionsTableOptions.name + "_id_length", sql`length(${t.id}) = 16`),
  		s.check(`${sessionsTableOptions.name}_${userIdColumn}_id_length`, sql`length(${t.adminId}) = 16`),
   	],
  );

  const sessionsHandler = handler(router, "/sessions", {
	  table: schema.sessions,
	  list: {
	  	before: [setUser, adminOnly],
	  	message: "Found sessions",
	  },
	  // login is an alias of create
	  create: null,
	  read: {
	  	before: [setUser, adminOnly],
	  	message: "Found session",
	  },
	  update: null,
	  delete: {
	  	before: [setUser, adminOnly],
	  	soft: false,
	  	message: "Deleted session",
	  },
  });
  // create
  export const loginForm = defineForm({
	  href: "/users/login",
	  method: "POST",
	  fields: {
	  	email: [
	  		(i) => i.trim().toLowerCase(),
	  		(i) => isEmail(i) ? true : reply("Invalid email", 400),
	  	],
	  	password: [
	  		(i) => new TextEncoder().encode(i).byteLength > 1024 ? true : reply("Password is too long", 400),
	  	],
	  },
  });
  sessionsHandler.forms.create = loginForm;
  router.post<RequestDb>(loginForm.href, setDb, async (req, env, ctx) => {
  	const result2 = await loginForm.parseRequest(req);
  	if (!result2.d.ok) return result2.d.error;

  	const { email, password } = result2.d.value;

  	// get user
  	const user = await req.db
  		.select({ ...d.getTableColumns(schema.users) })
  		.from(schema.users)
  		.where(d.and(
  			d.eq(schema.users.email, email),
  			d.isNull(schema.users.deletedAt),
  		))
  		.limit(1)
  		.get();
  	if (!user) return reply("Invalid email or password", 401);

  	const DUMMY_HASH = await hashPassword("dummy-password-for-timing");

  	const result = await verifyPassword(password, user?.password ?? DUMMY_HASH);
  	if (!user?.password || !result) return reply("Invalid email or password", 401);

  	// create session
  	const session = await req.db
  		.insert(schema.sessions)
  		.values({
  			id: Buffer.from(Uuid.randomv4().toBytes()),
  			userId: user.id,
  			expiresAt: new Date(Date.now() + X_OPTIONS.SESSION_COOKIE_EXPIRE * 1000),
  		})
  		.returning()
  		.get();

  	const res = reply("Logging in...", 200, {
  		location: "/account/dashboard",
  	});
  	res.headers.append("Set-Cookie",
  		X_OPTIONS.SESSION_COOKIE_NAME + "=" +
  		Uuid.fromBytes(session.id).toString() +
  		"; Path=/; HttpOnly; Secure; SameSite=Lax");
  	return res;
  });

  return {
    users: [usersTable, usersHandler],
    sessions: [sessionsTable, sessionsHandler],
  };
}

export function premadeFile(fileTableOptions: TableOption) {
  const filesTable = s.sqliteTable(
  	fileTableOptions.name,
    {
      // ids
      id: s.blob("id", { mode: "buffer" }).primaryKey(),
      // details
      size: s.integer("size").notNull(),
      hash: s.text("hash").notNull(),

      ...fileTableOptions.extraFields,
      ...timestamps(),
  	},
    (t) => [
  		// indexes
      s.uniqueIndex(`${fileTableOptions.name}_hash_idx`).on(t.hash),
  		// length check
      s.check(`${fileTableOptions.name}_id_length`, sql`length(${t.id}) = 16`),
  		// insert check
      s.check(`${fileTableOptions.name}_size_check`, sql`${t.size} >= 0`),
  		// TODO: validate hash length
  	],
  );

  // TODO: Option for modifying this handler.
  export const filesHandler = handler(router, "/files", {
  	table: schema.files,
  	list: {
  		before: [setUser, adminOnly],
  		message: "Found files",
  	},
  	create: {
  		before: [setUser, adminOnly],
      handler: async (req, env, ctx) => {
  			// Content type
  			const contentTypeHeader = req.headers.get("content-type");
  			const contentType = contentTypeHeader?.split(";", 1)[0].trim().toLowerCase();

        // TODO: Option for content-type mime-type restriction.
  			if (!contentType || !/^image\/[a-z0-9.+-]+$/.test(contentType)) {
  				return reply("Content-Type must be an image MIME type", 415);
  			}

  			// Content length
  			const lengthHeader = req.headers.get("content-length");
  			if (!lengthHeader || !/^\d+$/.test(lengthHeader)) {
  				return reply("A valid Content-Length header is required", 400);
  			}

        const expectedSize = Number(lengthHeader);
        // TODO: Option for max size.
  			const maxSize = 4 * 1024 * 1024;

  			if (!Number.isSafeInteger(expectedSize)) {
  				return reply("Invalid Content-Length", 400);
  			}
  			if (expectedSize === 0) {
  				return reply("File must not be empty", 400);
  			}
  			if (expectedSize >= maxSize) {
  				return reply("File must be less than 4 MB", 413);
  			}
  			if (!req.body) {
  				return reply("Request body is required", 400);
  			}

  			// Read with a limit so a body larger than the declared size can't consume
  			// unbounded memory.
  			const reader = req.body.getReader();
  			const chunks: Uint8Array[] = [];
  			let size = 0;

  			try {
  				while (true) {
  					const { done, value } = await reader.read();
  					if (done) break;
  					if (!value) continue;

  					size += value.byteLength;
  					if (size >= maxSize) {
  						await reader.cancel();
  						return reply("File must be less than 4 MB", 413);
  					}
  					if (size > expectedSize) {
  						await reader.cancel();
  						return reply("Content-Length does not match the request body", 400);
  					}

  					chunks.push(value);
  				}
  			} finally {
  				reader.releaseLock();
  			}

  			if (size === 0) {
  				return reply("File must not be empty", 400);
  			}
  			if (size !== expectedSize) {
  				return reply("Content-Length does not match the request body", 400);
  			}

  			const bytes = new Uint8Array(size);
  			let offset = 0;
  			for (const chunk of chunks) {
  				bytes.set(chunk, offset);
  				offset += chunk.byteLength;
  			}

  			// hash
  			const digest = await crypto.subtle.digest("SHA-256", bytes);
  			const hash = Array.from(new Uint8Array(digest), byte =>
  				byte.toString(16).padStart(2, "0"),
        ).join("");

        // TODO: Option for running extra functions in premade handler.
        // Scope isnt a default field, so this would be a custom function:

  			// scope, can be null
  			const scope = Array.isArray(req.query["scope"])
  				? req.query["scope"].join(" ")
  				: req.query["scope"];

  			// add to r2 bucket
  			const id = Uuid.randomv4();
  			await env.IMAGES.put(id.toString(), bytes, {
  				httpMetadata: { contentType },
  			});

  			// add to d1 table
  			const result = await req.db
  				.insert(filesTable)
  				.values({
  					id: id.toBytes(),
  					userId: req.user.id,
  					size,
  					hash,
  					scope,
  				})
  				.run();
  			if (!result.success) return reply("Error uploading file", 500);

  			return reply("Uploaded file", 201);
  		},
  	},
  	read: {
  		before: [setUser, adminOnly],
  		message: "Found file",
  	},
  	update: null,
  	delete: {
  		before: [setUser, adminOnly],
  		handler: async (req, env, ctx) => {
  			if (!checkRole(req.user, schema.Role.Admin)) {
  				return reply("Unauthorized", 403);
  			}

  			let idFile = Uuid.fromString(req.params["id"]);
  			if (!idFile.d.ok) return reply("Invalid required param, id", 400);

  			// delete from r2
  			await env.IMAGES.delete(idFile.d.value.toString());

  			// delete from d1
  			const result = await req.db
  				.delete(filesTable)
  				.where(d.eq(
  					filesTable.id,
  					Buffer.from(idFile.d.value.toBytes()),
  				))
  				.run();
  			if (!result.success) return reply("Error deleting file", 500);

  			return reply("Deleted file", 200);
  		},
  	},
  });

  return [filesTable, filesHandler];
}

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

type EnumLike = Record<string, string | number>;

export function createUserTables<Role extends EnumLike>(
  users_table: {
    name: string,
    unique_id: string,
    unique_lowercase: boolean,
  },
  sessions_table: {
    name: string,
  },
  role: Role,
) {
  // Enum can equal string but it should only be numbers for this case.
  const roleIds = Object.values(role).filter(
    (value): value is number => typeof value === "number",
  );

  // Create users table, but it can be named anything
  const uniqueIdColumn = users_table.unique_id;
  const users = s.sqliteTable(
    users_table.name,
    {
      // ids
      id: s.blob("id", { mode: "buffer" })
        .primaryKey(),

      // details
      [uniqueIdColumn]: s.text(uniqueIdColumn).notNull(),
      password: s.text("password").notNull(),
      role: s.integer("role").$type<Role>().notNull(),

      // timestamps
      createdAt: s.integer("created_at", { mode: "timestamp" })
        .notNull()
        .default(sql`(unixepoch())`),
      accessedAt: s.integer("accessed_at", { mode: "timestamp" }),
      updatedAt: s.integer("updated_at", { mode: "timestamp" }),
      deletedAt: s.integer("deleted_at", { mode: "timestamp" }),
    },
    (t) => [
      // indexes
      s.uniqueIndex(`${users_table.name}_${uniqueIdColumn}_unique`)
        .on(t.email)
        .where(sql`${t.deletedAt} IS NULL`),
      // length check
      s.check(users_table.name + "_id_length", sql`length(${t.id}) = 16`),
      // insert check
      s.check(users_table.name + "_role_check",
        sql`${t.role} IN (${sql.raw(roleIds.join(", "))})`),

      ...(users_table.unique_lowercase
        ? [
            s.check(
              `${users_table.name}_${uniqueIdColumn}_lowercase`,
              sql`${t[uniqueIdColumn]} = lower(${t[uniqueIdColumn]})`,
            ),
          ]
        : []),
    ],
  );

  // Create sessions table, but it can be named anything
  const userIdColumn = users_table.name;
  const sessions = s.sqliteTable(
  	sessions_table.name,
  	{
  		// ids
  		id: s.blob("id", { mode: "buffer" })
  			.primaryKey(),
  		[`${userIdColumn}Id`]: s.blob(userIdColumn + "_id", { mode: "buffer" })
  			.notNull()
  			.references(() => users.id, { onDelete: "cascade" }),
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
  		s.index(`${sessions_table.name}_${userIdColumn}_id_idx`).on(t.adminId),
  		s.index(sessions_table.name + "_expires_at_idx").on(t.expiresAt),
  		// length check
  		s.check(sessions_table.name + "_id_length", sql`length(${t.id}) = 16`),
  		s.check(`${sessions_table.name}_${userIdColumn}_id_length`, sql`length(${t.adminId}) = 16`),
  	],
  );

  return [users, sessions];
}

export function createFileTable(
  file_table: {
    name: string,
    extra_fields: Record<string, s.SQLiteColumnBuilderBase>,
  }
) {
  return s.sqliteTable(
  	file_table.name,
    {
      // ids
      id: s.blob("id", { mode: "buffer" }).primaryKey(),
      // details
      size: s.integer("size").notNull(),
      hash: s.text("hash").notNull(),

  		// timestamps
  		createdAt: s.integer("created_at", { mode: "timestamp" })
  			.notNull()
  			.default(sql`(unixepoch())`),
  		accessedAt: s.integer("accessed_at", { mode: "timestamp" }),
  		updatedAt: s.integer("updated_at", { mode: "timestamp" }),
  		deletedAt: s.integer("deleted_at", { mode: "timestamp" }),

      ...file_table.extra_fields,
  	},
    (t) => [
  		// indexes
      s.uniqueIndex(`${file_table.name}_hash_idx`).on(t.hash),
  		// length check
      s.check(`${file_table.name}_id_length`, sql`length(${t.id}) = 16`),
  		// insert check
      s.check(`${file_table.name}_size_check`, sql`${t.size} >= 0`),
  		// TODO: validate hash length
  	],
  );
}

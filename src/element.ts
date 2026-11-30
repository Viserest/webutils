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

import { escape } from "./utils";

export type Node = Element | string | number;

declare const NAMES: unique symbol;

/** Tags whose `name` attribute counts as a form input. */
export type Control = "input" | "select" | "textarea" | "button";

/** A plain `string` is unknown at compile time, so it satisfies nothing. */
type Literal<N> = string extends N ? never : N;

/** Input name an element gets from its own attributes. */
export type AttributeName<Tag extends string, A> =
	Tag extends Control
		? A extends { readonly name: infer N extends string } ? Literal<N> : never
		: never;

type NodeName<C> = C extends Element<string, infer N> ? Literal<N> : never;

/**
 * Input names guaranteed to be in a list of children. Spread arrays of
 * unknown length may be empty, so they add nothing.
 */
export type ChildNames<C extends readonly unknown[], Found = never> =
	C extends readonly [infer Head, ...infer Rest]
		? ChildNames<Rest, Found | NodeName<Head>>
		: C extends readonly [...infer Rest, infer Last]
			? ChildNames<Rest, Found | NodeName<Last>>
			: Found & string;

/** Intersect with a `children` parameter to demand input names. */
export type RequireNames<Required extends string, C extends readonly unknown[]> =
	[Exclude<Required, ChildNames<C>>] extends [never]
		? unknown
		: { missingInputNames: Exclude<Required, ChildNames<C>> };

export class Element<Tag extends string = string, Names extends string = string> {
	/** Type only: input names at or below this element. Emits no JavaScript. */
	declare readonly [NAMES]?: Names;

	public readonly name: Tag;
	public readonly attributes: Readonly<Record<string, string>>;
	public readonly children: readonly Node[];

	public constructor(name: Tag) {
		this.name = name;
		this.attributes = {};
		this.children = [];
	}

	/**
	 * Append to attributes. Values are joined with a space, except `name`,
	 * which can only be set once because changing it would invalidate `Names`.
	 */
	public attributeAppend<const A extends Record<string, string>>(
		entries: A,
	): Element<Tag, Literal<Names> | AttributeName<Tag, A>> {
		if (entries.name !== undefined && this.attributes.name !== undefined) {
			throw new Error(`Attribute "name" is already set on <${this.name}>`);
		}
		const attributes = this.attributes as Record<string, string>;
		for (const [key, value] of Object.entries(entries)) {
			if (attributes[key]) {
				attributes[key] = attributes[key] + " " + value;
			}
			else {
				attributes[key] = value;
			}
		}
		return this as Element<Tag, any>;
	}

	/**  Append to children */
	public childrenAppend<C extends Node[]>(
		...children: C
	): Element<Tag, Literal<Names> | ChildNames<C>> {
		(this.children as Node[]).push(...children);
		return this as Element<Tag, any>;
	}

	/**  Query for a certain tag */
	public queryAll(name: string): Element[] {
		const found: Element[] = [];
		for (const child of this.children) {
			// Only search elements
			if (child instanceof Element) {
				// If child has tag name then add to found list
				if (child.name === name) found.push(child);
				// Search all of its children too
				const found_inner = child.queryAll(name);
				if (found_inner != null) found.push(...found_inner);
			}
		}
		return found;
  }

  /**  Get as string */
	public toString(): string {
		const attributes = Object.entries(this.attributes)
			.map(([key, value]) => ` ${key}="${escape(value)}"`)
			.join("");
		// Browsers don't decode entities inside <script> and <style>.
		const raw = /^(script|style)$/i.test(this.name);
		const children = this.children.map((child) => {
			if (child instanceof Element) return child.toString();
			const text = String(child);
			if (!raw) return escape(text);
			if (text.toLowerCase().includes(`</${this.name.toLowerCase()}`)) {
				throw new Error(`Unsafe content in <${this.name}>`);
			}
			return text;
		}).join("");
		return `<${this.name}${attributes}>${children}</${this.name}>`;
	}
}

/**
 * Short hand for Element creation:
 * ```typescript
 * new Element(tag: string)
 *   .attributeAppend({ ...attributes })
 *   .childrenAppend(...children);
 * ```
 *
 * @param name Element tag name
 * @param attributes Key/Value pairs for attributes
 * @param children List of children
 * @returns Element created, typed with its tag and input names
 */
export function tag<
	const Tag extends string,
	const A extends Record<string, string> = {},
	C extends Node[] = [],
>(
	name: Tag,
	attributes?: A,
	...children: C
): Element<Tag, AttributeName<Tag, A> | ChildNames<C>> {
	const result = new Element(name);
	if (attributes) result.attributeAppend(attributes);
	result.childrenAppend(...children);
	return result as Element<Tag, any>;
}

/**
 * Builds a HTML table using an Array of items. The callback
 * is called on each item to produce the row as an Element.
 *
 * @param thead Array of element for the column names
 * @param callback Each item's row in the table
 * @param table Array of items the table is built on
 * @returns Table HTML Element
 */
export function table<T, H extends Element[]>(
	thead: [...H],
	callback: (value: T) => Element,
	items: T[],
): Element<"table", ChildNames<H>> {
	const result = tag("table", {},
		tag("thead", {}, ...thead),
		tag("tbody", {},
			...items.map((a) => callback(a)),
		),
	);
	// Only header names are guaranteed: `items` may be empty.
	return result as Element<"table", any>;
}

if (import.meta.vitest) {
  const { describe, it } = import.meta.vitest;
  const assert: Chai.Assert = import.meta.vitest.assert;

  describe("Using element class", () => {
    it("Simple building", () => {
      const s = new Element("div")
        .attributeAppend({ "id": "test", "class": "test" })
        .childrenAppend(tag("p"), tag("p"), tag("p"))
        .childrenAppend(tag("a"), tag("a"));

      assert.equal(s.name, "div");
      assert.equal(s.attributes.id, "test");
      assert.equal(s.attributes.class, "test");
      assert.equal(s.attributes.style, undefined);
      assert.equal(s.attributes.value, undefined);
      assert.equal(s.children.filter((a) => a instanceof Element && a.name === "p").length, 3);
      assert.equal(s.children.filter((a) => a instanceof Element && a.name === "a").length, 2);
    });
  });

  describe("Using tag function", () => {
    it("Simple building", () => {
      const s = tag("div", {
        "id": "test",
        "class": "test",
      },
        tag("p"), tag("p"), tag("p"),
        tag("a"), tag("a"),
      );

      assert.equal(s.name, "div");
      assert.equal(s.attributes.id, "test");
      assert.equal(s.attributes.class, "test");
      assert.isUndefined(s.attributes.style);
      assert.isUndefined(s.attributes.value);
      assert.equal(s.children.filter((a) => a instanceof Element && a.name === "p").length, 3);
      assert.equal(s.children.filter((a) => a instanceof Element && a.name === "a").length, 2);
    });
  });

  describe("Input name tracking", () => {
    // Type checks only: each line compiles only if the names are tracked.
    type Has<E, N extends string> = E extends Element<string, infer Names>
      ? [Names] extends [N] ? [N] extends [Names] ? true : false : false
      : false;
    const check = <T extends true>() => {};

    it("Collects names from controls and their parents", () => {
      const s = tag("div", {},
        tag("label", {}, tag("input", { name: "email" })),
        tag("select", { name: "role" }),
        tag("div", { name: "ignored" }),
      );
      check<Has<typeof s, "email" | "role">>();
      assert.equal(s.queryAll("input").length, 1);
    });

    it("Tracks names added by the append methods", () => {
      const s = new Element("div")
        .childrenAppend(new Element("input").attributeAppend({ name: "a" }))
        .childrenAppend(tag("textarea", { name: "b" }));
      check<Has<typeof s, "a" | "b">>();
      assert.equal(s.children.length, 2);
    });

    it("Does not allow an input name to change", () => {
      const s = tag("input", { name: "a" });
      assert.throws(() => s.attributeAppend({ name: "b" }));
      assert.equal(s.attributes.name, "a");
    });

    it("Ignores spread arrays, which may be empty", () => {
      const list = [tag("input", { name: "a" })];
      const s = tag("div", {}, ...list, tag("input", { name: "b" }));
      check<Has<typeof s, "b">>();
      assert.equal(s.children.length, 2);
    });
  });

  describe("Using table function", () => {
    it("Simple building", () => {
      const s = table([
        tag("th", {}, "Name"),
        tag("th", {}, "Price"),
        tag("th", {}, "Quantity"),
      ],
        (v) => tag("tr", {},
          tag("td", {}, v[0]),
          tag("td", {}, v[1]),
          tag("td", {}, v[2]),
        ),
        [
          ["Gumball",     19.99,  3],
          ["Pizza Slice", 9.00,  1],
          ["Water",       55.99,  5],
          ["Coke Cola",   10.99, 10],
          ["Battery",     12.00,  8],
          ["Oak Table",   100.00,  1],
        ],
      );

      // Check table
      assert.equal(s.name, "table");
      assert.equal(s.children.length, 2);

      // Check sections and their child counts.
      const sections = [
        [0, "thead", 3],
        [1, "tbody", 6],
      ] as const;

      for (const [i, name, length] of sections) {
        const section = s.children[i];

        assert.instanceOf(section, Element);
        assert.equal(section.name, name);
        assert.equal(section.children.length, length);
      }

      // Check the three header cells.
      const thead = s.children[0];
      assert.instanceOf(thead, Element);

      for (let i = 0; i < 3; i++) {
        const cell: Node = thead.children[i];

        assert.instanceOf(cell, Element);
        assert.equal(cell.name, "th");
      }

      // Check the six rows and their three cells each.
      const tbody = s.children[1];
      assert.instanceOf(tbody, Element);

      for (let i = 0; i < 6; i++) {
        const row: Node = tbody.children[i];

        assert.instanceOf(row, Element);
        assert.equal(row.name, "tr");
        assert.equal(row.children.length, 3);

        for (let j = 0; j < 3; j++) {
          const cell: Node = row.children[j];

          assert.instanceOf(cell, Element);
          assert.equal(cell.name, "td");
        }
      }
    });
  });
}

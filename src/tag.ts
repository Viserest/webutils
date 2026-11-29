
export type Node = Element | string | number;

export class Element {
	public name: string;
	public attributes: Record<string, string>;
  public children: Node[];

	public constructor(name: string) {
		this.name = name;
		this.attributes = {};
		this.children = [];
		return this;
  }

	/** Append to attributes */
	public attributeAppend(entries: Record<string, string>): Element {
		for (const [key, value] of Object.entries(entries)) {
			if (this.attributes[key]) {
				this.attributes[key] = this.attributes[key] + " " + value;
			}
			else {
				this.attributes[key] = value;
			}
		}
		return this;
  }

	/** Append to children */
	public childrenAppend(...children: Node[]): Element {
		this.children.push(...children);
		return this;
  }

	/** Query for a certain tag */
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

	/** Get as string */
	public toString(): string {
    const attributes = Object.entries(this.attributes)
      .map(([key, value]) => ` ${key}="${value}"`)
      .join("");
    const children = this.children.map(String).join("");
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
 * @returns Element created
 */
export function tag(name: string, attributes?: Record<string, string>, ...children: Node[]): Element {
	let result = new Element(name);
	if (attributes) result.attributeAppend(attributes);
	result.childrenAppend(...children);
	return result;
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
export function table<T>(thead: Element[], callback: (value: T) => Element, items: T[]): Element {
	return tag("table", {},
		tag("thead", {}, ...thead),
		tag("tbody", {},
			...items.map((a) => callback(a)),
		),
	);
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

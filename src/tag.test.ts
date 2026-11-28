
import { describe, assert, it } from "vitest";
import { Element, tag, table } from "./tag.ts";

describe("Using element class", () => {
  it("Simple building", () => {
    const s = new Element("div")
      .attributeAppend({ "id": "test", "class": "test" })
      .childrenAppend(tag("p"), tag("p"), tag("p"))
      .childrenAppend(tag("a"), tag("a"));

    assert(s.name === "div");
    assert(s.attributes.id === "test");
    assert(s.attributes.class === "test");
    assert(s.attributes.style === null);
    assert(s.attributes.value === null);
    assert(s.children.filter((a) => a instanceof Element && a.name === "p").length === 3);
    assert(s.children.filter((a) => a instanceof Element && a.name === "a").length === 2);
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

    assert(s.name === "div");
    assert(s.attributes.id === "test");
    assert(s.attributes.class === "test");
    assert(s.attributes.style === null);
    assert(s.attributes.value === null);
    assert(s.children.filter((a) => a instanceof Element && a.name === "p").length === 3);
    assert(s.children.filter((a) => a instanceof Element && a.name === "a").length === 2);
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
    assert(s.name === "table");
    assert(s.children.length === 2);

    // Check sections and their child counts.
    const sections = [
      [0, "thead", 3],
      [1, "tbody", 6],
    ] as const;

    for (const [i, name, length] of sections) {
      const section = s.children[i];

      assert(section instanceof Element);
      assert(section.name === name);
      assert(section.children.length === length);
    }

    // Check the three header cells.
    const thead = s.children[0];
    assert(thead instanceof Element);

    for (let i = 0; i < 3; i++) {
      const cell = thead.children[i];

      assert(cell instanceof Element);
      assert(cell.name === "th");
    }

    // Check the six rows and their three cells each.
    const tbody = s.children[1];
    assert(tbody instanceof Element);

    for (let i = 0; i < 6; i++) {
      const row = tbody.children[i];

      assert(row instanceof Element);
      assert(row.name === "tr");
      assert(row.children.length === 3);

      for (let j = 0; j < 3; j++) {
        const cell = row.children[j];

        assert(cell instanceof Element);
        assert(cell.name === "td");
      }
    }
  });
});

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

import { Err, Ok, type Result } from "./result";

// TASK(20261129-043532): Add more uuid variants.
export class Uuid {
  public readonly value: Uint8Array<ArrayBuffer>;

  public static readonly NIL = new Uuid(new Uint8Array(16));
  public static readonly MAX = new Uuid(new Uint8Array(16).fill(0xff));

  /** Value MUST be 16 bytes long because this function doesn't check length. */
  private constructor(value: Uint8Array) {
    this.value = new Uint8Array(value);
  }

  /** Generates a random uuid with version code and RFC 4122 variant. */
  public static randomv4(): Uuid {
    const bytes = crypto.getRandomValues(new Uint8Array(16));

    // Uuid version 4
    bytes[6] = (bytes[6]! & 0x0f) | 0x40;

    // RFC 4122 variant
    bytes[8] = (bytes[8]! & 0x3f) | 0x80;

    return new Uuid(bytes);
  }

  /** Make a uuid from bytes. The value must be 16 bytes long. */
  public static fromBytes(value: Uint8Array): Result<Uuid> {
    if (value.length !== 16) {
      return Err("Uuid must contain exactly 16 bytes");
    }

    return Ok(new Uuid(value));
  }

  /** Make a uuid from string of hex separated by hyphens. Excluding all hyphens, the value must be 32 bytes long. */
  public static fromString(value: string): Result<Uuid> {
    const hex = value.replaceAll("-", "");

    if (!/^[0-9a-fA-F]{32}$/.test(hex)) {
      return Err(`Invalid Uuid string: ${value}`);
    }

    return Uuid.fromHex(hex);
  }

  /** Make a uuid from string of hex. The value must be 32 bytes long. */
  public static fromHex(value: string): Result<Uuid> {
    if (!/^[0-9a-fA-F]{32}$/.test(value)) {
      return Err("Uuid hex must contain exactly 32 hexadecimal characters");
		}

		const bytes = new Uint8Array(16);
    for (let i = 0; i < 16; i++) {
      bytes[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
    }

    return Ok(new Uuid(bytes));
  }

  /** Return uuid as byte array. */
  public toBytes(): Uint8Array {
    return Uint8Array.from(this.value);
  }

  /** Return uuid as string with hyphens. */
  public toString(): string {
    const hex = this.toHex();

    return [
      hex.slice(0, 8),
      hex.slice(8, 12),
      hex.slice(12, 16),
      hex.slice(16, 20),
      hex.slice(20, 32)
    ].join("-");
  }

  /** Return uuid as string without hyphens. */
	public toHex(): string {
		return Array.from(this.value, b => b.toString(16).padStart(2, "0")).join("");
  }
}

if (import.meta.vitest) {
  const { describe, it } = import.meta.vitest;
  const assert: Chai.Assert = import.meta.vitest.assert;

  describe("Premade", () => {
    it("Binary or Stringify", () => {
      assert.deepEqual(Uuid.NIL.toBytes(),  new Uint8Array(16).fill(0x00));
      assert.equal(Uuid.NIL.toHex(),        "00000000000000000000000000000000");
      assert.equal(Uuid.NIL.toString(),     "00000000-0000-0000-0000-000000000000");

      assert.deepEqual(Uuid.MAX.toBytes(),  new Uint8Array(16).fill(0xff));
      assert.equal(Uuid.MAX.toHex(),        "ffffffffffffffffffffffffffffffff");
      assert.equal(Uuid.MAX.toString(),     "ffffffff-ffff-ffff-ffff-ffffffffffff");
    });

    it("Parse", () => {
      const a = Uuid.fromBytes(new Uint8Array(16));
      assert.isTrue(a.d.ok);
      assert.deepEqual(a.d.value, Uuid.NIL);
      const b = Uuid.fromHex("00000000000000000000000000000000");
      assert.isTrue(b.d.ok);
      assert.deepEqual(b.d.value, Uuid.NIL);
      const c = Uuid.fromString("00000000-0000-0000-0000-000000000000");
      assert.isTrue(c.d.ok);
      assert.deepEqual(c.d.value, Uuid.NIL);

      const d = Uuid.fromBytes(new Uint8Array(16).fill(0xff));
      assert.isTrue(d.d.ok);
      assert.deepEqual(d.d.value, Uuid.MAX);
      const e = Uuid.fromHex("ffffffffffffffffffffffffffffffff");
      assert.isTrue(e.d.ok);
      assert.deepEqual(e.d.value, Uuid.MAX);
      const f = Uuid.fromString("ffffffff-ffff-ffff-ffff-ffffffffffff");
      assert.isTrue(f.d.ok);
      assert.deepEqual(f.d.value, Uuid.MAX);
    });
  });

  describe("Version creation", () => {
    it("Version 4", () => {
      const a = Uuid.randomv4();
      assert.equal(a.toBytes().length,   16);
      assert.equal(a.toHex().length,     32);
      assert.equal(a.toString().length,  36);
    });
  });
}

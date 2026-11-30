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

//
// Result
//

export type ResultValue<T, E> =
  | { ok: true; value: T }
  | { ok: false; error: E };

/**  Result like rust. */
export class Result<T, E = string> {
  private constructor(private readonly result: ResultValue<T, E>) {}

  /**  Get underlying ResultValue. */
  get d(): ResultValue<T, E> {
    return this.result;
  }

  /**  Create Result that is Ok. */
  static ok<T>(value: T): Result<T, never> {
    return new Result({ ok: true, value });
  }

  /**  Create Result that is Err. */
  static err<E>(error: E): Result<never, E> {
    return new Result({ ok: false, error });
  }

  /**  Convert Result<T, E> into Result<U, E> where U is the new value's type. Only works if Result is Ok. */
  andThen<U>(fn: (value: T) => U): Result<U, E> {
    if (this.result.ok) {
      return new Result<U, E>({ ok: true, value: fn(this.result.value) });
    }

    return new Result<U, E>(this.result);
  }

  /**  Convert Result<T, E> into Result<T, U> where U is the new error's type. Only works if Result is Err. */
  mapErr<U>(fn: (error: E) => U): Result<T, U> {
    if (this.result.ok) {
      return new Result(this.result);
    }

    return new Result({ ok: false, error: fn(this.result.error) });
  }
}

export const Ok = <T>(value: T) => Result.ok(value);
export const Err = <E>(error: E) => Result.err(error);

//
// Option
//

export type OptionValue<T> =
  | { some: true; value: T }
  | { some: false };

/**  Option like rust. */
export class Option<T> {
  private constructor(private readonly option: OptionValue<T>) {}

  /**  Get underlying OptionValue. */
  get d(): OptionValue<T> {
    return this.option;
  }

  /**  Create Option that is Some. */
  static some<T>(value: T): Option<T> {
    return new Option({ some: true, value });
  }

  /**  Create Option that is None. */
  static none(): Option<never> {
    return new Option({ some: false });
  }

  /**  Convert Option<T> into Option<U> where U is the new value's type. Only works if Option is Some. */
  andThen<U>(fn: (value: T) => U): Option<U> {
    if (this.option.some) {
      return new Option<U>({ some: true, value: fn(this.option.value) });
    }

    return new Option<U>(this.option);
  }
}

export const Some = <T>(value: T) => Option.some(value);
export const None = () => Option.none();

//
// Tests
//

import { toNumber } from "./utils";

if (import.meta.vitest) {
  const { describe, it } = import.meta.vitest;
  const assert: Chai.Assert = import.meta.vitest.assert;

  describe("Result", () => {
    it("Create", () => {
      // Object type
      const a = { ok: true, value: "something" };
      assert.isTrue(a.ok);
      assert.equal(a.value, "something");
      const b = { ok: false, error: "something" };
      assert.isFalse(b.ok);
      assert.equal(b.error, "something");

      // Class static methods
      const c = Result.ok("something");
      assert.isTrue(c.d.ok);
      assert.equal(c.d.value, "something");
      const d = Result.err("something");
      assert.isFalse(d.d.ok);
      assert.equal(d.d.error, "something");

      // Helper functions
      const e = Ok("something");
      assert.isTrue(e.d.ok);
      assert.equal(e.d.value, "something");
      const f = Err("something");
      assert.isFalse(f.d.ok);
      assert.equal(f.d.error, "something");
    });

    it("And then", () => {
      const a = Ok("Found")
        .andThen((t) => t.toUpperCase());

      assert.isTrue(a.d.ok);
      assert.notEqual(a.d.value, "Found");
      assert.equal(a.d.value, "FOUND");

      const b = Ok({
        "limit": 25,
        "offset": 0,
        "list": [],
      })
        .andThen((t) => t.list);

      assert.isTrue(b.d.ok);
      assert.isTrue(Array.isArray(b.d.value));

      const c = Ok(25_000)
        .andThen((t) => t * 10);

      assert.isTrue(c.d.ok);
      assert.notEqual(c.d.value, 25_000);
      assert.equal(c.d.value, 250_000);

      // Double andThen functions

      const d = Ok("24378932")
        .andThen((t) => toNumber(t))
        .andThen((t) => t.d.ok ? t.d.value : 0);

      assert.isTrue(d.d.ok);
      assert.equal(d.d.value, 24378932);
    });

    it("Map error", () => {
      const a = Err("Not valid")
        .mapErr((e) => "Error: " + e.toUpperCase());

      assert.isFalse(a.d.ok);
      assert.equal(a.d.error, "Error: NOT VALID");

      // Double mapErr functions

      const b = Err("789237489")
        .mapErr((e) => toNumber(e))
        .mapErr((e) => e.d.ok ? e.d.value : 0);

      assert.isFalse(b.d.ok);
      assert.equal(b.d.error, 789237489);
    });

    it("Multiple methods", () => {
      const a = (r: boolean): Result<string, number> => {
        if (r) return Ok("Test");
        if (!r) return Err(20);
        return Err(100);
      }

      const b = a(true)
        .andThen(f => f.toUpperCase())
        .mapErr(_ => null);

      if (b.d.ok) {
        assert.isTrue(b.d.ok);
        assert.equal(b.d.value, "TEST");
      } else {
        assert.isFalse(b.d.ok);
        assert.equal(b.d.error, null);
      }
    });
  });

  describe("Option", () => {
    it("Create", () => {
      // Object type
      const a = { some: true, value: "something" };
      assert.isTrue(a.some);
      assert.equal(a.value, "something");
      const b = { some: false };
      assert.isFalse(b.some);

      // Class static methods
      const c = Option.some("something");
      assert.isTrue(c.d.some);
      assert.equal(c.d.value, "something");
      const d = Option.none();
      assert.isFalse(d.d.some);

      // Helper functions
      const e = Some("something");
      assert.isTrue(e.d.some);
      assert.equal(e.d.value, "something");
      const f = None();
      assert.isFalse(f.d.some);
    });

    it("And then", () => {
      const a = Some("Found")
        .andThen((t) => t.toUpperCase());

      assert.isTrue(a.d.some);
      assert.notEqual(a.d.value, "Found");
      assert.equal(a.d.value, "FOUND");

      const b = Some({
        "limit": 25,
        "offset": 0,
        "list": [],
      })
        .andThen((t) => t.list);

      assert.isTrue(b.d.some);
      assert.isTrue(Array.isArray(b.d.value));

      const c = Some(25_000)
        .andThen((t) => t * 10);

      assert.isTrue(c.d.some);
      assert.notEqual(c.d.value, 25_000);
      assert.equal(c.d.value, 250_000);

      // Double andThen functions

      const d = Some("24378932")
        .andThen((t) => toNumber(t))
        .andThen((t) => t.d.ok ? t.d.value : 0);

      assert.isTrue(d.d.some);
      assert.equal(d.d.value, 24378932);
    });
  });
}

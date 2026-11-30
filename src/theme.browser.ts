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

import { Err, Ok, type Result } from "./result";

type EnumLike = Record<string, string | number>;
type ThemeValue = string | number;

export enum DefaultTheme {
  Light = "light",
  Dark = "dark",
}

/**
 * # Default Theme
 * ```typescript
 * Theme.default();
 * Theme.setTheme(DefaultTheme.Dark);
 * Theme.setTheme(DefaultTheme.Light);
 * ```
 *
 * # Custom Theme
 * ```typescript
 * enum Themes {
 *   Grey = "grey",
 *   Blue = "blue",
 *   Dark = "dark",
 * }
 *
 * Theme.new(Themes);
 * Theme.isTheme("dark"): boolean;
 * Theme.setTheme(Themes.Blue);
 * Theme.setTheme(Themes.Dark);
 * ```
 */
export class Theme {
  private static current: ThemeValue;
  private static values: ThemeValue[] = [];
  public static readonly modeButtons: HTMLElement[] = [];

  private constructor() {}

  /**  Configure the single global theme set. */
  public static new<E extends EnumLike>(themes: E): void {
    Theme.values = Object.values(themes);
  }

  /**  Set theme to default: Dark or Light */
  public static default() {
    Theme.new(DefaultTheme);
  }

  /**  Check if variable is a valid theme. */
  public static isTheme(value: unknown): value is ThemeValue {
    return (typeof value === "string" || typeof value === "number") &&
      Theme.values.includes(value);
  }

  /**  Get theme from local-storage. */
  public static getFromLS(): Result<ThemeValue> {
    const value = window.localStorage.getItem("theme");
    if (value !== null && Theme.isTheme(value)) return Ok(value);
    return Err("No theme was set");
  }

  /**  Get theme from root html element. */
  public static getFromHtml(): Result<ThemeValue> {
    const value = document.documentElement.dataset.theme;
    if (value !== undefined && Theme.isTheme(value)) return Ok(value);
    return Err("No theme was set");
  }

  /**  Get theme. */
  public static getTheme(): ThemeValue {
    return Theme.current;
  }

  /**  Set theme. */
  public static setTheme(theme: ThemeValue): void {
    if (!Theme.isTheme(theme)) {
      throw new Error("Invalid theme");
    }

    const storedTheme = String(theme);
    const next = String(Theme.nextTheme(theme));
    const label = next[0].toUpperCase() + next.slice(1);

    Theme.current = storedTheme;
    window.localStorage.setItem("theme", storedTheme);
    document.documentElement.dataset.theme = storedTheme;

    Theme.modeButtons.forEach(button => {
      button.textContent = `Change to ${label} Mode`;
    });
  }

  /**  Take the theme provided and skip to the next theme. */
  public static nextTheme(theme: ThemeValue): ThemeValue {
    const index = Theme.values.indexOf(theme);
    if (index < 0 || Theme.values.length === 0) {
      throw new Error("Invalid theme or no themes configured");
    }

    return Theme.values[(index + 1) % Theme.values.length];
  }
}

// Configure the one global theme set before using the API.
Theme.default();

// Script for changing theme modes
(() => {
  const savedTheme = Theme.getFromLS();
  if (savedTheme.d.ok) Theme.setTheme(savedTheme.d.value);

  const modeChangeE = document.createElement("a");
  modeChangeE.style.cursor = "pointer";
  modeChangeE.style.textDecoration = "underline";
  modeChangeE.addEventListener("click", () => {
    const currentTheme = Theme.getFromHtml();
    if (currentTheme.d.ok) Theme.setTheme(Theme.nextTheme(currentTheme.d.value));
  });

  document.currentScript?.parentNode?.appendChild(modeChangeE);
  Theme.modeButtons.push(modeChangeE);
})();

if (import.meta.vitest) {
  const { describe, it, beforeEach } = import.meta.vitest;
  const assert: Chai.Assert = import.meta.vitest.assert;

  describe("Default theme type", () => {
    beforeEach(() => Theme.default());

    it("is theme", () => {
      // Correct themes
      assert.isTrue(Theme.isTheme("dark"));
      assert.isTrue(Theme.isTheme("light"));

      // Incorrect themes
      assert.isFalse(Theme.isTheme("black"));
      assert.isFalse(Theme.isTheme("green"));
      assert.isFalse(Theme.isTheme("light-blue"));
    });

    it("set theme", () => {
      Theme.setTheme(DefaultTheme.Dark);
      assert.equal(Theme.getTheme(), DefaultTheme.Dark);

      Theme.setTheme(DefaultTheme.Light);
      assert.equal(Theme.getTheme(), DefaultTheme.Light);
    });

    it("get from local storage", () => {
      window.localStorage.clear();

      const a = Theme.getFromLS();
      assert.isFalse(a.d.ok);
      Theme.setTheme(DefaultTheme.Dark);

      const b = Theme.getFromLS();
      assert.isTrue(b.d.ok);
      assert.equal(b.d.value, DefaultTheme.Dark);
    });

    it("get from root html element", () => {
      const a = Theme.getFromHtml();
      assert.isFalse(a.d.ok);

      Theme.setTheme(DefaultTheme.Dark);

      const b = Theme.getFromHtml();
      assert.isTrue(b.d.ok);
      assert.equal(b.d.value, DefaultTheme.Dark);
    });

    it("next theme", () => {
      // Correct
      assert.equal(Theme.nextTheme(DefaultTheme.Light), DefaultTheme.Dark);
      assert.equal(Theme.nextTheme(DefaultTheme.Dark), DefaultTheme.Light);

      // Incorrect
      assert.notEqual(Theme.nextTheme(DefaultTheme.Light), DefaultTheme.Light);
      assert.notEqual(Theme.nextTheme(DefaultTheme.Dark), DefaultTheme.Dark);
    });
  });

  describe("Custom theme type", () => {
    enum ThemeTypes {
      Dark = "dark",
      Grey = "grey",
      Blue = "blue",
      Orange = "orange",
      Red = "red",
      Light = "light",
    }

    beforeEach(() => Theme.new(ThemeTypes));

    it("is theme", () => {
      // Correct themes
      assert.isTrue(Theme.isTheme("dark"));
      assert.isTrue(Theme.isTheme("grey"));
      assert.isTrue(Theme.isTheme("blue"));
      assert.isTrue(Theme.isTheme("orange"));
      assert.isTrue(Theme.isTheme("red"));
      assert.isTrue(Theme.isTheme("light"));

      // Incorrect themes
      assert.isFalse(Theme.isTheme("black"));
      assert.isFalse(Theme.isTheme("green"));
      assert.isFalse(Theme.isTheme("light-blue"));
    });

    it("set theme", () => {
      Theme.setTheme(ThemeTypes.Dark);
      assert.equal(Theme.getTheme(), ThemeTypes.Dark);

      Theme.setTheme(ThemeTypes.Light);
      assert.equal(Theme.getTheme(), ThemeTypes.Light);
    });

    it("get from local storage", () => {
      window.localStorage.clear();

      const a = Theme.getFromLS();
      assert.isFalse(a.d.ok);
      Theme.setTheme(ThemeTypes.Dark);

      const b = Theme.getFromLS();
      assert.isTrue(b.d.ok);
      assert.equal(b.d.value, ThemeTypes.Dark);
    });

    it("get from root html element", () => {
      const a = Theme.getFromHtml();
      assert.isFalse(a.d.ok);

      Theme.setTheme(ThemeTypes.Dark);

      const b = Theme.getFromHtml();
      assert.isTrue(b.d.ok);
      assert.equal(b.d.value, ThemeTypes.Dark);
    });

    it("next theme", () => {
      // Correct next theme
      assert.equal(Theme.nextTheme(ThemeTypes.Dark), ThemeTypes.Grey);
      assert.equal(Theme.nextTheme(ThemeTypes.Grey), ThemeTypes.Blue);
      assert.equal(Theme.nextTheme(ThemeTypes.Blue), ThemeTypes.Orange);
      assert.equal(Theme.nextTheme(ThemeTypes.Orange), ThemeTypes.Red);
      assert.equal(Theme.nextTheme(ThemeTypes.Red), ThemeTypes.Light);
      assert.equal(Theme.nextTheme(ThemeTypes.Light), ThemeTypes.Dark);

      // Incorrect
      assert.notEqual(Theme.nextTheme(ThemeTypes.Dark), ThemeTypes.Light);
      assert.notEqual(Theme.nextTheme(ThemeTypes.Blue), ThemeTypes.Red);
      assert.notEqual(Theme.nextTheme(ThemeTypes.Light), ThemeTypes.Dark);
    });
  });
}

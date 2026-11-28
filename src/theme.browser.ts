/// <reference types="@types/web" />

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

  /**  Set theme. */
  public static setTheme(theme: ThemeValue): void {
    if (!Theme.isTheme(theme)) {
      throw new Error("Invalid theme");
    }

    const storedTheme = String(theme);
    const next = String(Theme.nextTheme(theme));
    const label = next[0].toUpperCase() + next.slice(1);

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
  if (savedTheme.ok) Theme.setTheme(savedTheme.value);

  const modeChangeE = document.createElement("a");
  modeChangeE.style.cursor = "pointer";
  modeChangeE.style.textDecoration = "underline";
  modeChangeE.addEventListener("click", () => {
    const currentTheme = Theme.getFromHtml();
    if (currentTheme.ok) Theme.setTheme(Theme.nextTheme(currentTheme.value));
  });

  document.currentScript?.parentNode?.appendChild(modeChangeE);
  Theme.modeButtons.push(modeChangeE);
})();

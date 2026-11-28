
import { describe, assert, it } from "vitest";
import { DefaultTheme, Theme } from "./theme.browser.ts";

describe("Default theme type", () => {
  it("is theme", () => {
    Theme.default();

    // Correct themes
    assert(Theme.isTheme("dark") === true);
    assert(Theme.isTheme("light") === true);

    // Incorrect themes
    assert(Theme.isTheme("black") === false);
    assert(Theme.isTheme("green") === false);
    assert(Theme.isTheme("light-blue") === false);
  });

  // getFromLS
  // getFromHtml
  // setTheme

  it("next theme", () => {
    Theme.default();

    // Correct
    assert(Theme.nextTheme(DefaultTheme.Light) === DefaultTheme.Dark);
    assert(Theme.nextTheme(DefaultTheme.Dark) === DefaultTheme.Light);

    // Incorrect
    assert(Theme.nextTheme(DefaultTheme.Light) === DefaultTheme.Light);
    assert(Theme.nextTheme(DefaultTheme.Dark) === DefaultTheme.Dark);
  });
});

enum ThemeTypes {
  Dark = "dark",
  Grey = "grey",
  Blue = "blue",
  Orange = "orange",
  Red = "red",
  Light = "light",
}

describe("Custom theme type", () => {
  it("is theme", () => {
    Theme.new(ThemeTypes);

    // Correct themes
    assert(Theme.isTheme("dark") === true);
    assert(Theme.isTheme("grey") === true);
    assert(Theme.isTheme("blue") === true);
    assert(Theme.isTheme("orange") === true);
    assert(Theme.isTheme("red") === true);
    assert(Theme.isTheme("light") === true);

    // Incorrect themes
    assert(Theme.isTheme("black") === false);
    assert(Theme.isTheme("green") === false);
    assert(Theme.isTheme("light-blue") === false);
  });

  // getFromLS
  // getFromHtml
  // setTheme

  it("next theme", () => {
    Theme.new(ThemeTypes);

    // Correct next theme
    assert(Theme.nextTheme(ThemeTypes.Dark) === ThemeTypes.Grey);
    assert(Theme.nextTheme(ThemeTypes.Grey) === ThemeTypes.Blue);
    assert(Theme.nextTheme(ThemeTypes.Blue) === ThemeTypes.Orange);
    assert(Theme.nextTheme(ThemeTypes.Orange) === ThemeTypes.Red);
    assert(Theme.nextTheme(ThemeTypes.Red) === ThemeTypes.Light);
    assert(Theme.nextTheme(ThemeTypes.Light) === ThemeTypes.Dark);

    // Incorrect
    assert(Theme.nextTheme(ThemeTypes.Dark) !== ThemeTypes.Light);
    assert(Theme.nextTheme(ThemeTypes.Blue) !== ThemeTypes.Red);
    assert(Theme.nextTheme(ThemeTypes.Light) !== ThemeTypes.Dark);
  });
});

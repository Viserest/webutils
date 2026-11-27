/// <reference types="@types/web" />

import { Err, Ok, type Result } from "./result";

const changeE: HTMLElement[] = [];

enum Theme {
  Light = "light",
  Dark = "dark",
}

/**  Check if variable is a valid theme. */
function isTheme(value: unknown): value is Theme {
  return typeof value === "string" &&
    Object.values(Theme)
      .includes(value as Theme);
}

/**  Set theme. */
function setTheme(theme: Theme) {
  let next: string = nextTheme(theme);
  next = next[0].toUpperCase() + next.slice(1);

  const htmlE = document.documentElement;
  window.localStorage.setItem("theme", theme);
  htmlE.dataset.theme = theme;
  changeE.forEach(f => f.textContent = "Change to " + next + " Mode");
}

/**  Get theme from local-storage. */
function getThemeFromLS(): Result<Theme> {
  const a = window.localStorage.getItem("theme");
  if (a && isTheme(a)) return Ok(a);
  return Err("No theme was set");
}

/**  Get theme from root html element. */
function getThemeFromHtml(): Result<Theme> {
  const a = document.documentElement.dataset.theme;
  if (a && isTheme(a)) return Ok(a);
  return Err("No theme was set");
}

/**  Take the theme provided and skip to the next theme. */
function nextTheme(theme: Theme): Theme {
  const themes = Object.values(Theme);
  const i = (themes.indexOf(theme) + 1) % themes.length;
  return themes[i];
}

// Script for changing theme modes
(function() {
  // Set to localstorage type
  const theme = getThemeFromLS();
  if (theme.ok) setTheme(theme.value);

  // Change mode element
  const modeChangeE = document.createElement("a");
  modeChangeE.style.cursor = "pointer";
  modeChangeE.style.textDecoration = "underline";
  modeChangeE.addEventListener("click", () => {
    const a = getThemeFromHtml();
    if (a.ok) setTheme(nextTheme(a.value));
  });
  document.currentScript?.parentNode?.appendChild(modeChangeE);
  changeE.push(modeChangeE);
})()

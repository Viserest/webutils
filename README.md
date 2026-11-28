
# Webutils

## Provided

```
error.ts
  Error Page
form.ts/form.browser.ts
  Form Element
  Define Form
  Browser Form
handler.ts
  Handler
password.ts
  Base64 to/from
  Hash Password
  Verify Password
  Needs Rehash
result.ts
  Result
  Option
router.ts
  Create Router for Html
  Create Router for Api
tag.ts
  Element class
  Tag function
  Table function
theme.browser.ts
  Browser Themes
utils.ts
  nowSecs(): number
  toInt(v: unknown, fallback: number): number
  isAsciiOrSpace(v: string): boolean
  isEmail(v: string): boolean
  escape(s: string): string
  parseToObject<Data = Record<string, unknown>>(body: unknown, keysRequired: string[], keysOptional: string[] = []): Result<Data>
  getCookie(headers: Headers, name: string): Result<string>
  html(v: string, init?: ResponseInit): Response
  isHtml(res: Response): boolean
  json(v: unknown, init?: ResponseInit): Response
  reply(message: string, status: number, extra: Record<string, unknown> = {}, init?: ResponseInit): Response
  redirect(url: string, init?: ResponseInit): Response
uuid.ts
  Uuid as uint8array bytes, hex, and string as hex hyphenated.
```

## Revision history

```
1.0.0 (2026/10/25)  Moved all utility functions here.
1.0.1 (2026/11/04)  Added html response creation functions. Uuid module now uses Results.
1.0.2 (2026/11/04)  Fixed response headers getting overridden.
1.0.3 (2026/11/06)  Updated forms. Added browser typescript transpiling. Added browser typescript for forms.
1.0.4 (2026/11/27)  Updated handler. Added browser typescript for themes.
1.1.0 (2026/11/28)  Updated theme for browser, it now uses a class with static API. Added vitests.
```

## License

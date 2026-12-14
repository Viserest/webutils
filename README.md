
# Webutils

## Provided

```
error.ts
  Error Page
form.ts
  Form Element
  Define Form
form.browser.ts
  Browser Form
handler
  handler.ts
    Handler
  premade.ts
    timestamps()
    premadeUserSession(): { users: [SqliteTable, Handler], sessions: [SqliteTable, Handler] }
    premadeFile(): [SqliteTable, Handler]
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
  toNumber(v: unknown): Result<number>
  toNumberFallback(v: unknown, fallback: number): number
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
1.4.0 (2026/12/07)  Updated Form and Handler APIs.
                      Added premade sqlite tables and handlers.
1.3.1 (2026/12/04)  Updated handler module by introducing reused sqlite tables as premade functions.
1.3.0 (2026/11/29)  Updated Element, Form, and Handler APIs.
                      Element API now has form field name attribute types. So that form field can find missing name attributes.
                      Form API now has form field name attribute type verification. Form field steps now work.
                      Handler API now has Element render function for each lcrud.
1.2.0 (2026/11/28)  Updated Result and Option APIs. The typescript type is now hidden behind a javascript class.
                      Wrote the rest of the tests.
                      Added in uuid.ts: Uuid.NIL and Uuid.MAX.
                      Added in utils.ts: toNumber and toNumberFallback.
1.1.0 (2026/11/28)  Updated theme for browser, it now uses a class with static API. 
                      Added vitests.
1.0.4 (2026/11/27)  Updated handler. 
                      Added browser typescript for themes.
1.0.3 (2026/11/06)  Updated forms. 
                      Added browser typescript transpiling. 
                      Added browser typescript for forms.
1.0.2 (2026/11/04)  Fixed response headers getting overridden.
1.0.1 (2026/11/04)  Added html response creation functions. 
                      Uuid module now uses Results.
1.0.0 (2026/10/25)  Moved all utility functions here.
```

Versions follow this:
`[MAJOR.MINOR.PATCH]`

`MAJOR`: Idk.
`MINOR`: Code interface change.
`PATCH`: Quick fixes or additions.

## License

Code is released under GNU General Public License, version 2 unless stated otherwise.

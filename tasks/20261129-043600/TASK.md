# Form field function steps follow the type.

- STATUS: CLOSED
- PRIORITY: 100
- TAGS: type,form

```typescript
fields: {
  id: [
    (i: string) => Uuid.fromString(i) // string -> Result<Uuid, string> [1]
      .mapErr(e => reply(e, 400)),    // Result<Uuid, string> -> Result<Uuid, Response> [2]
  ],
  ...
}
[3]
```

This should convert from string to Result<Uuid, string> to Uuid.

[1]:  If result is an error, the error type is converted to a `Response`.
[2]:  For a custom error response, this maps the error into a `Response`, which it will return instead.
        This mapped error is actually what the automatic conversion is.
[3]:  Any reference to `fields.id` will have the result ok type (`Uuid`).

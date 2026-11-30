# Add a function call for the errored return.

- STATUS: CLOSED
- PRIORITY: 100
- TAGS: type,form

Task(20261129-043600) should handle custom error responses with `Result<T, E>`.

`Result<T, E>` is mapped into `Result<T, Response>` using `Result<T, E>.mapErr(error: E => Response)`.

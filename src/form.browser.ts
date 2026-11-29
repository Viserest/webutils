/// <reference types="vitest/importMeta" />

(() => {
  // Get dataset and ids
  const dataset = document.currentScript?.dataset;
  if (!dataset || !dataset.form_id || !dataset.message_id) return;

  // Get elements
  const formElement = document.getElementById(dataset.form_id) as HTMLFormElement;
  if (!formElement) return;
  const messageElement = document.getElementById(dataset.message_id) as HTMLParagraphElement;
  if (!messageElement) return;

  formElement.addEventListener("formdata", async function (event) {
    event.preventDefault();

    const res = await fetch(formElement.action, {
      "method": formElement.method,
      "body": JSON.stringify(event.formData),
      "headers": {
        "content-type": "application/json",
      },
    });

    // TODO: Handle the extra response payloads. Like is_error, message, payload, status, etc.
    const data_rx = await res.json() as Record<string, string>;
    if (data_rx.message) {
      messageElement.textContent = data_rx.message;
		}
		if (data_rx.location) {
			window.location.href = data_rx.location;
		}
  });
})();

if (import.meta.vitest) {
  const { describe, it } = import.meta.vitest;
  const assert: Chai.Assert = import.meta.vitest.assert;

  // TODO: Test form function.
  //   1. Setup page for form.
  //   2. Run this injected javascript.
  //   3. Simulate form input then submit.
  //   4. Setup listening location for formElement.action/.method.
  describe("", () => {
    it("", () => {
      ;
    });
  });
}

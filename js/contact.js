// Contact form: preselect, inline validation and sending without a page load.
// Without this file the form still works as a normal POST.
(() => {
  const form = document.querySelector(".contact-form");
  if (!form) return;

  const fields = form.elements;
  const button = form.querySelector("button[type='submit']");
  const buttonLabel = button.textContent;
  const status = form.querySelector("[data-form-status]");
  const formError = form.querySelector("[data-form-error]");
  let sending = false;

  // The browser bubbles are replaced by the inline messages below
  form.noValidate = true;

  // === PRESELECT ===
  // /contact/?type=quote picks the matching pill, unknown values do nothing
  const wanted = new URLSearchParams(location.search).get("type");
  const match = [...fields.type].find((radio) => radio.value === wanted);
  if (match) match.checked = true;

  // === VALIDATION ===
  // target carries aria-invalid, focus receives the keyboard
  const checks = [
    {
      key: "name",
      target: fields.name,
      focus: fields.name,
      message: () => (fields.name.value.trim() ? "" : "Please enter your name.")
    },
    {
      key: "email",
      target: fields.email,
      focus: fields.email,
      message: () => {
        if (!fields.email.value.trim()) return "Please enter your email address.";
        return fields.email.validity.valid ? "" : "This address looks incomplete. Example: name@example.com";
      }
    },
    {
      key: "type",
      target: form.querySelector("fieldset"),
      focus: fields.type[0],
      message: () => (fields.type.value ? "" : "Please choose a project type.")
    },
    {
      key: "message",
      target: fields.message,
      focus: fields.message,
      message: () => (fields.message.value.trim() ? "" : "Please write a line or two about your idea.")
    }
  ];

  function validate(check) {
    const message = check.message();
    const error = document.getElementById(`${check.key}-error`);
    if (error.textContent !== message) error.textContent = message;
    if (message) {
      check.target.setAttribute("aria-invalid", "true");
      check.target.setAttribute("aria-describedby", error.id);
    } else {
      check.target.removeAttribute("aria-invalid");
      check.target.removeAttribute("aria-describedby");
    }
    return !message;
  }

  // A message disappears as soon as its field is fixed
  checks.forEach((check) => {
    check.target.addEventListener("input", () => {
      if (check.target.hasAttribute("aria-invalid")) validate(check);
    });
  });

  // === SENDING ===
  function setSending(value) {
    sending = value;
    button.textContent = value ? "sending..." : buttonLabel;
    button.setAttribute("aria-disabled", value);
    status.textContent = value ? "Sending your message." : "";
  }

  function showFailure() {
    formError.innerHTML = `
      <p>Your message was not sent. Everything you typed is still here, so please check your connection and try again.</p>
      <p>The address <a class="text-link" href="mailto:hello@novamotion.example">hello@novamotion.example</a> is a placeholder on this concept site and cannot receive mail yet.</p>`;
    formError.scrollIntoView({ block: "nearest" });
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (sending) return;
    formError.replaceChildren();

    const invalid = checks.filter((check) => !validate(check));
    if (invalid.length) {
      invalid[0].focus.focus();
      return;
    }

    setSending(true);
    try {
      const response = await fetch("/", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(new FormData(form)).toString()
      });
      if (!response.ok) throw new Error(`Form returned ${response.status}`);
      location.assign("/contact/thanks/");
    } catch {
      setSending(false);
      showFailure();
    }
  });

  // Coming back with the browser button must not leave the form locked
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) setSending(false);
  });
})();

const ITERATIONS = 600_000;

async function deriveKey(password, salt, usage) {
  const base = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS },
    base, { name: "AES-GCM", length: 256 }, false, [usage]);
}

window.encryptPost = async (text, password) => {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, "encrypt");
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv }, key, new TextEncoder().encode(text));
  return btoa(String.fromCharCode(...salt, ...iv, ...new Uint8Array(data)));
};

async function decryptPost(payload, password) {
  const bytes = Uint8Array.from(atob(payload), (c) => c.charCodeAt(0));
  const key = await deriveKey(password, bytes.slice(0, 16), "decrypt");
  const data = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.slice(16, 28) }, key, bytes.slice(28));
  return new TextDecoder().decode(data);
}

document.addEventListener("submit", async (event) => {
  const form = event.target.closest(".locked-form");
  if (!form) return;
  event.preventDefault();

  const card = form.closest(".locked");
  try {
    const text = await decryptPost(card.dataset.payload, form.querySelector("input").value);
    const content = document.createElement("p");
    content.style.whiteSpace = "pre-wrap";
    content.textContent = text;
    card.replaceChildren(content);
  } catch {
    form.querySelector("output").textContent = "密码错误";
  }
});

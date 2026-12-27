const saved = localStorage.getItem("scheme") ?? "auto";
document.getElementById(`scheme-${saved}`).checked = true;

document.querySelector(".scheme").addEventListener("change", (event) => {
  const value = event.target.id.replace("scheme-", "");
  document.documentElement.style.colorScheme = value === "auto" ? "" : value;
  localStorage.setItem("scheme", value);
});

export function labelIconButton(button, label) {
  button.setAttribute('aria-label', label);
  button.title = label;
}

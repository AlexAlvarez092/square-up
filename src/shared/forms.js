export function validateForm(form, notify) {
  for (const field of form.querySelectorAll('input, select')) {
    let key;
    if (field.validity.valueMissing || (field.required && field.type === 'text' && !field.value.trim())) {
      key = 'requiredField';
    } else if (field.validity.typeMismatch) {
      key = 'invalidEmail';
    } else if (field.validity.tooShort || (field.minLength > 0 && field.value && field.value.length < field.minLength)) {
      key = 'passwordTooShort';
    } else if (!field.validity.valid) {
      key = 'invalidField';
    }
    if (key) {
      field.setAttribute('aria-invalid', 'true');
      field.focus();
      notify(key, 'error', { min: field.minLength });
      return false;
    }
  }
  return true;
}

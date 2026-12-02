import type { FormData, ValidationResult } from '../types/contact';
import { COPY, type ValidationCopy } from '../types/language';

const WHITESPACE = /\s/;

function isValidDomain(domain: string): boolean {
  const labels = domain.split('.');
  return labels.length >= 2 && labels.every((label) => label.length > 0);
}

export function validateEmail(config: { email: string }): boolean {
  const email = config.email;
  const separator = email.indexOf('@');
  if (separator <= 0 || email.lastIndexOf('@') !== separator) return false;
  const domain = email.slice(separator + 1);
  return !WHITESPACE.test(email) && isValidDomain(domain);
}

export function validateFormData(
  formData: FormData,
  copy: ValidationCopy = COPY.en.contact.validation
): ValidationResult {
  const nameError = formData.name.trim() === '' ? copy.nameRequired : '';
  const emailError = validateEmailField(formData.email, copy);
  const messageError =
    formData.message.trim() === '' ? copy.messageRequired : '';

  return {
    isValid: nameError === '' && emailError === '' && messageError === '',
    errors: {
      name: nameError,
      email: emailError,
      message: messageError,
    },
  };
}

function validateEmailField(email: string, copy: ValidationCopy): string {
  if (email.trim() === '') return copy.emailRequired;
  return validateEmail({ email }) ? '' : copy.emailInvalid;
}

/**
 * Privacy helpers for ID numbers.
 *
 * maskLongNumbers(): before OCR text leaves our server (sent to the LLM),
 * every run of 8+ digits - like a 12-digit Aadhaar number - is replaced with
 * X's except the last 4 digits.
 *   "1234 5678 9012" -> "XXXXXXXX9012"
 */
function maskLongNumbers(text = '') {
  // Digits that may be separated by single spaces or dashes: "1234 5678 9012"
  return text.replace(/\d(?:[ -]?\d){7,}/g, (match) => {
    const digits = match.replace(/\D/g, '');
    return 'X'.repeat(digits.length - 4) + digits.slice(-4);
  });
}

/** "+919876543210" -> "+91XXXXXX3210" (for logs) */
function maskPhone(phone = '') {
  return phone.length > 4 ? phone.slice(0, 3) + 'X'.repeat(phone.length - 7) + phone.slice(-4) : phone;
}

/** "rahul@gmail.com" -> "r***@gmail.com" (for logs) */
function maskEmail(email = '') {
  const [user, domain] = email.split('@');
  return domain ? `${user[0]}***@${domain}` : email;
}

module.exports = { maskLongNumbers, maskPhone, maskEmail };

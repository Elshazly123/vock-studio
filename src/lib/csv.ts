export function csvCell(value: string): string {
  const literal = /^(?:[\t\r\n]|[\s\p{Cc}\p{Cf}]*[=+\-@＝＋－＠])/u.test(value) ? "'" + value : value;
  return '"' + literal.replace(/"/g, '""') + '"';
}

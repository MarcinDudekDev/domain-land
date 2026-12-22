// Which domain someone means by what they typed: the exact name, then one that starts with it, then one that has it inside.
export function find(names, typed) {
  const q = typed.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '');
  if (!q) return null;
  return names.find((n) => n === q) ?? names.find((n) => n.startsWith(q)) ?? names.find((n) => n.includes(q)) ?? null;
}

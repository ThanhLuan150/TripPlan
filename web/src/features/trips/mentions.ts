// "@" + the letters written right before the caret ("hi @lan" -> "lan"); null when the caret is not in a mention
const TOKEN = /(^|\s)@([a-z0-9._-]{0,30})$/i;

export const mentionTokenAt = (text: string, caret: number) => {
  const match = TOKEN.exec(text.slice(0, caret));
  return match ? {query: match[2], start: caret - match[2].length - 1} : null;
};

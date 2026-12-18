// "@" + the letters written right before the caret ("hi @lan" -> "lan"); null when the caret is not in a mention
const TOKEN = /(^|\s)@([a-z0-9._-]{0,30})$/i;

export const mentionTokenAt = (text: string, caret: number) => {
  const match = TOKEN.exec(text.slice(0, caret));
  return match ? {query: match[2], start: caret - match[2].length - 1} : null;
};

// The pieces of a comment: plain text, and the @mentions the server confirmed ({id, username}) as links.
// "@lan_anh." names lan_anh: a trailing "." or "-" is punctuation (same rule as the server).
export const splitMentions = (
  content: string,
  mentions: {id: string; username: string}[] = [],
): {text: string; mention?: {id: string; username: string}}[] => {
  if (mentions.length === 0) {
    return [{text: content}];
  }
  const byName = new Map(mentions.map(m => [m.username.toLowerCase(), m]));
  return content
    .split(/(@[a-z0-9][a-z0-9._-]{2,29})/gi)
    .filter(part => part !== '')
    .flatMap(part => {
      const name = part.startsWith('@') ? part.replace(/[.-]+$/, '') : '';
      const mention = name ? byName.get(name.slice(1).toLowerCase()) : undefined;
      return mention
        ? [{text: name, mention}, ...(part.length > name.length ? [{text: part.slice(name.length)}] : [])]
        : [{text: part}];
    });
};

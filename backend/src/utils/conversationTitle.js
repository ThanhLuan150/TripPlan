const TITLE_LENGTH = 60;

// Title of a new conversation: the start of the first message, cut on a word
const extractTitle = (message) => {
    const text = String(message ?? "").replace(/\s+/g, " ").trim();
    if (text.length <= TITLE_LENGTH) {
        return text;
    }
    const cut = text.slice(0, TITLE_LENGTH);
    return `${cut.slice(0, cut.lastIndexOf(" ") > 20 ? cut.lastIndexOf(" ") : TITLE_LENGTH)}…`;
};

export default extractTitle;

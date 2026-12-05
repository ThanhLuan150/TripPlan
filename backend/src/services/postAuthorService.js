import userRepository from "../repositories/userRepository.js";

// Who wrote each post, for the feed header (name + photo, like the public profile shows). The owner's id
// is only given as author.id, to open that profile; nothing else about the account is exposed.
// A post whose author cannot be found (account removed) simply has no author.
const decorate = async (items) => {
    const ids = [...new Set(items.map((item) => String(item.userId ?? "")).filter(Boolean))];
    const users = ids.length ? await userRepository.findCardsByIds(ids) : [];
    const byId = new Map(users.map((user) => [String(user._id), user]));
    return items.map(({ userId, ...item }) => {
        const user = userId ? byId.get(String(userId)) : null;
        return {
            ...item,
            author: user ? { id: String(user._id), fullname: user.fullname || user.username, image: user.image ?? "" } : null,
        };
    });
};

export default { decorate };

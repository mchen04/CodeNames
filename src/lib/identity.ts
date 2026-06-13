// Durable, accountless identity. A random client id persists in localStorage so
// reconnecting after a refresh/redeploy rejoins the same seat. Nickname + avatar
// are remembered for convenience.

const CID_KEY = "cipher.cid";
const NAME_KEY = "cipher.name";
const AVATAR_KEY = "cipher.avatar";

const ADJECTIVES = ["Swift", "Clever", "Sneaky", "Brave", "Witty", "Sly", "Bold", "Quiet", "Lucky", "Sharp"];
const NOUNS = ["Otter", "Fox", "Raven", "Lynx", "Heron", "Wolf", "Moth", "Falcon", "Koala", "Gecko"];

function makeId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
}

export function getClientId(): string {
  let id = localStorage.getItem(CID_KEY);
  if (!id) {
    id = makeId();
    localStorage.setItem(CID_KEY, id);
  }
  return id;
}

export function suggestName(): string {
  const a = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const n = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  return `${a} ${n}`;
}

export function getName(): string {
  return localStorage.getItem(NAME_KEY) || "";
}

export function setName(name: string) {
  localStorage.setItem(NAME_KEY, name.slice(0, 18));
}

export function getAvatar(): string {
  return localStorage.getItem(AVATAR_KEY) || "";
}

export function setAvatar(a: string) {
  localStorage.setItem(AVATAR_KEY, a);
}

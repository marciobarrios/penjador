/** Text as it is compared and searched: no accents, capitals or punctuation. */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replaceAll("ß", "ss")
    .replaceAll("ø", "o")
    .replaceAll("ł", "l")
    .replaceAll("đ", "d")
    .replaceAll("ı", "i")
    .replaceAll("æ", "ae")
    .replaceAll("&", " and ")
    .replaceAll(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function slugify(text: string): string {
  return normalize(text).replaceAll(" ", "-");
}

const CLUB_WORDS = new Set(
  "ac acf afc as asd bk ca calcio cd cf club de del deportivo ec fc fk football futbol futebol if ifk kv nk rc rcd sad sc sd sk ssc sv tsv ud us vfb vfl".split(
    " ",
  ),
);

/** The part of a club's name that tells it apart: "FC Barcelona" and "Barcelona" are the same club. */
export function clubKey(name: string): string {
  const words = normalize(name).split(" ");
  const kept = words.filter((word) => !CLUB_WORDS.has(word) && !/^\d+$/.test(word));
  return (kept.length === 0 ? words : kept).join(" ");
}

export function clubSearch(name: string, aliases: ReadonlyArray<string>): string {
  return [...new Set([name, ...aliases].flatMap((text) => [normalize(text), clubKey(text)]))].join(" | ");
}

const MAKERS = [
  "Adidas",
  "Admiral",
  "Airness",
  "Asics",
  "Avia",
  "Bukta",
  "Burrda",
  "Capelli Sport",
  "Castore",
  "Champion",
  "Charly",
  "Diadora",
  "Duarig",
  "Ennerre",
  "Erima",
  "Errea",
  "Fila",
  "Finta",
  "Givova",
  "Hummel",
  "Jako",
  "Joma",
  "Kappa",
  "Kelme",
  "Le Coq Sportif",
  "Legea",
  "Lotto",
  "Luanvi",
  "Macron",
  "Marathon",
  "Massana",
  "Meyba",
  "Mitre",
  "Mizuno",
  "New Balance",
  "Nike",
  "Olympikus",
  "Patrick",
  "Penalty",
  "Pirma",
  "Pony",
  "Puma",
  "Reebok",
  "Ribero",
  "Robe di Kappa",
  "Score Draw",
  "Spalding",
  "Toffs",
  "Topper",
  "Uhlsport",
  "Umbro",
  "Under Armour",
  "Warrior",
] as const;
const makersByKey = new Map<string, string>(MAKERS.map((maker) => [normalize(maker), maker]));

/** One spelling per brand, so "ADIDAS" and "adidas" count as the same maker. */
export function canonicalMaker(name: string): string {
  return makersByKey.get(normalize(name)) ?? name.trim();
}

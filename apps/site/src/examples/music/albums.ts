/**
 * The records in the Music example: real recordings that anyone may play. Some are in the public
 * domain, the rest ask for credit, which each record's page gives. The files, and what was done
 * to them, are listed in public/examples/music/CREDITS.md.
 */
export interface Album {
  readonly id: string;
  readonly title: string;
  readonly artist: string;
  readonly year: number;
  /** `public/examples/full/<picture>.webp`. */
  readonly picture: number;
  /** Where the square is cut from the picture. */
  readonly crop?: string;
  /** The color the window takes while it plays. */
  readonly tone: string;
  /** How the sleeve is set. */
  readonly sleeve: "corner" | "band" | "center" | "plain";
  readonly note?: string;
  readonly terms: keyof typeof TERMS;
  /** Where the recording comes from. */
  readonly source: string;
  readonly songs: readonly Song[];
}

export interface Song {
  /** `public/examples/music/<id>.m4a`. */
  readonly id: string;
  readonly title: string;
  readonly seconds: number;
}

export const TERMS = {
  "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
  "CC BY 3.0": "https://creativecommons.org/licenses/by/3.0/",
  "CC0 1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
  "Public domain": "https://creativecommons.org/publicdomain/mark/1.0/",
} as const;

const KEVIN = {
  artist: "Kevin MacLeod",
  terms: "CC BY 4.0",
  source: "https://incompetech.com/music/royalty-free/music.html",
} as const;

export const ALBUMS: readonly Album[] = [
  {
    ...KEVIN,
    id: "monkeys",
    title: "Monkeys Spinning Monkeys",
    year: 2014,
    picture: 174,
    crop: "62% 50%",
    tone: "#a5904a",
    sleeve: "corner",
    note: "The one from TikTok.",
    songs: [{ id: "monkeys", title: "Monkeys Spinning Monkeys", seconds: 125 }],
  },
  {
    id: "night-owl",
    title: "Night Owl",
    artist: "Broke For Free",
    year: 2011,
    picture: 223,
    tone: "#8a4a2c",
    sleeve: "band",
    note: "Opens the Directionless EP.",
    terms: "CC BY 3.0",
    source: "https://freemusicarchive.org/music/Broke_For_Free/Directionless_EP/",
    songs: [{ id: "night-owl", title: "Night Owl", seconds: 194 }],
  },
  {
    id: "rhapsody",
    title: "Rhapsody in Blue",
    artist: "George Gershwin, Paul Whiteman",
    year: 1924,
    picture: 249,
    tone: "#6a3f86",
    sleeve: "center",
    note: "The first recording, with Gershwin at the piano.",
    terms: "Public domain",
    source: "https://archive.org/details/rhapsody-in-blue-1924-recording-part-1",
    songs: [{ id: "rhapsody", title: "Rhapsody in Blue, Part 1", seconds: 261 }],
  },
  {
    ...KEVIN,
    id: "sneaky",
    title: "Sneaky Snitch",
    year: 2010,
    picture: 237,
    tone: "#5b5148",
    sleeve: "corner",
    songs: [
      { id: "sneaky", title: "Sneaky Snitch", seconds: 137 },
      { id: "weasel", title: "Scheming Weasel", seconds: 89 },
    ],
  },
  {
    id: "destroy",
    title: "I Want to Destroy Something Beautiful",
    artist: "Josh Woodward",
    year: 2007,
    picture: 152,
    tone: "#7a4fae",
    sleeve: "center",
    note: "Opens Dirty Wings.",
    terms: "CC BY 4.0",
    source: "https://www.joshwoodward.com/song/IWantToDestroySomethingBeautiful",
    songs: [{ id: "destroy", title: "I Want to Destroy Something Beautiful", seconds: 229 }],
  },
  {
    ...KEVIN,
    id: "elevator",
    title: "Local Forecast – Elevator",
    year: 2013,
    picture: 328,
    tone: "#3f8a80",
    sleeve: "band",
    songs: [{ id: "elevator", title: "Local Forecast – Elevator", seconds: 189 }],
  },
  {
    id: "goldberg",
    title: "Goldberg Variations",
    artist: "Kimiko Ishizaka",
    year: 2012,
    picture: 296,
    tone: "#3d6f9c",
    sleeve: "center",
    note: "J. S. Bach, recorded to be given away.",
    terms: "CC0 1.0",
    source: "https://archive.org/details/The_Open_Goldberg_Variations-11823",
    songs: [{ id: "goldberg", title: "Variatio 1 a 1 Clav.", seconds: 116 }],
  },
  {
    ...KEVIN,
    id: "duck",
    title: "Fluffing a Duck",
    year: 2010,
    picture: 275,
    tone: "#7fa9c9",
    sleeve: "band",
    songs: [{ id: "duck", title: "Fluffing a Duck", seconds: 67 }],
  },
  {
    id: "enthusiast",
    title: "Enthusiast",
    artist: "Tours",
    year: 2011,
    picture: 158,
    tone: "#4d58b8",
    sleeve: "corner",
    terms: "CC BY 3.0",
    source: "https://archive.org/details/Enthusiast-12325",
    songs: [{ id: "enthusiast", title: "Enthusiast", seconds: 171 }],
  },
  {
    ...KEVIN,
    id: "carefree",
    title: "Carefree",
    year: 2014,
    picture: 218,
    tone: "#2f8f9b",
    sleeve: "corner",
    songs: [{ id: "carefree", title: "Carefree", seconds: 205 }],
  },
  {
    ...KEVIN,
    id: "gymnopedie",
    title: "Gymnopédie No. 1",
    year: 2011,
    picture: 184,
    tone: "#a3442f",
    sleeve: "center",
    note: "Erik Satie, 1888.",
    songs: [{ id: "gymnopedie", title: "Gymnopédie No. 1", seconds: 187 }],
  },
  {
    id: "cylinders",
    title: "Cylinders",
    artist: "Chris Zabriskie",
    year: 2014,
    picture: 63,
    crop: "34% 50%",
    tone: "#b32228",
    sleeve: "corner",
    terms: "CC BY 4.0",
    source: "https://chriszabriskie.com/cylinders/",
    songs: [{ id: "cylinder", title: "Cylinder Five", seconds: 174 }],
  },
  {
    ...KEVIN,
    id: "polka",
    title: "Pixel Peeker Polka",
    year: 2011,
    picture: 308,
    tone: "#b0605f",
    sleeve: "band",
    songs: [{ id: "polka", title: "Pixel Peeker Polka – faster", seconds: 202 }],
  },
  {
    ...KEVIN,
    id: "maple",
    title: "Maple Leaf Rag",
    year: 2020,
    picture: 167,
    tone: "#a35f1c",
    sleeve: "center",
    note: "Scott Joplin, 1899.",
    songs: [{ id: "maple", title: "Maple Leaf Rag", seconds: 180 }],
  },
  {
    ...KEVIN,
    id: "sugar-plum",
    title: "Dance of the Sugar Plum Fairy",
    year: 2009,
    picture: 102,
    tone: "#c0525c",
    sleeve: "corner",
    note: "From Tchaikovsky's Nutcracker, 1892.",
    songs: [{ id: "sugar-plum", title: "Dance of the Sugar Plum Fairy", seconds: 120 }],
  },
];

export const fileOf = (song: Song) => `/examples/music/${song.id}.m4a`;

/** Every song in order, with the record it is on. */
export const SONGS: readonly { readonly song: Song; readonly album: Album }[] = ALBUMS.flatMap(
  (album) => album.songs.map((song) => ({ song, album })),
);

export const lengthOf = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** Records whose title, artist or songs hold every word typed. */
export function find(query: string): readonly Album[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return ALBUMS.filter((album) => {
    const text = [
      album.title,
      album.artist,
      album.year,
      album.note,
      ...album.songs.map((song) => song.title),
    ]
      .join(" ")
      .toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

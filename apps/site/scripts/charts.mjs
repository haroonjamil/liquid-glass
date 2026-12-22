// Collects the albums of the Music example's phone app into src/examples/music/charts.json, from
// Apple's public album and artist pages: names, track lists, the pages' colors, and where the
// artwork is. The pictures themselves are not copied: they load from Apple.
//
//   node scripts/charts.mjs
import { writeFileSync } from "node:fs";

/** Popular albums of 2025 and 2026. */
const ALBUMS = process.argv.slice(2).length
  ? process.argv.slice(2)
  : [
      "1842897453", // The Life of a Showgirl
      "1889992111", // you seem pretty sad for a girl so in love
      "1787022393", // DeBÍ TiRAR MáS FOToS
      "1817609404", // The Art of Loving
      "1895420989", // petal
      "1836002188", // Man's Best Friend
      "6769568449", // ICEMAN
      "1894997820", // The Great Divide: The Last Of The Bugs
      "1820264137", // KPop Demon Hunters
      "1871258329", // OCTANE
      "1802103958", // I'm The Problem
      "6773775032", // Oh yeah?
      "1895159736", // Dandelion
      "6796864741", // NO ME ARREPIENTO DE SENTIR TANTO
      "1825998885", // SWAG
      "1848167516", // LUX
      "1792666546", // MAYHEM
      "1793702595", // Hurry Up Tomorrow
    ];
const IMAGES = "https://is1-ssl.mzstatic.com/image/thumb/";
const AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";

async function sections(path) {
  const response = await fetch(`https://music.apple.com/us/${path}`, {
    headers: { "User-Agent": AGENT },
  });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  const html = await response.text();
  const json = /id="serialized-server-data">(.*?)<\/script>/s.exec(html)?.[1];
  if (!json) throw new Error(`${path}: no data`);
  const page = JSON.parse(json);
  return (page.data ?? page)[0].data.sections;
}

const art = (artwork) => {
  const { url, width, height, bgColor, textColor1 } = artwork.dictionary;
  if (!url.startsWith(IMAGES)) throw new Error(url);
  // "…/{w}x{h}bb.{f}": the size and the format are asked for later.
  return {
    url: url.slice(IMAGES.length).replace(/\/\{w\}.*$/, ""),
    ratio: Number((width / height).toFixed(3)),
    color: `#${bgColor}`,
    ink: `#${textColor1}`,
  };
};
// The pages set their dots between narrow no-break spaces.
const plain = (text) => text.replace(/[\u00a0\u202f]/g, " ").trim();
const GENRES = { "Rock y Alternativo": "Alternative" };

const albums = [];
const artists = new Map();
for (const id of ALBUMS) {
  const all = await sections(`album/${id}`);
  const items = (kind) => all.find((section) => section.itemKind === kind)?.items ?? [];
  const head = items("containerDetailHeaderLockup")[0];
  const foot = items("containerDetailTracklistFooterLockup")[0];
  const by = head.subtitleLinks[0];
  const artist = by.segue?.destination.contentDescriptor.identifiers.storeAdamID;
  const [genre, year] = plain(head.quaternaryTitle).split(/\s*·\s*/);
  const tall = head.tallArtwork && art(head.tallArtwork);
  albums.push({
    id,
    title: head.title,
    artist: head.subtitleLinks.map((link) => link.title).join(", "),
    artistId: artist,
    genre: GENRES[genre] ?? genre,
    year: Number(year),
    explicit: head.showExplicitBadge || undefined,
    badges: [
      head.audioBadges?.dolbyAtmos && "Dolby Atmos",
      head.audioBadges?.lossless && "Lossless",
    ].filter(Boolean),
    cover: art(head.artwork),
    tall: tall && { ...tall, fade: head.tallArtwork.dictionary.gradient?.y2 ?? 0.48 },
    motion: head.tallVideoArtwork?.dictionary.motionDetailTall?.video,
    about: plain(foot.description).split("\n"),
    tracks: items("trackLockup").map((track) => [
      track.title,
      Math.round(track.duration / 1000),
      (track.showExplicitBadge ? 1 : 0) + (track.showPopularityIndicator ? 2 : 0),
    ]),
  });
  if (artist && !artists.has(artist)) {
    const shelves = await sections(`artist/${artist}`);
    const top = shelves.find((s) => s.itemKind === "artistDetailHeader")?.items[0];
    const songs = shelves.find((s) => s.itemKind === "artistFeaturedContentAndTracks")?.items[0];
    artists.set(artist, {
      id: artist,
      name: top.title,
      art: art(top.artwork ?? top.fallbackArtwork),
      songs: (songs?.tracks ?? [])
        .slice(0, 6)
        .map((song) => [
          song.title,
          plain(song.subtitleLinks[0].title),
          art(song.artwork).url,
          song.showExplicitBadge ? 1 : 0,
        ]),
    });
  }
  console.log(
    id,
    head.title,
    "·",
    albums.at(-1).artist,
    tall ? "tall" : "",
    albums.at(-1).motion ? "motion" : "",
  );
}
writeFileSync(
  new URL("../src/examples/music/charts.json", import.meta.url),
  `${JSON.stringify({ albums, artists: [...artists.values()] })}\n`,
);

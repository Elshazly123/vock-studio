import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePortfolioVideo } from "../src/lib/portfolio-media";

const hosts = ["media.example.com", "127.0.0.1", "asset.local", "localhost"];

test("portfolio embeds use canonical player origins", () => {
  const youtube = "https://www.youtube-nocookie.com/embed/Abcde1234_-";
  for (const url of [
    "https://youtu.be/Abcde1234_-?si=ref",
    "https://www.youtube.com/watch?v=Abcde1234_-&autoplay=1",
    "https://youtube.com/shorts/Abcde1234_-",
    youtube,
  ]) {
    assert.deepEqual(parsePortfolioVideo(url, hosts), { provider: "youtube", url: youtube });
  }
  const vimeo = "https://player.vimeo.com/video/123456?dnt=1&h=abcdef1234";
  assert.deepEqual(parsePortfolioVideo("https://vimeo.com/123456/abcdef1234", hosts), { provider: "vimeo", url: vimeo });
  assert.deepEqual(parsePortfolioVideo(vimeo, hosts), { provider: "vimeo", url: vimeo });
});

test("hosted video only accepts configured HTTPS MP4 and WebM paths", () => {
  for (const path of ["films/work.mp4", "vock/work.webm"]) {
    const url = "https://media.example.com/" + path;
    assert.deepEqual(parsePortfolioVideo(url, hosts), { provider: "hosted", url });
    assert.equal(parsePortfolioVideo(url, []), null);
  }
});

test("rejects markup, lookalike hosts, credentials, unsafe URLs and unsupported media", () => {
  for (const url of [
    "<iframe src='https://youtube.com'></iframe>", "javascript:video()", "//youtu.be/Abcde1234_-",
    "http://media.example.com/show.mp4", "https://media.example.com.attacker.example/show.mp4",
    "https://user:secret@media.example.com/show.mp4", "https://media.example.com:444/show.mp4",
    "https://media.example.com/show.mp4?private=1", "https://media.example.com/show.mp4#fragment",
    "https://media.example.com/show.svg", "https://media.example.com/show.m3u8",
    "https://media.example.com/a%2fshow.mp4", "https://127.0.0.1/show.mp4", "https://asset.local/show.mp4",
    "https://localhost/show.mp4", "https://youtube.com/redirect?v=Abcde1234_-",
    "https://youtu.be/../../Abcde1234_-", "https://vimeo.com/123?h=invalid",
  ]) {
    assert.equal(parsePortfolioVideo(url, hosts), null, url);
  }
});

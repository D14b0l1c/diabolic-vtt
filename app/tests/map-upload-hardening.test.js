const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8");
const context = { Buffer, clean: (v,n) => String(v || "").slice(0,n) };
vm.createContext(context);
vm.runInContext(source.slice(source.indexOf("function imageDimensions("), source.indexOf("const mapDimensionCache")) + source.slice(source.indexOf("function mapName("), source.indexOf("http.createServer(")), context);
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=", "base64");
const webp = Buffer.from("UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA", "base64");
test("map image structural validation rejects truncation and non-images", () => {
  assert.equal(context.completeMapImage(png, "png"), true);
  assert.equal(context.completeMapImage(png.subarray(0,24), "png"), false);
  assert.equal(context.completeMapImage(Buffer.from("<svg/>"), "png"), false);
  assert.equal(context.completeMapImage(Buffer.from("<html/>"), "jpg"), false);
  assert.equal(context.completeMapImage(Buffer.from("GIF89a"), "gif"), false);
  assert.equal(context.completeMapImage(webp.subarray(0,20), "webp"), false);
  assert.equal(context.imageDimensions(png).width, 1);
});
test("map names are cleaned", () => {
  assert.equal(context.mapName("../<Hall>"), "Hall");
  assert.equal(context.mapName("..."), "Custom map");
});

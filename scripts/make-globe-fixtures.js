#!/usr/bin/env node
/**
 * Generates tiny JPEG fixtures with real EXIF GPS tags for the Globe e2e suite.
 * Pure Node — no image library. Injects an APP1/EXIF block right after SOI.
 *
 *   node scripts/make-globe-fixtures.js
 */
const fs = require("node:fs");
const path = require("node:path");

const DIR = path.join(__dirname, "fixtures", "globe");
const BASE = fs.readFileSync(path.join(DIR, "base.jpg"));

const TYPES = { BYTE: 1, ASCII: 2, SHORT: 3, LONG: 4, RATIONAL: 5 };
const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8 };

function stripApp1(jpeg) {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error("not jpeg");
  const chunks = [jpeg.subarray(0, 2)];
  let offset = 2;
  let copyFrom = 2;
  while (offset < jpeg.length - 1) {
    if (jpeg[offset] !== 0xff) break;
    const marker = jpeg[offset + 1];
    if (marker === 0xda || marker === 0xd9) break;
    const length = jpeg.readUInt16BE(offset + 2);
    if (marker === 0xe1) {
      chunks.push(jpeg.subarray(copyFrom, offset));
      copyFrom = offset + 2 + length;
    }
    offset += 2 + length;
  }
  chunks.push(jpeg.subarray(copyFrom));
  return Buffer.concat(chunks);
}

function ascii(value) {
  return Buffer.from(`${value}\0`, "binary");
}

function utf8Ascii(value) {
  return Buffer.from(`${value}\0`, "latin1");
}

function rationals(values, denominator = 10000) {
  const buffer = Buffer.alloc(values.length * 8);
  values.forEach((value, index) => {
    const numerator = Math.round(value * denominator);
    buffer.writeUInt32LE(numerator >>> 0, index * 8);
    buffer.writeUInt32LE(denominator, index * 8 + 4);
  });
  return buffer;
}

function dms(value) {
  const abs = Math.abs(value);
  const degrees = Math.floor(abs);
  const minutesFloat = (abs - degrees) * 60;
  const minutes = Math.floor(minutesFloat);
  const seconds = (minutesFloat - minutes) * 60;
  return [degrees, minutes, seconds * 10000];
}

function buildExif({ lat, lng, date, make, model }) {
  // Layout: header(8) | IFD0 | ExifIFD | GPSIFD | external data
  const gpsCount = lat != null && lng != null ? 6 : 0;
  // Entries: Make, Model, Orientation, ExifIFD (+ GPSIFD only when located).
  const ifd0Count = gpsCount ? 5 : 4;
  const exifCount = 4;
  const ifd0Size = 2 + ifd0Count * 12 + 4;
  const exifSize = 2 + exifCount * 12 + 4;
  const gpsSize = gpsCount ? 2 + gpsCount * 12 + 4 : 0;
  const ifd0Offset = 8;
  const exifOffset = ifd0Offset + ifd0Size;
  const gpsOffset = exifOffset + exifSize;
  const dataOffset = gpsOffset + gpsSize;

  const data = [];
  let cursor = dataOffset;
  const dataLength = () => data.reduce((total, chunk) => total + chunk.length, 0);
  function push(buffer, align = 2) {
    while ((dataOffset + dataLength()) % align !== 0) data.push(Buffer.from([0]));
    const pointer = dataOffset + dataLength();
    data.push(buffer);
    return pointer;
  }

  const makePointer = push(utf8Ascii(make), 1);
  const modelPointer = push(utf8Ascii(model), 1);
  const datePointer = push(ascii(date), 1);
  const date2Pointer = push(ascii(date), 1);

  const entries0 = [];
  function entry0(tag, type, count, valueBuffer, pointer) {
    const buf = Buffer.alloc(12);
    buf.writeUInt16LE(tag, 0);
    buf.writeUInt16LE(type, 2);
    buf.writeUInt32LE(count, 4);
    if (pointer != null) buf.writeUInt32LE(pointer, 8);
    else if (valueBuffer.length <= 4)
      valueBuffer.copy(buf, 8, 0, Math.min(4, valueBuffer.length));
    else throw new Error("inline value too large");
    entries0.push(buf);
  }
  entry0(0x010f, TYPES.ASCII, make.length + 1, null, makePointer);
  entry0(0x0110, TYPES.ASCII, model.length + 1, null, modelPointer);
  entry0(0x0112, TYPES.SHORT, 1, Buffer.from([1, 0, 0, 0]));
  entry0(0x8769, TYPES.LONG, 1, Buffer.from([exifOffset, 0, 0, 0]));
  if (gpsCount)
    entry0(0x8825, TYPES.LONG, 1, Buffer.from([gpsOffset, 0, 0, 0]));

  const exifEntries = [];
  function entryExif(tag, type, count, inline, pointer) {
    const buf = Buffer.alloc(12);
    buf.writeUInt16LE(tag, 0);
    buf.writeUInt16LE(type, 2);
    buf.writeUInt32LE(count, 4);
    if (pointer != null) buf.writeUInt32LE(pointer, 8);
    else inline.copy(buf, 8);
    exifEntries.push(buf);
  }
  entryExif(0x9000, TYPES.BYTE, 4, Buffer.from([0x30, 0x32, 0x33, 0x32]));
  entryExif(0x9003, TYPES.ASCII, date.length + 1, null, datePointer);
  entryExif(0x9004, TYPES.ASCII, date.length + 1, null, date2Pointer);
  entryExif(0xa001, TYPES.SHORT, 1, Buffer.from([1, 0]));

  const gpsEntries = [];
  if (gpsCount) {
    const latRef = lat >= 0 ? "N" : "S";
    const lngRef = lng >= 0 ? "E" : "W";
    const latPointer = push(
      rationals(dms(lat).map((value, index) => (index === 2 ? value / 10000 : value)), 10000),
      4,
    );
    const lngPointer = push(
      rationals(dms(lng).map((value, index) => (index === 2 ? value / 10000 : value)), 10000),
      4,
    );
    const stamp = date.slice(0, 10).replaceAll("-", ":");
    const stampPointer = push(ascii(stamp), 1);

    function entryGps(tag, type, count, inline, pointer) {
      const buf = Buffer.alloc(12);
      buf.writeUInt16LE(tag, 0);
      buf.writeUInt16LE(type, 2);
      buf.writeUInt32LE(count, 4);
      if (pointer != null) buf.writeUInt32LE(pointer, 8);
      else inline.copy(buf, 8);
      gpsEntries.push(buf);
    }
    entryGps(0x0000, TYPES.BYTE, 4, Buffer.from([2, 3, 0, 0]));
    entryGps(0x0001, TYPES.ASCII, 2, Buffer.from(`${latRef}\0`, "latin1"));
    entryGps(
      0x0002,
      TYPES.RATIONAL,
      3,
      null,
      latPointer,
    );
    entryGps(0x0003, TYPES.ASCII, 2, Buffer.from(`${lngRef}\0`, "latin1"));
    entryGps(
      0x0004,
      TYPES.RATIONAL,
      3,
      null,
      lngPointer,
    );
    entryGps(0x001d, TYPES.ASCII, stamp.length + 1, null, stampPointer);
  }

  function ifd(entries) {
    const head = Buffer.alloc(2);
    head.writeUInt16LE(entries.length, 0);
    const tail = Buffer.alloc(4);
    return Buffer.concat([head, ...entries, tail]);
  }

  const header = Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00]);
  const tiff = Buffer.concat([
    header,
    ifd(entries0),
    ifd(exifEntries),
    gpsCount ? ifd(gpsEntries) : Buffer.alloc(0),
    ...data,
  ]);
  const exifHeader = Buffer.from("Exif\0\0", "binary");
  const payload = Buffer.concat([exifHeader, tiff]);
  const app1 = Buffer.alloc(4);
  app1[0] = 0xff;
  app1[1] = 0xe1;
  app1.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([app1, payload]);
}

function comSegment(payload) {
  // JPEG COM (0xFFFE); max payload is 65533 bytes.
  const segment = Buffer.alloc(payload + 4, 0x58);
  segment[0] = 0xff;
  segment[1] = 0xfe;
  segment.writeUInt16BE(payload + 2, 2);
  return segment;
}

function write(name, meta, paddingBytes = 0) {
  const clean = stripApp1(BASE);
  // Always embed the EXIF block so GPS-less camera fixtures still carry
  // DateTimeOriginal / Make / Model (needed by the same-day placement logic).
  const exif = buildExif(meta);
  const padding = [];
  let remaining = paddingBytes;
  while (remaining > 0) {
    const size = Math.min(remaining, 65_000);
    padding.push(comSegment(size));
    remaining -= size;
  }
  const jpeg = Buffer.concat([
    clean.subarray(0, 2),
    ...padding,
    exif,
    clean.subarray(2),
  ]);
  fs.writeFileSync(path.join(DIR, name), jpeg);
  console.log(`${name}  ${jpeg.length} bytes`);
}

write("kyoto-higashiyama.jpg", {
  lat: 34.9949,
  lng: 135.785,
  date: "2026:02:20 08:12:00",
  make: "MeridianTest",
  model: "MX-Globe",
});
write("kyoto-nakagyo.jpg", {
  lat: 35.0054,
  lng: 135.7715,
  date: "2026:02:22 17:40:00",
  make: "MeridianTest",
  model: "MX-Globe",
});
write(
  "gps-beyond-64k.jpg",
  {
    lat: 64.1466,
    lng: -21.9426,
    date: "2026:03:15 12:00:00",
    make: "MeridianTest",
    model: "MX-Globe",
  },
  72 * 1024,
);
write("unknown-atlantic.jpg", {
  lat: 12.345,
  lng: -45.678,
  date: "2026:03:14 11:11:00",
  make: "MeridianTest",
  model: "MX-Globe",
});
write("no-gps.jpg", {
  lat: null,
  lng: null,
  date: "2026:02:22 18:00:00",
  make: "MeridianTest",
  model: "MX-Globe",
});

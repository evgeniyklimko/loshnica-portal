const concat = parts => {
  const size = parts.reduce((total, part) => total + part.length, 0);
  const output = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
};

const ascii = (bytes, start, length) =>
  String.fromCharCode(...bytes.subarray(start, start + length));

const readU32BE = (bytes, offset) =>
  ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;

const readU32LE = (bytes, offset) =>
  (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;

const writeU32LE = (bytes, offset, value) => {
  bytes[offset] = value & 255;
  bytes[offset + 1] = (value >>> 8) & 255;
  bytes[offset + 2] = (value >>> 16) & 255;
  bytes[offset + 3] = (value >>> 24) & 255;
};

function stripJpeg(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error("invalid_image");
  const parts = [bytes.subarray(0, 2)];
  let offset = 2;
  let foundScan = false;

  while (offset < bytes.length) {
    const start = offset;
    if (bytes[offset] !== 0xff) throw new Error("invalid_image");
    while (offset < bytes.length && bytes[offset] === 0xff) offset++;
    if (offset >= bytes.length) throw new Error("invalid_image");
    const marker = bytes[offset++];

    if (marker === 0xda) {
      parts.push(bytes.subarray(start));
      foundScan = true;
      break;
    }
    if (marker === 0xd9) {
      parts.push(bytes.subarray(start, offset));
      break;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push(bytes.subarray(start, offset));
      continue;
    }
    if (offset + 2 > bytes.length) throw new Error("invalid_image");
    const segmentLength = (bytes[offset] << 8) | bytes[offset + 1];
    if (segmentLength < 2) throw new Error("invalid_image");
    const end = offset + segmentLength;
    if (end > bytes.length) throw new Error("invalid_image");

    // Remove EXIF/XMP (APP1), IPTC (APP13), and JPEG comments.
    if (![0xe1, 0xed, 0xfe].includes(marker)) {
      parts.push(bytes.subarray(start, end));
    }
    offset = end;
  }

  if (!foundScan) throw new Error("invalid_image");
  return concat(parts);
}

function stripPng(bytes) {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 20 || signature.some((value, i) => bytes[i] !== value)) {
    throw new Error("invalid_image");
  }
  const parts = [bytes.subarray(0, 8)];
  let offset = 8;
  let foundEnd = false;

  while (offset + 12 <= bytes.length) {
    const length = readU32BE(bytes, offset);
    const type = ascii(bytes, offset + 4, 4);
    const end = offset + 12 + length;
    if (end > bytes.length) throw new Error("invalid_image");

    // Strip EXIF, textual metadata, and timestamps.
    if (!["eXIf", "tEXt", "zTXt", "iTXt", "tIME"].includes(type)) {
      parts.push(bytes.subarray(offset, end));
    }
    offset = end;
    if (type === "IEND") {
      foundEnd = true;
      break;
    }
  }

  if (!foundEnd) throw new Error("invalid_image");
  return concat(parts);
}

function stripWebp(bytes) {
  if (bytes.length < 20 || ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 4) !== "WEBP") {
    throw new Error("invalid_image");
  }
  const declaredEnd = readU32LE(bytes, 4) + 8;
  if (declaredEnd > bytes.length || declaredEnd < 12) throw new Error("invalid_image");

  const parts = [bytes.subarray(0, 12)];
  let offset = 12;
  while (offset + 8 <= declaredEnd) {
    const type = ascii(bytes, offset, 4);
    const length = readU32LE(bytes, offset + 4);
    const paddedLength = length + (length & 1);
    const end = offset + 8 + paddedLength;
    if (end > declaredEnd) throw new Error("invalid_image");

    if (type === "VP8X" && length >= 1) {
      const chunk = bytes.slice(offset, end);
      // Clear EXIF and XMP presence flags in the VP8X feature byte.
      chunk[8] &= 0xf3;
      parts.push(chunk);
    } else if (type !== "EXIF" && type !== "XMP ") {
      parts.push(bytes.subarray(offset, end));
    }
    offset = end;
  }

  const output = concat(parts);
  writeU32LE(output, 4, output.length - 8);
  return output;
}

export async function sanitizeImage(file) {
  if (!file || !Number.isFinite(file.size) || file.size < 1 || file.size > 8 * 1024 * 1024) {
    throw new Error("invalid_image_size");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  let sanitized;
  let contentType;
  let extension;

  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    sanitized = stripJpeg(bytes);
    contentType = "image/jpeg";
    extension = "jpg";
  } else if (bytes.length >= 8 && bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71) {
    sanitized = stripPng(bytes);
    contentType = "image/png";
    extension = "png";
  } else if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    sanitized = stripWebp(bytes);
    contentType = "image/webp";
    extension = "webp";
  } else {
    throw new Error("unsupported_image_type");
  }

  if (sanitized.length > 8 * 1024 * 1024) throw new Error("invalid_image_size");
  return { bytes: sanitized, contentType, extension, size: sanitized.length };
}

#!/usr/bin/env node
// Write evolving PNG and CSV outputs using atomic replacement.
const { readFileSync, renameSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')
const { setTimeout: delay } = require('node:timers/promises')
const { crc32, deflateSync } = require('node:zlib')

function chunk(type, bytes) {
  const payload = Buffer.concat([Buffer.from(type), bytes])
  const header = Buffer.alloc(4)
  header.writeUInt32BE(bytes.length)
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(payload))
  return Buffer.concat([header, payload, checksum])
}

function frame(time) {
  const width = 576
  const height = 306
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 2
  const stride = 3 * width + 1
  const pixels = Buffer.alloc(height * stride)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const radius = Math.hypot(
        (x / width - 0.3 - 0.12 * time) * 2.4,
        y / height - 0.55
      )
      const wave = 0.5 + 0.5 * Math.sin(22 * radius - time)
      const value = wave * Math.exp(-1.3 * radius)
      const index = y * stride + 1 + x * 3
      pixels[index] = 13 + 233 * value
      pixels[index + 1] = 27 + 144 * value
      pixels[index + 2] = 49 + 116 * (1 - wave) * Math.exp(-radius)
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function pressure(frame) {
  const rows = ['time,inlet_pressure,outlet_pressure']
  for (let point = 0; point <= 15 + frame * 15; point++) {
    const time = point / 10
    const inlet = 94 + 21 * Math.sin(time * 3.2) + 5 * Math.cos(time * 5)
    const outlet = 55 + 12 * Math.sin(time * 3.2 - 0.6)
    rows.push([time, inlet.toFixed(2), outlet.toFixed(2)].join(','))
  }
  return rows.join('\n') + '\n'
}

function replace(path, bytes) {
  writeFileSync(path + '.tmp', bytes)
  renameSync(path + '.tmp', path)
}

async function main(directory) {
  if (
    readFileSync(join(directory, 'workflow.json'), 'utf8').includes(
      'playback.mp4'
    )
  )
    replace(
      join(directory, 'playback.mp4'),
      readFileSync(join(__dirname, 'playback.mp4'))
    )
  replace(
    join(directory, 'report.txt'),
    'Output <literal>\n' + 'Verified result\n'.repeat(10000)
  )
  for (let index = 0; index < 3; index++) {
    await delay(800 + (index ? 1400 : 0))
    replace(join(directory, 'preview.png'), frame(index))
    replace(join(directory, 'pressure.csv'), pressure(index))
    writeFileSync(join(directory, 'frame-' + index), '')
  }
  await delay(2400)
  writeFileSync(join(directory, 'frame-3'), '')
}

void main(process.argv[2])

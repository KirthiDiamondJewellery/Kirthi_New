// Starts the iPhone in Apple's simulator and notes which one it is. node wake.mjs "iPhone 16e,iPhone 17e,iPhone 17"
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
const all = JSON.parse(execFileSync('xcrun', ['simctl', 'list', 'devices', 'available', '-j'], { encoding: 'utf8' })).devices
const phones = Object.entries(all).flatMap(([os, list]) => list.map((d) => ({ os: os.replace(/.*iOS-/, 'iOS ').replace('-', '.'), ...d }))).filter((d) => d.os.startsWith('iOS '))
const wanted = process.argv.slice(2).join(' ').split(',').map((n) => n.trim())
const phone = wanted.map((n) => phones.filter((p) => p.name === n).sort((a, b) => (a.os < b.os ? 1 : -1))[0]).find(Boolean) ?? phones.find((p) => /iPhone/.test(p.name))
console.log('phone', phone.name, phone.os, phone.udid)
writeFileSync('phone.json', JSON.stringify(phone))
execFileSync('xcrun', ['simctl', 'boot', phone.udid], { stdio: 'inherit' })
execFileSync('xcrun', ['simctl', 'bootstatus', phone.udid, '-b'], { stdio: 'inherit', timeout: 600_000 })

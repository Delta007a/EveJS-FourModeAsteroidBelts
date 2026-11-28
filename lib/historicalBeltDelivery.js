"use strict";

const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const { canonicalize } = require("./viability");

const OWNER = 'globalThis[Symbol.for("evejs.fourModeAsteroidBelts")]';
const SUPPORTED_BUILDS = new Set([3396210, 3724492]);
const LOGIN_CALL = /buildTidiSignedFunc\(this\.clientId(?:, \{ accountRole: this\.accountRole \})?\)/g;
const LOGIN_TUPLE = /^[ \t]*\[.*buildTidiSignedFunc\(this\.clientId(?:, \{ accountRole: this\.accountRole \})?\).*, (?:0\],|false\], \/\/ func tuple: \[marshaled_code, verification\])\r?$/m;
const PACKET_LIMIT = 256 * 1024;

function transformHandshake(source) {
  if ([...source.matchAll(LOGIN_CALL)].length !== 1 ||
      !LOGIN_TUPLE.test(source) ||
      source.split("return buildMarshaledString(expr);").length !== 2) {
    return null;
  }
  const wrap = `((packet) => ${OWNER}?.composeHistoricalBeltLogin?.(packet) ?? packet)`;
  return source.replace(LOGIN_CALL, call => `${wrap}(${call})`);
}

function createCompose(systemIDs, build) {
  const client = fs.readFileSync(path.join(__dirname, "../client/historicalBelts.py"), "utf8");
  const body = `${client}\nstart(${JSON.stringify(systemIDs)}, _four_context, ${build})\n`;
  const program = "try:\n" + body.trimEnd().split(/\r?\n/).map(line => " " + line).join("\n") +
    '\nexcept Exception as error:\n print("FOUR_MODE_BELTS:UNAVAILABLE:%s" % type(error).__name__)\n';
  const encoded = Buffer.from(program, "utf8").toString("base64");
  const expression = `eval(compile(__import__('base64').b64decode('${encoded}'), '<fourmode-historical-belts>', 'exec'), {'__builtins__': __builtins__, '_four_context': globals()})`;
  return function compose(original) {
    // Preserve the already composed login expression and its result.
    if (!Buffer.isBuffer(original) || original.length <= 5 || original.length > PACKET_LIMIT + 5 ||
        original[0] !== 0x74 || original.readUInt32LE(1) !== original.length - 5) return original;
    const prior = original.subarray(5).toString("latin1");
    if (!prior.trim() || /[^\x09\x0a\x0d\x20-\x7e]/.test(prior)) return original;
    const text = `(lambda result: (${expression}, result)[1])(${prior})`;
    if (text.length > PACKET_LIMIT) return original;
    const packet = Buffer.alloc(5 + text.length);
    packet[0] = 0x74;
    packet.writeUInt32LE(text.length, 1);
    packet.write(text, 5, "ascii");
    return packet;
  };
}

function install(runtimeRoot, systemIDs) {
  try {
    const handshake = path.join(runtimeRoot, "server/src/network/tcp/handshake.js");
    const canonical = canonicalize(handshake);
    const { CLIENT_COMPATIBILITY_PROFILE } = require(path.join(runtimeRoot, "server/src/network/protocolProfile"));
    const build = CLIENT_COMPATIBILITY_PROFILE?.clientBuild;
    if (!SUPPORTED_BUILDS.has(build) || !transformHandshake(fs.readFileSync(handshake, "utf8")) ||
        Object.keys(Module._cache).some(file => canonicalize(file) === canonical)) {
      throw new Error("unrecognized client build or login seam");
    }
    const compose = createCompose(systemIDs, build);
    // Check the filename before canonicalizing unrelated module loads.
    const previous = Module.prototype._compile;
    Module.prototype._compile = function compileHistoricalBeltDelivery(source, filename, ...args) {
      if (path.basename(filename).toLowerCase() === "handshake.js" && canonicalize(filename) === canonical) {
        const transformed = transformHandshake(source);
        if (transformed) source = transformed;
        else console.warn("[FourModeAsteroidBelts] Historical belt menu: login seam changed");
      }
      return previous.call(this, source, filename, ...args);
    };
    return compose;
  } catch (error) {
    console.warn(`[FourModeAsteroidBelts] Historical belt menu unavailable: ${error.message}`);
    return null;
  }
}

module.exports = { install, transformHandshake, createCompose };

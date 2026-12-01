"use strict";

const fs = require("fs");
const path = require("path");
const Module = require("module");
const { isMainThread } = require("worker_threads");
const viability = require("./lib/viability");
const transforms = require("./lib/sourceTransforms");
const { createPolicyStore } = require("./config");
const oreDistribution = require("./lib/oreDistribution");
const { createCoordinator } = require("./lib/refreshCoordinator");
const beltCommands = require("./lib/beltCommands");
const chatOverlay = require("./lib/chatOverlay");

const INSTALL_MARKER = Symbol.for("evejs.fourModeAsteroidBelts.install");
const API_MARKER = Symbol.for(transforms.API_SYMBOL);
const LOAD_RESOLVED = Symbol.for("evejs.mods.loadResolvedFilename.v1");

function compileTransformed(filename, parent, transform) {
  if (Module._cache[filename]) return Module._cache[filename].exports;
  const instance = new Module(filename, parent);
  instance.filename = filename;
  instance.paths = Module._nodeModulePaths(path.dirname(filename));
  Module._cache[filename] = instance;
  try {
    const source = fs.readFileSync(filename, "utf8");
    instance._compile(transform(source), filename);
    instance.loaded = true;
    return instance.exports;
  } catch (error) {
    delete Module._cache[filename];
    throw error;
  }
}

// Only successful filesystem identities are memoized; failed probes remain retryable.
// Do not reject by basename: symlinks/packages can alias an exact owned target.
function createCanonicalCache(canonicalize, options = {}) {
  const identities = new Map();
  return function canonicalizeResolved(filename) {
    if (identities.has(filename)) return identities.get(filename);
    let succeeded = false;
    const canonical = canonicalize(filename, {
      ...options,
      realpath(value) {
        const result = (options.realpath || fs.realpathSync.native || fs.realpathSync)(value);
        succeeded = true;
        return result;
      },
    });
    // canonicalize preserves its existing lexical fallback on realpath failure,
    // but that fallback must not prevent a later successful canonicalization.
    if (succeeded) identities.set(filename, canonical);
    return canonical;
  };
}

function install(options = {}) {
  if (!isMainThread && options.allowWorker !== true) return Object.freeze({ active: false, reason: "worker-thread" });
  if (globalThis[INSTALL_MARKER] || globalThis[API_MARKER]) throw new Error("FOUR_MODE_ALREADY_INSTALLED");
  const runtimeRoot = path.resolve(options.runtimeRoot || path.join(__dirname, "../.."));
  const policy = createPolicyStore({ runtimeRoot, environment: options.environment || process.env });
  const targets = viability.run(runtimeRoot, {
    restoreHistoricalAsteroidBelts: policy.getRestoreHistoricalAsteroidBelts(),
  });
  const historicalBelts = targets.referenceData ? require("./lib/historicalBelts") : null;
  const coordinator = createCoordinator(options.coordinatorOptions);
  const commands = beltCommands.create({ policy, coordinator, runtimeRoot });
  const composeHistoricalBeltLogin = historicalBelts
    ? require("./lib/historicalBeltDelivery").install(runtimeRoot, historicalBelts.systemIDs)
    : null;
  const api = Object.freeze({
    version: "0.3.1",
    policy,
    coordinator,
    createOreDistribution: oreDistribution.create,
    restoreHistoricalBelts: historicalBelts?.project,
    composeHistoricalBeltLogin,
  });
  const canonicalizeResolved = createCanonicalCache(viability.canonicalize);
  const previousLoad = Module._load;
  const previousResolved = previousLoad[LOAD_RESOLVED];
  // Reuse the result only across adjacent participating hooks. Other wrappers
  // may redirect the original request and must run through their normal entry.
  const reuseResolution = previousResolved?.owner === previousLoad;
  const canonicalTargets = new Map(Object.entries(targets).map(([name, target]) => [target.canonical, name]));
  globalThis[API_MARKER] = api;
  function forwardLoad(resolved, args) {
    return reuseResolution ? previousResolved.load.call(this, resolved, args) : previousLoad.apply(this, args);
  }
  function loadResolved(resolved, args) {
    const targetName = canonicalTargets.get(canonicalizeResolved(resolved));
    const parent = args[1];
    if (targetName === "asteroidService") return compileTransformed(targets.asteroidService.filename, parent, transforms.transformAsteroidService);
    if (targetName === "miningRuntimeState") return compileTransformed(targets.miningRuntimeState.filename, parent, transforms.transformMiningRuntimeState);
    if (targetName === "referenceData") return compileTransformed(targets.referenceData.filename, parent, transforms.transformReferenceData);
    if (targetName === "chatCommands") {
      const target = targets.chatCommands;
      const exported = chatOverlay.usesClientDispatcher(target.source)
        ? compileTransformed(target.filename, parent, chatOverlay.transformClientDispatch)
        : forwardLoad.call(this, resolved, args);
      if (!exported[chatOverlay.OVERLAY_MARKER]) chatOverlay.install(exported, { runtimeRoot, commands });
      return exported;
    }
    return forwardLoad.call(this, resolved, args);
  }
  function hookedLoad(request, parent, isMain) {
    if (Module.isBuiltin(request)) return previousLoad.apply(this, arguments);
    let resolved;
    try { resolved = Module._resolveFilename(request, parent, isMain); }
    catch (_error) { return previousLoad.apply(this, arguments); }
    return typeof resolved === "string"
      ? loadResolved.call(this, resolved, arguments)
      : previousLoad.apply(this, arguments);
  }
  Object.defineProperty(hookedLoad, LOAD_RESOLVED, { value: { owner: hookedLoad, load: loadResolved } });
  Module._load = hookedLoad;
  const installState = Object.freeze({ active: true, runtimeRoot, targets, previousLoad, hookedLoad, api });
  globalThis[INSTALL_MARKER] = installState;
  return installState;
}

const installation = install();
module.exports = Object.freeze({ ...installation, install, INSTALL_MARKER, API_MARKER, _testing: Object.freeze({ compileTransformed }) });

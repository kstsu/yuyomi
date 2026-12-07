/**
 * typescript-eslint does not support the TypeScript 7 package yet (https://github.com/typescript-eslint/typescript-eslint/issues/10940).
 * The project compiles with TS 7, but ESLint needs the TS 6 JavaScript API, which ships as @typescript/typescript6.
 * This preload makes `require('typescript')` resolve to it inside the ESLint process only.
 */
const Module = require('node:module');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  return resolve.call(this, request === 'typescript' ? '@typescript/typescript6' : request, ...rest);
};

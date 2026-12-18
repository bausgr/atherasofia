// ejs 7 ships no type declarations (and @types/ejs describes ejs 3). Only what the tests use is declared:
// tests/render.test.ts renders views/index.ejs with renderFile, which returns a promise without a callback.
declare module 'ejs' {
  const ejs: {
    renderFile(path: string, data?: Record<string, unknown>): Promise<string>;
  };
  export default ejs;
}

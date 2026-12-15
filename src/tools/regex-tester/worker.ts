/// <reference lib="webworker" />
import * as Comlink from 'comlink';
import { testRegex as runRegex, type RegexTesterWorkerApi } from './logic';

const api: RegexTesterWorkerApi = {
  async testRegex(pattern, flags, text) {
    return runRegex(pattern, flags, text);
  },
};

Comlink.expose(api);
